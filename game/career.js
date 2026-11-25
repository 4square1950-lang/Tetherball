const TB_TOUR = [
  ["Toronto", "Ontario", "Dufferin Grove Park", 43.66, -79.43, "schoolyard", "ari", "easy", 1, "Start on a neighbourhood blacktop. Time the hit as the ball comes around.", "https://dufferinpark.ca/newsletter/wiki/uploads/Newsletter/Newsletter_September_FINAL-WEBv2-2024-09-04.pdf"],
  ["Yukon", "Oklahoma", "Hillcrest Park", 35.51, -97.75, "culdesac", "bex", "easy", 1, "Read the full lap after the serve, then take the ball early.", "https://cityofyukonok.gov/460/Hillcrest-Park"],
  ["Greeley", "Colorado", "Hoshiko Park", 40.43, -104.70, "playground", "cruz", "normal", 2, "Mix placement shots with drives on a community playground court.", "https://greeleyco.gov/news/2025/20251124-new-colorful-upgrades-to-hoshiko-park/"],
  ["South Salt Lake", "Utah", "Promise Park", 40.72, -111.88, "schoolwall", "dev", "normal", 2, "Find room to swing on a court inspired by the Parley’s Trail stop.", "https://www.sslc.gov/facilities/facility/details/Promise-Park-In-memory-of-Hser-Ner-Moo-9"],
  ["San Bernardino", "California", "Meadowbrook Park", 34.10, -117.29, "gym", "eli", "normal", 2, "The Meadowbrook recreation complex inspires this indoor chapter.", "https://insidesb.sanbernardino.gov/Facilities/Facility/Details/Meadowbrook-Park-36"],
  ["Palmdale", "California", "Desert Sands Park", 34.60, -118.12, "beach", "flor", "hard", 2, "A desert-toned court inspired by the park’s tetherball station.", "https://cityofpalmdaleca.gov/1372/Desert-Sands-Playground-Fitness-Zone"],
  ["Sacramento", "California", "Shasta Community Park", 38.45, -121.41, "park", "hana", "hard", 3, "Control the wrap on a park court inspired by South Sacramento.", "https://www.cityofsacramento.gov/ypce/parks/park-directory/s-t/shasta-community-park"],
  ["Turner", "Oregon", "Second Street Park", 44.84, -122.96, "camp", "jo", "hard", 3, "A smaller town stop, inspired by a park that asks players to bring their own ball.", "https://turneroregon.gov/index.asp?SEC=F22F84D3-D327-4BC4-8015-AF9B70D4C372"],
  ["DuPont", "Washington", "Ethel Lumsdon Park", 47.10, -122.63, "backyard", "quinn", "expert", 3, "A dusk semifinal inspired by the Historic Village playground.", "https://www.dupontwa.gov/facilities/facility/details/Ethel-Lumsdon-Park-10"],
  ["Calgary", "Alberta", "Flyover Park", 51.05, -114.04, "night", "zuri", "expert", 4, "Take on the final under floodlights, inspired by Bridgeland’s park beneath the flyover.", "https://parksfoundation.ca/projects-and-partnerships/flyoverpark/"],
].map(([city, region, park, lat, lon, venue, rival, difficulty, goal, note, source]) =>
  ({ city, region, park, lat, lon, venue, rival, difficulty, goal, note, source }));

const blocked = /(^|[^a-z])(?:bitch(?:es|y)?|fuck(?:er|ers|ed|ing|s)?|fuk(?:er|ing)?|nigg(?:er|ers|a|as)|shit(?:ty|head)?|cunt(?:s)?|asshole(?:s)?|whore(?:s)?)(?![a-z])/i;
const blockedToken = /^(?:bitch|fuck|fuk|nigger|nigga|shit|cunt|asshole|whore)(?:es|s|er|ers|ed|ing|y)?$/i;
const disguised = new RegExp('(^|[^a-z])(?:'+['bitch','fuck','fuk','nigger','nigga','shit','cunt','asshole','whore']
  .map((word)=>[...word].map((letter)=>letter+'+').join('[^a-z]*')).join('|')+')(?:ers?|es|ed|ing|s|y)?(?![a-z])','i');

function tbAcceptableProfileText(value) {
  const folded = value.normalize('NFKD').toLowerCase().replace(/\p{M}|\p{Cf}/gu,'')
    .replace(/[013457@$]/g,(character) => ({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'})[character])
    .replace(/[аорсеіх]/g,(character) => ({'а':'a','о':'o','р':'p','с':'c','е':'e','і':'i','х':'x'})[character]);
  const compact = folded.replace(/[^a-z]+/g, '');
  const collapse = (input) => input.replace(/([a-z])\1{2,}/g,'$1$1');
  if (blocked.test(collapse(folded)) || disguised.test(folded) || blockedToken.test(collapse(compact))) return false;
  return !folded.split(/\s+/).some((word) => blockedToken.test(collapse(word.replace(/[^a-z]+/g,''))));
}

const TB_TOUR_TEST_OPEN = true;
const TB_CAREER_KEY = "tetherballCareerV1";
const TB_PAPER_IMAGE_KEY = "tetherballPaperPhotosV1";
function tbLoadCareer() {
  try {
    const data = JSON.parse(localStorage.getItem(TB_CAREER_KEY) || "{}") || {};
    const count = (key, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(data[key]) ? Math.min(max, Math.max(0, data[key])) : 0;
    const text = (key, limit) => typeof data[key] === "string" ? data[key].slice(0, limit) : "";
    const cleared = count("cleared", TB_TOUR.length);
    const wonStops = new Set(Array.from({ length: cleared }, (_, i) => i));
    if (Array.isArray(data.wonStops)) {
      for (const stop of data.wonStops) if (Number.isInteger(stop) && TB_TOUR[stop]) wonStops.add(stop);
    }
    return { cleared, wonStops: [...wonStops], played: count("played"), wins: count("wins", count("played")),
      hits: count("hits"), name: text("name", 64), handle: text("handle", 64), bio: text("bio", 1000), paper: data.paper || null };
  } catch { return { cleared: 0, wonStops: [], played: 0, wins: 0, hits: 0, name: "", handle: "", bio: "", paper: null }; }
}
const tbCareer = tbLoadCareer();
function tbTourStatus(index) {
  if (tbCareer.wonStops.includes(index)) return "Won";
  if (index === tbCareer.cleared) return "Next match";
  return TB_TOUR_TEST_OPEN ? "Open for testing" : "Locked";
}

let tbTourIndex = Math.min(tbCareer.cleared, TB_TOUR.length - 1);
let tbLastPhotos = [];
function tbSaveCareer() { try { localStorage.setItem(TB_CAREER_KEY, JSON.stringify(tbCareer)); } catch {} }
function tbProgress() {
  const xp = (tbCareer.played - tbCareer.wins) * 25 + tbCareer.wins * 100 + tbCareer.wonStops.length * 200;
  const level = Math.floor((Math.sqrt(1 + 8 * xp / 1000) - 1) / 2);
  const current = xp - 500 * level * (level + 1);
  return { xp, level, current, next: (level + 1) * 1000 };
}

function tbSelectCity(index) {
  if (!Number.isInteger(index) || !TB_TOUR[index]) return;
  tbTourIndex = index;
  const city = TB_TOUR[index];
  const rival = tbFindPlayer(city.rival);
  const status = tbTourStatus(index);
  const locked = status === "Locked";
  $("#tourCity").textContent = city.city + ", " + city.region;
  $("#tourCourt").textContent = city.park;
  $("#tourState").textContent = status;
  $("#tourRival").textContent = rival.name;
  $("#tourFormat").textContent = "First to " + city.goal + (city.goal === 1 ? " game" : " games") + " · " + city.difficulty;
  $("#tourNote").textContent = city.note;
  $("#tourSource").href = city.source;
  $("#tourPlay").disabled = locked;
  $("#tourExplore").textContent = TB_SCHOOL_STOPS.has(index) ? "Explore school" : "Explore venue";
  $("#tourPlay").textContent = locked ? "Win the previous stop" : status === "Won" ? "Replay match" : "Play match";
  $("#tourProgress").textContent = tbCareer.wonStops.length + " / " + TB_TOUR.length + " cities won";
  $("#tourPrev").disabled = index === 0;
  $("#tourNext").disabled = index === TB_TOUR.length - 1;
  for (const button of $("#tourCities").children) {
    const stop = Number(button.dataset.index);
    button.setAttribute("aria-pressed", String(stop === index));
    button.querySelector("small").textContent = tbTourStatus(stop);
  }
  if (tbMap) {
    tbMap.markers.forEach((marker, stop) => marker.material.color.setHex(stop === index ? 0xffdf8a : tbTourStatus(stop) !== "Locked" ? 0xf4c759 : 0x76899e));
    tbMap.target.copy(tbGlobePoint(city.lat, city.lon, 1)).lerp(tbGlobePoint(43, -105, 1), .54).normalize();
    if (tbMap.view === "venue") tbBuildVenuePreview();
  }
}

function tbCampaignVenue(index) {
  const city = TB_TOUR[index];
  return { ...getVenue(city.venue), name: city.park, tourCity: city.city };
}

function tbStartTourMatch() {
  const city = TB_TOUR[tbTourIndex];
  if (!city || tbTourStatus(tbTourIndex) === "Locked") return;
  const player = tbCharacterForSlot(0);
  let rival = tbFindPlayer(city.rival);
  if (rival.id === player.id) rival = TB_ROSTER.find(({id}) => id !== player.id);
  startMatch({ mode: "campaign", stop: tbTourIndex, venueKey: city.venue, firstServer: 0,
    rules: { ...defaultCustom(), target: city.goal, difficulty: city.difficulty },
    players: [{ ...humanSetup(tbCareer.name || player.name), character: player }, { ...cpuSetup(rival.name, city.difficulty), character: rival }] });
}

let tbMap = null;
let tbMapView = "map";
let tbVenueAngle = 0;
const tbVenueCameras = [
  { orbit: .56, radius: 38, height: 21, x: 0, z: 0, targetHeight: 2.6 },
  { orbit: .42, radius: 17, height: 3.5, x: 0, z: 0, targetHeight: 2.5 },
  { orbit: Math.PI, radius: 26, height: 8, x: 0, z: -13, targetHeight: 3 },
  { orbit: 1.78, radius: 30, height: 13, x: 8, z: 1, targetHeight: 2 }
];
function tbGlobePoint(lat, lon, radius) {
  const lambda = (lon + 180) * Math.PI / 180, phi = lat * Math.PI / 180;
  return new THREE.Vector3(-Math.cos(lambda) * Math.cos(phi), Math.sin(phi), Math.sin(lambda) * Math.cos(phi)).multiplyScalar(radius);
}
function tbBuildVenuePreview() {
  const map = tbMap;
  if (map.previewIndex === tbTourIndex) return;
  map.preview?.scene.traverse((object) => {
    if (object.isPoints) { object.geometry.dispose(); object.material.dispose(); }
  });
  const scene = new THREE.Scene();
  const environment = tbWalkLayout(scene, tbTourIndex, TB_PHYSICS_DEFAULTS, false);
  const ball = createTetherBall(TB_PHYSICS_DEFAULTS.ballRadius);
  ball.position.set(2.3, TB_PHYSICS_DEFAULTS.poleHeight - 2, 2.1); scene.add(ball);
  const points = [new THREE.Vector3(0, TB_PHYSICS_DEFAULTS.poleHeight, 0), ball.position];
  const ropeMaterial = tbMaterial("preview-rope", () => new THREE.LineBasicMaterial({color: 0xffebc5}));
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), ropeMaterial);
  scene.add(rope);
  map.preview?.rope.geometry.dispose();
  map.preview = { scene, rope, environment }; map.previewIndex = tbTourIndex;
}

function tbSetTourView(view) {
  tbMapView = view;
  $("#tbVenueAngles").hidden = view !== "venue";
  $("#tourMapTab").setAttribute("aria-pressed", String(view === "map"));
  $("#tourVenueTab").setAttribute("aria-pressed", String(view === "venue"));
  const host = $("#tourGlobe");
  host.setAttribute("aria-label", view === "map" ? "3D globe of the Tetherball tour" : "3D preview of the selected court");
  if (tbMap) { tbMap.view = view; if (view === "venue") tbBuildVenuePreview(); }
}

function tbOpenMap() {
  const host = $("#tourGlobe");
  if (!tbMap) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch {
      host.textContent = "Choose a city below to browse the tour.";
      tbSelectCity(tbTourIndex);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, .1, 60);
    const texture = tbCanvasTexture("tour-world", 900, 450, (ctx) => {
      ctx.fillStyle = "#25394d"; ctx.fillRect(0, 0, 900, 450);
      ctx.fillStyle = "#58665e"; ctx.strokeStyle = "#869187"; ctx.lineWidth = .55;
      for (const line of TB_WORLD_LAND) { const shape = new Path2D(line); ctx.fill(shape); ctx.stroke(shape); }
      ctx.strokeStyle = "#c3d2c918";
      for (let x = 0; x < 900; x += 37.5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 450); ctx.stroke(); }
      for (let y = 0; y < 450; y += 37.5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke(); }
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(3, 64, 36), new THREE.MeshStandardMaterial({ map: texture, roughness: .93 })));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x536786, .88));
    const key = new THREE.DirectionalLight(0xffe6b1, .68); key.position.set(-3, 5, 9); scene.add(key);
    const markers = TB_TOUR.map((city, index) => {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(.054, 14, 10), new THREE.MeshBasicMaterial());
      pin.position.copy(tbGlobePoint(city.lat, city.lon, 3.045)); pin.userData.index = index; scene.add(pin); return pin;
    });
    const path = [];
    for (let i = 1; i < markers.length; i += 1) {
      for (let step = 0; step <= 22; step += 1) {
        const t = step / 22;
        path.push(markers[i - 1].position.clone().lerp(markers[i].position, t).setLength(3.019 + Math.sin(t * Math.PI) * .062));
      }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineBasicMaterial({ color: 0xdeab57, transparent: true, opacity: .85 })));
    const direction = tbGlobePoint(43, -105, 1);
    tbMap = { renderer, scene, camera, markers, direction, target: direction.clone(), frame: 0, drag: null, width: 0, height: 0, view: "map", preview: null, previewIndex: -1, orbit: .14, ray: new THREE.Raycaster() };
    host.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      host.setPointerCapture(e.pointerId); tbMap.drag = { x: e.clientX, y: e.clientY, motion: 0 };
    });
    host.addEventListener("pointermove", (e) => {
      const drag = tbMap.drag; if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.motion += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (drag.motion < 4) return;
      if (tbMap.view === "venue") { tbMap.orbit -= dx * .008; return; }
      const spherical = new THREE.Spherical().setFromVector3(tbMap.target);
      spherical.theta -= dx * .008; spherical.phi = Math.max(.2, Math.min(Math.PI - .2, spherical.phi - dy * .008));
      tbMap.target.setFromSpherical(spherical);
    });
    host.addEventListener("pointerup", (e) => {
      const drag = tbMap.drag; tbMap.drag = null;
      if (!drag || drag.motion >= 4 || tbMap.view !== "map") return;
      const bounds = host.getBoundingClientRect();
      tbMap.ray.setFromCamera(new THREE.Vector2((e.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (e.clientY - bounds.top) / bounds.height * 2), tbMap.camera);
      const hit = tbMap.ray.intersectObjects(tbMap.markers).find(({ object }) => object.position.dot(tbMap.direction) > 0);
      if (hit) tbSelectCity(hit.object.userData.index);
    });
    host.addEventListener("lostpointercapture", () => { tbMap.drag = null; });
  }
  tbSetTourView(tbMapView);
  tbSelectCity(tbTourIndex);
  if (tbMap.frame) return;
  const tick = () => {
    const map = tbMap;
    map.frame = requestAnimationFrame(tick);
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (w !== map.width || h !== map.height) {
      map.width = w; map.height = h; map.camera.aspect = w / h; map.camera.updateProjectionMatrix(); map.renderer.setSize(w, h, false);
    }
    if (map.view === "venue" && map.preview) {
      const angle = tbVenueCameras[tbVenueAngle];
      const radius = angle.radius * Math.max(1, .85 * h / w);
      const orbit = map.orbit + angle.orbit;
      map.camera.position.set(angle.x + Math.sin(orbit) * radius, angle.height, angle.z + Math.cos(orbit) * radius);
      map.camera.lookAt(angle.x, angle.targetHeight, angle.z);
      updateFenceVisibility(map.camera, map.preview.environment, TB_PHYSICS_DEFAULTS.courtRadius);
      map.renderer.render(map.preview.scene, map.camera);
      return;
    }
    map.direction.lerp(map.target, .115).normalize();
    map.camera.position.copy(map.direction).multiplyScalar(9.5 + 2 * Math.max(0, .85 - w / h));
    map.camera.lookAt(0, 0, 0); map.renderer.render(map.scene, map.camera);
  };
  tick();
}
function tbCloseMap() { if (tbMap?.frame) { cancelAnimationFrame(tbMap.frame); tbMap.frame = 0; } }

function tbRecordSet(match, winnerIndex) {
  if (match.careerRecorded || !match.scoring) return;
  match.careerRecorded = true;
  const human = match.players.findIndex((player) => player.isHuman);
  if (human < 0) return;
  tbCareer.played += 1;
  tbCareer.hits += match.players[human].stats.hits;
  const won = winnerIndex === human;
  if (won) tbCareer.wins += 1;
  const stop = match.setup.mode === "campaign" ? match.setup.stop : -1;
  const newCityWin = won && TB_TOUR[stop] && !tbCareer.wonStops.includes(stop);
  if (newCityWin) {
    tbCareer.wonStops.push(stop);
    while (tbCareer.wonStops.includes(tbCareer.cleared)) tbCareer.cleared += 1;
  }
  const champion = Boolean(newCityWin && tbCareer.wonStops.length === TB_TOUR.length);
  if (champion || (!tbCareer.paper?.champion && (won || !tbCareer.paper))) {
    const winner = match.players[winnerIndex];
    tbCareer.paper = { winner: winner.name, character: winner.character.id, score: match.games[winnerIndex] + "–" + match.games[1-winnerIndex],
      court: stop >= 0 ? TB_TOUR[stop].city : match.venue.name, champion };
    tbCapturePaper(match, winner);
  }
  tbSaveCareer();
  tbTrackResult(match, winnerIndex, human);
}

function tbCapturePaper(match, winner) {
  try {
    const { camera, renderer, scene } = match;
    const cameraPosition = camera.position.clone(), cameraRotation = camera.quaternion.clone();
    const canvas = document.createElement("canvas");
    const pad = renderer.domElement;
    if (!pad.width || !pad.height) return;
    canvas.width = 660; canvas.height = Math.round(canvas.width * pad.height / pad.width);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const photo = () => { renderer.render(scene, camera); ctx.drawImage(pad, 0, 0, canvas.width, canvas.height); return canvas.toDataURL("image/jpeg", .77); };
    let wide, close;
    try {
      wide = photo();
      const p = winner.model.position;
      const yaw = winner.model.rotation.y;
      camera.position.set(p.x + Math.sin(yaw) * 7.8 + 1.35, p.y + 5.3, p.z + Math.cos(yaw) * 7.8);
      camera.lookAt(p.x, p.y + 3.35, p.z);
      close = photo();
    } finally { camera.position.copy(cameraPosition); camera.quaternion.copy(cameraRotation); }
    tbLastPhotos = [wide, close];
    try { localStorage.setItem(TB_PAPER_IMAGE_KEY, JSON.stringify(tbLastPhotos)); } catch {}
  } catch {}
}

function tbRenderCredits() {
  const paper = tbCareer.paper;
  if (!paper) return;
  $("#paperHeadline").textContent = paper.champion ? paper.winner + " wins the tour" : paper.winner + " takes the set";
  $("#paperSummary").textContent = paper.court + " · " + paper.score;
  let photos = tbLastPhotos;
  if (!photos.length) {
    try { photos = JSON.parse(localStorage.getItem(TB_PAPER_IMAGE_KEY) || "[]"); } catch { photos = []; }
  }
  window.bindCreditsRoll($("#tetherCreditsFilm"), {
    photos: (Array.isArray(photos) ? photos : []).filter((src) => typeof src === "string" && src.startsWith("data:image/jpeg;base64,"))
      .map((src, index) => ({ src, caption: index ? "Winner on the court" : "The winning set" })),
    actual: [["Design & code", CREDITS_AUTHOR], ["Rules reference", "Franklin Sports"],
      ["Map outlines", "Natural Earth"], ["Music", "Tetherball: Official Game Soundtrack"],
      ["3D renderer", "Three.js contributors"]],
  });
}

function tbRenderProfile() {
  const player = tbCharacterForSlot(0);
  const progress = tbProgress();
  $("#profileName").textContent = tbCareer.name || player.name;
  $("#profileHandle").textContent = tbCareer.handle ? "@" + tbCareer.handle : "";
  $("#profileBio").textContent = tbCareer.bio;
  if (!$("#profileCharacter canvas")) $("#profileCharacter").innerHTML = tbFigureSvg(player);
  $("#profileCharacterName").textContent = player.name;
  $("#profileLevel").textContent = "Level " + progress.level;
  $("#profileXP").textContent = progress.current + " / " + progress.next + " XP";
  $("#profileLevelBar").max = progress.next; $("#profileLevelBar").value = progress.current;
  tbRenderProfileExtras();
}

function tbInitCareer() {
  const list = $("#tourCities");
  TB_TOUR.forEach((city, index) => {
    const button = document.createElement("button"); button.type = "button"; button.dataset.index = index;
    const title = document.createElement("span"); title.textContent = city.city;
    button.append(title, document.createElement("small"));
    button.addEventListener("click", () => tbSelectCity(index)); list.append(button);
  });
  $("#tourMapTab").addEventListener("click", () => tbSetTourView("map"));
  $("#tourVenueTab").addEventListener("click", () => tbSetTourView("venue"));
  $("#tbVenueAngles").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-angle]");
    if (!button) return;
    tbVenueAngle = Number(button.dataset.angle);
    if (tbMap) tbMap.orbit = 0;
    for (const angle of $("#tbVenueAngles").querySelectorAll("button")) {
      angle.setAttribute("aria-pressed", String(angle === button));
    }
  });
  $("#tourPrev").addEventListener("click", () => tbSelectCity(tbTourIndex - 1));
  $("#tourNext").addEventListener("click", () => tbSelectCity(tbTourIndex + 1));
  $("#tourPlay").addEventListener("click", tbStartTourMatch);
  $("#tourExplore").addEventListener("click", () => showScreen("explore"));
  $("#exploreBack").addEventListener("click", () => showScreen("campaign"));
  $("#explorePlay").addEventListener("click", tbStartTourMatch);
  $("#profileEdit").addEventListener("click", () => {
    $("#profileNameInput").value = tbCareer.name; $("#profileHandleInput").value = tbCareer.handle; $("#profileBioInput").value = tbCareer.bio;
    const editForm = $("#profileForm");
    editForm.elements.mascot.value = Number.isInteger(tbDetails.mascot) ? String(tbDetails.mascot) : "";
    $("#profileYouTubeInput").value = tbDetails.youtube || "";
    const locked = Boolean(tbDetails.handleChanged && Date.now() - tbDetails.handleChanged < 7 * 86400000);
    $("#profileHandleInput").readOnly = locked;
    $("#profileHandleLock").textContent = locked ? "Available one week after the last change" : "Change once per week";
    $("#profileEditStatus").textContent = "";
    $("#profileEditor").showModal();
  });
  $("#profileForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#profileNameInput").value.trim();
    const handle = $("#profileHandleInput").value.trim().replace(/^@/, "");
    const bio = $("#profileBioInput").value.trim();
    const link = $("#profileYouTubeInput").value.trim();
    const status = $("#profileEditStatus");
    if (![name, handle, bio].every(tbAcceptableProfileText)) {
      status.textContent = "Choose appropriate profile text."; return;
    }
    if (link && !/^https:\/\/(?:www\.)?youtube\.com\/(?:@[^/]+|channel\/[A-Za-z0-9_-]+|c\/[^/]+|user\/[^/]+)\/?$/i.test(link)) {
      status.textContent = "Enter a YouTube channel link."; return;
    }
    if (handle !== tbCareer.handle && tbDetails.handleChanged && Date.now() - tbDetails.handleChanged < 7 * 86400000) {
      status.textContent = "You can change your username once a week."; return;
    }
    if (handle !== tbCareer.handle) tbDetails.handleChanged = Date.now();
    tbCareer.name = name; tbCareer.handle = handle; tbCareer.bio = bio;
    const mascot = event.currentTarget.elements.mascot.value;
    tbDetails.mascot = mascot === "" ? null : Number(mascot);
    tbDetails.youtube = link;
    tbSaveDetails();
    tbSaveCareer(); $("#profileEditor").close(); tbRenderProfile();
  });
  $("#profileCancel").addEventListener("click", () => $("#profileEditor").close());
  $("#profilePlayers").addEventListener("click", () => { state.rosterReturn = "profile"; showScreen("players"); renderRoster(); });
  $("#profileCampaign").addEventListener("click", () => showScreen("campaign"));
  $("#creditsBtn").disabled = !tbCareer.paper;
}
