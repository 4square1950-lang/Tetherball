/*
 * Tetherball model kit.
 *
 * Pole, ball, rope and every player are built here out of primitives so the
 * whole game ships as a single download. Geometry, materials and canvas
 * textures are cached by key because a court builds two full bodies plus the
 * playground and would otherwise churn throwaway buffers on every serve.
 *
 * Players expose `userData.rig`: named groups for the hips, torso, head, arms,
 * forearms and legs. Movement, swings and jumps pose those groups. The arms are
 * a clean two-link chain down the local -Y axis, which is what lets `tbSolveArm`
 * put a hand exactly where the strike collider says it is.
 */

const TB_SKIN_TONES = [0xf3cba4, 0xe3b085, 0xc98d68, 0xab7047, 0x8a5636, 0x63402c];
const TB_HAIR_TONES = [0x171513, 0x2f231c, 0x4a2d22, 0x6a4528, 0x9a6b3e, 0xd6bb84, 0xa8462a, 0x8d9296];
const TB_HAIR_STYLES = ["short", "flow", "buzz", "curls", "bun", "ponytail", "braids", "afro"];
/* Iris colours. Brown first, because it is what most eyes are. */
const TB_EYE_TONES = [0x4a3b2f, 0x2f2620, 0x6b4a2c, 0x4d6b52, 0x3f6a86, 0x5c6b74];

/* Player build: a 5.7 ft body with a 2.1 ft arm, so a standing reach tops out
   around 7.4 ft to the middle of the ball and a jump adds another 0.9 ft. That
   is deliberately short of the 9.4 ft the ball reaches on a fully wound rope --
   the last turn or so is meant to be out of reach. */
const TB_BODY = {
  height: 5.55,           // ground to the crown, with headY below
  hipY: 2.72,
  torsoY: 2.72,
  shoulderY: 4.28,
  shoulderX: .65,
  headY: 2.38,
  armUpper: 1.12,
  armFore: .98,
  handRadius: .32,
  jumpReach: .9,
  /* Chest radius plus clearance. Nothing on an arm may be aimed inside this. */
  bodyRadius: .78
};

const tbGeometryCache = new Map();
const tbMaterialCache = new Map();
const tbTextureCache = new Map();

function tbGeometry(key, factory) {
  if (!tbGeometryCache.has(key)) tbGeometryCache.set(key, factory());
  return tbGeometryCache.get(key);
}

function tbMaterial(key, factory) {
  if (!tbMaterialCache.has(key)) tbMaterialCache.set(key, factory());
  return tbMaterialCache.get(key);
}

function tbStandard(color, options = {}) {
  return tbMaterial(`standard:${color}:${JSON.stringify(options)}`, () =>
    new THREE.MeshStandardMaterial({ color, roughness: .78, ...options }));
}

function tbCanvasTexture(key, width, height, paint, options = {}) {
  if (tbTextureCache.has(key)) return tbTextureCache.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if ("colorSpace" in texture) texture.colorSpace = THREE.SRGBColorSpace;
  else texture.encoding = THREE.sRGBEncoding;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  if (options.repeat) texture.repeat.set(options.repeat[0], options.repeat[1]);
  texture.anisotropy = 4;
  tbTextureCache.set(key, texture);
  return texture;
}

function tbHex(color) {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Deterministic pseudo-random, so a given player always looks the same. */
function tbRandom(seed) {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

/* ------------------------------------------------------------ mesh helpers */

function tbMesh(parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], cast = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = cast;
  parent.add(mesh);
  return mesh;
}

function tbBox(parent, size, material, position, rotation = [0, 0, 0], cast = true) {
  const key = `box:${size.join(",")}`;
  return tbMesh(parent, tbGeometry(key, () => new THREE.BoxGeometry(size[0], size[1], size[2])),
    material, position, [1, 1, 1], rotation, cast);
}

function tbSphere(parent, radius, material, position, scale = [1, 1, 1], segments = 16, cast = true) {
  const key = `sphere:${radius}:${segments}`;
  return tbMesh(parent, tbGeometry(key, () => new THREE.SphereGeometry(radius, segments, Math.max(8, segments / 2))),
    material, position, scale, [0, 0, 0], cast);
}

function tbTube(parent, radius, height, material, position, rotation = [0, 0, 0], segments = 14) {
  const key = `tube:${radius}:${height}:${segments}`;
  return tbMesh(parent, tbGeometry(key, () => new THREE.CylinderGeometry(radius, radius, height, segments)),
    material, position, [1, 1, 1], rotation);
}

/** A limb built straight down the local -Y axis, ready to be posed by rotation. */
function tbBoneDown(parent, length, topRadius, bottomRadius, material, segments = 10) {
  const key = `bone:${length}:${topRadius}:${bottomRadius}:${segments}`;
  const geometry = tbGeometry(key, () => {
    const shape = new THREE.CylinderGeometry(topRadius, bottomRadius, length, segments, 1, false);
    shape.translate(0, -length / 2, 0);
    return shape;
  });
  return tbMesh(parent, geometry, material);
}

/**
 * Revolve a profile of [radius, height] pairs into a solid. Points must run
 * bottom to top: that order is what makes the generated normals face outward,
 * and a profile listed top-down renders inside-out.
 */
function tbLathe(key, points, segments = 18) {
  return tbGeometry(`lathe:${key}`, () => {
    const geometry = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segments);
    geometry.computeVertexNormals();
    return geometry;
  });
}

/**
 * A tapered capsule running from y=0 down to y=-length, domed at both ends.
 *
 * This is the shape every limb is made of. A plain cylinder cannot taper *and*
 * cap, so the old limbs showed a hard disc at each joint and read as lengths of
 * pipe; a dome that meets the shaft tangentially hides the joint entirely, and
 * the taper is what makes a forearm look like a forearm.
 */
function tbTaperedCapsule(length, topRadius, bottomRadius, segments = 16, rings = 4) {
  const points = [];
  const bottomDome = bottomRadius * .88;
  const topDome = topRadius * .88;
  for (let index = 0; index <= rings; index += 1) {
    const angle = (index / rings) * (Math.PI / 2);
    points.push([Math.sin(angle) * bottomRadius, -length - Math.cos(angle) * bottomDome]);
  }
  points.push([topRadius, 0]);
  for (let index = 1; index <= rings; index += 1) {
    const angle = (index / rings) * (Math.PI / 2);
    points.push([Math.cos(angle) * topRadius, Math.sin(angle) * topDome]);
  }
  return points;
}

/** A limb down local -Y, as a tapered capsule. Poses by rotation like tbBoneDown. */
function tbLimbDown(parent, length, topRadius, bottomRadius, material, segments = 16) {
  const key = `limb:${length}:${topRadius}:${bottomRadius}:${segments}`;
  return tbMesh(parent, tbLathe(key, tbTaperedCapsule(length, topRadius, bottomRadius, segments), segments), material);
}

/**
 * Squash a mesh on Z. Bodies are wider than they are deep -- a torso revolved as
 * a circle reads as a barrel from every angle, and flattening it front-to-back is
 * the single change that most makes the silhouette look human.
 */
function tbOval(mesh, depth = .82) {
  mesh.scale.z *= depth;
  return mesh;
}

/* ------------------------------------------------------------- the tetherball */

/** Classic tetherball: bright yellow shell with red bands and a stamped panel. */
function tbBallTexture(primary = "#f6c516", band = "#d8352a") {
  return tbCanvasTexture(`ball:${primary}:${band}`, 512, 256, (context, width, height) => {
    context.fillStyle = primary;
    context.fillRect(0, 0, width, height);

    /* Two seam bands around the equator, plus polar caps. */
    context.fillStyle = band;
    context.fillRect(0, height * .44, width, height * .025);
    context.fillRect(0, height * .535, width, height * .025);
    context.fillStyle = "rgba(0,0,0,.16)";
    context.fillRect(0, height * .492, width, height * .016);

    /* Stitched vertical seams. */
    context.strokeStyle = "rgba(120,72,10,.4)";
    context.lineWidth = 1.6;
    for (let index = 0; index < 6; index += 1) {
      const x = (index / 6) * width + 12;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }

    /* Wordmark on two opposite panels. */
    context.save();
    context.translate(width * .25, height * .27);
    context.fillStyle = "#2b1608";
    context.font = "bold 44px Impact, Arial Black, sans-serif";
    context.textAlign = "center";
    context.fillText("TETHER", 0, 0);
    context.font = "bold 26px Impact, Arial Black, sans-serif";
    context.fillText("OFFICIAL", 0, 30);
    context.restore();
    context.save();
    context.translate(width * .75, height * .78);
    context.rotate(Math.PI);
    context.fillStyle = "#2b1608";
    context.font = "bold 44px Impact, Arial Black, sans-serif";
    context.textAlign = "center";
    context.fillText("TETHER", 0, 0);
    context.restore();

    /* Scuffs so it reads as a used playground ball. */
    for (let index = 0; index < 420; index += 1) {
      context.fillStyle = `rgba(255,255,255,${Math.random() * .1})`;
      context.fillRect(Math.random() * width, Math.random() * height, 3, 2);
    }
  });
}

function createTetherBall(radius = .29, colours = {}) {
  const texture = tbBallTexture(colours.primary || "#f6c516", colours.band || "#d8352a");
  const material = tbMaterial(`ballmat:${colours.primary}:${colours.band}`, () =>
    new THREE.MeshStandardMaterial({ map: texture, roughness: .62, metalness: .03 }));
  const ball = new THREE.Mesh(
    tbGeometry(`ballgeo:${radius}`, () => new THREE.SphereGeometry(radius, 48, 32)),
    material
  );
  ball.castShadow = true;
  /* The eyelet the rope is knotted through. */
  const eyelet = new THREE.Mesh(
    tbGeometry("eyelet", () => new THREE.TorusGeometry(.055, .018, 8, 16)),
    tbStandard(0xb9c2c6, { roughness: .38, metalness: .7 })
  );
  eyelet.position.y = radius * .98;
  eyelet.rotation.x = Math.PI / 2;
  eyelet.scale.setScalar(Math.min(1, radius / .43));
  ball.add(eyelet);
  ball.userData.eyelet = eyelet;
  ball.userData.up = new THREE.Vector3(0, 1, 0);
  ball.userData.tether = new THREE.Vector3();
  return ball;
}

/**
 * A ball trail. Cheap ghosts rather than a post-process blur, because the ball
 * has to stay perfectly readable while it is doing 40 ft/s two feet from a pole.
 */
function createBallTrail(radius = .29, count = 9) {
  const group = new THREE.Group();
  const ghosts = [];
  for (let index = 0; index < count; index += 1) {
    const fade = 1 - index / count;
    const mesh = new THREE.Mesh(
      tbGeometry(`trailgeo:${radius}`, () => new THREE.SphereGeometry(radius * .94, 14, 10)),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, depthWrite: false })
    );
    mesh.userData.fade = fade;
    mesh.visible = false;
    group.add(mesh);
    ghosts.push(mesh);
  }
  group.userData.ghosts = ghosts;
  group.userData.cursor = 0;
  group.userData.history = ghosts.map(() => new THREE.Vector3());
  return group;
}

/** Push the current ball position into the trail and fade the tail out. */
function updateBallTrail(trail, position, speed) {
  const ghosts = trail.userData.ghosts;
  const strength = Math.min(1, Math.max(0, (speed - 9) / 26));
  trail.userData.cursor = (trail.userData.cursor + 1) % ghosts.length;
  trail.userData.history[trail.userData.cursor].copy(position);
  for (let index = 0; index < ghosts.length; index += 1) {
    const slot = (trail.userData.cursor - index + ghosts.length * 2) % ghosts.length;
    const ghost = ghosts[index];
    ghost.position.copy(trail.userData.history[slot]);
    const opacity = strength * ghost.userData.fade * .34;
    ghost.material.opacity = opacity;
    ghost.visible = opacity > .01;
    const shrink = .55 + ghost.userData.fade * .45;
    ghost.scale.setScalar(shrink);
  }
}

/* ------------------------------------------------------------------- the pole */

function tbPoleTexture() {
  return tbCanvasTexture("pole", 64, 512, (context, width, height) => {
    const gradient = context.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, "#5c666d");
    gradient.addColorStop(.28, "#c9d3d8");
    gradient.addColorStop(.52, "#eef4f6");
    gradient.addColorStop(.78, "#9aa5ac");
    gradient.addColorStop(1, "#4d565c");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 260; index += 1) {
      context.fillStyle = `rgba(40,50,58,${Math.random() * .2})`;
      context.fillRect(Math.random() * width, Math.random() * height, 1, Math.random() * 22);
    }
    /* A couple of dents and a scuff band where the ball keeps clipping it. */
    context.fillStyle = "rgba(70,80,88,.3)";
    context.fillRect(0, height * .58, width, 26);
  });
}

/**
 * The pole: a galvanised post with a ground sleeve, a swivel ring at the top and
 * a height decal. `userData.ring` is where the rope is anchored.
 */
function createPole(config) {
  const group = new THREE.Group();
  const metal = tbMaterial("polemetal", () => new THREE.MeshStandardMaterial({
    map: tbPoleTexture(), roughness: .34, metalness: .74
  }));
  const dark = tbStandard(0x2b3238, { roughness: .6, metalness: .3 });
  const trim = tbStandard(0xd8352a, { roughness: .5 });

  const post = tbMesh(group, tbGeometry(`post:${config.poleRadius}:${config.poleHeight}`, () => {
    const shape = new THREE.CylinderGeometry(config.poleRadius, config.poleRadius * 1.05, config.poleHeight, 24, 1, false);
    shape.translate(0, config.poleHeight / 2, 0);
    return shape;
  }), metal);
  post.receiveShadow = true;
  group.userData.post = post;

  /* Ground sleeve and a concrete collar. */
  tbTube(group, config.poleRadius * 1.6, .5, dark, [0, .25, 0], [0, 0, 0], 20);
  tbMesh(group, tbGeometry("collar", () => new THREE.CylinderGeometry(.62, .74, .16, 26)),
    tbStandard(0x9c9689, { roughness: .95 }), [0, .08, 0]);

  /* Swivel ring at the top; the rope hangs off this. */
  const ring = new THREE.Group();
  ring.position.y = config.poleHeight;
  group.add(ring);
  tbMesh(ring, tbGeometry("cap", () => new THREE.SphereGeometry(config.poleRadius * 1.35, 16, 10)),
    dark, [0, .02, 0]);
  tbMesh(ring, tbGeometry("swivel", () => new THREE.TorusGeometry(.1, .028, 8, 18)),
    tbStandard(0xc6cfd4, { roughness: .3, metalness: .8 }), [0, -.1, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  group.userData.ring = ring;

  /* Two trim bands, useful for reading how high the coil has climbed. */
  [config.poleHeight * .62, config.poleHeight * .35].forEach((y) => {
    tbTube(group, config.poleRadius * 1.09, .12, trim, [0, y, 0], [0, 0, 0], 20);
  });

  group.userData.height = config.poleHeight;
  return group;
}

/* -------------------------------------------------------------- the rope mesh */

/**
 * A tube whose vertices are rewritten every frame from `tbRopePoints`. The ring
 * count and the index buffer are fixed at build time, so the coil can grow to
 * seven turns and back down to nothing without a single allocation.
 */
function createRopeMesh(rings = 84, sides = 6, radius = .022) {
  const positions = new Float32Array(rings * sides * 3);
  const indices = [];
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      const a = ring * sides + side;
      const b = ring * sides + next;
      const c = (ring + 1) * sides + side;
      const d = (ring + 1) * sides + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, tbStandard(0xf0ead6, { roughness: .95 }));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.userData = {
    rings, sides, radius,
    points: Array.from({ length: rings }, () => new THREE.Vector3()),
    tangent: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    binormal: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0)
  };
  return mesh;
}

/** Sweep a circle along the sampled centreline, one frame's worth of rope. */
function updateRopeMesh(mesh, sim, ball) {
  const data = mesh.userData;
  tbRopePoints(sim, data.points);
  if (ball) {
    const last = data.points[data.rings - 1];
    const towardRope = ball.userData.tether.subVectors(data.points[data.rings - 2], last);
    if (towardRope.lengthSq() > 1e-8) {
      towardRope.normalize();
      ball.quaternion.setFromUnitVectors(ball.userData.up, towardRope);
      ball.rotateY(ball.userData.spin || 0);
      const eyeletHeight = ball.userData.eyelet.position.y;
      for (let index = data.rings - 1; index > 1; index -= 1) {
        const point = data.points[index];
        const weight = 1 - point.distanceTo(sim.position) / (eyeletHeight * 3);
        if (weight <= 0) break;
        point.addScaledVector(towardRope, eyeletHeight * weight);
      }
    }
  }
  const positions = mesh.geometry.attributes.position.array;
  const { rings, sides, radius, tangent, normal, binormal, up } = data;

  for (let ring = 0; ring < rings; ring += 1) {
    const point = data.points[ring];
    const ahead = data.points[Math.min(rings - 1, ring + 1)];
    const behind = data.points[Math.max(0, ring - 1)];
    tangent.subVectors(ahead, behind);
    if (tangent.lengthSq() < 1e-10) tangent.set(0, -1, 0);
    tangent.normalize();
    normal.copy(up);
    if (Math.abs(tangent.dot(normal)) > .95) normal.set(1, 0, 0);
    binormal.crossVectors(tangent, normal).normalize();
    normal.crossVectors(binormal, tangent).normalize();
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const cos = Math.cos(angle) * radius;
      const sin = Math.sin(angle) * radius;
      const offset = (ring * sides + side) * 3;
      positions[offset] = point.x + normal.x * cos + binormal.x * sin;
      positions[offset + 1] = point.y + normal.y * cos + binormal.y * sin;
      positions[offset + 2] = point.z + normal.z * cos + binormal.z * sin;
    }
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}

/* ---------------------------------------------------------------- the players */

function tbShirtTexture(primary, secondary, number, label) {
  return tbCanvasTexture(`shirt:${primary}:${secondary}:${number}:${label}`, 256, 256, (context, width, height) => {
    context.fillStyle = tbHex(primary);
    context.fillRect(0, 0, width, height);
    const fabric = context.createLinearGradient(0, 0, 0, height);
    fabric.addColorStop(0, "rgba(255,255,255,.07)");
    fabric.addColorStop(1, "rgba(7,11,19,.27)");
    context.fillStyle = fabric;
    context.fillRect(0, 0, width, height);
    context.fillStyle = "rgba(235,233,226,.15)";
    for (let y = 2; y < height; y += 5) {
      for (let x = (y % 2) * 3; x < width; x += 6) context.fillRect(x, y, 2, 1);
    }
    context.fillStyle = tbHex(secondary);
    context.fillRect(0, height * .74, width, height * .046);
    context.fillRect(0, 0, width, height * .1);
    context.fillStyle = "rgba(255,255,255,.16)";
    context.fillRect(width * .46, 0, width * .08, height);
    context.fillStyle = tbHex(secondary);
    context.font = "bold 96px Impact, Arial Black, sans-serif";
    context.textAlign = "center";
    context.fillText(String(number), width * .5, height * .58);
    if (label) {
      context.font = "bold 30px Impact, Arial Black, sans-serif";
      context.fillText(label, width * .5, height * .22);
    }
  });
}

/** One continuous skull, with features placed on its actual surface. */
function tbBuildFace(head, { skin, hair, hairStyle, seed = 0, eyeTone = 0x4a3b2f, referenceKit = false }) {
  const random = tbRandom(seed + 3);
  const profile = Math.floor(random() * 5);
  const jaw = Math.floor(random() * 5);
  const width = .287 + profile * .009;
  const height = .328, depth = .292, centerY = .042;
  const taper = (y) => 1 - (.08 + jaw * .026) * Math.min(1, Math.max(0, (centerY - y) / .25));
  const surface = (x, y) => depth * Math.sqrt(Math.max(0, 1 - (x / (width * taper(y))) ** 2 - ((y - centerY) / height) ** 2));
  const skull = tbGeometry("skull:" + profile + ":" + jaw, () => {
    const shape = new THREE.SphereGeometry(1, 34, 24);
    const points = shape.attributes.position;
    for (let index = 0; index < points.count; index += 1) {
      const y = points.getY(index) * height + centerY;
      points.setXYZ(index, points.getX(index) * width * taper(y), y, points.getZ(index) * depth);
    }
    shape.computeVertexNormals();
    return shape;
  });
  tbMesh(head, skull, skin);
  const lip = tbStandard(new THREE.Color(skin.color).lerp(new THREE.Color(0x792f36), .31).getHex(), { roughness: .67 });
  const eyeWhite = tbStandard(0xf7f0e8, { roughness: .46 });
  const iris = tbStandard(eyeTone, { roughness: .4 });
  const pupil = tbStandard(0x121419, { roughness: .3 });
  const glint = tbStandard(0xffffff, { roughness: .2 });
  const spacing = .088 + random() * .019;
  const eyeY = .04 + random() * .016;
  for (const side of [-1, 1]) {
    const x = side * spacing;
    const eye = new THREE.Group();
    eye.position.set(x, eyeY, surface(x, eyeY) + .007);
    eye.rotation.y = side * .26;
    if (referenceKit) eye.scale.set(1, .73, .66);
    head.add(eye);
    tbSphere(eye, .048, lip, [0, .004, 0], [1.08, .76, .48], 16, false);
    tbSphere(eye, .045, eyeWhite, [0, 0, .008], [1, .71, .52], 16, false);
    tbSphere(eye, .027, iris, [0, -.001, .028], [1, 1, .35], 14, false);
    tbSphere(eye, .012, pupil, [0, -.001, .036], [1, 1, .4], 12, false);
    tbSphere(eye, .006, glint, [-.008, .008, .042], [1, 1, .55], 8, false);
    const browY = eyeY + .062;
    tbSphere(head, .052, hair, [x, browY, surface(x, browY) + .006], [1, .18, .24], 14, false)
      .rotation.set(0, side * .31, side * (.08 + jaw * .04));
    tbSphere(head, .064, skin, [side * (width - .012), -.03, -.018], [.52, 1.14, .83], 12);
    tbSphere(head, .032, lip, [side * (width + .012), -.03, .012], [.34, 1, .46], 10, false);
  }
  const noseY = -.042;
  tbSphere(head, .034, skin, [0, -.013, surface(0, -.013)], [.69, 1.44, 1], 14, false);
  tbSphere(head, .036 + profile * .003, skin, [0, noseY, surface(0, noseY) + .018], [1, .72, .95], 16, false);
  const mouthShape = tbGeometry("curved-mouth", () => {
    const shape = new THREE.Shape();
    shape.moveTo(-1, .35);
    shape.quadraticCurveTo(0, -.55, 1, .35);
    shape.quadraticCurveTo(.5, -.75, 0, -.78);
    shape.quadraticCurveTo(-.5, -.75, -1, .35);
    return new THREE.ShapeGeometry(shape, 12);
  });
  const mouthY = -.137;
  const mouthZ = surface(0, mouthY) + .006;
  const mouthWidth = .059 + random() * .015;
  tbSphere(head, mouthWidth, lip, [0, mouthY - .007, mouthZ - .004], [1.08, .29, .21], 16, false);
  tbMesh(head, mouthShape, tbStandard(0x471f26, { roughness: .75 }),
    [0, mouthY, mouthZ + .011], [mouthWidth, .018 + random() * .014, 1], [0, 0, 0], false);
  tbBuildHair(head, { hair, hairStyle, random, width, referenceKit });
}

/**
 * Hair, styled. Each style starts from the same skull-hugging cap so the hairline
 * sits in the right place, then adds its own mass; the cap alone is "short".
 */
function tbBuildHair(head, { hair, hairStyle, random, width, referenceKit }) {
  const buzz = hairStyle === "buzz";
  const scaleX = width / .292;
  const hairline = Math.PI * (referenceKit ? .39 : .428);
  tbMesh(head, tbGeometry("haircap:" + buzz + ":" + referenceKit, () =>
    {
      const shape = new THREE.SphereGeometry(buzz ? .323 : .335, 32, 18, 0, Math.PI * 2, 0, hairline);
      const points = shape.attributes.position;
      for (let index = 0; index < points.count; index += 1) {
        const x = points.getX(index), y = points.getY(index), z = points.getZ(index);
        const sweep = Math.cos(Math.atan2(x, z) * 3 + .62);
        const edge = Math.min(1, Math.max(0, (.224 - y) / .15));
        points.setY(index, y + sweep * edge * (buzz ? .008 : .024));
      }
      shape.computeVertexNormals();
      return shape;
    }
  ), hair, [0, .041, -.012], [scaleX, 1.065, .96]);
  // Rear hemisphere, so the nape has coverage and the eyes stay clear.
  tbMesh(head, tbGeometry("rear-hair", () =>
    new THREE.SphereGeometry(.313, 24, 18, Math.PI, Math.PI, .36, 2.31)
  ), hair, [0, .038, -.015], [scaleX, 1.05, .97]);
  if (buzz) return;

  if (hairStyle === "flow") {
    tbMesh(head, tbLathe("hairflow", tbTaperedCapsule(.42, .3, .22, 16), 16), hair,
      [0, .06, -.13], [1, 1, .72], [.26, 0, 0]);
  }
  if (hairStyle === "ponytail") {
    tbSphere(head, .11, hair, [0, .02, -.29], [1, 1, 1], 12);
    tbMesh(head, tbLathe("ponytail", tbTaperedCapsule(.5, .1, .05, 12), 12), hair,
      [0, referenceKit ? .08 : .04, -.33], [1, referenceKit ? 1.5 : 1, 1], [-.42, 0, 0]);
    if (referenceKit) {
      for (const side of [-1, 1]) {
        tbMesh(head, tbLathe("temple-lock", tbTaperedCapsule(.22, .039, .016, 11), 11),
          hair, [side * width * .98, .105, -.03], [1, 1, 1], [.1, 0, side * .12]);
      }
    }
  }
  if (hairStyle === "bun") {
    tbSphere(head, .135, hair, [0, .215, -.2], [1, 1, 1], 14);
    tbMesh(head, tbGeometry("buntie", () => new THREE.TorusGeometry(.1, .022, 8, 14)), hair,
      [0, .17, -.17], [1, 1, 1], [Math.PI / 2.4, 0, 0], false);
  }
  if (hairStyle === "afro") {
    /* Flattened front to back and set behind the brow, so the volume reads big
       from the side without closing over the face. */
    tbSphere(head, .38, hair, [0, .11, -.11], [1, .96, .84], 20);
    for (let index = 0; index < 7; index += 1) {
      /* Keep the puffs on the rear hemisphere. */
      const angle = Math.PI + ((index + .5) / 7) * Math.PI;
      tbSphere(head, .12, hair,
        [Math.cos(angle) * .3, .1 + random() * .12, Math.sin(angle) * .24 - .1], [1, 1, 1], 10, false);
    }
  }
  if (hairStyle === "curls") {
    for (let index = 0; index < 12; index += 1) {
      /* Same back-half arc: a full ring puts curls over the eyes and nose. */
      const angle = Math.PI + ((index + .5) / 12) * Math.PI;
      const ring = index % 2 ? .28 : .22;
      tbSphere(head, .078 + random() * .03, hair,
        [Math.cos(angle) * ring, .08 + random() * .17, Math.sin(angle) * ring * .8 - .04], [1, 1, 1], 8);
    }
    /* A little mass over the crown, which the back-half ring leaves flat. */
    tbSphere(head, .16, hair, [0, .22, -.06], [1.5, .8, 1.2], 12, false);
  }
  if (hairStyle === "braids") {
    [-1, 1].forEach((side) => {
      tbMesh(head, tbLathe("braid", tbTaperedCapsule(.46, .075, .045, 10), 10), hair,
        [side * .24, .05, -.12], [1, 1, 1], [-.15, 0, side * .3]);
      [.16, .3, .44].forEach((drop) => tbSphere(head, .052, hair, [side * .27, .05 - drop, -.16], [1, 1, 1], 8, false));
    });
  }
}

/**
 * A hand. Palm, four fingers and a thumb, held in the flat open-palm shape a
 * tetherball is actually struck with.
 *
 * The group's origin stays exactly on the wrist-to-fingertip axis at the palm
 * centre, because that origin *is* the strike collider the physics uses --
 * `tbHandWorld` reads this object's world position and nothing else. Fingers run
 * down local -Y and the palm faces local +Z, which is what lets `tbSolveArm`
 * roll the whole arm so the palm meets the ball.
 */
function tbBuildHand(parent, side, skin, band) {
  const hand = new THREE.Group();
  parent.add(hand);
  /* Mirror the thumb: it sits on the inside edge of each hand. */
  const inward = side === "left" ? 1 : -1;

  /* Wrist and the meat of the palm. */
  tbMesh(hand, tbGeometry("wrist", () => new THREE.CylinderGeometry(.115, .13, .12, 12)), skin, [0, .07, 0]);
  tbSphere(hand, .145, skin, [0, -.079, 0], [1, 1.12, .42], 18);
  /* The pad at the base of the thumb, which is what rounds the palm off. */
  tbSphere(hand, .1, skin, [inward * .1, -.05, .01], [1, 1.25, .95], 10);
  /* Knuckle row, so the back of the hand is not a flat slab. */
  tbMesh(hand, tbGeometry("knuckles", () => new THREE.CylinderGeometry(.062, .062, .26, 10)),
    skin, [0, -.21, -.01], [1, 1, .8], [0, 0, Math.PI / 2]);

  /* Four fingers, splayed slightly and curled a little forward. */
  const fingerGeometry = tbGeometry("finger", () => {
    const shape = new THREE.CylinderGeometry(.052, .044, .2, 8);
    shape.translate(0, -.1, 0);
    return shape;
  });
  [-.098, -.033, .033, .098].forEach((x, index) => {
    const lengths = [.86, 1, .97, .84];
    const finger = new THREE.Group();
    finger.position.set(x, -.22, 0);
    finger.rotation.set(.22, 0, -x * 1.1);
    finger.scale.setScalar(lengths[index]);
    hand.add(finger);
    tbMesh(finger, fingerGeometry, skin);
    tbSphere(finger, .046, skin, [0, -.2, 0], [1, 1, 1], 8);
  });

  /* Thumb: off the side, angled across the palm the way a real one sits. */
  const thumb = new THREE.Group();
  thumb.position.set(inward * .13, -.05, .02);
  thumb.rotation.set(.3, 0, inward * 1.05);
  hand.add(thumb);
  tbMesh(thumb, tbGeometry("thumbbone", () => {
    const shape = new THREE.CylinderGeometry(.058, .05, .17, 8);
    shape.translate(0, -.085, 0);
    return shape;
  }), skin);
  tbSphere(thumb, .052, skin, [0, -.17, 0], [1, 1, 1], 8);

  /* Wristband, which is also the visual cue for the legal striking surface. */
  if (band) tbMesh(hand, tbGeometry("wristband2", () => new THREE.TorusGeometry(.135, .038, 8, 16)),
    band, [0, .12, 0], [1, 1, .92], [Math.PI / 2, 0, 0]);

  hand.userData.strikeSurface = true;
  return hand;
}

/**
 * A court shoe. The old one was three boxes and a ball, which from the side read
 * as a brick: this has a midsole that wraps, a toe box that tapers up off the
 * ground the way a last does, a heel counter, a tongue and laces.
 */
function tbShoe(parent, position, colours = {}) {
  const upper = tbStandard(colours.upper ?? 0x1b2027, { roughness: .7 });
  const trim = tbStandard(colours.trim ?? 0xd8352a, { roughness: .66 });
  const sole = tbStandard(colours.sole ?? 0xf1f4f6, { roughness: .8 });
  const lace = tbStandard(0xf7f9fb, { roughness: .9 });
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);
  parent.add(group);

  /* Midsole: a slab with a rounded toe and heel, sitting on the ground. */
  tbMesh(group, tbGeometry("shoesole", () => new THREE.BoxGeometry(.33, .085, .6)), sole, [0, .045, .07]);
  tbSphere(group, .165, sole, [0, .045, .37], [1, .5, .62], 12);
  tbSphere(group, .165, sole, [0, .05, -.19], [1, .55, .55], 12);
  /* Outsole edge, a hair wider, which is what makes the sole read as rubber. */
  tbMesh(group, tbGeometry("shoeoutsole", () => new THREE.BoxGeometry(.35, .035, .58)), trim, [0, .018, .07], [1, 1, 1], [0, 0, 0], false);

  /* Upper: instep block, then a toe box that rises toward the ankle. */
  tbMesh(group, tbGeometry("shoeinstep", () => new THREE.BoxGeometry(.3, .17, .34)), upper, [0, .17, -.02]);
  tbSphere(group, .155, upper, [0, .13, .26], [1, .78, 1.25], 12);
  tbSphere(group, .15, upper, [0, .15, .05], [1, 1, 1], 12);
  /* Heel counter and ankle collar. */
  tbMesh(group, tbGeometry("shoeheel", () => new THREE.BoxGeometry(.29, .26, .17)), upper, [0, .21, -.19]);
  tbMesh(group, tbGeometry("shoecollar", () => new THREE.TorusGeometry(.115, .038, 8, 14)), trim,
    [0, .33, -.1], [1.15, 1, 1], [Math.PI / 2.2, 0, 0], false);
  /* Tongue and two laces across it. */
  tbMesh(group, tbGeometry("shoetongue", () => new THREE.BoxGeometry(.2, .13, .1)), trim, [0, .29, .04], [1, 1, 1], [.35, 0, 0], false);
  [.06, .15].forEach((z) => tbMesh(group, tbGeometry("shoelace", () => new THREE.BoxGeometry(.24, .022, .03)),
    lace, [0, .27 - (z - .06) * .5, z], [1, 1, 1], [0, 0, 0], false));
  return group;
}

/**
 * A tetherball player. Standing, arms free, built for hitting: the strike
 * colliders live on the hands and forearms and nowhere else, which is what makes
 * illegal body contact a thing the game can actually detect.
 */
function createPlayer(options = {}) {
  const {
    seed = 0,
    primary = 0x2f7fd0,
    secondary = 0xf7f9fb,
    number = 1,
    label = "",
    female = false,
    /* A roster character pins its own appearance so the model matches its
       portrait. Anything left unset still falls back to the seeded pick, which
       is what callers that only pass a seed have always got. */
    skinIndex = null,
    hairIndex = null,
    hairStyle: hairStyleOption = null,
    accessory = null,
    referenceKit = false
  } = options;

  const random = tbRandom(seed + 11);
  const pick = (list, index) => list[(index ?? Math.floor(random() * list.length)) % list.length];
  const skinTone = pick(TB_SKIN_TONES, skinIndex);
  const hairTone = pick(TB_HAIR_TONES, hairIndex);
  const hairStyle = hairStyleOption || TB_HAIR_STYLES[Math.floor(random() * TB_HAIR_STYLES.length)];

  const shirt = referenceKit ? tbStandard(primary, { roughness: .92 }) : tbMaterial(`shirtmat:${primary}:${secondary}:${number}:${label}`, () =>
    new THREE.MeshStandardMaterial({ map: tbShirtTexture(primary, secondary, number, label), roughness: .82 }));
  const shirtPlain = tbStandard(primary, { roughness: .8 });
  const accent = tbStandard(secondary, { roughness: .66 });
  const skin = tbStandard(skinTone, { roughness: .84 });
  const hair = tbMaterial("hair-fibers:" + hairTone, () => {
    const fiber = tbCanvasTexture("hair-fibers", 256, 128, (context, width, height) => {
      const random = tbRandom(619);
      context.fillStyle = "#e9e5e0";
      context.fillRect(0, 0, width, height);
      for (let x = -12; x < width + 12; x += 2) {
        const shade = 159 + Math.floor(random() * 95);
        context.strokeStyle = "rgba(" + shade + "," + shade + "," + shade + ",.56)";
        context.lineWidth = random() * 1.1 + .3;
        context.beginPath();
        context.moveTo(x, -2);
        context.bezierCurveTo(x + 12, height * .24, x - 4, height * .72, x + 4, height + 2);
        context.stroke();
      }
    });
    return new THREE.MeshStandardMaterial({ color: hairTone, map: fiber, roughness: .78 });
  });
  const shorts = tbStandard(referenceKit ? 0x85868a : 0x333c45, { roughness: .9 });
  const band = tbStandard(0xf6c516, { roughness: .7 });

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const hips = new THREE.Group();
  hips.position.y = TB_BODY.hipY;
  body.add(hips);
  const torso = new THREE.Group();
  torso.position.y = TB_BODY.torsoY;
  body.add(torso);
  const head = new THREE.Group();
  head.position.y = TB_BODY.headY - .115;
  /* Heads are scaled up a touch past life size. At match camera distance a
     realistically proportioned head is about twenty pixels tall and the character
     reads as a faceless stick; this is the same cheat every sports game makes.
     TB_BODY.height is documentation only, so nothing downstream depends on it. */
  head.scale.setScalar(referenceKit ? 1.14 : 1.29);
  torso.add(head);

  const shoulderY = TB_BODY.shoulderY - TB_BODY.torsoY;
  const armLeft = new THREE.Group();
  armLeft.position.set(-TB_BODY.shoulderX, shoulderY, 0);
  torso.add(armLeft);
  const armRight = new THREE.Group();
  armRight.position.set(TB_BODY.shoulderX, shoulderY, 0);
  torso.add(armRight);
  const foreLeft = new THREE.Group();
  foreLeft.position.y = -TB_BODY.armUpper;
  armLeft.add(foreLeft);
  const foreRight = new THREE.Group();
  foreRight.position.y = -TB_BODY.armUpper;
  armRight.add(foreRight);

  const rig = {
    root: group, body, hips, torso, head,
    armLeft, armRight, foreLeft, foreRight,
    handLeft: null, handRight: null, legLeft: null, legRight: null
  };

  /*
   * Torso. A revolved profile, widest across the chest and drawn in at the waist:
   * the old cylinder was radiusTop .56 over radiusBottom .66, so it was wider at
   * the waist than the shoulders and read as a bell. Flattened front-to-back
   * because a body revolved as a true circle looks like a barrel from the side.
   *
   * LatheGeometry and CylinderGeometry share a UV convention -- u starts at +Z --
   * so the shirt number stays where it has always been, on the back.
   */
  const chestWidth = female ? .94 : 1;
  tbOval(tbMesh(torso, tbLathe(`chest:${female ? "f" : "m"}:${referenceKit}`, [
    [referenceKit ? .52 : .40 * chestWidth, referenceKit ? -.13 : .02],
    [referenceKit ? .54 : .44 * chestWidth, .2], [.50 * chestWidth, .5],
    [.57 * chestWidth, .82], [.62 * chestWidth, 1.08], [.635 * chestWidth, 1.32],
    [.625 * chestWidth, 1.54], [.558 * chestWidth, 1.71], [.397 * chestWidth, 1.84],
    [.22, 1.9]
  ], 26), shirt), .82);
  tbMesh(torso, tbGeometry("neckcollar", () => new THREE.TorusGeometry(.21, .042, 8, 22)),
    accent, [0, 1.79, .01], [1.1, .78, .95], [Math.PI / 2, 0, 0], false);
  /* Neck, tapering up into the jaw and set back under the skull. */
  tbOval(tbMesh(torso, tbLathe("neck", tbTaperedCapsule(.46, .16, .195, 14), 14), skin, [0, 2.055, -.03]), .92);

  tbBuildFace(head, { skin, hair, hairStyle, seed, eyeTone: pick(TB_EYE_TONES, options.eyeIndex ?? null), referenceKit });
  /*
   * Headgear, so a roster character still reads as itself on the court and not
   * just in its portrait. A hat replaces the sweatband rather than stacking on
   * top of it, and every brim runs along +Z because that is where the face is --
   * tbBuildFace puts the eyes and nose at positive z.
   */
  if (accessory === "headband") {
    tbMesh(head, tbGeometry("sweatband", () => new THREE.TorusGeometry(.325, .045, 8, 20)),
      shirtPlain, [0, .167, 0], [1.025, 1, .97], [Math.PI / 2, 0, 0]);
  }
  if (accessory === "cap" || accessory === "beanie") {
    tbMesh(head, tbGeometry("capcrown", () => new THREE.SphereGeometry(.349, 24, 16, 0, Math.PI * 2, 0, Math.PI * .46)),
      shirtPlain, [0, .102, -.01], [1.04, .98, 1]);
  }
  if (accessory === "beanie") {
    tbMesh(head, tbGeometry("beaniecuff", () => new THREE.TorusGeometry(.335, .06, 8, 20)),
      accent, [0, .155, 0], [1.03, 1, .96], [Math.PI / 2, 0, 0]);
  }
  if (accessory === "visor") {
    tbMesh(head, tbGeometry("visorband", () => new THREE.TorusGeometry(.33, .05, 8, 20)),
      shirtPlain, [0, .158, 0], [1.04, 1, .96], [Math.PI / 2, 0, 0]);
  }
  if (accessory === "cap" || accessory === "visor") {
    /* thetaStart at -PI/2 over PI is the half-disc that faces +Z; the default
       half sits on +X and would put the brim over one ear. */
    tbMesh(head, tbGeometry("hatbrim", () => new THREE.CylinderGeometry(
      .31, .31, .035, 18, 1, false, -Math.PI / 2, Math.PI
    )), accent, [0, .155, .043], [1.02, 1, 1.12], [-.08, 0, 0]);
  }
  if (accessory === "glasses") {
    const frame = tbStandard(0x20262e, { roughness: .45 });
    [-.11, .11].forEach((x) => {
      tbMesh(head, tbGeometry("lensring", () => new THREE.TorusGeometry(.075, .016, 8, 18)),
        frame, [x, .053, .327], [1, 1, .8], [0, Math.sign(x) * .14, 0], false);
    });
    tbBox(head, [.075, .014, .016], frame, [0, .057, .343], [0, 0, 0], false);
  }

  /* Arms: a sleeved upper arm, a bare forearm that tapers into the wrist, and a
     real hand on the end. The hand group's origin is the legal striking surface,
     and it is the only thing on the arm the physics knows about. */
  [["left", armLeft, foreLeft], ["right", armRight, foreRight]].forEach(([side, arm, fore]) => {
    /* Bare upper arm all the way down, so a short sleeve shows skin under it. */
    tbMesh(arm, tbLathe("upperarm", tbTaperedCapsule(TB_BODY.armUpper, .155, .125, 14), 14), skin);
    /* Bicep swell on the front of the arm. */
    tbSphere(arm, .13, skin, [0, -TB_BODY.armUpper * .42, .03], [.85, 1.5, .9], 12, false);
    /* Sleeve: a short cone over the top third of the arm, with a hem band. */
    tbMesh(arm, tbLathe("sleeve", [
      [.205, -TB_BODY.armUpper * .46], [.2, -TB_BODY.armUpper * .3], [.21, -.06], [.208, .025], [.162, .095], [.073, .127], [0, .135]
    ], 16), shirtPlain);
    if (!referenceKit) tbMesh(arm, tbGeometry("sleevehem", () => new THREE.TorusGeometry(.2, .026, 8, 16)),
      accent, [0, -TB_BODY.armUpper * .46, 0], [1, 1, 1], [Math.PI / 2, 0, 0], false);
    /* Elbow: flattened across the joint so a bent arm creases instead of pinching. */
    tbSphere(arm, .128, skin, [0, -TB_BODY.armUpper, 0], [1, .95, 1.05], 12);

    /* Forearm: swells at the top and narrows hard into the wrist. */
    tbMesh(fore, tbLathe("forearm", [
      [.09, -TB_BODY.armFore], [.1, -TB_BODY.armFore * .88], [.115, -TB_BODY.armFore * .6],
      [.132, -TB_BODY.armFore * .3], [.135, -.1], [.125, 0], [.11, .06]
    ], 14), skin);

    const hand = tbBuildHand(fore, side, skin, referenceKit ? null : band);
    if (referenceKit) hand.scale.setScalar(.86);
    hand.position.set(0, -TB_BODY.armFore - .1, 0);
    if (side === "left") rig.handLeft = hand;
    else rig.handRight = hand;
  });

  /*
   * Hips and legs. The hips are a revolved profile narrower than the chest -- the
   * old cylinder was radius .56 against a .66 waist, so the shorts were the widest
   * thing on the body. Thighs taper into the knee and calves into the ankle, and
   * each leg keeps its `shin` child because the pose code rotates it by name.
   */
  tbOval(tbMesh(hips, tbLathe(referenceKit ? "athletic-shorts-waist" : "hips", referenceKit ? [
    [.28, -.36], [.41, -.29], [.48, -.16], [.48, -.025], [.46, .10]
  ] : [
    [.36, -.28], [.44, -.18], [.5, -.02], [.52, .12], [.49, .23]
  ], 24), shorts), .84);
  if (!referenceKit) tbMesh(hips, tbGeometry("belt", () => new THREE.TorusGeometry(.49, .034, 8, 26)), accent,
    [0, .16, 0], [1.02, 1, .86], [Math.PI / 2, 0, 0], false);

  [-.28, .28].forEach((x, index) => {
    const leg = new THREE.Group();
    leg.position.set(x, -.16, 0);
    hips.add(leg);
    /* Short leg over the top of the thigh, hemmed, then bare thigh below it. */
    tbOval(tbMesh(leg, tbLathe(referenceKit ? "athletic-shorts-leg" : "shortleg", referenceKit ? [
      [.225, -.67], [.258, -.64], [.272, -.48], [.276, -.27], [.27, -.12], [.204, .05]
    ] : [
      [.27, -.62], [.29, -.5], [.3, -.2], [.31, .04], [.29, .14]
    ], 18), shorts), .92);
    if (!referenceKit) tbMesh(leg, tbGeometry("shorthem", () => new THREE.TorusGeometry(.275, .028, 8, 18)), accent,
      [0, -.62, 0], [1.04, 1, .94], [Math.PI / 2, 0, 0], false);
    tbMesh(leg, referenceKit ? tbLathe("athletic-thigh", [
      [0, -1.41], [.14, -1.38], [.17, -1.27], [.184, -1.10], [.211, -.85], [.223, -.65], [.23, -.48]
    ], 20) : tbLathe("thigh", tbTaperedCapsule(1.32, .245, .175, 16), 16), skin);
    /* Quadriceps swell on the front of the thigh. */
    if (!referenceKit) tbSphere(leg, .19, skin, [0, -.85, .05], [.9, 1.9, .85], 12, false);

    const shin = new THREE.Group();
    shin.position.y = -1.32;
    leg.add(shin);
    /* Knee cap, on the leg so it stays put when the shin swings. */
    if (!referenceKit) tbSphere(leg, .185, skin, [0, -1.3, .03], [1, .9, 1], 14);
    /* Calf: thick at the top, narrow at the ankle, with the bulge at the back. */
    tbMesh(shin, tbLathe("calf", [
      [.105, -1.06], [.115, -.92], [.135, -.62], [.165, -.3], [.18, -.12], [.175, 0]
    ], 16), skin);
    tbSphere(shin, .15, skin, [0, -.34, -.06], [.95, 1.9, .9], 12, false);
    tbSphere(shin, .115, skin, [0, -1.03, 0], [1, .95, 1], 12, false);
    /* Sock, cuffed at the top, over the bottom of the calf. */
    tbMesh(shin, tbLathe(referenceKit ? "knee-sock" : "sock", referenceKit ? [
      [.133, -1.07], [.14, -.94], [.154, -.69], [.183, -.35], [.192, -.16], [.178, -.08]
    ] : [
      [.13, -1.07], [.15, -.98], [.155, -.82], [.17, -.72], [.155, -.68]
    ], 16), accent);
    tbShoe(shin, [0, -1.07, 0], referenceKit ? { upper: 0x777b86, trim: 0xa4a6ac, sole: 0xc7c5c6 } : { upper: 0x1b2027, trim: index ? 0xd8352a : 0x2f7fd0, sole: 0xf1f4f6 });
    leg.userData.shin = shin;
    if (index === 0) rig.legLeft = leg;
    else rig.legRight = leg;
  });

  group.userData.referenceKit = referenceKit;
  group.userData.rig = rig;
  /*
   * Rest pose. The z rotations must swing each arm *away* from the body: a group
   * hanging down -Y and rotated by z ends up at (sin z, -cos z), so the left arm
   * needs a negative z and the right a positive one. With the signs the other way
   * round both hands swing inward and finish inside the chest.
   */
  group.userData.restPose = {
    armLeft: new THREE.Euler(.06, 0, -.115),
    armRight: new THREE.Euler(.06, 0, .115),
    foreLeft: new THREE.Euler(-.28, 0, 0),
    foreRight: new THREE.Euler(-.34, 0, 0)
  };
  group.traverse((node) => { if (node.isMesh) node.castShadow = true; });
  tbResetPose(group);
  return group;
}

/** Drop both arms back to a relaxed ready stance. */
function tbResetPose(player, blend = 1) {
  const rig = player.userData.rig;
  const rest = player.userData.restPose;
  const ease = (group, euler) => {
    group.rotation.x += (euler.x - group.rotation.x) * blend;
    group.rotation.y += (euler.y - group.rotation.y) * blend;
    group.rotation.z += (euler.z - group.rotation.z) * blend;
  };
  ease(rig.armLeft, rest.armLeft);
  ease(rig.armRight, rest.armRight);
  ease(rig.foreLeft, rest.foreLeft);
  ease(rig.foreRight, rest.foreRight);
}

const tbArmScratch = {
  local: new THREE.Vector3(),
  end: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  palm: new THREE.Vector3(),
  want: new THREE.Vector3(),
  cross: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  inverse: new THREE.Quaternion()
};

/**
 * Put a hand on a world-space target with a two-link analytic solve.
 *
 * The chain hangs down the arm group's local -Y, so bending the elbow about its
 * local X puts the hand at (0, -(u + f cos b), -f sin b). Its length is
 * sqrt(u^2 + 2uf cos b + f^2), which inverts straight to the elbow angle, and
 * one setFromUnitVectors swings the whole arm onto the target direction.
 *
 * That leaves roll about the arm's own length free. It did not matter when the
 * hand was a sphere; with fingers and a thumb it does, so an optional `palmDir`
 * world vector rolls the arm until the palm faces that way -- pass the swing
 * direction and the ball gets hit with the flat of the hand.
 */
function tbSolveArm(player, side, target, palmDir = null) {
  const rig = player.userData.rig;
  const arm = side === "left" ? rig.armLeft : rig.armRight;
  const fore = side === "left" ? rig.foreLeft : rig.foreRight;
  const upper = TB_BODY.armUpper;
  const lower = TB_BODY.armFore + .1;

  arm.parent.updateWorldMatrix(true, false);
  const local = tbArmScratch.local.copy(target);
  arm.parent.worldToLocal(local);

  /*
   * No target inside the player's own chest. The solve points the arm straight at
   * whatever it is given, so a target in there can only be reached by driving the
   * limb through the torso. Push it out to the body surface first, keeping the
   * direction it came from.
   */
  if (local.y > -.5 && local.y < 2.1) {
    const flat = Math.hypot(local.x, local.z);
    if (flat < TB_BODY.bodyRadius) {
      if (flat < 1e-4) local.x = Math.sign(arm.position.x || 1) * TB_BODY.bodyRadius;
      else {
        const push = TB_BODY.bodyRadius / flat;
        local.x *= push;
        local.z *= push;
      }
    }
  }
  local.sub(arm.position);

  const reach = Math.max(.2, Math.min(upper + lower - .01, local.length()));
  const cosBend = (reach * reach - upper * upper - lower * lower) / (2 * upper * lower);
  const bend = Math.acos(Math.max(-1, Math.min(1, cosBend)));
  fore.rotation.set(bend, 0, 0);

  const end = tbArmScratch.end.set(0, -(upper + lower * Math.cos(bend)), -lower * Math.sin(bend)).normalize();
  const dir = tbArmScratch.dir.copy(local).normalize();
  arm.quaternion.setFromUnitVectors(end, dir);
  /* The parent's own rotation is already baked into `local`, so no extra work. */

  if (palmDir) {
    /*
     * Roll about `dir` to aim the palm. The palm is the hand's +Z, and the
     * forearm is bent about local X by `bend`, so in arm space the palm normal
     * is (0, -sin b, cos b). Take both that and the wanted direction into the
     * plane perpendicular to the arm, and the signed angle between them is the
     * twist to apply.
     */
    arm.parent.getWorldQuaternion(tbArmScratch.inverse);
    tbArmScratch.inverse.invert();
    const want = tbArmScratch.want.copy(palmDir).applyQuaternion(tbArmScratch.inverse);
    want.addScaledVector(dir, -want.dot(dir));
    const palm = tbArmScratch.palm.set(0, -Math.sin(bend), Math.cos(bend)).applyQuaternion(arm.quaternion);
    palm.addScaledVector(dir, -palm.dot(dir));
    if (want.lengthSq() > 1e-6 && palm.lengthSq() > 1e-6) {
      want.normalize();
      palm.normalize();
      const twist = Math.atan2(tbArmScratch.cross.crossVectors(palm, want).dot(dir), palm.dot(want));
      arm.quaternion.premultiply(tbArmScratch.quaternion.setFromAxisAngle(dir, twist));
    }
  }
  return reach;
}

/** World position of a hand, for the strike collider and foul checks. */
function tbHandWorld(player, side, out) {
  const rig = player.userData.rig;
  const hand = side === "left" ? rig.handLeft : rig.handRight;
  hand.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(hand.matrixWorld);
}

/**
 * The body colliders that are NOT legal striking surfaces. Ball contact with any
 * of these is FOUL_ILLEGAL_BODY_CONTACT, so they are listed explicitly rather
 * than inferred: head, torso and both shins.
 */
function tbBodyColliders(player, out) {
  const rig = player.userData.rig;
  const parts = [
    [rig.head, .34, "head"],
    [rig.torso, .68, "torso"],
    [rig.legLeft, .3, "leg"],
    [rig.legRight, .3, "leg"]
  ];
  for (let index = 0; index < parts.length; index += 1) {
    const [group, radius, name] = parts[index];
    group.updateWorldMatrix(true, false);
    const slot = out[index] || (out[index] = { position: new THREE.Vector3(), radius: 0, part: "" });
    slot.position.setFromMatrixPosition(group.matrixWorld);
    if (name === "torso") slot.position.y += .88;
    if (name === "leg") slot.position.y -= .7;
    slot.radius = radius;
    slot.part = name;
  }
  out.length = parts.length;
  return out;
}

/* --------------------------------------------------------------- indicators */

/** The ring under the controlled player, and the aim arrow it carries. */
function createControlRing(colour = 0xf6c516) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    tbGeometry("controlring", () => new THREE.RingGeometry(.82, 1.05, 34)),
    new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide, transparent: true, opacity: .92, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(
    tbGeometry("aimshaft", () => new THREE.PlaneGeometry(.24, 1.5)),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: .78, side: THREE.DoubleSide, depthWrite: false })
  );
  shaft.rotation.x = -Math.PI / 2;
  shaft.position.set(0, .01, .95);
  arrow.add(shaft);
  const head = new THREE.Mesh(
    tbGeometry("aimhead", () => new THREE.CircleGeometry(.34, 3)),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false })
  );
  head.rotation.set(-Math.PI / 2, 0, Math.PI);
  head.position.set(0, .01, 1.9);
  arrow.add(head);
  group.add(arrow);
  group.userData.arrow = arrow;
  group.position.y = .04;
  return group;
}

/** Where a hit is going to land the ball, drawn while a swing is charging. */
function createStrikeMarker() {
  const mesh = new THREE.Mesh(
    tbGeometry("strikemarker", () => new THREE.RingGeometry(.3, .46, 26)),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: .8, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

/** A soft blob under the ball. Ball shadows alone lose it against the asphalt. */
function createContactShadow(radius = .34) {
  const texture = tbCanvasTexture("blob", 64, 64, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(0,0,0,.55)");
    gradient.addColorStop(.6, "rgba(0,0,0,.2)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  });
  const mesh = new THREE.Mesh(
    tbGeometry(`blobgeo:${radius}`, () => new THREE.PlaneGeometry(radius * 6, radius * 6)),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = .015;
  return mesh;
}
