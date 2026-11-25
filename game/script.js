/*
 * Tetherball: match flow, players, input, HUD, cameras and modes.
 *
 * Depends on physics.js, models.js, court.js, audio.js and ai.js, loaded in that
 * order. The one thing worth knowing before reading any of it: nothing here
 * decides who is winning. `sim.wrap` is the rope's real winding angle and
 * `sim.maxWrap` is what the pole and the rope physically allow, so the win check
 * is one comparison and every meter on screen is a readout of the same number.
 */

const $ = (selector) => document.querySelector(selector);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const CREDITS_AUTHOR = "Connor";

/* Franklin-style official set: first to four games. */
const OFFICIAL_TARGET = 4;

/**
 * Shot types. `handSpeed` is the top of the range for the swing at full charge,
 * in ft/s -- that is the only number that decides power, because the impulse is
 * computed from the hand actually moving that fast into the ball.
 */
const SHOT_TYPES = {
  standard: { label: "STANDARD", handSpeed: 21, contactAt: .15, duration: .38, restitution: .58, carry: .3, steer: .74, lift: 0 },
  power: { label: "POWER", handSpeed: 28, contactAt: .24, duration: .56, restitution: .7, carry: .34, steer: .5, lift: -1.6 },
  placement: { label: "PLACEMENT", handSpeed: 16, contactAt: .17, duration: .42, restitution: .5, carry: .26, steer: .8, lift: 3.2 },
  block: { label: "BLOCK", handSpeed: 0, contactAt: .09, duration: .5, restitution: .5, carry: .08, steer: 0, lift: 0 }
};

/* Release the charge inside this band and the ball goes where the arrow points. */
const CHARGE_TIME = .58;
const SWEET_SPOT = [.58, .92];

const FOUL_LABELS = {
  FOUL_POLE_TOUCH: "Touched the pole",
  FOUL_ROPE_CONTACT: "Played the rope",
  FOUL_CATCH: "Caught or carried the ball",
  FOUL_OUT_OF_ZONE: "Played the ball out of zone",
  FOUL_ILLEGAL_BODY_CONTACT: "Illegal body contact"
};

const CAMERA_ORDER = ["broadcast", "close", "wide", "follow", "pole", "free"];
const CAMERA_PRESETS = {
  broadcast: { label: "BROADCAST", radius: 23, height: 13.2, look: 4.4, sway: .6, fov: 46 },
  close: { label: "CLOSE", radius: 15.5, height: 8.6, look: 4.2, sway: .85, fov: 51 },
  wide: { label: "WIDE", radius: 32, height: 20, look: 4.2, sway: .3, fov: 41 },
  follow: { label: "BALL FOLLOW", radius: 11, height: 4.4, look: 0, sway: 0, fov: 55 },
  pole: { label: "POLE CAM", radius: 1.3, height: 0, look: 0, sway: 0, fov: 62 },
  free: { label: "FREE ORBIT", radius: 23, height: 13.2, look: 4.4, sway: 0, fov: 46 }
};

const TOURNAMENT_NAMES = [
  "Rae Okonkwo", "Milo Vance", "Dana Reyes", "Kip Sandoval",
  "Ines Barlow", "Ozzy Trent", "Wren Halliday", "Bo Nakashima",
  "Juno Petrov", "Cal Devereaux", "Sasha Lindqvist", "Theo Amado"
];

const screens = {
  menu: $("#main-menu-screen"),
  campaign: $("#campaign-screen"),
  explore: $("#explore-screen"),
  profile: $("#profile-screen"),
  stats: $("#stats-screen"),
  standings: $("#standings-screen"),
  clans: $("#clans-screen"),
  quickplay: $("#quickplay-screen"),
  local: $("#local-screen"),
  tournament: $("#tournament-screen"),
  players: $("#players-screen"),
  practice: $("#practice-screen"),
  custom: $("#custom-screen"),
  howto: $("#howto-screen"),
  options: $("#options-screen"),
  credits: $("#credits-screen"),
  game: $("#game-screen")
};

const state = {
  screen: "menu",
  options: loadOptions(),
  venueKey: "schoolyard",
  difficulty: "normal",
  match: null,
  menuScene: null,
  tournament: null,
  custom: defaultCustom(),
  gamepadMap: {}
};

/* ------------------------------------------------------------------ options */

function defaultOptions() {
  return {
    sfx: true, effectsVolume: .9, renderQuality: 1, framing: 1, music: true, musicVolume: .7, shadows: true, trail: true,
    dust: true, menuScene: true, camera: "broadcast", aimAssist: true, debug: false,
    /* Roster picks live with the options so a chosen player survives a reload. */
    characterYou: "ada", characterFoe: "bo"
  };
}

function loadOptions() {
  try {
    return { ...defaultOptions(), ...JSON.parse(localStorage.getItem("tetherballOptions") || "{}") };
  } catch {
    return defaultOptions();
  }
}

function saveOptions() {
  localStorage.setItem("tetherballOptions", JSON.stringify(state.options));
}

/** The Official Mode baseline. Custom Match starts here and Reset comes back. */
function defaultCustom() {
  return {
    target: OFFICIAL_TARGET,
    courtDiameter: 20,
    neutralStrip: 2.4,
    ropeLength: 7.6,
    poleHeight: 10,
    poleInches: 3.5,
    ballMass: .42,
    dragScale: 1,
    hitPower: 1,
    difficulty: "normal",
    opponent: "cpu",
    strict: false,
    fouls: { poleTouch: true, ropeContact: true, catch: true, outOfZone: true, bodyContact: true },
    neutralRule: false
  };
}

/** Turn a rules bundle into the physics config the sim runs on. */
function configFromRules(rules) {
  return {
    /* What the players can reach decides where a wound rope becomes unplayable,
       which is what wins a game -- so the sim is told the real jumping reach. */
    reachCeiling: TB_STAND_CEILING + TB_BODY.jumpReach,
    courtRadius: rules.courtDiameter / 2,
    neutralHalfWidth: rules.neutralStrip / 2,
    ropeLength: rules.ropeLength,
    poleHeight: rules.poleHeight,
    poleRadius: rules.poleInches / 12 / 2,
    ballMass: rules.ballMass,
    dragQuadratic: TB_PHYSICS_DEFAULTS.dragQuadratic * rules.dragScale,
    dragLinear: TB_PHYSICS_DEFAULTS.dragLinear * rules.dragScale
  };
}

/* ------------------------------------------------------------------ screens */

function showScreen(name) {
  Object.entries(screens).forEach(([key, screen]) => screen.classList.toggle("active", key === name));
  if (state.screen === "profile" && name !== "profile") tbCloseCapturePreview();
  if (["stats", "standings", "clans"].includes(name) && !["stats", "standings"].includes(state.screen)) state.clubReturn = state.screen === "profile" ? "profile" : "menu";
  state.screen = name;
  if (name !== "game") stopMatch();
  if (name !== "menu") stopMenuScene();
  if (name === "menu") startMenuScene();
  if (name === "campaign") tbOpenMap();
  else tbCloseMap();
  if (name === "explore") tbWalkOpen();
  else tbWalkClose();
  if (name === "practice") tbRenderDrillMenu();
  if (name === "profile") { tbRenderProfile(); tbShowProfileView(tbProfileView); }
  if (name === "stats") tbRenderStats();
  if (name === "standings") tbRenderStandings();
  if (name === "clans") tbRenderClans();
  if (name === "credits") tbRenderCredits();
  else $("#tetherCreditsFilm").creditsCleanup?.();
  $("#creditsBtn").disabled = !tbCareer.paper;
  /* The roster viewer is a second WebGL context with its own loop: it runs only
     while its screen is up. */
  if (name === "players") {
    rosterView.autoplay=!matchMedia("(prefers-reduced-motion: reduce)").matches;
    rosterView.rotate=false; rosterView.spin=0; rosterView.motionTime=0; rosterView.motion=null;
    $("#rosterAnimation").selectedIndex=0;
    $("#rosterAutoplay").setAttribute("aria-pressed",String(rosterView.autoplay));
    $("#rosterRotate").setAttribute("aria-pressed","false");
    startRosterView($("#rosterFigure"),tbStyledPlayer(tbFindPlayer(rosterState.focus)));
  }
  else if (name === "profile") {
    rosterView.motion=null;rosterView.celebrating=false;
    startRosterView($("#profileCharacter"),tbCharacterForSlot(0));
  }
  else stopRosterView();
  /* The match loop picks its own area each frame; menus are always the menu list. */
  if (name !== "game") playMusic("menu");
  /* The bar collapses to a lip during a match so it never covers the court. */
  document.body.classList.toggle("music-collapsed", name === "game" || name === "explore");
  updatePlayerBarToggle();
}

function updatePlayerBarToggle() {
  const collapse = $("#pbCollapse");
  const closed = document.body.classList.contains("music-collapsed");
  collapse.textContent = closed ? "▴" : "▾";
  collapse.setAttribute("aria-label", closed ? "Show soundtrack controls" : "Collapse the player");
  collapse.setAttribute("aria-expanded", String(!closed));
}

function setMessage(text, sub = "", flash = false) {
  const banner = $("#messageBanner");
  $("#messageText").textContent = text;
  $("#messageSub").textContent = sub;
  banner.classList.toggle("flash", flash);
  banner.classList.toggle("quiet", !text);
  if (flash) {
    banner.classList.remove("pulse");
    void banner.offsetWidth;
    banner.classList.add("pulse");
  }
}

/* ------------------------------------------------------------- menu backdrop */

/**
 * The menu sits in front of a live court with the real ball on the real rope --
 * it is the same sim the match uses, nudged with a fresh strike whenever the
 * rally dies down, so the rope visibly winds and unwinds behind the buttons.
 */
/* The menu always plays at dusk under the gym-wall floodlight, whatever venue is
   selected for a match -- it is the title shot, not a preview of the court. */
const MENU_VENUE = "schoolwall";

function startMenuScene() {
  if (!state.options.menuScene || state.menuScene) return;
  const container = $("#menuStage");
  const base = getVenue(MENU_VENUE);
  const venue = { ...base, props: ["lines"], sunIntensity: 1.05, ambientIntensity: .76 };
  const scene = new THREE.Scene();
  const sim = tbCreateSim();
  const environment = createCourt(scene, venue, sim.config);
  tbBuildTitleBackdrop(scene, environment);
  const camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), .1, 260);
  const renderer = createRenderer(container);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setPixelRatio(Math.min(2.5, Math.min(window.devicePixelRatio || 1, 2) * state.options.renderQuality));

  const ball = createTetherBall(sim.config.ballRadius);
  scene.add(ball);
  const rope = createRopeMesh(84, 6, sim.config.ropeRadius);
  scene.add(rope);
  const shadow = createContactShadow(sim.config.ballRadius);
  scene.add(shadow);

  const players = [0, 1].map((index) => {
    const player = tbCharacterModel(tbFindPlayer(index ? "ari" : "ada"));
    /* Near player foreground-left, far player past the pole under the lamp. */
    player.position.set(index === 0 ? -1.6 : 4.6, 0, index === 0 ? 6 : -4.4);
    player.rotation.y = Math.atan2(-player.position.x, -player.position.z);
    scene.add(player);
    return player;
  });

  sim.wrap = 0;
  sim.live = true;
  sim.position.set(4.6, 4.4, 0);
  sim.velocity.set(0, 0, 15);

  state.menuScene = {
    scene, camera, renderer, sim, environment, ball, rope, shadow, players,
    clock: new THREE.Clock(), frame: 0, azimuth: Math.PI / 2, resize: null
  };
  state.menuScene.resize = () => {
    const menu = state.menuScene;
    if (!menu) return;
    menu.camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    menu.camera.updateProjectionMatrix();
    menu.renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener("resize", state.menuScene.resize);
  state.menuScene.resize();

  const animate = () => {
    const menu = state.menuScene;
    if (!menu) return;
    menu.frame = requestAnimationFrame(animate);
    const delta = Math.min(.05, menu.clock.getDelta());
    tbAdvance(menu.sim, delta);
    updateBallVisuals(menu.sim, menu.ball, null, menu.rope, menu.shadow, delta);
    updateEnvironment(menu.environment, delta);

    /* Keep the demo alive: a soft strike whenever the orbit is dying, and a
       reversal once the rope is most of the way around. */
    const speed = menu.sim.velocity.length();
    const turns = Math.abs(tbTurns(menu.sim.wrap));
    if (speed < 9 || turns > 4.4) {
      const orbit = tbOrbitRadius(menu.sim) || 1;
      const direction = turns > 4.4 ? -Math.sign(menu.sim.wrap || 1) : Math.sign(tbAngularVelocity(menu.sim) || 1);
      const aim = new THREE.Vector3(-menu.sim.position.z / orbit * direction, 0, menu.sim.position.x / orbit * direction);
      const handVelocity = aim.clone().multiplyScalar(17);
      tbStrike(menu.sim, {
        point: menu.sim.position.clone().addScaledVector(aim, -.6),
        velocity: handVelocity,
        aim, restitution: .6, carry: .3, steer: .55, radius: .32
      });
    }

    /*
     * Title shot: low and close on the +Z side so the wall and its floodlight are
     * behind the play, aimed off to the right of the pole so the whole scene sits
     * in the left of frame and the button column has clean space to live in.
     */
    menu.azimuth += delta * .035;
    const sway = Math.sin(menu.azimuth) * .11;
    const radius = 23.5 + Math.sin(menu.azimuth * .6) * 1.25;
    menu.camera.position.set(
      Math.cos(1.28 + sway) * radius,
      6.6 + Math.sin(menu.azimuth * .8) * .55,
      Math.sin(1.28 + sway) * radius
    );
    menu.camera.lookAt(3, 5.65, -2.7);

    menu.players.forEach((player, index) => {
      player.rotation.y = Math.atan2(menu.sim.position.x - player.position.x, menu.sim.position.z - player.position.z);
      tbWalkPose(player, performance.now() * .003 + index * 2, Math.hypot(menu.sim.position.x - player.position.x,menu.sim.position.z - player.position.z) < 3.8);
      /* Whoever the ball is nearest reaches for it, so the shot always has a
         player in the middle of a swing rather than two people standing still. */
      const gap = Math.hypot(menu.sim.position.x - player.position.x, menu.sim.position.z - player.position.z);
      if (gap < 4.4 && menu.sim.position.y < 7.4) {
        tbResetPose(player, .12);
        tbSolveArm(player, "right", menu.sim.position, menu.sim.velocity);
      } else {
        tbResetPose(player, .1);
      }
    });
    menu.renderer.render(menu.scene, menu.camera);
  };
  animate();
}

function stopMenuScene() {
  const menu = state.menuScene;
  if (!menu) return;
  cancelAnimationFrame(menu.frame);
  window.removeEventListener("resize", menu.resize);
  menu.renderer.dispose();
  if (menu.renderer.domElement.parentNode) menu.renderer.domElement.parentNode.removeChild(menu.renderer.domElement);
  state.menuScene = null;
}

function createRenderer(container, alpha = true) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha });
  renderer.setPixelRatio(Math.min(2.5, Math.min(window.devicePixelRatio || 1, 2) * state.options.renderQuality));
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
  renderer.shadowMap.enabled = state.options.shadows !== false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  else renderer.outputEncoding = THREE.sRGBEncoding;
  container.innerHTML = "";
  container.appendChild(renderer.domElement);
  return renderer;
}

/* --------------------------------------------------------------- match setup */

/* Reach is the rig's own arm length, so what a player can touch on screen is
   what the strike code will actually let them hit. */
const TB_ARM_SPAN = TB_BODY.armUpper + TB_BODY.armFore + .25;
const TB_STAND_CEILING = TB_BODY.shoulderY + TB_ARM_SPAN + TB_BODY.handRadius + .29;

/**
 * Stat multipliers. A 5 is the neutral player: every curve passes through 1 at
 * five, so an unrated character plays exactly as the game did before the roster
 * existed. The spreads are small on purpose -- 10 quickness is a fifth faster
 * than 1, not double, because a tetherball court is six feet wide and doubling
 * anyone's speed makes the rally unplayable rather than exciting.
 */
function tbStatScale(value, spread) {
  return 1 + ((value - 5) / 5) * spread;
}

function createPlayerRuntime(index, setup, venue) {
  const sign = index === 0 ? 1 : -1;
  const character = setup.character || tbCharacterForSlot(index);
  const stats = character.stats;
  const player = {
    index,
    sign,
    name: setup.name,
    character,
    /* `ratings`, not `stats`: the runtime already keeps a `stats` tally of hits
       and speeds for the post-game card, and this object literal declares it
       further down, so a `stats` key here would be silently overwritten. */
    ratings: stats,
    isHuman: setup.isHuman,
    /* A passive partner still owns an AI so it can serve as a ball feeder, but
       it never chases and never strikes on its own. */
    passive: setup.passive === true,
    ai: setup.isHuman ? null : createAi(setup.difficulty || "normal", sign),
    pad: setup.pad ?? (setup.isHuman ? index : -1),
    colour: index === 0 ? venue.p1 : venue.p2,
    model: null,
    position: new THREE.Vector3(sign * 5.6, 0, 0),
    velocity: new THREE.Vector3(),
    facing: 0,
    aim: 0,
    aimVector: new THREE.Vector3(),
    speed: 9.4 * tbStatScale(stats.quickness, .18),
    armSpan: TB_ARM_SPAN,
    reach: TB_ARM_SPAN + TB_BODY.handRadius + .29,
    standingCeiling: TB_STAND_CEILING,
    /* Defense buys height at the pole, which is where blocks actually happen. */
    strikeCeiling: TB_STAND_CEILING + TB_BODY.jumpReach * tbStatScale(stats.defense, .16),
    blockWindow: .35 * tbStatScale(stats.defense, .3),
    lift: 0,
    swing: null,
    charging: false,
    chargeStart: 0,
    charge: 0,
    blocking: false,
    contactTimer: 0,
    lastStrike: -99,
    bodyColliders: [],
    handWorld: { left: new THREE.Vector3(), right: new THREE.Vector3() },
    stepPhase: 0,
    intent: null,
    strategy: "",
    stats: { hits: 0, fastest: 0, speedSum: 0 }
  };
  player.aim = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  return player;
}

/**
 * Build a match. `setup` carries the two player descriptions, the rules bundle
 * and which mode asked for it; everything else is derived.
 */
/* Names the setup forms hand out when nobody typed anything. A roster character
   is allowed to take these over, because "Ada Nunez" on the scorebug is the whole
   point of picking her; a name the player actually typed is left alone. */
const TB_PLACEHOLDER_NAMES = ["player 1", "player 2", "cpu", "you", "opponent", "partner", "feeder"];

let tbPendingMatch;
function startMatch(setup) {
  const dialog = $("#matchBriefing");
  if (dialog.open) return;
  tbPendingMatch = setup;
  const venue = setup.mode === "campaign" ? tbCampaignVenue(setup.stop) : getVenue(setup.venueKey || state.venueKey);
  const target = setup.rules?.target || OFFICIAL_TARGET;
  $("#briefingVenue").textContent = venue.name + (setup.mode === "practice" ? " · Practice" : " · First to " + target + (target === 1 ? " game" : " games"));
  for (const cell of dialog.querySelectorAll("[data-briefing-slot]")) {
    cell.hidden = !setup.players[Number(cell.dataset.briefingSlot)]?.isHuman;
  }
  dialog.returnValue = "back";
  dialog.showModal();
}

function launchMatch(setup) {
  stopMatch();
  showScreen("game");
  /* Every mode routes through here, so this is the one place the roster has to
     be attached for Quick Play, Local, Practice, Custom, Official and the
     tournament to all field the chosen characters. */
  setup.players.forEach((entry, index) => {
    if (!entry.character) entry.character = tbCharacterForSlot(index);
    if (TB_PLACEHOLDER_NAMES.includes((entry.name || "").trim().toLowerCase())) {
      entry.name = entry.character.name;
    }
  });
  const venue = setup.mode === "campaign" ? tbCampaignVenue(setup.stop) : getVenue(setup.venueKey || state.venueKey);
  const rules = setup.rules || defaultCustom();
  const container = $("#renderer-container");

  const scene = new THREE.Scene();
  const sim = tbCreateSim(configFromRules(rules));
  const environment = setup.mode === "campaign"
    ? tbWalkLayout(scene, setup.stop, sim.config, false)
    : createCourt(scene, venue, sim.config);
  const camera = new THREE.PerspectiveCamera(46, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), .1, 300);
  const renderer = createRenderer(container, false);

  const ball = createTetherBall(sim.config.ballRadius);
  scene.add(ball);
  const trail = createBallTrail(sim.config.ballRadius);
  trail.visible = state.options.trail !== false;
  scene.add(trail);
  const rope = createRopeMesh(84, 6, sim.config.ropeRadius);
  scene.add(rope);
  const shadow = createContactShadow(sim.config.ballRadius);
  scene.add(shadow);
  const gizmos = createDebugGizmos(sim.config);
  scene.add(gizmos);

  const players = [0, 1].map((index) => {
    const runtime = createPlayerRuntime(index, setup.players[index], venue);
    const look = runtime.character.look;
    runtime.model = createPlayer({
      seed: tbRosterSeed(runtime.character.id),
      /* The character's kit, not the venue's: a roster you can see is the point.
         The venue colour stays on the control ring and the HUD, which is what
         actually has to stay readable per side. */
      primary: look.primary,
      secondary: look.secondary,
      number: index + 1,
      label: index === 0 ? "P1" : "P2",
      female: look.female,
      skinIndex: look.skin,
      hairIndex: look.hair,
      hairStyle: look.style,
      accessory: look.accessory,
      referenceKit: look.referenceKit
    });
    runtime.model.position.copy(runtime.position);
    scene.add(runtime.model);
    return runtime;
  });

  const rings = players.map((player) => {
    const ring = createControlRing(player.colour);
    ring.visible = player.isHuman && state.options.aimAssist !== false;
    scene.add(ring);
    return ring;
  });
  const marker = createStrikeMarker();
  scene.add(marker);

  const server = setup.firstServer ?? (Math.random() < .5 ? 0 : 1);

  state.match = {
    setup, rules, venue, scene, camera, renderer, sim, environment,
    ball, trail, rope, shadow, gizmos, players, rings, marker,
    clock: new THREE.Clock(), frame: 0, elapsed: 0,
    phase: "serveSetup", phaseTimer: 0, message: "", subMessage: "",
    games: [0, 0], target: rules.target, gameNumber: 1,
    server, serveTravel: 0, serveStruck: false, receiverLocked: true,
    forceServer: setup.forceServer ?? null, lastWinner: server,
    rally: 0, deadTimer: 0, practice: setup.mode === "practice",
    drill: setup.mode === "practice" ? tbNewDrill(setup.practiceMode) : null,
    scoring: setup.mode !== "practice",
    stats: newGameStats(), matchStats: newGameStats(),
    cameraMode: state.options.camera || "broadcast",
    cameraAzimuth: Math.PI / 2, cameraRadius: CAMERA_PRESETS.broadcast.radius,
    cameraHeight: CAMERA_PRESETS.broadcast.height, cameraDrag: null,
    framingPoint: new THREE.Vector3(), framingDirection: new THREE.Vector3(),
    freeYaw: Math.PI / 2, freePitch: .52, freeDistance: 23,
    debug: state.options.debug === true,
    paused: false, over: false, lastHit: null, aiTarget: null,
    fps: 60, handlers: {}
  };
  state.match.gizmos.visible = state.match.debug;
  $("#debugPanel").hidden = !state.match.debug;
  $("#summaryOverlay").hidden = true;
  $("#pauseOverlay").hidden = true;
  tbCaptureNotice("");
  $("#foulBanner").hidden = true;
  $("#chargeStrip").hidden = !players.some((player) => player.isHuman);

  bindMatchInput();
  applyCameraPreset(state.match.cameraMode, true);
  beginServe(server);
  buildDebugRows();
  updateHud();
  tbUpdateDrillHud(state.match);

  const animate = () => {
    const match = state.match;
    if (!match) return;
    match.frame = requestAnimationFrame(animate);
    const delta = Math.min(.05, match.clock.getDelta());
    match.fps = match.fps * .9 + (1 / Math.max(.0005, delta)) * .1;
    if (!match.paused && !match.over) updateMatch(match, delta);
    else if (!match.paused) {
      /* Post-whistle: the sim is frozen but the winner is still celebrating. */
      match.players.forEach((player) => tbUpdateCelebration(player.model, delta));
    }
    match.renderer.render(match.scene, match.camera);
  };
  animate();
}

function newGameStats() {
  return {
    clockwiseWraps: 0, counterWraps: 0, longestRally: 0, totalHits: 0,
    speedSum: 0, fastest: 0, fouls: [], startedAt: performance.now(), duration: 0
  };
}

function stopMatch() {
  const match = state.match;
  if (!match) return;
  tbStopRecording();
  cancelAnimationFrame(match.frame);
  unbindMatchInput();
  match.renderer.dispose();
  if (match.renderer.domElement.parentNode) {
    match.renderer.domElement.parentNode.removeChild(match.renderer.domElement);
  }
  state.match = null;
}

function resizeMatch() {
  const match = state.match;
  if (!match) return;
  const container = $("#renderer-container");
  match.camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
  match.camera.updateProjectionMatrix();
  match.renderer.setSize(container.clientWidth, container.clientHeight);
}

/* -------------------------------------------------------------------- input */

const heldKeys = Object.create(null);

const KEY_MAPS = [
  {
    up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD",
    aimLeft: "KeyQ", aimRight: "KeyE",
    hit: "Space", power: "KeyV", placement: "KeyC", block: "KeyB"
  },
  {
    up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight",
    aimLeft: "Comma", aimRight: "Period",
    hit: "Enter", power: "Slash", placement: "Quote", block: "Semicolon"
  }
];

function bindMatchInput() {
  const match = state.match;
  match.handlers.keydown = (event) => handleKeyDown(event);
  match.handlers.keyup = (event) => handleKeyUp(event);
  match.handlers.resize = () => resizeMatch();
  match.handlers.pointerdown = (event) => beginCameraDrag(event);
  match.handlers.pointermove = (event) => moveCameraDrag(event);
  match.handlers.pointerup = () => endCameraDrag();
  match.handlers.wheel = (event) => {
    event.preventDefault();
    zoomCamera(event.deltaY > 0 ? 2.2 : -2.2);
  };
  window.addEventListener("keydown", match.handlers.keydown);
  window.addEventListener("keyup", match.handlers.keyup);
  window.addEventListener("resize", match.handlers.resize);
  const canvas = match.renderer.domElement;
  canvas.addEventListener("pointerdown", match.handlers.pointerdown);
  canvas.addEventListener("pointermove", match.handlers.pointermove);
  canvas.addEventListener("pointerup", match.handlers.pointerup);
  canvas.addEventListener("pointercancel", match.handlers.pointerup);
  canvas.addEventListener("wheel", match.handlers.wheel, { passive: false });
}

function unbindMatchInput() {
  const match = state.match;
  if (!match) return;
  window.removeEventListener("keydown", match.handlers.keydown);
  window.removeEventListener("keyup", match.handlers.keyup);
  window.removeEventListener("resize", match.handlers.resize);
  const canvas = match.renderer.domElement;
  canvas.removeEventListener("pointerdown", match.handlers.pointerdown);
  canvas.removeEventListener("pointermove", match.handlers.pointermove);
  canvas.removeEventListener("pointerup", match.handlers.pointerup);
  canvas.removeEventListener("pointercancel", match.handlers.pointerup);
  canvas.removeEventListener("wheel", match.handlers.wheel);
  Object.keys(heldKeys).forEach((key) => delete heldKeys[key]);
}

function handleKeyDown(event) {
  const match = state.match;
  if (!match || $("#matchBriefing").open) return;
  if (event.code === "Escape") {
    event.preventDefault();
    setPaused(!match.paused);
    return;
  }
  if (event.code === "F3") {
    event.preventDefault();
    toggleDebug();
    return;
  }
  const cameraIndex = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(event.code);
  if (cameraIndex >= 0) {
    applyCameraPreset(CAMERA_ORDER[cameraIndex]);
    return;
  }
  if (event.code === "Digit0") applyCameraPreset("broadcast");
  if (heldKeys[event.code]) return;
  heldKeys[event.code] = performance.now();
  if (event.code === "Space" || event.code === "Enter") event.preventDefault();
}

function handleKeyUp(event) {
  delete heldKeys[event.code];
}

/**
 * Read one player's controls into an intent. Gamepads are checked first and the
 * keyboard fills in, so a pad can be picked up mid-match without a menu.
 */
function readHumanIntent(player) {
  const map = KEY_MAPS[player.index] || KEY_MAPS[0];
  const intent = { orbit: 0, radial: 0, aimTurn: 0, hit: false, power: false, placement: false, block: false, charge: null };

  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = pads && pads[player.pad] ? pads[player.pad] : null;
  if (pad) {
    const deadzone = (value) => (Math.abs(value) > .22 ? value : 0);
    intent.orbit = deadzone(pad.axes[0] || 0);
    intent.radial = -deadzone(pad.axes[1] || 0);
    const aimX = deadzone(pad.axes[2] || 0);
    const aimY = deadzone(pad.axes[3] || 0);
    if (aimX || aimY) player.aim = Math.atan2(aimY, aimX);
    intent.hit = Boolean(pad.buttons[0] && pad.buttons[0].pressed);
    intent.power = Boolean(pad.buttons[2] && pad.buttons[2].pressed);
    intent.placement = Boolean(pad.buttons[1] && pad.buttons[1].pressed);
    intent.block = Boolean(pad.buttons[5] && pad.buttons[5].pressed);
  }

  if (heldKeys[map.right]) intent.orbit += 1;
  if (heldKeys[map.left]) intent.orbit -= 1;
  if (heldKeys[map.up]) intent.radial += 1;
  if (heldKeys[map.down]) intent.radial -= 1;
  if (heldKeys[map.aimRight]) intent.aimTurn += 1;
  if (heldKeys[map.aimLeft]) intent.aimTurn -= 1;
  if (heldKeys[map.hit]) intent.hit = true;
  if (heldKeys[map.power]) intent.power = true;
  if (heldKeys[map.placement]) intent.placement = true;
  if (heldKeys[map.block]) intent.block = true;

  intent.orbit = clamp(intent.orbit, -1, 1);
  intent.radial = clamp(intent.radial, -1, 1);
  return intent;
}

/* ----------------------------------------------------------------- movement */

/**
 * Movement is polar: around the pole, and in and out. Nothing stops a player
 * walking into the pole or across into the other half -- both are fouls that the
 * rules engine is supposed to catch, so the controls must allow them.
 */
function movePlayer(match, player, intent, delta) {
  const config = match.sim.config;
  const position = player.position;
  let radius = Math.hypot(position.x, position.z);
  let azimuth = Math.atan2(position.z, position.x);

  const boost = player.blocking ? .55 : 1;
  const speed = player.speed * boost;
  /* `orbit` follows the player's own winding direction, so "right" always means
     "the way I am trying to wind it" for both sides. */
  azimuth += intent.orbit * player.sign * (speed / Math.max(1.1, radius)) * delta;
  radius = clamp(radius + intent.radial * speed * delta, .5, config.courtRadius - .45);
  position.x = Math.cos(azimuth) * radius;
  position.z = Math.sin(azimuth) * radius;

  if (intent.aimTurn) player.aim += intent.aimTurn * 2.3 * delta;
  player.aimVector.set(Math.cos(player.aim), 0, Math.sin(player.aim));

  /* Footstep audio and a small bob, only when actually travelling. */
  const travelling = Math.abs(intent.orbit) + Math.abs(intent.radial) > .15;
  if (travelling) {
    player.stepPhase += delta * speed * 1.1;
    if (player.stepPhase > Math.PI) {
      player.stepPhase -= Math.PI;
      if (match.phase === "play") playSfx("step");
    }
  }
  return travelling;
}

/** Steer the AI's move target through the same movement code a human uses. */
function aiIntentToMovement(player, aiIntent) {
  const target = aiIntent.moveTarget;
  const position = player.position;
  const radius = Math.hypot(position.x, position.z) || .001;
  const targetRadius = Math.hypot(target.x, target.z);
  const azimuth = Math.atan2(position.z, position.x);
  const targetAzimuth = Math.atan2(target.z, target.x);
  let turn = targetAzimuth - azimuth;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;

  /* Convert the desired arc and radial gap into the same -1..1 axes a stick
     would produce, so the AI is speed-limited exactly like a player. */
  const arcDistance = turn * radius;
  const orbit = clamp(arcDistance / .9, -1, 1) * player.sign;
  const radial = clamp((targetRadius - radius) / .7, -1, 1);
  return { orbit, radial, aimTurn: 0, hit: false, power: false, placement: false, block: false };
}

/* ------------------------------------------------------------------- swings */

/** Shoulder position, which is the pivot every swing rotates about. */
function shoulderOf(player, out) {
  return out.set(player.position.x, TB_BODY.shoulderY + player.lift, player.position.z);
}

/**
 * Where the hand is at time `t` into a swing. Pure function of the swing, so
 * hand velocity can be differentiated analytically instead of depending on
 * whatever the last frame happened to be.
 */
function handAt(swing, t, out) {
  const clamped = Math.max(0, t);
  let angle;
  let speed;
  if (clamped <= swing.contactAt) {
    const arc = swing.omega * swing.contactAt / 2;
    angle = swing.baseAngle - swing.side * (arc - swing.omega * clamped * clamped / (2 * swing.contactAt));
    speed = swing.omega * clamped / swing.contactAt;
  } else {
    const after = Math.min(1, (clamped - swing.contactAt) / Math.max(.01, swing.duration - swing.contactAt));
    angle = swing.baseAngle + swing.side * swing.omega * (swing.duration - swing.contactAt) * (after - after * after / 2);
    speed = swing.omega * (1 - after);
  }
  /* The arm finishes extending exactly as it arrives, easing out so the
     extension contributes no radial or vertical velocity at contact -- all the
     pace comes from the sweep, which is what the aim is oriented around. */
  const remaining = clamped <= swing.contactAt ? 1 - clamped / swing.contactAt : 0;
  const reachRamp = 1 - .42 * remaining * remaining;
  const distance = swing.handDistance * reachRamp;
  out.set(
    swing.pivot.x + Math.cos(angle) * distance,
    swing.pivot.y + (swing.handY - swing.pivot.y) * reachRamp,
    swing.pivot.z + Math.sin(angle) * distance
  );
  return speed;
}

const swingScratch = {
  pivot: new THREE.Vector3(),
  hand: new THREE.Vector3(),
  handPrev: new THREE.Vector3(),
  handVelocity: new THREE.Vector3(),
  aim: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  point: new THREE.Vector3(),
  target: new THREE.Vector3()
};

/** How long before contact a swing of this type and charge has to be started. */
function windupFor(type, charge) {
  const shot = SHOT_TYPES[type] || SHOT_TYPES.standard;
  return shot.contactAt * (1.25 - charge * .25);
}

/**
 * Start a swing. The intended contact point is where the ball is actually
 * forecast to be when the hand arrives, so a swing thrown at the wrong moment
 * sweeps through empty air -- which is the whole timing game.
 */
function beginSwing(match, player, type, charge) {
  const shot = SHOT_TYPES[type] || SHOT_TYPES.standard;
  const sim = match.sim;
  const pivot = shoulderOf(player, swingScratch.pivot);
  let contactAt = shot.contactAt * (1.25 - charge * .25);

  const forecast = (lead) => {
    const point = swingScratch.target;
    let captured = false;
    tbPredict(sim, lead, (ghost, time) => {
      if (time >= lead - 1e-6) {
        point.copy(ghost.position);
        captured = true;
        return true;
      }
      return false;
    }, Math.max(1 / 120, lead / 6));
    if (!captured) point.copy(sim.position);
    return point;
  };

  let target = forecast(contactAt).clone();
  /* A ball above standing reach turns this into a leaping swing: slower to land,
     so it has to be committed to earlier, and the hop peaks on contact. */
  const leap = target.y > player.standingCeiling && type !== "block";
  if (leap) {
    contactAt *= 1.9;
    target = forecast(contactAt).clone();
  }

  const arm = swingScratch.hand.subVectors(target, pivot);
  const armLength = arm.length();
  if (armLength > player.armSpan) arm.multiplyScalar(player.armSpan / armLength);
  const handDistance = Math.max(.45, Math.hypot(arm.x, arm.z));
  const handY = pivot.y + arm.y;
  const baseAngle = Math.atan2(target.z - pivot.z, target.x - pivot.x);

  /* Sweep the hand the way the aim points, so the contact normal comes out
     roughly along the aim without having to fake it afterwards. */
  const aimX = Math.cos(player.aim);
  const aimZ = Math.sin(player.aim);
  const cross = -Math.sin(baseAngle) * aimX + Math.cos(baseAngle) * aimZ;
  const side = cross >= 0 ? 1 : -1;

  const handSpeed = shot.handSpeed * (.42 + .72 * charge) * (match.rules.hitPower || 1);
  const omega = handSpeed / handDistance;

  player.swing = {
    type, charge, shot, contactAt,
    duration: shot.duration * (leap ? 1.5 : 1),
    pivot: pivot.clone(),
    baseAngle, side, handDistance, handY, omega,
    hand: side > 0 ? "right" : "left",
    elapsed: 0, contacted: false, leap,
    jumpDuration: leap ? contactAt * 2 : 0,
    sweet: charge >= SWEET_SPOT[0] && charge <= SWEET_SPOT[1]
  };
  player.charging = false;
  player.charge = 0;
  if (leap) playSfx("jump");
}

/**
 * Advance a swing: move the hand, look for contact, and resolve it as a real
 * collision. Returns true while the swing is still running.
 */
function updateSwing(match, player, delta) {
  const swing = player.swing;
  if (!swing) return false;
  const sim = match.sim;
  swing.pivot.set(player.position.x, TB_BODY.shoulderY + player.lift, player.position.z);
  swing.elapsed += delta;

  /* Leaping swings lift the whole body so the arm solve reaches higher. */
  if (swing.leap && swing.jumpDuration > 0) {
    const phase = clamp(swing.elapsed / swing.jumpDuration, 0, 1);
    player.lift = Math.sin(Math.PI * phase) * TB_BODY.jumpReach;
  }

  /* Hand velocity comes from differentiating the arc itself rather than from the
     last frame, so power does not wobble with the frame rate. */
  handAt(swing, swing.elapsed, swingScratch.hand);
  handAt(swing, swing.elapsed - 1 / 140, swingScratch.handPrev);
  swingScratch.handVelocity.subVectors(swingScratch.hand, swingScratch.handPrev).multiplyScalar(140);

  if (!swing.contacted) {
    const gap = swingScratch.hand.distanceTo(sim.position);
    if (gap < TB_BODY.handRadius + sim.config.ballRadius + .04) {
      resolveStrike(match, player, swing, swingScratch.hand, swingScratch.handVelocity);
      swing.contacted = true;
    }
  }

  /* Pose the arm onto the analytic hand position, palm turned into the swing so
     the ball is struck with the flat of the hand. The other arm counterbalances. */
  tbSolveArm(player.model, swing.hand, swingScratch.hand, swingScratch.handVelocity);

  /*
   * The off arm swings out for balance. Its target is built on the body's own
   * left/right axis rather than near the player's centre -- the old version aimed
   * it 0.9 ft from the middle of the chest, which is inside the torso, so the limb
   * had to cut through the body to get there.
   */
  const other = swing.hand === "right" ? "left" : "right";
  const facing = player.model.rotation.y;
  const side = other === "right" ? 1 : -1;
  const counter = swingScratch.point.set(
    player.position.x + Math.cos(facing) * side * 1.5 - Math.sin(facing) * .3,
    TB_BODY.shoulderY - .72 + player.lift,
    player.position.z - Math.sin(facing) * side * 1.5 - Math.cos(facing) * .3
  );
  tbSolveArm(player.model, other, counter);

  if (swing.elapsed >= swing.duration) {
    if (!swing.contacted && swing.type !== "block") playSfx("whiff");
    player.swing = null;
    player.lift = 0;
    return false;
  }
  return true;
}

/** Turn a hand-on-ball contact into an impulse, a foul check and a statistic. */
/**
 * Which power stat a swing leans on: Serve while the ball is still in the serve,
 * Spike once the rally is live. It scales restitution because that is the single
 * number the impulse is built from -- the shot table's .5 to .7 leaves room for a
 * 10-rated hitter without pushing the collision past elastic.
 */
function tbSwingPower(match, player) {
  if (!player.ratings) return 1;
  const serving = match.phase === "serveSetup" || match.phase === "serveToss" || match.phase === "serveLock";
  return tbStatScale(serving ? player.ratings.serve : player.ratings.spike, .16);
}

function resolveStrike(match, player, swing, handPosition, handVelocity) {
  const sim = match.sim;
  const shot = swing.shot;

  /* Serve lock: the receiver may not touch the ball until the second swing. */
  if (isReceiverLocked(match, player)) {
    setMessage("LET IT PASS", `${player.name.toUpperCase()} — ONE FULL LAP BEFORE YOU MAY PLAY IT`, true);
    playSfx("whiff");
    return;
  }

  /* Out of zone: legality is decided by where the player is standing, not by
     where the ball is. */
  const zone = tbZoneOf(sim.config, player.position.x);
  const legalZone = match.rules.neutralRule ? zone === player.sign : (player.sign > 0 ? player.position.x > 0 : player.position.x < 0);
  if (!legalZone && match.rules.fouls.outOfZone) {
    callFoul(match, player, "FOUL_OUT_OF_ZONE");
    return;
  }

  /* Off-centre contact: how far the hand is from the ball's centre line decides
     spin and nudges the outgoing normal, so contact point genuinely matters. */
  const offset = swingScratch.point.subVectors(sim.position, handPosition);
  const offsetAmount = clamp(offset.length() / (sim.config.ballRadius + TB_BODY.handRadius), 0, 1);
  swingScratch.spin.set(handVelocity.z, 0, -handVelocity.x).multiplyScalar(offsetAmount * .12);

  /* Sweet spot on the charge meter buys aim; missing it scatters the shot. Ball
     Control both sharpens the steer and tightens the scatter, so a high-control
     character misses the sweet spot more forgivingly. */
  const control = tbStatScale(player.ratings ? player.ratings.control : 5, .3);
  let steer = shot.steer * control;
  let aimAngle = player.aim;
  if (!swing.sweet) {
    steer *= .55;
    aimAngle += (Math.random() - .5) * .3 / control;
  }
  swingScratch.aim.set(Math.cos(aimAngle), 0, Math.sin(aimAngle));

  const before = sim.velocity.length();
  const result = tbStrike(sim, {
    point: handPosition,
    velocity: handVelocity,
    aim: swingScratch.aim,
    restitution: shot.restitution * tbSwingPower(match, player),
    carry: shot.carry,
    steer,
    lift: shot.lift * (.5 + swing.charge * .7),
    spin: swingScratch.spin,
    radius: TB_BODY.handRadius
  });

  player.lastStrike = match.elapsed;
  const strength = clamp(result.impulse / 44, .08, 1);
  playHit(strength, swing.type === "power" ? "fist" : "hand");
  if (strength > .5) surgeDust(match.environment, strength * .8);
  recordHit(match, player, result.speed, before);
  match.lastHit = {
    player: player.index,
    type: shot.label,
    impulse: result.impulse,
    speed: result.speed,
    charge: swing.charge,
    sweet: swing.sweet
  };
  if (match.phase === "serveToss" && match.server === player.index) completeServe(match);
}

/** Block: forearms up, no swing behind them, so pace dies rather than doubles. */
function updateBlock(match, player, delta) {
  const sim = match.sim;
  const pivot = shoulderOf(player, swingScratch.pivot);
  const toBall = swingScratch.point.subVectors(sim.position, pivot);
  const distance = toBall.length();
  const armLength = Math.min(player.armSpan, Math.max(.8, distance));
  toBall.multiplyScalar(armLength / Math.max(.001, distance));
  const centre = swingScratch.hand.copy(pivot).add(toBall);

  ["left", "right"].forEach((side, index) => {
    const offset = (index === 0 ? -1 : 1) * .34;
    const hand = swingScratch.handPrev.set(
      centre.x - Math.sin(player.aim) * offset,
      centre.y,
      centre.z + Math.cos(player.aim) * offset
    );
    /* Blocking: palms out towards the ball, which is where it will arrive. */
    tbSolveArm(player.model, side, hand, swingScratch.aim.subVectors(sim.position, hand));
    if (hand.distanceTo(sim.position) < TB_BODY.handRadius + sim.config.ballRadius + .03) {
      const zone = tbZoneOf(sim.config, player.position.x);
      const legal = match.rules.neutralRule ? zone === player.sign : (player.sign > 0 ? player.position.x > 0 : player.position.x < 0);
      if (!legal && match.rules.fouls.outOfZone) {
        callFoul(match, player, "FOUL_OUT_OF_ZONE");
        return;
      }
      if (isReceiverLocked(match, player)) return;
      const result = tbDeflect(sim, hand, TB_BODY.handRadius, SHOT_TYPES.block.restitution);
      if (result) {
        playSfx("block");
        player.lastStrike = match.elapsed;
        recordHit(match, player, result.speed, result.speed);
      }
    }
  });
  void delta;
}

function recordHit(match, player, speed, before) {
  player.stats.hits += 1;
  player.stats.speedSum += speed;
  player.stats.fastest = Math.max(player.stats.fastest, speed);
  [match.stats, match.matchStats].forEach((stats) => {
    stats.totalHits += 1;
    stats.speedSum += speed;
    stats.fastest = Math.max(stats.fastest, speed);
  });
  match.rally += 1;
  tbDrillHit(match, player);
  match.stats.longestRally = Math.max(match.stats.longestRally, match.rally);
  match.matchStats.longestRally = Math.max(match.matchStats.longestRally, match.rally);
  void before;
}

/* -------------------------------------------------------------------- fouls */

/**
 * The per-frame foul sweep. Everything here is geometry against the same
 * colliders the strike code uses, so a foul is a real physical event rather than
 * a scripted outcome.
 */
function checkFouls(match, player, delta) {
  const sim = match.sim;
  if (match.phase !== "play" && match.phase !== "serveLock") return;
  /* A passive practice partner is not playing, so nothing it does is a foul --
     but the ball still has to bounce off it rather than travel through it. */
  const rules = player.passive
    ? { poleTouch: false, ropeContact: false, catch: false, outOfZone: false, bodyContact: false }
    : match.rules.fouls;

  /* Pole touch: body or either hand inside the post. */
  if (rules.poleTouch) {
    const bodyDistance = Math.hypot(player.position.x, player.position.z);
    if (bodyDistance < sim.config.poleRadius + .62) {
      callFoul(match, player, "FOUL_POLE_TOUCH");
      return;
    }
    for (const side of ["left", "right"]) {
      const hand = tbHandWorld(player.model, side, player.handWorld[side]);
      if (hand.y < sim.config.poleHeight
        && Math.hypot(hand.x, hand.z) < sim.config.poleRadius + TB_BODY.handRadius) {
        callFoul(match, player, "FOUL_POLE_TOUCH");
        return;
      }
    }
  }

  /* Rope contact: a hand on the free rope, far enough from the ball that it
     cannot be mistaken for a legal strike that happened to pass close. */
  if (rules.ropeContact && match.elapsed - player.lastStrike > .18) {
    for (const side of ["left", "right"]) {
      const hand = tbHandWorld(player.model, side, player.handWorld[side]);
      if (hand.distanceTo(sim.position) < sim.config.ballRadius + TB_BODY.handRadius + .22) continue;
      const distance = distanceToSegment(hand, sim.tangent, sim.position);
      if (distance < TB_BODY.handRadius + sim.config.ropeRadius + .02) {
        callFoul(match, player, "FOUL_ROPE_CONTACT");
        return;
      }
    }
  }

  /* Catch or carry: the ball staying with a hand instead of leaving it. */
  let touching = false;
  for (const side of ["left", "right"]) {
    const hand = tbHandWorld(player.model, side, player.handWorld[side]);
    if (hand.distanceTo(sim.position) < sim.config.ballRadius + TB_BODY.handRadius + .1) touching = true;
  }
  if (touching && sim.velocity.length() < 9) player.contactTimer += delta;
  else player.contactTimer = Math.max(0, player.contactTimer - delta * 2.2);
  if (rules.catch && player.contactTimer > .34) {
    callFoul(match, player, "FOUL_CATCH");
    return;
  }

  /* Illegal body contact: hands and forearms only. The ball is always bounced
     off, foul or not, so it can never sit inside somebody's chest. */
  if (match.elapsed - player.lastStrike > .2) {
    tbBodyColliders(player.model, player.bodyColliders);
    for (const collider of player.bodyColliders) {
      if (collider.position.distanceTo(sim.position) < collider.radius + sim.config.ballRadius) {
        tbDeflect(sim, collider.position, collider.radius, .42);
        playSfx("block");
        player.lastStrike = match.elapsed;
        if (rules.bodyContact) {
          callFoul(match, player, "FOUL_ILLEGAL_BODY_CONTACT");
          return;
        }
        if (!player.passive) setMessage("BODY CONTACT", `${player.name.toUpperCase()} — HANDS AND FOREARMS ONLY`, true);
        break;
      }
    }
  }
}

function distanceToSegment(point, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lengthSq = abx * abx + aby * aby + abz * abz;
  if (lengthSq < 1e-9) return point.distanceTo(a);
  let t = ((point.x - a.x) * abx + (point.y - a.y) * aby + (point.z - a.z) * abz) / lengthSq;
  t = clamp(t, 0, 1);
  const dx = point.x - (a.x + abx * t);
  const dy = point.y - (a.y + aby * t);
  const dz = point.z - (a.z + abz * t);
  return Math.hypot(dx, dy, dz);
}

/**
 * A foul. Strict rules forfeit the game on the spot; casual rules reset the rope
 * to neutral and hand the serve to the other player.
 */
function callFoul(match, player, code) {
  if (match.phase === "foul" || match.over) return;
  const opponent = 1 - player.index;
  match.stats.fouls.push({ code, player: player.index });
  match.matchStats.fouls.push({ code, player: player.index });
  match.phase = "foul";
  match.phaseTimer = 0;
  match.sim.live = false;
  playSfx("foul");

  const strict = match.rules.strict && match.scoring;
  const banner = $("#foulBanner");
  $("#foulName").textContent = code;
  $("#foulPlayer").textContent = `${player.name.toUpperCase()} — ${FOUL_LABELS[code]}`;
  $("#foulVerdict").textContent = strict ? "GAME FORFEITED" : "ROPE RESET · SERVE TO OPPONENT";
  banner.hidden = false;
  setMessage("FOUL", FOUL_LABELS[code], true);

  match.foulResolution = {
    strict,
    winner: opponent,
    delay: strict ? 2.6 : 2.1
  };
}

function resolveFoul(match) {
  const resolution = match.foulResolution;
  $("#foulBanner").hidden = true;
  match.foulResolution = null;
  if (!resolution) return;
  if (resolution.strict) {
    finishGame(match, resolution.winner, "FORFEIT");
    return;
  }
  match.rally = 0;
  /* Casual rules hand the serve to the other player; a practice drill keeps
     whichever side that drill always serves from. */
  beginServe(match.forceServer ?? resolution.winner);
}

/* -------------------------------------------------------------------- serve */

/**
 * Who puts the ball back in play. A let in a real match is re-served by whoever
 * served it, and the practice drills override that: free hitting always hands it
 * back to you, the feeder drill always serves from the partner.
 */
function serverFor(match) {
  if (match.forceServer !== null && match.forceServer !== undefined) return match.forceServer;
  return match.server;
}

function beginServe(serverIndex) {
  const match = state.match;
  if (!match) return;
  match.server = serverIndex;
  match.phase = "serveSetup";
  match.phaseTimer = 0;
  match.serveStruck = false;
  if (match.drill) match.drill.manualServe = false;
  match.receiverLocked = true;
  match.rally = 0;
  match.deadTimer = 0;
  /* A game can end mid-celebration and the next one starts immediately. Clearing
     here matters for the poses that leave the body rotated -- a backflip cut off
     halfway would otherwise serve upside down. */
  match.players.forEach((player) => tbClearCelebration(player.model));
  const sim = match.sim;
  /* Full hardware reset: rope unwound, ball dead, wrap angle back to zero. */
  tbHangAtRest(sim);
  sim.travel = 0;
  match.players.forEach((player) => {
    player.swing = null;
    player.charging = false;
    player.charge = 0;
    player.contactTimer = 0;
    player.lift = 0;
    player.blocking = false;
    /* Both players start the point in their own half, on the service arc. */
    const radius = player.index === serverIndex ? 3.6 : 5.4;
    player.position.set(player.sign * radius, 0, player.sign * (player.index === serverIndex ? -.6 : 1.4));
    /* Aim starts on the tangent in the player's own winding direction. */
    const orbit = Math.hypot(player.position.x, player.position.z) || 1;
    player.aim = Math.atan2(player.position.x / orbit * player.sign, -player.position.z / orbit * player.sign);
  });
  const server = match.players[serverIndex];
  holdServeBall(match, server);
  setMessage("SERVE", `${server.name.toUpperCase()} TO SERVE`, true);
  playSfx("serveCue");
  updateHud();
}

/** Park the ball in the server's raised hand for the serve animation. */
function holdServeBall(match, server) {
  const sim = match.sim;
  const orbit = Math.hypot(server.position.x, server.position.z) || 1;
  const inward = swingScratch.point.set(-server.position.x / orbit, 0, -server.position.z / orbit);
  const hold = swingScratch.hand.set(
    server.position.x + inward.x * 1.1,
    3.5,
    server.position.z + inward.z * 1.1
  );
  tbHold(sim, hold);
  tbSolveArm(server.model, "right", hold);
}

function completeServe(match) {
  match.serveStruck = true;
  match.serveTravel = match.sim.travel;
  match.phase = "serveLock";
  match.phaseTimer = 0;
  match.receiverLocked = true;
  setMessage("LET IT PASS", "ONE FULL LAP BEFORE THE RECEIVER MAY PLAY IT", true);
}

function isReceiverLocked(match, player) {
  if (!match.receiverLocked) return false;
  if (match.phase !== "serveLock") return false;
  return player.index !== match.server;
}

/** Complete laps around the pole since the serve, off the real azimuth travelled. */
function servePasses(match) {
  return (match.sim.travel - match.serveTravel) / (Math.PI * 2);
}

/* ------------------------------------------------------------- game and set */

function finishGame(match, winnerIndex, reason) {
  if (match.over) return;
  match.phase = "gameOver";
  match.sim.live = false;
  match.stats.duration = (performance.now() - match.stats.startedAt) / 1000;
  match.lastWinner = winnerIndex;
  if (match.scoring) match.games[winnerIndex] += 1;
  if (match.drill?.id === "spar" && match.players[winnerIndex].isHuman && reason !== "FORFEIT") tbAdvanceDrill(match);
  const winner = match.players[winnerIndex];
  setMessage(`${winner.name.toUpperCase()} WINS`, reason === "FORFEIT" ? "GAME FORFEITED" : "ROPE FULLY WOUND", true);
  playSfx("gameWin");
  /* The winner's own celebration. It runs off the render loop rather than the
     match update, because the update stops the moment `over` is set. */
  tbStartCelebration(winner.model, winner.character.celebration);
  surgeDust(match.environment, 1.2);
  updateHud();

  const setOver = match.scoring && match.games[winnerIndex] >= match.target;
  match.over = true;
  showSummary(match, winnerIndex, reason, setOver);
}

function showSummary(match, winnerIndex, reason, setOver) {
  const winner = match.players[winnerIndex];
  const stats = setOver ? match.matchStats : match.stats;
  stats.duration = (performance.now() - stats.startedAt) / 1000;
  const average = stats.totalHits ? stats.speedSum / stats.totalHits : 0;
  const foulLines = stats.fouls.length
    ? stats.fouls.map((foul) => `${match.players[foul.player].name}: ${foul.code}`).join("\n")
    : "None";

  $("#summaryKicker").textContent = setOver
    ? `SET · ${match.games[0]} – ${match.games[1]}`
    : `GAME ${match.gameNumber} · ${match.games[0]} – ${match.games[1]}`;
  $("#summaryTitle").textContent = setOver
    ? `${winner.name.toUpperCase()} WINS THE SET`
    : `${winner.name.toUpperCase()} WINS`;

  const rows = [
    ["Clockwise wraps", `${stats.clockwiseWraps.toFixed(2)} turns`],
    ["Counter-clockwise wraps", `${stats.counterWraps.toFixed(2)} turns`],
    ["Longest rally", `${stats.longestRally} hits`],
    ["Total hits", String(stats.totalHits)],
    ["Average hit speed", `${average.toFixed(1)} ft/s`],
    ["Fastest hit", `${stats.fastest.toFixed(1)} ft/s`],
    [setOver ? "Set duration" : "Game duration", formatDuration(stats.duration)],
    ["Fouls", foulLines]
  ];
  const summaryRows = $("#summaryStats");
  summaryRows.replaceChildren();
  for (const [label, value] of rows) {
    const row = document.createElement("div"); row.className = "summary-row";
    const labelText = document.createElement("small"); labelText.textContent = label;
    const valueText = document.createElement("b"); valueText.textContent = value;
    row.append(labelText, valueText); summaryRows.append(row);
  }
  if (setOver) { tbStopRecording(); tbRecordSet(match, winnerIndex); }
  $("#summaryCreditsBtn").hidden = !setOver || !tbCareer.paper;

  const tournament = match.setup.mode === "tournament" ? state.tournament : null;
  if (setOver && tournament) advanceTournament(match, winnerIndex);
  $("#summaryBracket").hidden = !(setOver && tournament);
  if (setOver && tournament) $("#summaryBracket").innerHTML = renderBracket(true);

  $("#summaryNextBtn").textContent = setOver
    ? (tournament ? (tournament.done || tournament.eliminated ? "BACK TO BRACKET ▶" : "NEXT ROUND ▶") : "REMATCH ▶")
    : "NEXT GAME ▶";
  if (match.drill?.done) $("#summaryNextBtn").textContent = "Back to drills";
  if (setOver && match.setup.mode === "campaign") $("#summaryNextBtn").textContent = "Back to world map";
  $("#summaryNextBtn").dataset.setOver = setOver ? "1" : "";
  $("#summaryOverlay").hidden = false;
  if (setOver) {
    playSfx("setWin");
    playMusic("victory");
  }
  void reason;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Next game in the same set: reset the rope, keep the score, winner serves. */
function nextGame(match, serverIndex) {
  match.gameNumber += 1;
  match.over = false;
  match.stats = newGameStats();
  match.lastHit = null;
  $("#summaryOverlay").hidden = true;
  tbHangAtRest(match.sim);
  beginServe(serverIndex);
}

/* ------------------------------------------------------------- the main step */

function updateMatch(match, delta) {
  match.elapsed += delta;
  match.phaseTimer += delta;
  const sim = match.sim;

  /* Phase machine. Physics runs in every phase except the pre-serve hold, so a
     held ball still hangs on a real rope. */
  if (match.phase === "serveSetup") {
    const server = match.players[match.server];
    holdServeBall(match, server);
    if (match.phaseTimer > 1.15) {
      /* Toss: straight up out of the hand, rope slack, waiting to be struck.
         High enough that the strike window is about a second long -- from the
         apex down to knee height -- which is long enough to time by hand. */
      tbToss(sim, 13.5);
      match.phase = "serveToss";
      match.phaseTimer = 0;
      setMessage("TOSS", match.players[match.server].isHuman ? "HIT IT" : "", true);
      if (!server.isHuman && server.ai) {
        match.serveDelay = aiServePlan(server.ai, buildAiContext(match, server)).delay;
      }
    }
  } else if (match.phase === "serveToss") {
    const server = match.players[match.server];
    if (!server.isHuman && !server.swing && match.phaseTimer > (match.serveDelay ?? .5)) {
      const plan = aiServePlan(server.ai, buildAiContext(match, server));
      server.aim = plan.aim;
      beginSwing(match, server, plan.shot, plan.charge);
    }
    /* Nobody swung: a weak automatic serve, timed to still be inside the window
       while the ball is falling, so the point cannot stall. */
    if (match.phaseTimer > .82 && !match.serveStruck && !server.swing) {
      beginSwing(match, server, "standard", .42);
    }
    /* That missed too -- the ball is on the floor. Set the serve up again. */
    if (match.phaseTimer > 2.4 && !match.serveStruck) beginServe(match.server);
  } else if (match.phase === "serveLock") {
    if (servePasses(match) >= 1 || match.phaseTimer > 6) {
      match.receiverLocked = false;
      match.phase = "play";
      match.phaseTimer = 0;
      setMessage("PLAY!", "", true);
      playSfx("play");
    }
  } else if (match.phase === "foul") {
    if (match.foulResolution && match.phaseTimer > match.foulResolution.delay) resolveFoul(match);
  }

  /* Players. Humans read their controls, the AI produces the same intent. */
  match.aiTarget = null;
  match.players.forEach((player) => {
    const canAct = match.phase === "play" || match.phase === "serveLock" || match.phase === "serveToss";
    let intent;
    if (player.isHuman) {
      intent = readHumanIntent(player);
      handleHumanActions(match, player, intent, delta);
    } else if (player.passive) {
      /* Stands off to the side. It only ever swings at its own serve toss, which
         the serve phase drives directly. */
      player.strategy = "FEEDER";
      intent = { orbit: 0, radial: 0, aimTurn: 0, hit: false, power: false, placement: false, block: false };
    } else {
      const context = buildAiContext(match, player);
      const aiIntent = updateAi(player.ai, context, delta, match.elapsed);
      player.strategy = aiIntent.strategy;
      if (player.index !== match.server || match.phase !== "serveToss") player.aim = aiIntent.aim;
      intent = aiIntentToMovement(player, aiIntent);
      if (canAct && aiIntent.strike && !player.swing) {
        if (aiIntent.strike === "block") {
          player.blocking = true;
          player.blockUntil = match.elapsed + (player.blockWindow ?? .35);
        } else {
          beginSwing(match, player, aiIntent.strike, aiIntent.charge);
        }
      }
      if (player.blockUntil && match.elapsed > player.blockUntil) player.blocking = false;
      match.aiTarget = aiIntent.targetPoint;
    }
    movePlayer(match, player, intent, delta);
  });

  /* Physics, then the ball's own consequences. */
  const events = tbEvents();
  tbAdvance(sim, delta, events);
  if (events.poleHit > 0) {
    playSfx("pole", clamp(events.poleHit / 24, .2, 1));
    surgeDust(match.environment, .3);
  }
  if (events.groundHit > 0) playSfx("ground", clamp(events.groundHit / 20, .15, 1));
  if (sim.tension > 22 && Math.random() < delta * 2.4) playRopeTension(sim.tension);

  /* Swings, blocks and fouls, all after the ball has moved this frame. */
  match.players.forEach((player) => {
    if (player.swing) updateSwing(match, player, delta);
    else if (player.blocking) updateBlock(match, player, delta);
    else if (!tbUpdateCelebration(player.model, delta)) {
      tbResetPose(player.model, clamp(delta * 9, 0, 1));
      player.lift = Math.max(0, player.lift - delta * 7);
    }
    checkFouls(match, player, delta);
  });

  /* Wrap bookkeeping for the summary, straight off the live wrap angle. */
  const turns = tbTurns(sim.wrap);
  match.stats.clockwiseWraps = Math.max(match.stats.clockwiseWraps, turns);
  match.stats.counterWraps = Math.max(match.stats.counterWraps, -turns);
  match.matchStats.clockwiseWraps = Math.max(match.matchStats.clockwiseWraps, turns);
  match.matchStats.counterWraps = Math.max(match.matchStats.counterWraps, -turns);

  /* The win condition. One comparison against the geometry, nothing else. */
  if (!match.over && (match.phase === "play" || match.phase === "serveLock")) {
    const winner = sim.wrap >= sim.maxWrap ? 0 : sim.wrap <= -sim.maxWrap ? 1 : -1;
    if (winner < 0) announceGamePoint(match);
    else if (match.scoring) finishGame(match, winner, "WRAP");
    else {
      /* Practice: say who would have won it and set the rope up again. */
      setMessage("WOUND OUT", `${match.players[winner].name.toUpperCase()} WOULD TAKE THAT GAME`, true);
      playSfx("gameWin");
      beginServe(serverFor(match));
    }
  }

  /* Dead ball: nothing is happening, so re-serve rather than wait it out. */
  if (match.phase === "play") {
    const speed = sim.velocity.length();
    if (speed < 2.2 && sim.position.y < 3.4) match.deadTimer += delta;
    else match.deadTimer = 0;
    if (match.deadTimer > 1.5) {
      match.deadTimer = 0;
      setMessage("DEAD BALL", "RE-SERVE", true);
      beginServe(serverFor(match));
    }
  }

  updateSoundtrack(match);
  updateModels(match, delta);
  updateBallVisuals(sim, match.ball, match.trail, match.rope, match.shadow, delta);
  updateEnvironment(match.environment, delta);
  updateCamera(match, delta);
  updateFenceVisibility(match.camera, match.environment, match.sim.config.courtRadius);
  updateDebugGizmos(match.gizmos, sim, match.aiTarget);
  updateHud();
  if (match.debug) updateDebugPanel(match);
}

/**
 * Pick the soundtrack area from what is actually happening. Called every frame;
 * `playMusic` ignores a repeat of the area it is already on.
 *
 *   championship  the game that decides a set, or a tournament semi/final
 *   late          the rope is inside the last turn and a half
 *   serve         the opening serve of a game, before anyone has hit it
 *   match         everything else
 */
function updateSoundtrack(match) {
  if (match.over) return;
  const decider = match.scoring && Math.max(match.games[0], match.games[1]) >= match.target - 1;
  const finals = match.setup.mode === "tournament" && state.tournament && state.tournament.round >= 1;
  const late = Math.abs(match.sim.wrap) > match.sim.maxWrap - Math.PI * 3;

  let area = "match";
  if (match.stats.totalHits === 0 && (match.phase === "serveSetup" || match.phase === "serveToss")) area = "serve";
  if (late) area = "late";
  if (decider || finals) area = "championship";
  playMusic(area);
}

/** Charge, release and the shot-type buttons for a human player. */
function handleHumanActions(match, player, intent, delta) {
  const canAct = match.phase === "play" || match.phase === "serveLock"
    || (match.phase === "serveToss" && player.index === match.server);

  if (match.drill?.id === "free" && match.phase === "serveToss" && player.index === match.server && !player.swing && (intent.power || intent.placement || (!intent.hit && player.charging))) {
    match.drill.manualServe = true;
  }
  player.blocking = Boolean(intent.block) && canAct && !player.swing;

  if (!canAct) {
    player.charging = false;
    player.charge = 0;
    return;
  }

  /* Power and placement fire immediately at a charge from how long they are
     held, which keeps three shot types on three keys. */
  if (!player.swing) {
    if (intent.power && !player.powerHeld) beginSwing(match, player, "power", .82);
    if (intent.placement && !player.placementHeld) beginSwing(match, player, "placement", .7);
  }
  player.powerHeld = intent.power;
  player.placementHeld = intent.placement;

  if (intent.hit && !player.swing) {
    if (!player.charging) {
      player.charging = true;
      player.chargeStart = match.elapsed;
    }
    player.charge = clamp((match.elapsed - player.chargeStart) / CHARGE_TIME, 0, 1);
  } else if (player.charging) {
    const held = match.elapsed - player.chargeStart;
    const charge = held < .08 ? .4 : player.charge;
    player.charging = false;
    beginSwing(match, player, "standard", charge);
  }
  void delta;
}

function buildAiContext(match, player) {
  return {
    sim: match.sim,
    config: match.sim.config,
    self: player,
    opponent: match.players[1 - player.index],
    canPlay: (match.phase === "play" || match.phase === "serveLock") && !isReceiverLocked(match, player),
    windupFor
  };
}

function announceGamePoint(match) {
  const sim = match.sim;
  const remaining = sim.maxWrap - Math.abs(sim.wrap);
  if (remaining < Math.PI * 2 && match.phase === "play") {
    const leader = sim.wrap > 0 ? 0 : 1;
    if (match.gamePointFor !== leader) {
      match.gamePointFor = leader;
      setMessage("GAME POINT", `${match.players[leader].name.toUpperCase()} — ONE TURN LEFT`, true);
      playSfx("gamePoint");
    }
  } else if (match.gamePointFor !== undefined && remaining > Math.PI * 2.6) {
    match.gamePointFor = undefined;
  }
}

/* ---------------------------------------------------------------- presentation */

function updateModels(match, delta) {
  match.players.forEach((player, index) => {
    const model = player.model;
    model.position.set(player.position.x, player.lift, player.position.z);
    /* Always face the ball while it is live, otherwise square up to the pole. */
    const target = match.sim.live ? match.sim.position : { x: 0, z: 0 };
    const facing = Math.atan2(target.x - player.position.x, target.z - player.position.z);
    let turn = facing - model.rotation.y;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    model.rotation.y += turn * clamp(delta * 9, 0, 1);

    const ring = match.rings[index];
    ring.visible = player.isHuman && state.options.aimAssist !== false;
    if (ring.visible) {
      ring.position.set(player.position.x, .05, player.position.z);
      ring.userData.arrow.rotation.y = -player.aim + Math.PI / 2;
    }
  });

  /* Landing marker: where a charging player's shot would send the ball. */
  const human = match.players.find((player) => player.isHuman && (player.charging || player.swing));
  if (human && state.options.aimAssist !== false && match.sim.live) {
    match.marker.visible = true;
    const orbit = tbOrbitRadius(match.sim) || 4;
    match.marker.position.set(
      Math.cos(human.aim) * orbit * .85 + match.sim.position.x * .1,
      .06,
      Math.sin(human.aim) * orbit * .85 + match.sim.position.z * .1
    );
  } else {
    match.marker.visible = false;
  }
}

function updateBallVisuals(sim, ball, trail, rope, shadow, delta) {
  ball.position.copy(sim.position);
  const speed = sim.velocity.length();
  if (trail && trail.visible) updateBallTrail(trail, sim.position, speed);
  const spin = (ball.userData.spin || 0) + speed * delta * .21;
  ball.userData.spin = spin % (Math.PI * 2);
  updateRopeMesh(rope, sim, ball);
  if (shadow) {
    shadow.position.set(sim.position.x, .02, sim.position.z);
    const height = clamp(sim.position.y, .3, 10);
    shadow.scale.setScalar(clamp(1 + height * .12, 1, 2.4));
    shadow.material.opacity = clamp(1.05 - height * .1, .12, .8);
  }
}

/* ------------------------------------------------------------------- camera */

function applyCameraPreset(mode, immediate = false) {
  const match = state.match;
  if (!match) return;
  match.cameraMode = mode;
  const preset = CAMERA_PRESETS[mode];
  match.camera.fov = preset.fov * state.options.framing;
  match.camera.updateProjectionMatrix();
  if (mode === "free") {
    match.freeDistance = match.cameraRadius;
  }
  if (immediate) {
    match.cameraRadius = preset.radius;
    match.cameraHeight = preset.height;
  }
  $("#cameraReadout").textContent = `CAM · ${preset.label}`;
  $("#pauseCameraMode").textContent = preset.label;
}

function cycleCamera() {
  const match = state.match;
  if (!match) return;
  const index = CAMERA_ORDER.indexOf(match.cameraMode);
  applyCameraPreset(CAMERA_ORDER[(index + 1) % CAMERA_ORDER.length]);
  playSfx("ui");
}

function beginCameraDrag(event) {
  const match = state.match;
  if (!match) return;
  match.cameraDrag = { x: event.clientX, y: event.clientY };
  if (match.cameraMode !== "free") applyCameraPreset("free");
}

function moveCameraDrag(event) {
  const match = state.match;
  if (!match || !match.cameraDrag) return;
  const dx = event.clientX - match.cameraDrag.x;
  const dy = event.clientY - match.cameraDrag.y;
  match.cameraDrag = { x: event.clientX, y: event.clientY };
  match.freeYaw -= dx * .006;
  match.freePitch = clamp(match.freePitch + dy * .004, .1, 1.24);
}

function endCameraDrag() {
  if (state.match) state.match.cameraDrag = null;
}

function zoomCamera(amount) {
  const match = state.match;
  if (!match) return;
  if (match.cameraMode !== "free") applyCameraPreset("free");
  match.freeDistance = clamp(match.freeDistance + amount, 9, 58);
}

/**
 * The sports camera. It stays on the +Z side so Player 1's half is always on the
 * right and both zones are always in frame, and sways within a limited arc to
 * follow the ball. If the ball ever lines up directly behind the pole the sway
 * is pushed off that line, so the post can never sit on top of it.
 */
function updateCamera(match, delta) {
  const sim = match.sim;
  const preset = CAMERA_PRESETS[match.cameraMode];
  const ballAzimuth = Math.atan2(sim.position.z, sim.position.x);

  if (match.cameraMode === "follow") {
    const orbit = tbOrbitRadius(sim);
    const azimuth = ballAzimuth + .95;
    const radius = orbit + preset.radius;
    match.camera.position.set(
      Math.cos(azimuth) * radius,
      clamp(sim.position.y + preset.height, 3.4, 17),
      Math.sin(azimuth) * radius
    );
    match.camera.lookAt(sim.position.x * .6, sim.position.y * .8 + 1.4, sim.position.z * .6);
    return;
  }

  if (match.cameraMode === "pole") {
    const azimuth = ballAzimuth + Math.PI;
    match.camera.position.set(
      Math.cos(azimuth) * preset.radius,
      sim.config.poleHeight + .5,
      Math.sin(azimuth) * preset.radius
    );
    match.camera.lookAt(sim.position);
    return;
  }

  if (match.cameraMode === "free") {
    match.camera.position.set(
      Math.cos(match.freeYaw) * Math.cos(match.freePitch) * match.freeDistance,
      Math.sin(match.freePitch) * match.freeDistance,
      Math.sin(match.freeYaw) * Math.cos(match.freePitch) * match.freeDistance
    );
    match.camera.lookAt(0, 4.2, 0);
    return;
  }

  const base = Math.PI / 2;
  let offset = ballAzimuth - base;
  while (offset > Math.PI) offset -= Math.PI * 2;
  while (offset < -Math.PI) offset += Math.PI * 2;
  let targetAzimuth = base + clamp(offset * .5, -preset.sway, preset.sway);

  /* Pole de-occlusion: nudge off the line where the ball sits behind the post. */
  let behind = ballAzimuth - (targetAzimuth + Math.PI);
  while (behind > Math.PI) behind -= Math.PI * 2;
  while (behind < -Math.PI) behind += Math.PI * 2;
  if (Math.abs(behind) < .2) targetAzimuth += (behind >= 0 ? -1 : 1) * (.2 - Math.abs(behind)) * 1.7;

  const ease = clamp(delta * 2.4, 0, 1);
  match.cameraAzimuth += (targetAzimuth - match.cameraAzimuth) * ease;
  match.cameraRadius += (preset.radius - match.cameraRadius) * ease;
  /* Rise with the ball so a high, tightly wound rally stays in shot. */
  const targetHeight = preset.height + clamp(sim.position.y - 4, 0, 5.5) * .55;
  match.cameraHeight += (targetHeight - match.cameraHeight) * ease;

  match.camera.position.set(
    Math.cos(match.cameraAzimuth) * match.cameraRadius,
    match.cameraHeight,
    Math.sin(match.cameraAzimuth) * match.cameraRadius
  );
  const lookHeight = preset.look + clamp(sim.position.y - 4, 0, 5.5) * .42;
  match.camera.lookAt(0, lookHeight, 0);
  if (match.cameraMode !== "close") frameCourt(match);
}

/** Keep the boundary, pole, and ball inside the wide cameras. */
function frameCourt(match) {
  const { camera, sim } = match;
  const tangent = Math.tan(camera.fov * Math.PI / 360);
  const frame = match.framingPoint;
  camera.updateMatrixWorld();
  let backUp = 0;
  const include = (x, y, z) => {
    frame.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    backUp = Math.max(backUp,
      frame.z + Math.abs(frame.x) / (tangent * camera.aspect * .88),
      frame.z + Math.abs(frame.y) / (tangent * .72));
  };
  for (let segment = 0; segment < 24; segment += 1) {
    const angle = segment * Math.PI / 12;
    include(sim.config.courtRadius * Math.cos(angle), 0, sim.config.courtRadius * Math.sin(angle));
  }
  include(0, sim.config.poleHeight + .3, 0);
  include(sim.position.x, sim.position.y + sim.config.ballRadius, sim.position.z);
  camera.position.addScaledVector(camera.getWorldDirection(match.framingDirection), -backUp);
}

function updateFenceVisibility(activeCamera, environment, radius) {
  const camera = activeCamera.position;
  for (const { panel, z, halfWidth, height } of environment.fences) {
    const nearEdge = Math.sign(z) * radius;
    const denominator = camera.z - nearEdge;
    const fraction = denominator ? (z - nearEdge) / denominator : 0;
    const blocksView = fraction > 0 && fraction < 1 &&
      Math.abs(camera.x * fraction) < halfWidth && camera.y * fraction < height + .4;
    panel.visible = !blocksView;
  }
}

/* ---------------------------------------------------------------------- HUD */

function updateHud() {
  const match = state.match;
  if (!match) return;
  const sim = match.sim;
  if (match.drill) tbUpdateDrillHud(match);
  $("#hudName1").textContent = match.players[0].name.toUpperCase();
  $("#hudName2").textContent = match.players[1].name.toUpperCase();
  $("#hudGames1").textContent = String(match.games[0]);
  $("#hudGames2").textContent = String(match.games[1]);
  $("#hudTarget").textContent = match.scoring ? `FIRST TO ${match.target}` : "PRACTICE";

  const fraction = clamp(sim.wrap / sim.maxWrap, -1, 1);
  const percent = 50 + fraction * 50;
  $("#wrapMarker").style.left = `${percent}%`;
  $("#wrapFill1").style.left = "50%";
  $("#wrapFill1").style.width = `${Math.max(0, fraction) * 50}%`;
  $("#wrapFill2").style.right = "50%";
  $("#wrapFill2").style.width = `${Math.max(0, -fraction) * 50}%`;
  const wraps = Math.abs(tbTurns(sim.wrap));
  const leader = sim.wrap > 0 ? match.players[0] : match.players[1];
  const progress = wraps < .05 ? "Neutral" : leader.name + " leads";
  $("#wrapReadout").textContent = progress + " · " + wraps.toFixed(1) + " / " + tbTurns(sim.maxWrap).toFixed(1) + " wraps";

  $("#rallyReadout").textContent = `RALLY ${match.rally}`;
  $("#serveReadout").textContent = `SERVE · ${match.players[match.server].name.toUpperCase()}`;

  const human = match.players.find((player) => player.isHuman);
  const strip = $("#chargeStrip");
  if (human) {
    strip.hidden = false;
    const charge = human.charging ? human.charge : 0;
    $("#chargeFill").style.width = `${charge * 100}%`;
    const sweet = charge >= SWEET_SPOT[0] && charge <= SWEET_SPOT[1];
    $("#chargeFill").classList.toggle("sweet", sweet);
    $("#chargeLabel").textContent = human.charging
      ? (sweet ? "RELEASE NOW" : "HOLD TO CHARGE")
      : (match.lastHit ? `${match.lastHit.type} · ${match.lastHit.speed.toFixed(0)} ft/s` : "HOLD TO CHARGE");
  } else {
    strip.hidden = true;
  }
}

/* --------------------------------------------------------------- debug panel */

const DEBUG_ROWS = [
  ["Ball velocity", (match) => {
    const v = match.sim.velocity;
    return `${v.length().toFixed(2)} ft/s (${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`;
  }],
  ["Angular velocity", (match) => `${tbAngularVelocity(match.sim).toFixed(3)} rad/s`],
  ["Wrap angle", (match) => `${match.sim.wrap.toFixed(3)} rad · ${tbTurns(match.sim.wrap).toFixed(3)} turns`],
  ["Max wrap", (match) => `${match.sim.maxWrap.toFixed(2)} rad · ${tbTurns(match.sim.maxWrap).toFixed(2)} turns`],
  ["Effective rope", (match) => `${match.sim.freeLength.toFixed(3)} ft`],
  ["Rope tension", (match) => `${match.sim.tension.toFixed(2)} · slack ${match.sim.slack.toFixed(3)}`],
  ["Orbit radius", (match) => `${tbOrbitRadius(match.sim).toFixed(2)} ft`],
  ["Ball height", (match) => `${match.sim.position.y.toFixed(2)} ft · cone ${(tbConeAngle(match.sim) * 180 / Math.PI).toFixed(1)}°`],
  ["Tangent point", (match) => `${match.sim.tangent.y.toFixed(2)} ft high`],
  ["P1 zone", (match) => zoneReadout(match, 0)],
  ["P2 zone", (match) => zoneReadout(match, 1)],
  ["AI strategy", (match) => {
    const ai = match.players.find((player) => player.ai);
    return ai ? `${ai.ai.difficulty.toUpperCase()} · ${ai.strategy || "—"}` : "no AI";
  }],
  ["AI target", (match) => match.aiTarget
    ? `(${match.aiTarget.x.toFixed(1)}, ${match.aiTarget.z.toFixed(1)}) in ${match.aiTarget.time.toFixed(2)}s`
    : "none"],
  ["Last hit impulse", (match) => match.lastHit
    ? `${match.lastHit.impulse.toFixed(1)} · ${match.lastHit.type} · charge ${(match.lastHit.charge * 100).toFixed(0)}%${match.lastHit.sweet ? " SWEET" : ""}`
    : "—"],
  ["Phase", (match) => `${match.phase} ${match.phaseTimer.toFixed(2)}s · passes ${servePasses(match).toFixed(2)}`],
  ["Frame", (match) => `${match.fps.toFixed(0)} fps · substep 1/480 s`],
  ["Soundtrack", () => {
    const now = tbNowPlaying();
    return now ? `${now.title} [${now.area}]` : "silent";
  }]
];

function zoneReadout(match, index) {
  const player = match.players[index];
  const zone = tbZoneOf(match.sim.config, player.position.x);
  const name = zone === 0 ? "NEUTRAL" : zone === 1 ? "P1 HALF" : "P2 HALF";
  const legal = zone === player.sign || (!match.rules.neutralRule && Math.sign(player.position.x) === player.sign);
  return `${name} · r ${Math.hypot(player.position.x, player.position.z).toFixed(2)} · ${legal ? "legal" : "ILLEGAL"}`;
}

function buildDebugRows() {
  $("#debugRows").innerHTML = DEBUG_ROWS.map(([label]) =>
    `<div class="debug-row"><small>${label}</small><b data-debug="${label}">—</b></div>`).join("");
}

function updateDebugPanel(match) {
  DEBUG_ROWS.forEach(([label, read]) => {
    const node = $(`[data-debug="${label}"]`);
    if (node) node.textContent = read(match);
  });
}

function toggleDebug() {
  const match = state.match;
  if (!match) return;
  match.debug = !match.debug;
  match.gizmos.visible = match.debug;
  $("#debugPanel").hidden = !match.debug;
  playSfx("ui");
}

/* -------------------------------------------------------------------- pause */

function setPaused(paused) {
  const match = state.match;
  if (!match || match.over) return;
  match.paused = paused;
  $("#pauseOverlay").hidden = !paused;
  if (!paused) {
    match.clock.getDelta();
    $("#pauseDetail").hidden = true;
  }
  playSfx(paused ? "ui" : "back");
}

/* ------------------------------------------------------------------- modes */

function humanSetup(name, difficulty) {
  return { name, isHuman: true, difficulty };
}

function cpuSetup(name, difficulty) {
  return { name, isHuman: false, difficulty };
}

function startQuickPlay() {
  const enteredName = $("#quickPlayerName").value.trim();
  const playerName = !enteredName || enteredName === "Player 1" ? tbCareer.name || "Player 1" : enteredName;
  const cpuName = $("#quickOpponentName").value.trim() || "CPU";
  const side = Number($("#quickSide").value) === -1 ? 1 : 0;
  const rules = { ...defaultCustom(), target: Number($("#quickTarget").value) || OFFICIAL_TARGET, difficulty: state.difficulty };
  const players = [null, null];
  players[side] = humanSetup(playerName);
  players[1 - side] = cpuSetup(cpuName, state.difficulty);
  startMatch({ players, rules, venueKey: state.venueKey, mode: "quick" });
}

function startLocal() {
  const rules = { ...defaultCustom(), target: Number($("#localTarget").value) || OFFICIAL_TARGET };
  startMatch({
    players: [
      { ...humanSetup($("#localName1").value.trim() || "Player 1"), pad: 0 },
      { ...humanSetup($("#localName2").value.trim() || "Player 2"), pad: 1 }
    ],
    rules, venueKey: state.venueKey, mode: "local"
  });
}

/**
 * Practice. Sparring runs a real opponent with the scoreboard switched off; the
 * other two drills park the partner and decide who feeds the ball in.
 */
function startPractice() {
  const mode = $("#practiceMode").value;
  const difficulty = $("#practiceDifficulty").value;
  const rules = { ...defaultCustom(), strict: false, target: 99 };
  const partner = cpuSetup(mode === "spar" ? "Partner" : "Feeder", difficulty);
  partner.passive = mode !== "spar";
  const forceServer = mode === "free" ? 0 : mode === "feed" ? 1 : null;
  startMatch({
    players: [humanSetup("You"), partner],
    rules, venueKey: state.venueKey, mode: "practice",
    practiceMode: mode, forceServer, firstServer: forceServer ?? 0
  });
}

function startCustom() {
  const rules = readCustomForm();
  state.custom = rules;
  const players = [
    humanSetup("Player 1"),
    rules.opponent === "human" ? { ...humanSetup("Player 2"), pad: 1 } : cpuSetup("CPU", rules.difficulty)
  ];
  startMatch({ players, rules, venueKey: state.venueKey, mode: "custom" });
}

function startOfficial() {
  const rules = { ...defaultCustom(), strict: true, neutralRule: true, target: OFFICIAL_TARGET, difficulty: state.difficulty };
  startMatch({
    players: [humanSetup("Player 1"), cpuSetup("CPU", state.difficulty)],
    rules, venueKey: state.venueKey, mode: "official"
  });
}

/* -------------------------------------------------------------- tournament */

function newTournament() {
  const name = $("#tournamentName").value.trim() || "Player 1";
  const difficulty = $("#tournamentDifficulty").value;
  const field = TOURNAMENT_NAMES.slice().sort(() => Math.random() - .5).slice(0, 7);
  const entrants = [{ name, human: true }, ...field.map((entrantName) => ({ name: entrantName, human: false }))]
    .sort(() => Math.random() - .5);
  state.tournament = {
    difficulty,
    target: Number($("#tournamentTarget").value) || 3,
    round: 0,
    rounds: [entrants, [], []],
    champion: null,
    done: false,
    eliminated: false
  };
  renderTournament();
}

function tournamentDifficultyFor(round) {
  const tournament = state.tournament;
  if (tournament.difficulty !== "ramp") return tournament.difficulty;
  return ["normal", "hard", "expert"][Math.min(2, round)];
}

/** The human's next opponent, or null when the run is finished. */
function nextTournamentMatch() {
  const tournament = state.tournament;
  if (!tournament || tournament.done || tournament.eliminated) return null;
  const field = tournament.rounds[tournament.round];
  const index = field.findIndex((entrant) => entrant.human);
  if (index < 0) return null;
  const opponentIndex = index % 2 === 0 ? index + 1 : index - 1;
  return { field, index, opponent: field[opponentIndex], opponentIndex };
}

function playTournamentMatch() {
  const pairing = nextTournamentMatch();
  if (!pairing) {
    showToast(state.tournament?.eliminated ? "Your run is over — start a new draw." : "Tournament complete.");
    return;
  }
  const tournament = state.tournament;
  const difficulty = tournamentDifficultyFor(tournament.round);
  const rules = { ...defaultCustom(), target: tournament.target, difficulty };
  const humanFirst = pairing.index < pairing.opponentIndex;
  const players = humanFirst
    ? [humanSetup(pairing.field[pairing.index].name), cpuSetup(pairing.opponent.name, difficulty)]
    : [cpuSetup(pairing.opponent.name, difficulty), humanSetup(pairing.field[pairing.index].name)];
  startMatch({ players, rules, venueKey: state.venueKey, mode: "tournament", humanIndex: humanFirst ? 0 : 1 });
}

/** Resolve the human's match, then simulate the rest of the round. */
function advanceTournament(match, winnerIndex) {
  const tournament = state.tournament;
  if (!tournament || tournament.done) return;
  const field = tournament.rounds[tournament.round];
  const humanEntrant = field.find((entrant) => entrant.human);
  const humanIndex = match.players.findIndex((player) => player.isHuman);
  const humanWon = winnerIndex === humanIndex;

  const survivors = [];
  for (let index = 0; index < field.length; index += 2) {
    const a = field[index];
    const b = field[index + 1];
    if (!b) { survivors.push(a); continue; }
    if (a.human || b.human) {
      survivors.push(humanWon ? humanEntrant : (a.human ? b : a));
    } else {
      survivors.push(Math.random() < .5 ? a : b);
    }
  }
  tournament.rounds[tournament.round + 1] = survivors;
  tournament.round += 1;
  if (!humanWon) tournament.eliminated = true;
  if (survivors.length === 1) {
    tournament.champion = survivors[0];
    tournament.done = true;
    if (tournament.champion.human) { tbDetails.titles = (tbDetails.titles || 0) + 1; tbSaveDetails(); }
  }
  renderTournament();
}

function renderBracket(compact = false) {
  const tournament = state.tournament;
  if (!tournament) return "<p class=\"card-note\">Start a draw to see the bracket.</p>";
  const titles = ["ROUND OF 8", "SEMI-FINALS", "FINAL"];
  const columns = tournament.rounds.map((round, roundIndex) => {
    if (!round.length) return "";
    const pairs = [];
    for (let index = 0; index < round.length; index += 2) {
      const a = round[index];
      const b = round[index + 1];
      pairs.push(`<div class="bracket-pair">
        <span class="${a?.human ? "you" : ""}">${a ? a.name : "—"}</span>
        <span class="${b?.human ? "you" : ""}">${b ? b.name : (round.length === 1 ? "CHAMPION" : "—")}</span>
      </div>`);
    }
    return `<div class="bracket-column"><small>${titles[roundIndex] || "CHAMPION"}</small>${pairs.join("")}</div>`;
  });
  const banner = tournament.champion
    ? `<p class="bracket-champion">CHAMPION — ${tournament.champion.name}</p>`
    : tournament.eliminated ? "<p class=\"bracket-champion out\">ELIMINATED</p>" : "";
  return `${compact ? "" : banner}<div class="bracket-grid">${columns.join("")}</div>${compact ? banner : ""}`;
}

function renderTournament() {
  $("#bracketView").innerHTML = renderBracket();
  const tournament = state.tournament;
  const status = !tournament ? "Start a draw."
    : tournament.done ? `Champion: ${tournament.champion.name}.`
      : tournament.eliminated ? "Eliminated — start a new draw."
        : `${["Round of 8", "Semi-final", "Final"][tournament.round] || "Final"} · best of ${tournament.target} games.`;
  $("#tournamentStatus").textContent = status;
}

/* ------------------------------------------------------------- menu plumbing */

function showToast(message) {
  let toast = $("#toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("visible"), 2400);
}

function buildChipRow(container, items, current, onPick) {
  container.innerHTML = items.map((item) => `
    <button type="button" class="chip${item.key === current ? " active" : ""}" data-key="${item.key}">
      <b>${item.name}</b>${item.note ? `<small>${item.note}</small>` : ""}
    </button>`).join("");
  container.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      container.querySelectorAll(".chip").forEach((other) => other.classList.remove("active"));
      chip.classList.add("active");
      onPick(chip.dataset.key);
      playSfx("ui");
    });
  });
}

function buildVenuePickers() {
  const items = TB_VENUES.map((venue) => ({ key: venue.key, name: venue.name }));
  ["#venuePicker", "#localVenuePicker", "#practiceVenuePicker", "#customVenuePicker"].forEach((selector) => {
    const container = $(selector);
    if (!container) return;
    buildChipRow(container, items, state.venueKey, (key) => {
      state.venueKey = key;
      const venue = getVenue(key);
      $("#menuVenueName").textContent = venue.name;
      if ($("#venueBlurb")) $("#venueBlurb").textContent = venue.blurb;
      buildVenuePickers();
    });
  });
}

function buildDifficultyPicker() {
  const items = Object.entries(TB_AI_PROFILES).map(([key, profile]) => ({
    key, name: profile.name, note: `${Math.round(profile.reaction * 1000)} ms`
  }));
  const blurbs = {
    easy: "Slow reactions and frequent positioning errors.",
    normal: "Reasonable positioning and shot selection.",
    hard: "Strong prediction and directional placement.",
    expert: "Excellent trajectory prediction, timing and shot placement — with a human's reaction time, not a machine's."
  };
  buildChipRow($("#difficultyPicker"), items, state.difficulty, (key) => {
    state.difficulty = key;
    $("#difficultyBlurb").textContent = blurbs[key];
    $("#menuDifficultyName").textContent = TB_AI_PROFILES[key].name;
  });
  $("#difficultyBlurb").textContent = blurbs[state.difficulty];
}

/* ------------------------------------------------------------- custom match */

function readCustomForm() {
  return {
    target: Number($("#customTarget").value),
    courtDiameter: Number($("#customCourt").value),
    neutralStrip: Number($("#customNeutral").value),
    ropeLength: Number($("#customRope").value),
    poleHeight: Number($("#customPole").value),
    poleInches: Number($("#customPoleRadius").value),
    ballMass: Number($("#customMass").value),
    dragScale: Number($("#customDrag").value) / 100,
    hitPower: Number($("#customPower").value) / 100,
    difficulty: $("#customDifficulty").value,
    opponent: $("#customOpponent").value,
    strict: $("#customStrict").checked,
    neutralRule: $("#customNeutralRule").checked,
    fouls: {
      poleTouch: $("#customFoulPole").checked,
      ropeContact: $("#customFoulRope").checked,
      catch: $("#customFoulCatch").checked,
      outOfZone: $("#customFoulZone").checked,
      bodyContact: $("#customFoulBody").checked
    }
  };
}

function writeCustomForm(rules) {
  $("#customTarget").value = rules.target;
  $("#customCourt").value = rules.courtDiameter;
  $("#customNeutral").value = rules.neutralStrip;
  $("#customRope").value = rules.ropeLength;
  $("#customPole").value = rules.poleHeight;
  $("#customPoleRadius").value = rules.poleInches;
  $("#customMass").value = rules.ballMass;
  $("#customDrag").value = Math.round(rules.dragScale * 100);
  $("#customPower").value = Math.round(rules.hitPower * 100);
  $("#customDifficulty").value = rules.difficulty;
  $("#customOpponent").value = rules.opponent;
  $("#customStrict").checked = rules.strict;
  $("#customNeutralRule").checked = rules.neutralRule;
  $("#customFoulPole").checked = rules.fouls.poleTouch;
  $("#customFoulRope").checked = rules.fouls.ropeContact;
  $("#customFoulCatch").checked = rules.fouls.catch;
  $("#customFoulZone").checked = rules.fouls.outOfZone;
  $("#customFoulBody").checked = rules.fouls.bodyContact;
  refreshCustomLabels();
}

/** Live readouts, including how many wraps this hardware actually needs. */
function refreshCustomLabels() {
  const rules = readCustomForm();
  $("#customTargetValue").textContent = String(rules.target);
  $("#customCourtValue").textContent = `${rules.courtDiameter} ft`;
  $("#customNeutralValue").textContent = `${rules.neutralStrip.toFixed(1)} ft`;
  $("#customRopeValue").textContent = `${rules.ropeLength.toFixed(1)} ft`;
  $("#customPoleValue").textContent = `${rules.poleHeight.toFixed(2)} ft`;
  $("#customPoleRadiusValue").textContent = `${rules.poleInches.toFixed(2)} in`;
  $("#customMassValue").textContent = rules.ballMass.toFixed(2);
  $("#customDragValue").textContent = `${Math.round(rules.dragScale * 100)}%`;
  $("#customPowerValue").textContent = `${Math.round(rules.hitPower * 100)}%`;
  const config = { ...TB_PHYSICS_DEFAULTS, ...configFromRules(rules) };
  const turns = tbTurns(tbWinWrapAngle(config));
  $("#customWrapNote").textContent =
    `This hardware needs ${turns.toFixed(2)} full wraps to win a game — ${(config.ropeLength).toFixed(1)} ft of rope at ${(tbWrapRadius(config) * 12).toFixed(2)} in per radian.`;
}

/* -------------------------------------------------------------------- boot */

function applyOptionsToUi() {
  if (tbMasterGain) tbMasterGain.gain.value = state.options.effectsVolume;
  $("#optionEffectsVolume").value = Math.round(state.options.effectsVolume * 100);
  $("#optionRenderQuality").value = state.options.renderQuality;
  $("#optionFraming").value = state.options.framing;
  $("#optionSfx").checked = state.options.sfx !== false;
  $("#optionMusic").checked = state.options.music !== false;
  $("#optionMusicVolume").value = Math.round((state.options.musicVolume ?? .7) * 100);
  $("#optionMusicVolumeValue").textContent = `${Math.round((state.options.musicVolume ?? .7) * 100)}%`;
  $("#optionShadows").checked = state.options.shadows !== false;
  $("#optionTrail").checked = state.options.trail !== false;
  $("#optionDust").checked = state.options.dust !== false;
  $("#optionMenuScene").checked = state.options.menuScene !== false;
  $("#optionCamera").value = state.options.camera || "broadcast";
  $("#optionAimAssist").checked = state.options.aimAssist !== false;
  $("#optionDebug").checked = state.options.debug === true;
}

function bindOptions() {
  $("#optionEffectsVolume").addEventListener("input", (event) => {
    state.options.effectsVolume = Number(event.target.value) / 100;
    if (tbMasterGain) tbMasterGain.gain.value = state.options.effectsVolume;
    saveOptions();
  });
  for (const [id, option] of [["optionRenderQuality", "renderQuality"], ["optionFraming", "framing"]]) {
    $("#" + id).addEventListener("change", (event) => {
      state.options[option] = Number(event.target.value);
      saveOptions();
    });
  }
  const bindCheck = (selector, key) => {
    $(selector).addEventListener("change", (event) => {
      state.options[key] = event.target.checked;
      saveOptions();
      if (key === "menuScene") {
        if (event.target.checked && state.screen === "menu") startMenuScene();
        else stopMenuScene();
      }
      /* Turning music off stops it now; turning it on lets the next area pick up. */
      if (key === "music" && !event.target.checked) stopMusic();
      else if (key === "music" && state.screen !== "game") playMusic("menu");
    });
  };
  bindCheck("#optionSfx", "sfx");
  bindCheck("#optionMusic", "music");
  bindCheck("#optionShadows", "shadows");
  bindCheck("#optionTrail", "trail");
  bindCheck("#optionDust", "dust");
  bindCheck("#optionMenuScene", "menuScene");
  bindCheck("#optionAimAssist", "aimAssist");
  bindCheck("#optionDebug", "debug");
  $("#optionMusicVolume").addEventListener("input", (event) => {
    const volume = Number(event.target.value) / 100;
    state.options.musicVolume = volume;
    saveOptions();
    setMusicVolume(volume);
    $("#optionMusicVolumeValue").textContent = `${event.target.value}%`;
  });
  $("#optionCamera").addEventListener("change", (event) => {
    state.options.camera = event.target.value;
    saveOptions();
  });
}

/* ------------------------------------------------ roster in three dimensions */

/** Stable per-character seed, so a character's jitter never changes between runs. */
function tbRosterSeed(id) {
  let seed = 17;
  for (let index = 0; index < id.length; index += 1) seed = (seed * 31 + id.charCodeAt(index)) % 100000;
  return seed;
}

/**
 * A character's match model, built from its roster look. The roster screen and
 * the court call the same builder with the same arguments, which is the whole
 * point: the figure on the card is the figure that plays.
 *
 * Portraits pass number 1 with no label so every character of a given kit shares
 * one shirt texture -- the number lives on the back and a portrait is a front
 * view, so 49 unique numbered textures would be 49 canvases nobody ever sees.
 */
function tbCharacterModel(player) {
  const look = player.look;
  return createPlayer({
    seed: tbRosterSeed(player.id),
    primary: look.primary,
    secondary: look.secondary,
    number: 1,
    label: "",
    female: look.female,
    skinIndex: look.skin,
    hairIndex: look.hair,
    hairStyle: look.style,
    accessory: look.accessory,
    referenceKit: look.referenceKit
  });
}

/** Shared lighting for both the card portraits and the live profile viewer. */
function tbPortraitLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff2dd, 0x525970, .8));
  const key = new THREE.DirectionalLight(0xfff1db, 1.12);
  key.position.set(-3.2, 7, 5.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc3d8ff, .38);
  fill.position.set(4.5, 3.7, 4.1);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xfad888, .52);
  rim.position.set(1.5, 6.4, -4);
  scene.add(rim);
  return key;
}

const rosterPortraits = new Map();

/**
 * Render every roster character once into a data URL. One renderer and one scene
 * for the whole sweep, models added and removed as it goes: geometry and
 * materials come out of the model kit's caches, so the cost is 49 draw calls and
 * 49 canvas reads on first open and nothing at all afterwards.
 *
 * Returning empty leaves the grid on the flat portraits, which is the fallback
 * when WebGL is unavailable rather than an error state.
 */
function buildRosterPortraits() {
  if (rosterPortraits.size || typeof THREE === "undefined") return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(180, 180, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  else renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  tbPortraitLights(scene);
  /* Head and shoulders, turned a few degrees off square so the face has a lit
     side and a shaded side. The head spans roughly y 4.85 to 5.6 with hair on
     top, so the frame is centred just above the chin with the shoulders showing
     underneath -- a card is identified by its face, not by its shorts. */
  const camera = new THREE.PerspectiveCamera(23, 1, .1, 40);
  camera.position.set(.36, 5.23, 3.42);
  camera.lookAt(0, 4.98, 0);

  TB_ROSTER.forEach((player) => {
    const model = tbCharacterModel(player);
    model.rotation.y = -.17;
    scene.add(model);
    renderer.render(scene, camera);
    rosterPortraits.set(player.id, renderer.domElement.toDataURL("image/png"));
    scene.remove(model);
  });
  renderer.dispose();
}

/*
 * The live viewer in the profile panel: one character on a turntable, and the
 * place the PREVIEW button plays the character's actual celebration on the actual
 * rig. It runs only while the roster screen is up -- a render loop left running
 * behind a menu is the easiest way to make a game feel slow.
 */
const rosterView = {
  renderer: null, scene: null, camera: null, model: null, id: null, host: null, observer: null,
  frame: 0, spin: 0, zoom: 0, closeup: false, celebrating: false, failed: false,
  autoplay:true, rotate:false, motionTime:0, motion:null, ball:null, strike:null,
  /* Where the camera is pointed, eased toward the torso while celebrating and
     back to standing chest height when idle. */
  focus: null, focusTarget: null
};

/** Chest height of a standing figure: the resting focus for the roster camera. */
const TB_ROSTER_REST_FOCUS = [0, 2.78, 0];

function initRosterView(host = $("#rosterFigure")) {
  if (rosterView.failed) return false;
  if (rosterView.renderer) { attachRosterCanvas(host); return true; }
  if (!host || typeof THREE === "undefined") return false;
  try {
    rosterView.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    rosterView.failed = true;
    return false;
  }
  const renderer = rosterView.renderer;
  renderer.setPixelRatio(Math.min(2.5, Math.min(devicePixelRatio || 1, 2) * state.options.renderQuality));
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  else renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  renderer.domElement.classList.add("roster-canvas");

  const scene = new THREE.Scene();
  rosterView.strike=new THREE.Vector3();
  rosterView.ball=new THREE.Mesh(new THREE.SphereGeometry(.36,30,24),new THREE.MeshStandardMaterial({color:0xeeb42d,roughness:.67}));
  rosterView.ball.visible=false;
  scene.add(rosterView.ball);
  const poleTop = new THREE.Vector3(0, 7.5, -.9);
  rosterView.pole = new THREE.Mesh(
    new THREE.CylinderGeometry(.095, .11, poleTop.y, 24),
    new THREE.MeshStandardMaterial({ color: 0x8a919c, roughness: .55, metalness: .7 })
  );
  rosterView.pole.position.set(poleTop.x, poleTop.y / 2, poleTop.z);
  const ropePoints = new Float32Array([poleTop.x, poleTop.y, poleTop.z, 0, 0, 0]);
  const ropeGeometry = new THREE.BufferGeometry();
  ropeGeometry.setAttribute("position", new THREE.BufferAttribute(ropePoints, 3));
  rosterView.rope = new THREE.Line(ropeGeometry, new THREE.LineBasicMaterial({ color: 0xeae4d4 }));
  rosterView.rope.frustumCulled = false;
  rosterView.pole.visible = rosterView.rope.visible = false;
  scene.add(rosterView.pole, rosterView.rope);
  const key = tbPortraitLights(scene);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  [key.shadow.camera.left, key.shadow.camera.right] = [-4, 4];
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -1;
  /* A disc for the figure to stand on, so it casts a shadow and reads as solid
     rather than floating in the panel. */
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.25, .14, 40),
    new THREE.MeshStandardMaterial({ color: 0x292d36, roughness: .72 })
  );
  floor.position.y = -.07;
  floor.receiveShadow = true;
  scene.add(floor);

  rosterView.scene = scene;
  rosterView.camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
  rosterView.focus = new THREE.Vector3(...TB_ROSTER_REST_FOCUS);
  rosterView.focusTarget = new THREE.Vector3();
  rosterView.observer = new ResizeObserver(resizeRosterView);
  attachRosterCanvas(host);
  return true;
}

function attachRosterCanvas(host) {
  if (rosterView.host === host) return;
  rosterView.observer.disconnect();
  host.replaceChildren(rosterView.renderer.domElement);
  rosterView.host = host;
  rosterView.observer.observe(host);
  resizeRosterView();
}

function resizeRosterView() {
  const host = rosterView.host;
  if (!rosterView.renderer || !host) return;
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (!width || !height) return;
  rosterView.renderer.setSize(width, height, false);
  rosterView.camera.aspect = width / height;
  applyRosterFraming();
}

/**
 * Frame the figure. Standing, a 34 degree vertical FOV from 9.4 ft covers about
 * 5.7 ft centred at 2.85 -- the figure plus its floor disc and no more.
 *
 * The camera tracks `focus` rather than sitting still, because celebrations are
 * posed as rotations of the whole body about its feet: a cartwheel is a full 2PI
 * turn with a foot of lift, which swings the torso through a five-foot arc. No
 * fixed framing can hold that in a panel this narrow, so instead of trying to
 * contain the arc the camera follows the torso through it.
 */
function applyRosterFraming() {
  const camera = rosterView.camera;
  if (!camera) return;
  if (rosterView.host === $("#rosterFigure") && rosterView.closeup && !rosterView.celebrating) {
    const distance = camera.aspect < .72 ? 3.58 : 2.98;
    camera.fov = 26;
    camera.position.set(.05, 5.18, distance);
    camera.lookAt(0, 4.99, 0);
    camera.updateProjectionMatrix();
    return;
  }
  const zoom = rosterView.zoom;
  const focus = rosterView.focus;
  camera.fov = 34 + zoom * 8;
  const distance=rosterView.host===$("#rosterFigure")?11:9.4;
  camera.position.set(focus.x, focus.y + .27, distance + zoom * 1.1);
  camera.lookAt(focus.x, focus.y, 0);
  camera.updateProjectionMatrix();
}

function setRosterViewCharacter(player, host = $("#rosterFigure")) {
  const outfit=player.id+":"+player.look.primary;
  if (!initRosterView(host) || rosterView.id === outfit) return;
  if (rosterView.model) rosterView.scene.remove(rosterView.model);
  rosterView.model = tbCharacterModel(player);
  rosterView.model.traverse((node) => { if (node.isMesh) node.castShadow = true; });
  rosterView.scene.add(rosterView.model);
  rosterView.id = outfit;
  rosterView.spin = -.35;
  rosterView.celebrating = false;
  rosterView.motion=null;
}

function startRosterView(host = $("#rosterFigure"), player) {
  if (!initRosterView(host)) return;
  if (player) setRosterViewCharacter(player, host);
  resizeRosterView();
  if (rosterView.frame) return;
  let last = performance.now();
  const tick = (now) => {
    const delta = Math.min(.05, (now - last) / 1000);
    last = now;
    rosterView.frame = requestAnimationFrame(tick);
    if (!rosterView.model) return;
    const studio=state.screen==="players";
    const control=$("#rosterAnimation");
    if(studio && rosterView.autoplay && rosterView.motionTime>4){
      control.selectedIndex=(control.selectedIndex+1)%control.length;
      rosterView.motion=null;
    }
    const motion=studio?control.value:"ready";
    if(rosterView.motion!==motion){
      rosterView.motion=motion;rosterView.motionTime=0;rosterView.celebrating=false;
      tbClearCelebration(rosterView.model);
      if(motion==="celebration")previewCelebration();
    }
    rosterView.motionTime+=delta;
    if(studio && rosterView.rotate)rosterView.spin+=delta*.55;
    const strike=motion==="serve"||motion==="return";
    const holdBall = studio && rosterView.model.userData.referenceKit && motion === "ready";
    rosterView.ball.visible = strike || holdBall;
    rosterView.pole.visible = rosterView.rope.visible = holdBall;
    if(!rosterView.celebrating)rosterView.model.rotation.y=studio?rosterView.spin:-.13;
    if (rosterView.celebrating) {
      if (!tbUpdateCelebration(rosterView.model, delta)) rosterView.celebrating = false;
    } else {
      tbResetPose(rosterView.model, Math.min(1, delta * 6));
      if (holdBall) {
        rosterView.strike.set(.99, 2.82, .46);
        rosterView.model.localToWorld(rosterView.strike);
        tbSolveArm(rosterView.model, "right", rosterView.strike);
        rosterView.ball.position.set(1.15, 3.02, .59);
        rosterView.model.localToWorld(rosterView.ball.position);
        const positions = rosterView.rope.geometry.attributes.position;
        positions.setXYZ(1, rosterView.ball.position.x, rosterView.ball.position.y + .34, rosterView.ball.position.z);
        positions.needsUpdate = true;
      }
      if(strike){
        const phase=(rosterView.motionTime%2.1)/2.1;
        const reach=Math.sin(Math.PI*Math.min(1,phase*1.6));
        const side=motion==="serve"?"right":"left";
        const sign=side==="right"?-1:1;
        const sweep=sign*(1.25-1.65*reach);
        rosterView.strike.set(sweep,3.35+reach*(motion==="serve"?1.0:.55),.82+.42*reach);
        rosterView.model.localToWorld(rosterView.strike);
        tbSolveArm(rosterView.model,side,rosterView.strike);
        rosterView.ball.position.copy(rosterView.strike);
        rosterView.ball.position.y+=.23+Math.max(0,phase-.54)*2.6;
        rosterView.ball.position.z+=.2+Math.max(0,phase-.54)*3.2;
      }
    }
    /* Follow the torso through a celebration. The pose was applied after the last
       render, so the world matrices are a frame stale until this refreshes them. */
    if (rosterView.celebrating) {
      rosterView.model.updateMatrixWorld(true);
      rosterView.model.userData.rig.torso.getWorldPosition(rosterView.focusTarget);
    } else {
      rosterView.focusTarget.set(...TB_ROSTER_REST_FOCUS);
    }
    rosterView.zoom += ((rosterView.celebrating ? 1 : 0) - rosterView.zoom) * Math.min(1, delta * 4.5);
    rosterView.focus.lerp(rosterView.focusTarget, Math.min(1, delta * 7));
    applyRosterFraming();
    rosterView.renderer.render(rosterView.scene, rosterView.camera);
  };
  rosterView.frame = requestAnimationFrame(tick);
}

function stopRosterView() {
  if (!rosterView.frame) return;
  cancelAnimationFrame(rosterView.frame);
  rosterView.frame = 0;
}

/* ---------------------------------------------------------- meet the players */

/*
 * Roster screen state. `slot` is which side the next click signs -- 0 is you, 1
 * is the opponent -- and `focus` is only what the info panel is showing, which is
 * deliberately not the same thing: you can read a card without picking it.
 */
const rosterState = { sort: "alpha", slot: 0, focus: null };

/** The character signed to a side, falling back to the roster's first entry. */
function tbCharacterForSlot(index) {
  const id = index === 0 ? state.options.characterYou : state.options.characterFoe;
  const player=tbFindPlayer(id);
  return index===0?tbStyledPlayer(player):player;
}
function tbStyledPlayer(player) {
  const color=state.options.studioShirt;
  return player.id===state.options.characterYou && /^#[0-9a-f]{6}$/i.test(color)
    ? {...player,look:{...player.look,primary:Number.parseInt(color.slice(1),16)}} : player;
}

function tbSetCharacterForSlot(index, id) {
  if (index === 0) state.options.characterYou = id;
  else state.options.characterFoe = id;
  saveOptions();
}

function initRoster() {
  const animation=$("#rosterAnimation"),playback=$("#rosterAutoplay"),rotate=$("#rosterRotate");
  const stage=$("#rosterFigure");
  let dragging=null;
  stage.onpointerdown=event=>{dragging=event.clientX;stage.setPointerCapture(event.pointerId);};
  stage.onpointermove=event=>{if(dragging!==null){rosterView.spin+=(event.clientX-dragging)*.01;dragging=event.clientX;}};
  stage.onlostpointercapture=()=>{dragging=null;};
  animation.onchange=()=>{rosterView.autoplay=false;rosterView.motion=null;playback.setAttribute("aria-pressed","false");};
  playback.onclick=()=>{rosterView.autoplay=!rosterView.autoplay;rosterView.motionTime=0;playback.setAttribute("aria-pressed",String(rosterView.autoplay));};
  rotate.onclick=()=>{rosterView.rotate=!rosterView.rotate;rotate.setAttribute("aria-pressed",String(rosterView.rotate));};
  $("#rosterShirt").oninput=event=>{state.options.studioShirt=event.target.value;saveOptions();renderRoster();};
  $("#rosterResetShirt").onclick=()=>{delete state.options.studioShirt;saveOptions();renderRoster();};
  document.querySelectorAll("[data-roster-tab]").forEach((button)=>button.onclick=()=>{
    document.querySelectorAll("[data-roster-tab]").forEach(item=>item.setAttribute("aria-pressed",String(item===button)));
    document.querySelectorAll("[data-roster-panel]").forEach(item=>{item.hidden=item.dataset.rosterPanel!==button.dataset.rosterTab;});
  });
  $("#rosterFullView").addEventListener("click", () => setRosterCloseup(false));
  $("#rosterFaceView").addEventListener("click", () => setRosterCloseup(true));
  $("#rosterSortPrev").addEventListener("click", () => cycleRosterSort(-1));
  $("#rosterSortNext").addEventListener("click", () => cycleRosterSort(1));

  document.querySelectorAll(".roster-slot").forEach((button) => {
    button.addEventListener("click", () => {
      playSfx("ui");
      rosterState.slot = Number(button.dataset.slot);
      setRosterFocus(tbCharacterForSlot(rosterState.slot).id);
      renderRoster();
    });
  });

  $("#rosterRandomBtn").addEventListener("click", () => {
    playSfx("ui");
    const you = TB_ROSTER[Math.floor(Math.random() * TB_ROSTER.length)];
    tbSetCharacterForSlot(0, you.id);
    tbSetCharacterForSlot(1, tbRandomOpponent(you.id).id);
    setRosterFocus(you.id);
    renderRoster();
  });

  $("#rosterPreviewBtn").addEventListener("click", () => {
    playSfx("ui");
    previewCelebration();
  });

  rosterState.focus = tbCharacterForSlot(0).id;
}

function setRosterCloseup(closeup) {
  rosterView.closeup = closeup;
  $("#rosterFaceView").setAttribute("aria-pressed", String(closeup));
  $("#rosterFullView").setAttribute("aria-pressed", String(!closeup));
  applyRosterFraming();
}

function cycleRosterSort(step) {
  playSfx("ui");
  const index = TB_ROSTER_SORTS.findIndex((entry) => entry.key === rosterState.sort);
  const next = (index + step + TB_ROSTER_SORTS.length) % TB_ROSTER_SORTS.length;
  rosterState.sort = TB_ROSTER_SORTS[next].key;
  renderRoster();
}

function setRosterFocus(id) {
  rosterState.focus = id;
}

/** Sign the focused card to the active slot, keeping the two sides distinct. */
function pickRosterPlayer(player) {
  playSfx("ui");
  const other = rosterState.slot === 0 ? 1 : 0;
  if (tbCharacterForSlot(other).id === player.id) {
    /* Both slots on one character reads as a bug on the court -- two identical
       kids. Push the other side onto someone else rather than refusing. */
    tbSetCharacterForSlot(other, tbRandomOpponent(player.id).id);
  }
  tbSetCharacterForSlot(rosterState.slot, player.id);
  setRosterFocus(player.id);
  renderRoster();
}

function renderRoster() {
  renderRosterGrid();
  renderRosterInfo(tbStyledPlayer(tbFindPlayer(rosterState.focus)));
  $("#rosterShirt").value="#"+tbCharacterForSlot(0).look.primary.toString(16).padStart(6,"0");

  const sort = TB_ROSTER_SORTS.find((entry) => entry.key === rosterState.sort) || TB_ROSTER_SORTS[0];
  $("#rosterSortValue").textContent = sort.label;
  $("#rosterSlotYouName").textContent = tbCharacterForSlot(0).name;
  $("#rosterSlotFoeName").textContent = tbCharacterForSlot(1).name;
  $("#rosterSlotYou").classList.toggle("active", rosterState.slot === 0);
  $("#rosterSlotFoe").classList.toggle("active", rosterState.slot === 1);
  $("#rosterHint").textContent = rosterState.slot === 0
    ? "Choose your player"
    : "Choose your opponent";
}

function renderRosterGrid() {
  const grid = $("#rosterGrid");
  const scroll = grid.scrollTop;
  const focusedId = grid.contains(document.activeElement) ? document.activeElement.dataset.player : undefined;
  const youId = tbCharacterForSlot(0).id;
  const foeId = tbCharacterForSlot(1).id;

  buildRosterPortraits();
  grid.innerHTML = tbRosterSorted(rosterState.sort).map((player) => {
    const marks = [
      player.id === youId ? "picked-you" : "",
      player.id === foeId ? "picked-foe" : "",
      player.id === rosterState.focus ? "current" : ""
    ].filter(Boolean).join(" ");
    const tag = player.id === youId ? "YOU" : player.id === foeId ? "RIVAL" : player.name.split(" ")[0];
    /* A rendered 3D portrait when there is WebGL to render it with, and the flat
       drawing from portraits.js when there is not. */
    const portrait = rosterPortraits.has(player.id)
      ? `<img class="roster-cell-art" src="${rosterPortraits.get(player.id)}" alt="${player.name}" />`
      : tbPortraitSvg(player);
    return `<button class="roster-cell ${marks}" type="button" role="option"
              aria-selected="${player.id === rosterState.focus}"
              data-player="${player.id}" title="${player.name}">
              ${portrait}
              <span class="roster-cell-tag">${tag}</span>
            </button>`;
  }).join("");

  grid.querySelectorAll(".roster-cell").forEach((cell) => {
    const player = tbFindPlayer(cell.dataset.player);
    /* Hover reads the card, click signs it: browsing 48 faces should not cost a
       click each time. */
    cell.setAttribute("aria-label", player.name);
    cell.querySelector("img")?.setAttribute("alt", "");
    const preview = () => {
      setRosterFocus(player.id);
      renderRosterInfo(player);
      grid.querySelectorAll(".roster-cell").forEach((node) => {
        const selected = node.dataset.player === player.id;
        node.classList.toggle("current", selected);
        node.setAttribute("aria-selected", String(selected));
      });
    };
    cell.addEventListener("pointerenter", preview);
    cell.addEventListener("focus", preview);
    cell.addEventListener("click", () => pickRosterPlayer(player));
    if (cell.dataset.player === focusedId) cell.focus({ preventScroll: true });
  });
  grid.scrollTop = scroll;
}

function renderRosterInfo(player) {
  $("#rosterName").textContent = player.name;
  /* The figure is a live 3D viewer once WebGL is up; the flat drawing is only
     written into the panel when there is no viewer to put there. */
  if (initRosterView()) setRosterViewCharacter(player);
  else $("#rosterFigure").innerHTML = tbFigureSvg(player);
  $("#rosterTagline").textContent = player.tagline;
  $("#rosterCelebration").textContent = tbCelebrationLabel(player.celebration);

  $("#rosterStats").innerHTML = TB_STAT_KEYS.map((key) => {
    const value = player.stats[key];
    const pips = Array.from({ length: 10 }, (unused, index) => {
      const on = index < value;
      return `<span class="roster-pip${on ? " on" : ""}${on && index >= 7 ? " high" : ""}"></span>`;
    }).join("");
    return `<dt>${TB_STAT_LABELS[key]}</dt><dd>${pips}</dd>`;
  }).join("");
}

/** Play the focused character's real celebration on the figure in the panel. */
function previewCelebration() {
  const player = tbStyledPlayer(tbFindPlayer(rosterState.focus));
  if (!initRosterView() || !rosterView.model) return;
  setRosterViewCharacter(player);
  tbStartCelebration(rosterView.model, player.celebration);
  rosterView.celebrating = true;
}

function bindMenus() {
  const briefing = $("#matchBriefing");
  briefing.addEventListener("close", () => {
    const setup = tbPendingMatch;
    tbPendingMatch = undefined;
    if (briefing.returnValue === "start" && setup) launchMatch(setup);
  });
  const go = (name) => () => { playSfx("ui"); showScreen(name); };
  $("#quickPlayBtn").addEventListener("click", go("quickplay"));
  $("#localBtn").addEventListener("click", go("local"));
  $("#campaignBtn").addEventListener("click", () => { tbSetTourView("map"); showScreen("campaign"); });
  $("#venuesBtn").addEventListener("click", () => { tbSetTourView("venue"); showScreen("campaign"); });
  $("#profileBtn").addEventListener("click", go("profile"));
  $("#tournamentBtn").addEventListener("click", () => {
    playSfx("ui");
    if (!state.tournament) newTournament();
    else renderTournament();
    showScreen("tournament");
  });
  $("#playersBtn").addEventListener("click", () => {
    playSfx("ui");
    state.rosterReturn = "menu";
    showScreen("players");
    renderRoster();
  });
  $("#practiceBtn").addEventListener("click", go("practice"));
  $("#customBtn").addEventListener("click", () => {
    playSfx("ui");
    writeCustomForm(state.custom);
    showScreen("custom");
  });
  $("#officialBtn").addEventListener("click", () => { playSfx("ui"); startOfficial(); });
  $("#howToBtn").addEventListener("click", go("howto"));
  $("#optionsBtn").addEventListener("click", () => { playSfx("ui"); applyOptionsToUi(); showScreen("options"); });
  $("#creditsBtn").addEventListener("click", () => { if (tbCareer.paper) showScreen("credits"); });
  $("#summaryCreditsBtn").addEventListener("click", () => { if (tbCareer.paper) showScreen("credits"); });

  document.querySelectorAll(".feature-back").forEach((button) => {
    button.addEventListener("click", () => { playSfx("back"); showScreen(state.screen === "players" ? state.rosterReturn || "menu" : ["stats", "standings", "clans"].includes(state.screen) ? state.clubReturn : "menu"); });
  });

  $("#quickStartBtn").addEventListener("click", () => { playSfx("ui"); startQuickPlay(); });
  $("#localStartBtn").addEventListener("click", () => { playSfx("ui"); startLocal(); });
  $("#practiceStartBtn").addEventListener("click", () => { playSfx("ui"); startPractice(); });
  $("#customStartBtn").addEventListener("click", () => { playSfx("ui"); startCustom(); });
  $("#customResetBtn").addEventListener("click", () => {
    playSfx("back");
    state.custom = defaultCustom();
    writeCustomForm(state.custom);
  });
  $("#tournamentNewBtn").addEventListener("click", () => { playSfx("ui"); newTournament(); });
  $("#tournamentPlayBtn").addEventListener("click", () => { playSfx("ui"); playTournamentMatch(); });

  document.querySelectorAll("#custom-screen input, #custom-screen select").forEach((input) => {
    input.addEventListener("input", refreshCustomLabels);
    input.addEventListener("change", refreshCustomLabels);
  });

  $("#pauseBtn").addEventListener("click", () => setPaused(true));
  $("#resumeBtn").addEventListener("click", () => setPaused(false));
  $("#pauseCameraBtn").addEventListener("click", cycleCamera);
  $("#pauseDebugBtn").addEventListener("click", toggleDebug);
  $("#pauseControlsBtn").addEventListener("click", () => {
    const detail = $("#pauseDetail");
    detail.hidden = !detail.hidden;
    detail.innerHTML = `
      <div class="control-split">
        <div><b>PLAYER 1</b><ul>
          <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Q</kbd><kbd>E</kbd> aim</li>
          <li><kbd>Space</kbd> hit · <kbd>V</kbd> power · <kbd>C</kbd> placement · <kbd>B</kbd> block</li>
        </ul></div>
        <div><b>PLAYER 2</b><ul>
          <li><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> move · <kbd>,</kbd><kbd>.</kbd> aim</li>
          <li><kbd>Enter</kbd> hit · <kbd>/</kbd> power · <kbd>'</kbd> placement · <kbd>;</kbd> block</li>
        </ul></div>
      </div>
      <p class="card-note"><kbd>1</kbd>–<kbd>6</kbd> cameras · drag to orbit · wheel to zoom · <kbd>F3</kbd> physics readout.</p>`;
    playSfx("ui");
  });
  $("#restartBtn").addEventListener("click", () => {
    const match = state.match;
    if (!match) return;
    playSfx("ui");
    const setup = match.setup;
    startMatch(setup);
  });
  $("#quitBtn").addEventListener("click", () => { playSfx("back"); showScreen("menu"); });

  $("#summaryNextBtn").addEventListener("click", () => {
    const match = state.match;
    if (!match) return;
    playSfx("ui");
    if (match.drill?.done) { showScreen("practice"); return; }
    const setOver = $("#summaryNextBtn").dataset.setOver === "1";
    if (!setOver) {
      /* Official rules: the winner of a game serves the next one. */
      nextGame(match, match.lastWinner);
      return;
    }
    if (match.setup.mode === "campaign") {
      if (match.setup.stop <= tbCareer.cleared) tbTourIndex = Math.min(tbCareer.cleared, TB_TOUR.length - 1);
      showScreen("campaign");
      return;
    }
    if (match.setup.mode === "tournament" && state.tournament) {
      showScreen("tournament");
      renderTournament();
      return;
    }
    startMatch(match.setup);
  });
  $("#summaryQuitBtn").addEventListener("click", () => { playSfx("back"); showScreen("menu"); });
}

/* Audio contexts need a gesture; unlock on the first one and start the music. */
function unlockAudio() {
  tbEnsureAudio();
  tbResumeMusic();
  if (state.screen !== "game") playMusic("menu");
  window.removeEventListener("pointerdown", unlockAudio);
  window.removeEventListener("keydown", unlockAudio);
}

function boot() {
  buildVenuePickers();
  buildDifficultyPicker();
  applyOptionsToUi();
  bindOptions();
  tbBindPresentation();
  bindMenus();
  initRoster();
  tbInitCareer();
  tbInitProfileExtras();
  tbInitCaptures();
  writeCustomForm(state.custom);
  $("#menuVenueName").textContent = getVenue(state.venueKey).name;
  $("#menuDifficultyName").textContent = TB_AI_PROFILES[state.difficulty].name;
  window.addEventListener("pointerdown", unlockAudio, { once: false });
  window.addEventListener("keydown", unlockAudio, { once: false });
  showScreen("menu");
}

boot();

/* ------------------------------------------------------------- player bar */

/**
 * The docked soundtrack transport. The engine in audio.js owns playback; this is
 * only the readout and the buttons, driven off one subscription so the bar and
 * the audio can never disagree about what is playing.
 */
const barState = { seeking: false, muted: false, lastVolume: .7, queueOpen: false, artBase: null };

/*
 * What each sleeve base resolved to: the winning URL, or null once every
 * extension has 404ed. Without this, coming back to a missing sleeve re-runs the
 * whole probe and fires the same five 404s again on every pass through the queue.
 */
const sleeveResolved = new Map();
let sleeveToken = 0;

/**
 * Point the sleeve at a file, trying each supported extension in turn. The art
 * folder is filled in by hand, so whatever the covers happened to be exported as
 * should just work; running out of candidates leaves the generated sleeve up.
 */
function showSleeve(art, image, base) {
  /* Track changes mid-probe, and the abandoned image can still fire one error.
     The token makes a stale event a no-op instead of letting it drive the chain
     that replaced it. */
  const token = ++sleeveToken;
  const fail = () => {
    art.classList.remove("has-art");
    image.removeAttribute("src");
  };

  art.classList.remove("has-art");
  if (!base) return fail();

  const known = sleeveResolved.get(base);
  if (known === null) return fail();

  let next = 0;
  const attempt = () => {
    if (next >= TB_MUSIC_ART_TYPES.length) {
      sleeveResolved.set(base, null);
      return fail();
    }
    image.setAttribute("src", `${base}.${TB_MUSIC_ART_TYPES[next++]}`);
  };

  image.onload = () => {
    if (token !== sleeveToken) return;
    sleeveResolved.set(base, image.getAttribute("src"));
    art.classList.add("has-art");
  };
  image.onerror = () => {
    if (token === sleeveToken) attempt();
  };

  if (known) image.setAttribute("src", known);
  else attempt();
}

function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function initPlayerBar() {
  $("#pbPlay").addEventListener("click", () => TBMusic.toggle());
  $("#pbNext").addEventListener("click", () => TBMusic.next());
  $("#pbPrev").addEventListener("click", () => TBMusic.previous());
  $("#pbShuffle").addEventListener("click", () => TBMusic.setShuffle(!TBMusic.isShuffled()));
  $("#pbRepeat").addEventListener("click", () => TBMusic.cycleRepeat());
  $("#pbLike").addEventListener("click", () => TBMusic.toggleLike());

  const seek = $("#pbSeek");
  /* Hold the readout still while dragging so it does not fight the audio clock. */
  seek.addEventListener("input", () => {
    barState.seeking = true;
    seek.style.setProperty("--fill", `${(seek.value / 10).toFixed(1)}%`);
  });
  seek.addEventListener("change", () => {
    TBMusic.seek(seek.value / 1000);
    barState.seeking = false;
  });

  const volume = $("#pbVolume");
  volume.addEventListener("input", () => {
    barState.muted = false;
    setMusicVolume(volume.value / 100);
    state.options.musicVolume = volume.value / 100;
    saveOptions();
  });
  $("#pbMute").addEventListener("click", () => {
    barState.muted = !barState.muted;
    if (barState.muted) {
      barState.lastVolume = TBMusic.getVolume() || .7;
      TBMusic.setVolume(0);
    } else {
      TBMusic.setVolume(barState.lastVolume);
    }
  });

  $("#pbQueue").addEventListener("click", () => setQueueOpen($("#pbQueuePanel").hasAttribute("hidden")));
  $("#pbQueueClose").addEventListener("click", () => { setQueueOpen(false); $("#pbQueue").focus(); });
  for (const [id, filter] of [["#pbAllTracks", "all"], ["#pbFavourites", "liked"]]) {
    $(id).addEventListener("click", () => { barState.filter = filter; renderQueue(TBMusic.status()); });
  }
  $("#pbQueueList").addEventListener("click", (event) => {
    const play = event.target.closest("[data-track]");
    const like = event.target.closest("[data-like]");
    if (play) TBMusic.playLibraryTrack(Number(play.dataset.track));
    if (like) TBMusic.toggleLike(Number(like.dataset.like));
  });
  $("#pbCollapse").addEventListener("click", () => {
    document.body.classList.toggle("music-collapsed");
    updatePlayerBarToggle();
    resizeMatch();
  });

  /* The queue is a flyout, so anything outside it dismisses it. */
  document.addEventListener("pointerdown", (event) => {
    if ($("#pbQueuePanel").hasAttribute("hidden")) return;
    if (event.target.closest("#pbQueuePanel") || event.target.closest("#pbQueue")) return;
    setQueueOpen(false);
  });

  TBMusic.setVolume(state.options.musicVolume ?? .7);
  TBMusic.subscribe(renderPlayerBar);
}

function setQueueOpen(open) {
  barState.queueOpen = open;
  $("#pbQueuePanel").toggleAttribute("hidden", !open);
  $("#pbQueue").setAttribute("aria-expanded", open ? "true" : "false");
  $("#pbQueue").classList.toggle("active", open);
  if (open) renderQueue(TBMusic.status());
  playSfx("ui");
}

function renderPlayerBar(data) {
  /* The bar can switch music back on, so keep the Options checkbox in step. */
  const musicBox = $("#optionMusic");
  if (musicBox && musicBox.checked !== data.enabled) {
    musicBox.checked = data.enabled;
    state.options.music = data.enabled;
  }
  $("#pbTitle").textContent = data.title || "No track";
  $("#pbArtist").textContent = data.artist
    ? `${data.artist}${data.variant ? ` · ${data.variant}` : ""}`
    : TB_MUSIC_ALBUM;
  $("#pbPlay").textContent = data.playing ? "❚❚" : "▶";
  $("#pbPlay").setAttribute("aria-label", data.playing ? "Pause" : "Play");
  $("#pbContext").textContent = data.areaLabel.toUpperCase();

  /* Sleeve: the real file when it exists, otherwise a ball coloured off the title. */
  const art = $("#pbArt");
  const image = $("#pbArtImage");
  art.style.setProperty("--art-a", data.artColours[0]);
  art.style.setProperty("--art-b", data.artColours[1]);
  if (data.artwork !== barState.artBase) {
    barState.artBase = data.artwork;
    showSleeve(art, image, data.artwork);
  }

  $("#pbShuffle").classList.toggle("active", data.shuffled);
  $("#pbRepeat").classList.toggle("active", data.repeat !== "off");
  $("#pbRepeat").textContent = data.repeat === "one" ? "⟲" : "⟳";
  $("#pbLike").classList.toggle("active", data.liked);
  $("#pbLike").setAttribute("aria-pressed", data.liked ? "true" : "false");
  $("#pbMute").textContent = data.volume === 0 ? "🔇" : "🔊";

  const seek = $("#pbSeek");
  const fraction = data.duration ? data.elapsed / data.duration : 0;
  if (!barState.seeking) {
    seek.value = String(Math.round(fraction * 1000));
    seek.style.setProperty("--fill", `${(fraction * 100).toFixed(1)}%`);
  }
  $("#pbElapsed").textContent = formatClock(data.elapsed);
  $("#pbDuration").textContent = formatClock(data.duration);

  const volume = $("#pbVolume");
  if (document.activeElement !== volume) volume.value = String(Math.round(data.volume * 100));
  volume.style.setProperty("--fill", `${(data.volume * 100).toFixed(0)}%`);

  /* Rebuilding the table on every timeupdate would fight the scroll position, so
     only touch it while the flyout is actually open. */
  if (barState.queueOpen) renderQueue(data);
}

function renderQueue(data) {
  const favouriteOnly = barState.filter === "liked";
  $("#pbAllTracks").setAttribute("aria-pressed", String(!favouriteOnly));
  $("#pbFavourites").setAttribute("aria-pressed", String(favouriteOnly));
  const tracks = data.library.filter((track) => !favouriteOnly || track.liked);
  const signature = JSON.stringify([data.trackNumber, favouriteOnly, tracks.map(({ track, liked }) => [track, liked])]);
  if (signature === barState.librarySignature) return;
  barState.librarySignature = signature;
  $("#pbQueueAlbum").textContent = TB_MUSIC_ALBUM + " · " + tracks.length + " tracks";
  const list = $("#pbQueueList");
  const focused = document.activeElement;
  const focus = focused.dataset?.like ? "[data-like=\"" + focused.dataset.like + "\"]" : focused.dataset?.track ? "[data-track=\"" + focused.dataset.track + "\"]" : "";
  list.innerHTML = tracks.map((row) =>
    "<tr class=\"" + (row.track === data.trackNumber ? "current" : "") + "\">" +
    "<td class=\"pb-col-num\">" + row.track + "</td>" +
    "<td><button type=\"button\" class=\"pb-row-title\" data-track=\"" + row.track + "\"><b>" + row.title + "</b><small>" + row.artist + "</small></button></td>" +
    "<td class=\"pb-row-playlist\">" + tbMusicContext(row.area).label + "</td>" +
    "<td class=\"pb-col-like\"><button type=\"button\" class=\"pb-row-like " + (row.liked ? "active" : "") + "\" data-like=\"" + row.track + "\" aria-pressed=\"" + row.liked + "\" aria-label=\"Favourite " + row.title + "\">♥</button></td></tr>"
  ).join("") || '<tr><td colspan="4">No favourites yet</td></tr>';
  if (focus) (list.querySelector(focus) || $("#pbFavourites")).focus();
}

initPlayerBar();
