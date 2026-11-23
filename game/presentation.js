"use strict";

const TB_DRILLS = {
  free: { name: "Serve timing", goal: 3, units: "clean serves", description: "Swing during the toss and make clean contact. Complete three manual serves." },
  feed: { name: "Return practice", goal: 5, units: "returns", description: "Let the feeder serve. After the opening lap, move into range and return the ball five times." },
  spar: { name: "Win a rally", goal: 1, units: "wins", description: "Play a live CPU opponent and wind the rope fully in your direction." }
};

function tbNewDrill(id) { return { id, count: 0, done: false, manualServe: false }; }

function tbRenderDrillMenu() {
  const id = $("#practiceMode").value;
  const drill = TB_DRILLS[id];
  $("#drillName").textContent = drill.name;
  $("#drillDescription").textContent = drill.description;
  $("#drillBest").textContent = tbDetails.drills?.includes(id) ? "Completed" : "Goal · " + drill.goal + " " + drill.units;
}

function tbAdvanceDrill(match) {
  const drill = match.drill;
  if (!drill || drill.done) return;
  drill.count += 1;
  if (drill.count < TB_DRILLS[drill.id].goal) return;
  drill.done = true;
  tbDetails.drills = [...new Set([...(tbDetails.drills || []), drill.id])];
  tbSaveDetails();
  playSfx("gameWin");
}

function tbDrillHit(match, player) {
  const drill = match.drill;
  if (!drill || !player.isHuman || drill.done) return;
  if (drill.id === "free" && drill.manualServe && match.phase === "serveToss") {
    drill.manualServe = false;
    tbAdvanceDrill(match);
  } else if (drill.id === "feed" && match.phase === "play" && match.server !== player.index) {
    tbAdvanceDrill(match);
  }
}

function tbUpdateDrillHud(match) {
  const drill = match.drill;
  $("#drillHud").hidden = !drill;
  if (!drill) return;
  const target = TB_DRILLS[drill.id];
  const cue = drill.done ? "Drill complete" : drill.id === "free"
    ? match.phase === "serveToss" ? "Swing now" : "Wait for the toss"
    : drill.id === "feed"
      ? match.phase === "play" ? "Move into range and return the ball" : "Wait for the opening lap"
      : "Win a rally by wrapping the rope";
  const progress = target.name + " · " + drill.count + " / " + target.goal;
  if ($("#drillProgress").textContent !== progress) $("#drillProgress").textContent = progress;
  if ($("#drillCue").textContent !== cue) $("#drillCue").textContent = cue;
  $("#drillExit").hidden = !drill.done;
}

function tbBindPresentation() {
  const root = $("#options-screen");
  const focused = (row) => {
    $("#optionHelpTitle").textContent = row.querySelector("b")?.textContent || "";
    $("#optionHelpText").textContent = row.querySelector("small")?.textContent || "";
    root.querySelectorAll(".setting").forEach((entry) => entry.classList.toggle("highlight", entry === row));
  };
  for (const tab of root.querySelectorAll("[data-setting-tab]")) {
    tab.addEventListener("click", () => {
      const key = tab.dataset.settingTab;
      root.querySelectorAll("[data-setting-tab]").forEach((entry) => entry.setAttribute("aria-pressed", String(entry === tab)));
      for (const panel of root.querySelectorAll("[data-setting-panel]")) {
        panel.hidden = panel.dataset.settingPanel !== key;
        if (!panel.hidden) focused(panel.querySelector(".setting"));
      }
    });
  }
  for (const row of root.querySelectorAll(".setting")) {
    row.addEventListener("pointerenter", () => focused(row));
    row.addEventListener("focusin", () => focused(row));
  }
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") showScreen("menu");
  });
  $("#optionRestore").addEventListener("click", () => {
    const { characterYou, characterFoe } = state.options;
    state.options = { ...defaultOptions(), characterYou, characterFoe };
    setMusicVolume(state.options.musicVolume);
    saveOptions();
    playMusic("menu");
    applyOptionsToUi();
  });
  focused(root.querySelector('[data-setting-panel="gameplay"] .setting'));
  $("#practiceMode").addEventListener("change", tbRenderDrillMenu);
  $("#drillExit").addEventListener("click", () => showScreen("practice"));
}

function tbBuildTitleBackdrop(scene, environment) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(165, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: [
      "varying vec3 positionInSky;",
      "void main(){positionInSky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
    ].join("\n"),
    fragmentShader: [
      "varying vec3 positionInSky;",
      "void main(){vec3 dir=normalize(positionInSky);",
      "float h=clamp(dir.y*2.25,0.,1.);",
      "vec3 sunset=vec3(.59,.36,.26);",
      "vec3 sky=mix(sunset,vec3(.09,.19,.31),pow(h,.65));",
      "float glow=clamp(dot(dir,normalize(vec3(-.50,.09,-.94))),0.,1.);",
      "sky+=vec3(.36,.19,.075)*pow(glow,18.);",
      "sky+=vec3(.67,.38,.18)*smoothstep(.998,.999,glow);",
      "gl_FragColor=vec4(sky,1.);}"
    ].join("\n")
  }));
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.FogExp2(0x827b82, .012);
  const group = environment.group;
  const buildingColours = [0x4d5057, 0x5c5653, 0x484750, 0x635456].map((colour) => tbStandard(colour));
  const glass = tbStandard(0x9b7652, { emissive: 0xa16b28, emissiveIntensity: .45 });
  const trim = tbStandard(0x555664);
  const silhouette = tbStandard(0x2b4442);
  for (let i = 0; i < 13; i += 1) {
    const x = -67 + i * 10.6;
    const z = -40 - (i % 4) * 4.2;
    const height = 8 + (i * 11 % 15);
    tbBox(group, [8.8, height, 5], buildingColours[i % 4], [x, height * .5, z], undefined, false);
    for (let floor = 1; floor < Math.min(5, height / 3); floor += 1) {
      for (const offset of [-2.4, 0, 2.4]) {
        if ((i + floor + offset) % 4 === 0) continue;
        tbBox(group, [.92, 1.35, .09], glass, [x + offset, floor * 2.8, z + 2.53], undefined, false);
      }
    }
  }
  for (let i = 0; i < 11; i += 1) {
    const x = (i - 5) * 5.8;
    const z = -26 - (i % 3) * 1.6;
    tbTube(group, .24, 8, trim, [x, 4, z], [0, 0, 0], 12);
    for (let lobe = 0; lobe < 3; lobe += 1) {
      tbSphere(group, 2.9, silhouette, [x + (lobe - 1) * 1.55, 8.5 + lobe * .85, z], [1, 1.45, 1.1], 16, false);
    }
  }
  const pavement = tbStandard(0x6d6870, { roughness: .96, map: tbGroundGrain(11) });
  const rails = tbStandard(0x49515b, { roughness: .84 });
  tbBox(group, [67, .035, 4], pavement, [0, .018, -17.5], undefined, false);
  for (const y of [1.3, 2.7]) tbBox(group, [61, .12, .12], rails, [0, y, -19.6], undefined, false);
  for (let x = -30; x <= 30; x += 5) tbBox(group, [.17, 3.3, .17], rails, [x, 1.65, -19.6], undefined, false);
  const lamp = tbStandard(0xdfbd83, { emissive: 0xffb14f, emissiveIntensity: .8 });
  for (const x of [-16, 15]) {
    tbTube(group, .13, 10, rails, [x, 5, -13.4], [0,0,0], 12);
    tbBox(group, [1.65, .28, .64], rails, [x + .42, 10, -13.4]);
    tbBox(group, [1.38, .07, .47], lamp, [x + .42, 9.84, -13.38], undefined, false);
    const pool = new THREE.PointLight(0xffbf81, 1.25, 20, 2);
    pool.position.set(x + .42, 9.6, -13.4);
    scene.add(pool);
  }
  const rim = new THREE.DirectionalLight(0xffbf83, 1.25);
  rim.position.set(-12, 13, -28);
  scene.add(rim);
  const fill = new THREE.HemisphereLight(0xb6d5ff, 0x665553, .34);
  scene.add(fill);
}
