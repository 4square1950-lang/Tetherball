"use strict";

const TB_SCHOOL_STOPS = new Set([0, 3, 8]);
let tbWalk;

function tbWalkLayout(scene, stop, config = TB_PHYSICS_DEFAULTS, exploring = true) {
  const venue = tbCampaignVenue(stop);
  const school = TB_SCHOOL_STOPS.has(stop);
  const indoor = venue.key === "gym";
  const props = venue.props.filter((item) => !["fence", "woodfence", "schoolwall", "house", "trees", "benches", "swings"].includes(item));
  const environment = createCourt(scene, { ...venue, props }, config);
  const group = environment.group;
  const solids = [], doors = [];
  const wallMeshes = [];
  const finishes = {
    brick: tbStandard(stop === 3 ? 0xb99c76 : stop === 8 ? 0x646e7a : 0x995e48),
    trim: tbStandard(0xd8cfbc), wood: tbStandard(0x7b5540), board: tbStandard(0x29463e),
    glass: tbStandard(0x466579), metal: tbStandard(0x344a55), path: tbStandard(0xaaa297),
    paper: tbStandard(0xf2e7d4), seat: tbStandard(0x456b78), asphalt: tbStandard(0x4c5555)
  };
  const box = (x, z, width, depth, height, material, { base = 0, solid = true, wall = false } = {}) => {
    const mesh = tbBox(group, [width, height, depth], material, [x, base + height / 2, z]);
    if (solid) solids.push({ x, z, width, depth });
    if (wall) wallMeshes.push(mesh);
    return mesh;
  };
  const plank = (x, z, width, depth, material) => box(x, z, width, depth, .02, material, { solid: false });
  const wall = (x, z, width, depth, material = finishes.brick) => box(x, z, width, depth, 8, material, { wall: true });
  const sign = (title, x, y, z, side = 0) => {
    const texture = tbCanvasTexture("walk-sign:" + title, 384, 80, (ctx) => {
      ctx.fillStyle = "#263539"; ctx.fillRect(0, 0, 384, 80);
      ctx.fillStyle = "#f4e6cf"; ctx.font = "bold 30px system-ui";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(title, 192, 40, 352);
    });
    const material = tbMaterial("walk-sign:" + title, () => new THREE.MeshBasicMaterial({ map: texture }));
    tbMesh(group, tbGeometry("walk-sign", () => new THREE.PlaneGeometry(8, 1.67)), material, [x, y, z],
      side ? [.48, .42, 1] : undefined, [0, -side * Math.PI / 2, 0], false);
  };
  const addDoor = (x,z,width,height,rotation=0,direction=1) => {
    doors.push(SportVenueDoors.create(THREE,group,{x,z,width,height,rotation,direction}));
  };
  const seats = [];
  const houses = school ? [-19, 19] : [];
  let teacher;
  if (school) {
    const tile = tbStandard(0x746d64, { map: tbGroundGrain(10), roughness: .92 });
    plank(0, 36, 60, 32, tile);
    for (const side of [-1, 1]) {
      box(side * 17.8, 36, 25.6, 33, .55, finishes.metal, { base: 8.2, solid: false });
    }
    box(0, 36, 10.8, 33, .48, finishes.metal, { base: 8.2, solid: false });
    for (const z of [20, 52]) {
      box(0, z, 9, 3, .31, finishes.metal, { base: 6.21, solid: false, wall: true });
    }
    plank(0, 15, 7.5, 11, finishes.path);
    plank(0, 59, 8, 14, finishes.path);
    plank(0, 69, 80, 7, finishes.asphalt);
    plank(0, 64.9, 80, 1.2, finishes.path);
    plank(0, 73.1, 80, 1.2, finishes.path);
    for (const x of [-5, 5]) plank(x, 69, 2.3, 7, finishes.paper);
    for (const [index, x] of houses.entries()) {
      const cladding = tbStandard(index ? 0x8d8a65 : 0x746b61);
      addDoor(x,76,5.18,5.6,0,-1);
      plank(x, 74.55, 5.4, 2.9, finishes.path);
      plank(x, 82, 16, 12, finishes.wood);
      wall(x - 8, 82, .42, 12, cladding);
      wall(x + 8, 82, .42, 12, cladding);
      wall(x, 88, 16, .45, cladding);
      for (const side of [-1, 1]) {
        wall(x + side * 5.3, 76, 5.4, .43, cladding);
        box(x + side * 5.2, 75.72, 2.4, .12, 2.2, finishes.glass, { base: 2.7, solid: false, wall: true });
        box(x + side * 5.2, 75.62, 2.7, .2, .14, finishes.trim, { base: 2.58, solid: false });
        box(x + side * 4.8, 85.1, 3.2, 2, 1.25, side > 0 ? finishes.seat : finishes.wood);
      }
      box(x, 76, 5.2, .44, 1.4, cladding, { base: 6.6, solid: false, wall: true });
      box(x, 81.9, 16.8, 12.8, .55, finishes.metal, { base: 8, solid: false });
      box(x, 75.75, 6, 1.35, .18, finishes.trim, { base: 6.35, solid: false, wall: true });
      box(x, 85.2, 3.1, 2.1, 1.6, finishes.wood);
      box(x - 4.8, 72.9, .4, .4, 2.5, finishes.metal);
      box(x - 4.8, 72.9, .8, .65, .45, finishes.seat, { base: 2.3, solid: false });
    }
    wall(-30, 36, .6, 32); wall(30, 36, .6, 32);
    for (const z of [20, 52]) {
      addDoor(0,z,6.92,5.58,0,z===20?-1:1);
      wall(-16.75, z, 26.5, .65); wall(16.75, z, 26.5, .65);
      box(0, z, 7, .68, 2.4, finishes.trim, { base: 5.6, solid: false, wall: true });
      for (const side of [-1, 1]) for (let pane = 0; pane < 4; pane += 1) {
        const x = side * (7 + pane * 6);
        box(x, z, 3.2, .84, 3.4, finishes.trim, { base: 2.1, solid: false, wall: true });
        box(x, z, 2.75, .9, 2.93, finishes.glass, { base: 2.32, solid: false });
        box(x, z, .12, .97, 2.93, finishes.trim, { base: 2.32, solid: false });
      }
    }
    for (const side of [-1, 1]) {
      for (const [z, depth] of [[23, 6], [36, 12], [49, 6]]) wall(side * 5.4, z, .38, depth, finishes.trim);
      wall(side * 17.8, 36, 24.8, .36, finishes.trim);
      for (const z of [30, 46]) {
        const roomName = z === 30 ? side < 0 ? "Classroom · Spin Lab" : "Classroom · Match Tactics" : side < 0 ? "Library" : "Equipment room";
        const doorZ = z === 30 ? 28 : 44;
        addDoor(side * 5.4,doorZ,3.92,5.45,Math.PI/2,side);
        sign(roomName, side * 5.18, 7.12, doorZ, side);
        box(side * 5.4, doorZ, .38, 4, .65, finishes.trim, { base: 6.8, solid: false });
        if (z === 30) {
          box(side * 19, 21, 14, .38, 4.2, finishes.board, { base: 2, solid: false });
          const chalk = tbStandard(0xc6c9ab);
          const middle = side * 19;
          const rim = tbMesh(group, tbGeometry("classroom-chalk-circle", () => new THREE.TorusGeometry(1.3, .034, 6, 32)),
            chalk, [middle - 2.1, 4.05, 21.205], undefined, undefined, false);
          rim.scale.x = 1.45;
          box(middle - 2.1, 21.22, .055, .028, 2.55, chalk, { base: 2.8, solid: false });
          box(middle + 2.4, 21.215, 3, .028, .045, chalk, { base: 4.8, solid: false });
          box(middle + 2.4, 21.215, 2.5, .028, .045, chalk, { base: 4.3, solid: false });
          box(middle + 2.4, 21.215, 2.9, .028, .045, chalk, { base: 3.8, solid: false });
          box(side * 19, 23, 7, 2.2, 2.6, finishes.wood);
          for (const row of [27, 32]) for (const offset of [13, 20, 26]) {
            const x = side * offset;
            box(x, row, 3.8, 1.8, 2.2, finishes.wood);
            box(x + .38, row, 1, .75, .04, finishes.paper, { base: 2.2, solid: false });
            box(x, row + 2, 1.6, 1.5, 1.5, finishes.seat);
            box(x, row + 2.64, 1.6, .2, 1.1, finishes.seat, { base: 1.5, solid: false });
            seats.push({ x, z: row + 2 });
          }
        } else if (side < 0) {
          for (const x of [-26, -20, -14]) {
            box(x, 43, 1.4, 6, 5.8, finishes.wood);
            for (let row = 0; row < 3; row += 1) for (let i = 0; i < 9; i += 1) {
              box(x + .58, 40.6 + i * .59, .45, .49, .85 + (i % 3) * .13,
                [finishes.trim, finishes.seat, finishes.board, finishes.brick][(i + row) % 4], { base: .8 + row * 1.6, solid: false });
            }
          }
          box(-19, 49, 6, 2.5, 2.25, finishes.wood);
        } else {
          for (const x of [13, 20, 27]) box(x, 44, 3.6, 2.4, 5, finishes.seat);
          box(20, 49, 11, 1.8, 2, finishes.wood);
        }
      }
    }
    for (const x of [-17, 17]) {
      plank(x, 7, 5, 20, finishes.path);
      box(x, 10, 5.5, 1.3, 1.5, finishes.wood);
      box(x, 10.65, 5.5, .22, 1.2, finishes.wood, { base: 1.5, solid: false });
    }
    sign(stop === 8 ? "Historic Village School" : "Tetherball Academy", 0, 6.8, 52.4);
  } else {
    const floor = indoor ? finishes.wood : finishes.asphalt;
    for (const side of [-1, 1]) {
      plank(side * 24, 0, 20, 53, floor);
      plank(0, side * 20, 28, 12, floor);
    }
    if (indoor) {
      wall(-36, 0, .8, 65); wall(36, 0, .8, 65); wall(0, 32, 72, .8); wall(0, -32, 72, .8);
    }
    for (const [x, z] of [[-19, -6], [19, -6], [-19, 8], [19, 8]]) {
      tbTube(group, .12, 7.8, finishes.metal, [x, 3.9, z], [0, 0, 0], 16);
      solids.push({ x, z, width: .5, depth: .5 });
      const ball = createTetherBall(.38);
      ball.position.set(x + 1.2, 5.2, z + 1); group.add(ball);
      const rope = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 7.75, z), ball.position]);
      const material = tbMaterial("walk-rope", () => new THREE.LineBasicMaterial({ color: 0xe8d7b6 }));
      group.add(new THREE.Line(rope, material));
    }
    for (const x of [-24, 24]) {
      for (let step = 0; step < 3; step += 1) {
        box(x, -20 + step * 2, 14, 2, 1 + step * .8, finishes.seat);
      }
      box(x, 18, 8, 1.4, 1.6, finishes.wood);
    }
  }
  if (!indoor) {
    const back = school ? 94 : 39;
    const front = -38;
    for (const x of [-40, 40]) {
      for (let z = front; z <= back; z += 5) box(x, z, .35, .35, 3.3, finishes.metal);
      for (const y of [.9, 2.5]) box(x, (back + front) / 2, .18, back - front, .14, finishes.metal, { base: y, solid: false });
    }
    for (const z of [front, back]) {
      for (let x = -40; x <= 40; x += 5) box(x, z, .35, .35, 3.3, finishes.metal);
      for (const y of [.9, 2.5]) box(0, z, 80, .18, .14, finishes.metal, { base: y, solid: false });
    }
    const bark = tbStandard(0x5e4938), leaves = tbStandard(0x566847);
    for (let i = 0; i < 24; i += 1) {
      const x = (i % 2 ? 1 : -1) * (33 + (i * 7 % 8) * 1.65);
      const z = -36 + Math.floor(i / 2) * 8;
      box(x, z, .8, .8, 5.8, bark);
      tbSphere(group, 2.45, leaves, [x, 6.6 + (i % 3) * .45, z], [1, 1.22, .9], 12);
    }
  }
  solids.push({ x: 0, z: 0, width: 1, depth: 1 });
  if (!exploring) return environment;
  const ball = createTetherBall(config.ballRadius);
  ball.position.set(.72, .46, 1.05); group.add(ball);
  const material = tbMaterial("walk-rope", () => new THREE.LineBasicMaterial({ color: 0xe8d7b6 }));
  const rope = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, TB_PHYSICS_DEFAULTS.poleHeight, 0),
    new THREE.Vector3(.6, 3.2, 1.17), ball.position
  ]);
  group.add(new THREE.Line(rope, material));
  return { solids, doors, seats, wallMeshes, houses, school, indoor, maxZ: school ? 93 : indoor ? 31 : 38 };
}

function tbWalkBlocked(layout, x, z) {
  const boundsX = layout.indoor ? 35 : 39.3;
  const minZ = layout.indoor ? -31 : -37.3;
  if (Math.abs(x) > boundsX || z < minZ || z > layout.maxZ) return true;
  return layout.doors.some(door => door.blocks(x,z,.58)) || layout.solids.some((item) =>
    Math.abs(item.x - x) < item.width / 2 + .58 && Math.abs(item.z - z) < item.depth / 2 + .58);
}

function tbWalkPose(model, step, moving) {
  const rig = model.userData.rig;
  const stride = moving ? Math.sin(step) * .37 : 0;
  rig.armLeft.rotation.x = .06 - stride * .75;
  rig.armRight.rotation.x = .06 + stride * .75;
  rig.legLeft.rotation.x = stride;
  rig.legRight.rotation.x = -stride;
  rig.legLeft.userData.shin.rotation.x = Math.max(0, -stride) * .45;
  rig.legRight.userData.shin.rotation.x = Math.max(0, stride) * .45;
  model.position.y = .045 + Math.abs(stride) * .07;
}

function tbCampusActors(active, stop) {
  const school = active.layout.school;
  const routes = school ? [
    { label: "School commute", speed: 7.1,
      path: [[-19,81],[-19,75],[-19,70],[-1.8,70],[-1.8,57],[-1.8,29],[-9,28],[-7.2,28],[1.1,28],[1.1,55],[1.1,66],[-19,66],[-19,75],[-19,81]] },
    { label: "Heading home", speed: 6.4, wait: 1.8,
      path: [[2,57],[2,66],[19,66],[19,74],[19,81],[21,82],[19,81],[19,74],[19,70],[2,70],[2,57],[3.5,54],[2,57]] },
    { label: "Recess", speed: 5.2, wait: 1.2,
      path: [[10,17],[15,15],[20,15],[21,6],[17,2],[11.5,4],[11.5,14],[10,17]] },
    { label: "After class", speed: 5.3, wait: 3.8,
      path: [[-11,16],[-14,15],[-19,15],[-22,7],[-17,4],[-11.5,8],[-11,16]] }
  ] : [
    { label: "Court warm-up", speed: 5.4, path: [[-12,15],[-16,12],[-15,2],[-15,-12],[-10,-15],[-7,-13],[-12,-8],[-12,8],[-12,15]] },
    { label: "At the park", speed: 4.8, wait: 2, path: [[26,13],[25,5],[25,-6],[29,-10],[29,7],[26,13]] }
  ];
  return routes.map(({ label, path, speed, wait = 0 }, index) => {
    const roster = TB_ROSTER[(stop * 5 + 11 + index) % TB_ROSTER.length];
    const model = tbCharacterModel(roster);
    model.scale.setScalar(.91 + index * .02);
    model.position.set(path[0][0], .045, path[0][1]);
    model.rotation.y = Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]);
    active.scene.add(model);
    return { model, label, name: roster.name, path, speed, pause: wait, node: 1, stride: 0 };
  });
}

function tbAnimateCampus(active, dt, time) {
  for (const actor of active.actors) {
    const { model, path } = actor;
    const p = model.position;
    const [x, z] = path[actor.node];
    const dx = x - p.x, dz = z - p.z;
    const distance = Math.hypot(dx, dz);
    const stride = Math.min(distance, actor.speed * dt);
    let moving = false;
    if (actor.pause > 0) actor.pause = Math.max(0, actor.pause - dt);
    else if (distance < .09) {
      actor.node = (actor.node + 1) % path.length;
      if (actor.node === 0 || x === 19 && z === 81 || x === -9 && z === 28) actor.pause = 1.8;
    } else {
      const nextX = p.x + dx * stride / distance, nextZ = p.z + dz * stride / distance;
      if (Math.hypot(nextX - active.player.position.x, nextZ - active.player.position.z) > 1.35) {
        p.x = nextX; p.z = nextZ;
        model.rotation.y = Math.atan2(dx, dz);
        actor.stride += dt * actor.speed * 1.7;
        moving = true;
      }
    }
    tbWalkPose(model, actor.stride, moving);
    model.userData.rig.head.rotation.y = moving ? 0 : Math.sin(time * .0015 + actor.node) * .23;
  }
}

function tbWalkOpen() {
  const stop = tbTourIndex;
  const city = TB_TOUR[stop];
  $("#exploreTitle").textContent = city.park;
  $("#exploreCity").textContent = city.city + ", " + city.region;
  $("#explorePlay").disabled = tbTourStatus(stop) === "Locked";
  $("#explorePlay").title = $("#explorePlay").disabled ? "Win the previous stop to play" : "";
  const host = $("#exploreCanvas");
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch {
    $("#exploreLocation").textContent = "3D view unavailable";
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(57, 1, .12, 250);
  const layout = tbWalkLayout(scene, stop);
  const player = tbCharacterModel(tbCharacterForSlot(0));
  const active = { renderer, camera, scene, layout, player, yaw: 0, keys: new Set(), events: new AbortController(), frame: 0, time: 0, step: 0, w: 0, h: 0 };
  tbWalk = active;
  player.position.set(0, .045, layout.school ? 58 : 23);
  player.rotation.y = Math.PI;
  scene.add(player);
  active.actors = tbCampusActors(active, stop);
  $("#exploreHint").textContent = layout.school
    ? "WASD / arrows · drag to look · school on one side, homes across the street"
    : "WASD / arrows · drag to look · E at the court to play";
  if (layout.school) {
    const teacher = tbCharacterModel(TB_ROSTER[(stop + 17) % TB_ROSTER.length]);
    teacher.position.set(-22, .045, 24.8); scene.add(teacher);
    layout.solids.push({ x: -22, z: 24.8, width: 1.2, depth: 1.1 });
    const occupied = layout.seats.filter((_, i) => i % 3 !== 1);
    active.teacher = teacher;
    active.students = occupied.map(({ x, z }, index) => {
      const model = tbCharacterModel(TB_ROSTER[(index + 2 + stop * 3) % TB_ROSTER.length]);
      const { legLeft, legRight } = model.userData.rig;
      for (const leg of [legLeft, legRight]) { leg.rotation.x = -1.33; leg.userData.shin.rotation.x = 1.42; }
      model.position.set(x, -1.03, z - .18);
      model.rotation.y = Math.PI;
      scene.add(model);
      return model;
    });
  }
  const signal = active.events.signal;
  const map = $("#exploreMinimap"), paint = map.getContext("2d");
  const cameraToggle = $("#exploreCamera");
  cameraToggle.textContent = "First person";
  cameraToggle.addEventListener("click",()=>{
    active.firstPerson=!active.firstPerson;
    cameraToggle.textContent=active.firstPerson?"Third person":"First person";
  },{signal});
  function drawMap(p){
    const sx=x=>(x+40)*2, sz=z=>(z+38)*160/(layout.maxZ+38);
    paint.fillStyle="#192a29";paint.fillRect(0,0,160,160);
    paint.fillStyle="#647c71";
    for(const solid of layout.solids) if(solid.width>5||solid.depth>5)
      paint.fillRect(sx(solid.x-solid.width/2),sz(solid.z-solid.depth/2),solid.width*2,solid.depth*160/(layout.maxZ+38));
    paint.strokeStyle="#ddc784";paint.beginPath();paint.arc(sx(0),sz(0),14,0,Math.PI*2);paint.stroke();
    paint.fillStyle="#e9d69b";
    for(const actor of active.actors) paint.fillRect(sx(actor.model.position.x)-1,sz(actor.model.position.z)-1,3,3);
    paint.fillStyle="#77e5ec";paint.beginPath();paint.arc(sx(p.x),sz(p.z),4,0,Math.PI*2);paint.fill();
  }
  function talkTo(actor){
    const dialog=$("#exploreTalk"), line=actor.label==="School commute"?"Class is down the hall. The court is behind the school.":"The next match starts at the court. See you there!";
    $("#exploreTalkName").textContent=actor.name;
    $("#exploreTalkLine").textContent=line;
    active.keys.clear();
    dialog.showModal();
  }
  const mapKey = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right" };
  window.addEventListener("keydown", (event) => {
    if ($("#matchBriefing").open || $("#exploreTalk").open) { active.keys.clear(); return; }
    if(event.code==="KeyE"&&!event.repeat){
      const near=active.actors.filter(actor=>actor.model.position.distanceTo(player.position)<4).sort((a,b)=>a.model.position.distanceTo(player.position)-b.model.position.distanceTo(player.position))[0];
      if(near){talkTo(near);return;}
    }
    if (event.code === "KeyE" && !event.repeat && Math.hypot(player.position.x, player.position.z) < 12) {
      if (!$("#explorePlay").disabled) tbStartTourMatch();
      return;
    }
    if (event.code === "Escape") { event.preventDefault(); showScreen("campaign"); return; }
    const key = mapKey[event.code];
    if (!key) return;
    event.preventDefault(); active.keys.add(event.code);
  }, { signal });
  window.addEventListener("keyup", (event) => active.keys.delete(event.code), { signal });
  window.addEventListener("blur", () => active.keys.clear(), { signal });
  host.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    host.setPointerCapture(event.pointerId);
    active.drag = event.clientX;
  }, { signal });
  host.addEventListener("pointermove", (event) => {
    if (active.drag === undefined) return;
    active.yaw -= (event.clientX - active.drag) * .008;
    active.drag = event.clientX;
  }, { signal });
  host.addEventListener("lostpointercapture", () => { active.drag = undefined; }, { signal });
  document.querySelectorAll("[data-walk]").forEach((button) => {
    const direction = button.dataset.walk;
    button.addEventListener("pointerdown", (event) => { button.setPointerCapture(event.pointerId); active.keys.add(direction); }, { signal });
    button.addEventListener("lostpointercapture", () => active.keys.delete(direction), { signal });
  });
  const sight = new THREE.Vector3(), offset = new THREE.Vector3(), candidate = new THREE.Vector3();
  const direction = new THREE.Vector3(), ray = new THREE.Raycaster();
  const cameraClearance = (vector) => {
    const length = vector.length();
    ray.set(sight, direction.copy(vector).normalize());
    ray.far = length;
    const wall = ray.intersectObjects(layout.wallMeshes, false)[0];
    return wall ? Math.max(.12, wall.distance - .45) : length;
  };
  const tick = (time) => {
    active.frame = requestAnimationFrame(tick);
    const dt = Math.min(.05, (time - active.time) / 1000);
    active.time = time;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (w !== active.w || h !== active.h) {
      active.w = w; active.h = h; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
    }
    const buttons = new Set($("#matchBriefing").open ? [] : [...active.keys].map((key) => mapKey[key] || key));
    const side = Number(buttons.has("right")) - Number(buttons.has("left"));
    const forward = Number(buttons.has("down")) - Number(buttons.has("up"));
    const distance = dt * 11 / (Math.hypot(side, forward) || 1);
    const sin = Math.sin(active.yaw), cos = Math.cos(active.yaw);
    const dx = (side * cos + forward * sin) * distance;
    const dz = (forward * cos - side * sin) * distance;
    const p = player.position;
    for(const door of layout.doors)door.update([p,...active.actors.map(actor=>actor.model.position)],dt);
    const oldX = p.x, oldZ = p.z;
    const blocked = (x, z) => tbWalkBlocked(layout, x, z) ||
      active.actors.some(({ model }) => Math.hypot(model.position.x - x, model.position.z - z) < 1.25);
    if (!blocked(p.x + dx, p.z)) p.x += dx;
    if (!blocked(p.x, p.z + dz)) p.z += dz;
    const moving = p.x !== oldX || p.z !== oldZ;
    if (moving) player.rotation.y = Math.atan2(dx, dz);
    active.step += moving ? dt * 12 : 0;
    tbWalkPose(player, active.step, moving);
    if (!$("#matchBriefing").open) tbAnimateCampus(active, dt, time);
    if (active.teacher) {
      active.teacher.userData.rig.armRight.rotation.x = -.65 + Math.sin(time * .0016) * .38;
      active.teacher.userData.rig.head.rotation.y = Math.sin(time * .001) * .3;
    }
    for (const [i, student] of (active.students || []).entries()) {
      const r = student.userData.rig;
      r.head.rotation.y = Math.sin(time * .0013 + i) * .16;
      r.armRight.rotation.x = -.83 + Math.sin(time * .004 + i) * .075;
      r.armLeft.rotation.x = -.79;
      r.foreRight.rotation.x = -.89;
      r.foreLeft.rotation.x = -.84;
    }
    const inside = layout.school && p.z > 20 && p.z < 52 && Math.abs(p.x) < 30;
    const inHouse = layout.houses.some((x) => Math.abs(p.x - x) < 8 && p.z > 76 && p.z < 88);
    const area = inside
      ? Math.abs(p.x) < 5.4 ? "School corridor" : p.z < 36 ? "Classroom" : p.x < 0 ? "Library" : "Equipment room"
      : Math.hypot(p.x, p.z) < 12 ? "Match court" : layout.school ? inHouse ? "Neighborhood home" : p.z > 64 ? "Neighborhood" : p.z > 52 ? "School entrance" : "Backyard" : "Practice grounds";
    if (active.area !== area) { active.area = area; $("#exploreLocation").textContent = area; }
    drawMap(p);
    sight.set(p.x, 3.45, p.z);
    if(active.firstPerson){
      player.visible=false;
      camera.position.copy(sight);
      camera.lookAt(p.x-sin*9,sight.y,p.z-cos*9);
      if(camera.fov!==69){camera.fov=69;camera.updateProjectionMatrix();}
      renderer.render(scene,camera);return;
    }
    offset.set(sin * 11, 4.3, cos * 11);
    let clearance = cameraClearance(offset);
    if (clearance < 6.5) {
      for (const angle of [.65, -.65, 1.12, -1.12, 1.85, -1.85, 2.55, -2.55, Math.PI]) {
        const orbit = active.yaw + angle;
        candidate.set(Math.sin(orbit) * 10, 3.6, Math.cos(orbit) * 10);
        const available = cameraClearance(candidate);
        if (available > clearance + .55) {
          clearance = available;
          offset.copy(candidate);
        }
        if (clearance >= 7.5) break;
      }
    }
    offset.setLength(clearance);
    const fov = clearance < 6 ? 68 : 57;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    player.visible = clearance >= 2.1;
    camera.position.copy(sight).add(offset); camera.lookAt(sight);
    renderer.render(scene, camera);
  };
  active.frame = requestAnimationFrame(tick);
}

function tbWalkClose() {
  if (!tbWalk) return;
  cancelAnimationFrame(tbWalk.frame);
  tbWalk.events.abort();
  tbWalk.renderer.dispose();
  tbWalk.renderer.domElement.remove();
  tbWalk = undefined;
}
