/*
 * The court and the world around it.
 *
 * A 20 ft circle split down the middle by a neutral strip, with the pole at the
 * centre. Player 1's half is +X (screen right from the broadcast camera) and
 * winds clockwise; Player 2's half is -X and winds counter-clockwise. The court
 * markings are painted into one canvas texture rather than assembled from rings
 * and planes, so the whole surface is a single draw call and the lines stay
 * crisp at any zoom.
 *
 * Debug gizmos live down at the bottom: the zone discs, the predicted
 * trajectory and the AI target marker are all built here so `script.js` only has
 * to toggle a group and feed it points.
 */

const TB_VENUES = [
  {
    key: "schoolyard",
    name: "Schoolyard Blacktop",
    blurb: "Cracked asphalt, chain-link and a low afternoon sun.",
    ground: 0x5a5f63,
    groundAccent: 0x4b5054,
    court: 0x8d5c45,
    line: 0xf4f7f8,
    p1: 0x2f7fd0,
    p2: 0xd8352a,
    sky: 0x9fd0ea,
    fog: 0xc4dcea,
    sun: 0xfff3d6,
    sunIntensity: 1.05,
    ambient: 0x93b6cf,
    ambientIntensity: .72,
    props: ["fence", "trees", "benches", "hoop", "lines"]
  },
  {
    key: "park",
    name: "Riverside Park",
    blurb: "Grass, gravel edging and a long evening shadow.",
    ground: 0x5f7b46,
    groundAccent: 0x54703e,
    court: 0x9a7154,
    line: 0xf7f4ec,
    p1: 0x1f9d6f,
    p2: 0xe0693a,
    sky: 0xf0c48d,
    fog: 0xe7c69e,
    sun: 0xffd9a0,
    sunIntensity: 1.15,
    ambient: 0xb08f77,
    ambientIntensity: .6,
    props: ["trees", "benches", "lamps", "lines"]
  },
  {
    key: "beach",
    name: "Boardwalk Sand",
    blurb: "Packed sand, palms and a hard white glare.",
    ground: 0xd8c093,
    groundAccent: 0xc9ae7e,
    court: 0xc4a479,
    line: 0xffffff,
    p1: 0x1893c4,
    p2: 0xf0a01e,
    sky: 0xa8ddf2,
    fog: 0xd9ecf5,
    sun: 0xffffff,
    sunIntensity: 1.3,
    ambient: 0xbfd9e6,
    ambientIntensity: .85,
    props: ["palms", "benches", "lines"]
  },
  {
    key: "gym",
    name: "Central High Gym",
    blurb: "Varnished maple, bleachers and rafter lights.",
    ground: 0xb9853f,
    groundAccent: 0xa5742f,
    court: 0xc08f47,
    line: 0xf6f2e6,
    p1: 0x2d3f8f,
    p2: 0xc22e3a,
    sky: 0x1d232b,
    fog: 0x2a323c,
    sun: 0xfff6e2,
    sunIntensity: .95,
    ambient: 0x6d7a8a,
    ambientIntensity: .9,
    props: ["bleachers", "walls", "banners", "lines"]
  },
  {
    key: "night",
    name: "Floodlit Final",
    blurb: "Night match under four towers, crowd on all sides.",
    ground: 0x3a3f45,
    groundAccent: 0x32373c,
    court: 0x6e4636,
    line: 0xfdfdfd,
    p1: 0x35b6f0,
    p2: 0xff5a3c,
    sky: 0x0a1119,
    fog: 0x121b25,
    sun: 0xdff0ff,
    sunIntensity: 1.2,
    ambient: 0x35465a,
    ambientIntensity: .55,
    props: ["towers", "bleachers", "banners", "lines"]
  },
  {
    key: "backyard",
    name: "Backyard Dusk",
    blurb: "Worn grass, a board fence and the porch light just coming on.",
    ground: 0x3f5233,
    groundAccent: 0x35462b,
    court: 0x5b4535,
    line: 0xd4cebd,
    p1: 0x4d92e0,
    p2: 0xe4633a,
    sky: 0x1b2a44,
    fog: 0x24344c,
    sun: 0xffb46a,
    sunIntensity: .62,
    sunPosition: [-30, 8, 14],
    ambient: 0x2f4160,
    ambientIntensity: .5,
    fillIntensity: .16,
    dust: 0xffd9a8,
    props: ["woodfence", "trees", "house", "lines"]
  },
  {
    key: "schoolwall",
    name: "Gym Wall Floodlight",
    blurb: "Blacktop against the block wall, one lamp doing all the work.",
    ground: 0x33383d,
    groundAccent: 0x2b3035,
    court: 0x3f444a,
    line: 0xe8ecee,
    p1: 0x51a7ef,
    p2: 0xe8543f,
    sky: 0x1d3050,
    fog: 0x25395a,
    sun: 0xffc98a,
    sunIntensity: .42,
    sunPosition: [-32, 6, 10],
    ambient: 0x2d4266,
    ambientIntensity: .56,
    fillIntensity: .14,
    dust: 0xffe0b0,
    props: ["schoolwall", "woodfence", "trees", "lines"]
  },
  {
    key: "playground",
    name: "Playground Gravel",
    blurb: "Pea gravel, a swing set and the last of the golden hour.",
    ground: 0x6b5d4a,
    groundAccent: 0x5b4e3d,
    court: 0x7d6b54,
    line: 0xf0ead8,
    p1: 0x2f7fd0,
    p2: 0xd8452a,
    sky: 0xd9a86a,
    fog: 0xd8b184,
    sun: 0xffd49a,
    sunIntensity: 1.08,
    sunPosition: [-24, 12, 16],
    ambient: 0xbfa07a,
    ambientIntensity: .68,
    dust: 0xfff0cc,
    props: ["swings", "woodfence", "trees", "benches", "lines"]
  },
  {
    key: "culdesac",
    name: "Cul-de-sac",
    blurb: "Front lawn at the end of the street, twilight, one lamp post.",
    ground: 0x47563a,
    groundAccent: 0x3d4b31,
    court: 0x5f4a38,
    line: 0xd2ccbb,
    p1: 0x59a0e8,
    p2: 0xe97a3c,
    sky: 0x2a3a55,
    fog: 0x36486a,
    sun: 0xffbe80,
    sunIntensity: .54,
    sunPosition: [-28, 9, 13],
    ambient: 0x33486a,
    ambientIntensity: .52,
    fillIntensity: .16,
    dust: 0xffe2bb,
    props: ["house", "lamps", "trees", "woodfence", "lines"]
  },
  {
    key: "camp",
    name: "Summer Camp Dirt",
    blurb: "Packed dirt under the pines, flat grey morning light.",
    ground: 0x7d6a52,
    groundAccent: 0x6c5b45,
    court: 0x8a7359,
    line: 0xe6dfcc,
    p1: 0x1f7a4a,
    p2: 0xb8342c,
    sky: 0xb9c9d4,
    fog: 0xc3d0d8,
    sun: 0xf4f6f2,
    sunIntensity: .82,
    ambient: 0x9fb0bd,
    ambientIntensity: .95,
    dust: 0xe8eef2,
    props: ["trees", "benches", "woodfence", "lines"]
  }
];

function getVenue(key) {
  return TB_VENUES.find((venue) => venue.key === key) || TB_VENUES[0];
}

/* ------------------------------------------------------------ court surface */

/**
 * The court markings, painted once. Everything the rules care about is on here:
 * the 20 ft boundary, the neutral strip either side of the pole, the two player
 * halves tinted to match their HUD colour, and each player's winding arrow.
 */
function tbCourtTexture(venue, config) {
  const size = 1024;
  const key = `court:${venue.key}:${config.courtRadius}:${config.neutralHalfWidth}`;
  return tbCanvasTexture(key, size, size, (context) => {
    const centre = size / 2;
    const scale = centre / config.courtRadius;
    const line = venue.line;

    context.fillStyle = "rgba(0,0,0,0)";
    context.clearRect(0, 0, size, size);

    /* Surface, with a little blotching so it does not read as flat vinyl. */
    context.save();
    context.beginPath();
    context.arc(centre, centre, centre - 4, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = tbHex(venue.court);
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 900; index += 1) {
      context.fillStyle = `rgba(0,0,0,${Math.random() * .07})`;
      const radius = Math.random() * 26 + 4;
      context.beginPath();
      context.arc(Math.random() * size, Math.random() * size, radius, 0, Math.PI * 2);
      context.fill();
    }

    /* Player halves, tinted just enough to be unmistakable. */
    const tint = (colour, from, to) => {
      context.fillStyle = colour;
      context.beginPath();
      context.moveTo(from, 0);
      context.lineTo(to, 0);
      context.lineTo(to, size);
      context.lineTo(from, size);
      context.closePath();
      context.fill();
    };
    const neutralPixels = config.neutralHalfWidth * scale;
    /* Canvas +x maps to world +x, canvas +y maps to world +z. */
    tint(`${tbHex(venue.p1)}2e`, centre + neutralPixels, size);
    tint(`${tbHex(venue.p2)}2e`, 0, centre - neutralPixels);
    context.fillStyle = "rgba(20,24,28,.2)";
    context.fillRect(centre - neutralPixels, 0, neutralPixels * 2, size);

    /* Service arcs: a 6 ft ring each side, where a serve is taken from. */
    context.strokeStyle = `${line}88`;
    context.lineWidth = 5;
    context.setLineDash([16, 14]);
    context.beginPath();
    context.arc(centre, centre, 6 * scale, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.restore();

    /* Boundary. */
    context.strokeStyle = line;
    context.lineWidth = 14;
    context.beginPath();
    context.arc(centre, centre, centre - 10, 0, Math.PI * 2);
    context.stroke();

    /* Neutral strip edges, solid, and the centre line dashed. */
    context.lineWidth = 9;
    [-1, 1].forEach((side) => {
      const x = centre + side * neutralPixels;
      context.beginPath();
      context.moveTo(x, 8);
      context.lineTo(x, size - 8);
      context.stroke();
    });
    context.lineWidth = 4;
    context.setLineDash([18, 20]);
    context.beginPath();
    context.moveTo(centre, 8);
    context.lineTo(centre, size - 8);
    context.stroke();
    context.setLineDash([]);

    /* Pole ring. */
    context.lineWidth = 7;
    context.beginPath();
    context.arc(centre, centre, 1.6 * scale, 0, Math.PI * 2);
    context.stroke();

    /* Winding arrows and zone labels, so nobody has to guess which way is which. */
    const label = (text, x, y, colour, font, rotate = 0) => {
      context.save();
      context.translate(x, y);
      context.rotate(rotate);
      context.fillStyle = colour;
      context.font = font;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(text, 0, 0);
      context.restore();
    };
    label("PLAYER 1", centre + scale * 5.4, centre - scale * 3.1, `${line}cc`, "bold 52px Impact, sans-serif", Math.PI / 2);
    label("CLOCKWISE  ↻", centre + scale * 6.6, centre + scale * 1.4, `${line}aa`, "bold 40px Impact, sans-serif", Math.PI / 2);
    label("PLAYER 2", centre - scale * 5.4, centre + scale * 3.1, `${line}cc`, "bold 52px Impact, sans-serif", -Math.PI / 2);
    label("↺  COUNTER-CLOCKWISE", centre - scale * 6.6, centre - scale * 1.4, `${line}aa`, "bold 40px Impact, sans-serif", -Math.PI / 2);
    label("NEUTRAL", centre, centre + scale * 7.4, `${line}77`, "bold 34px Impact, sans-serif");
    label("NEUTRAL", centre, centre - scale * 7.4, `${line}77`, "bold 34px Impact, sans-serif");
  });
}

function tbGroundGrain(repeats) {
  return tbCanvasTexture("ground-grain:" + repeats, 128, 128, (context, width, height) => {
    const random = tbRandom(729);
    const image = context.createImageData(width, height);
    for (let byte = 0; byte < image.data.length; byte += 4) {
      const gray = 211 + Math.floor(random() * 44);
      image.data[byte] = image.data[byte + 1] = image.data[byte + 2] = gray;
      image.data[byte + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, { repeat: [repeats, repeats] });
}

/**
 * Build the court and everything standing around it. Returns the handles the
 * match loop needs: the pole group, the venue lights and the animated props.
 */
function createCourt(scene, venue, config) {
  const environment = {
    venue,
    group: new THREE.Group(),
    pole: null,
    lights: {},
    animated: [],
    fences: [],
    dust: null
  };
  scene.add(environment.group);

  /* Ground plane, well past the court so the horizon is never visible. */
  const ground = new THREE.Mesh(
    tbGeometry("ground", () => new THREE.CircleGeometry(150, 48)),
    tbMaterial("textured-ground:" + venue.key, () => new THREE.MeshStandardMaterial({ color: venue.ground, map: tbGroundGrain(56), roughness: .98 }))
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  environment.group.add(ground);

  /* A ring of surrounding surface a shade darker, to frame the court. */
  const apron = new THREE.Mesh(
    tbGeometry("apron:" + config.courtRadius, () => new THREE.RingGeometry(config.courtRadius, config.courtRadius + 7, 56)),
    tbMaterial("textured-apron:" + venue.key, () => new THREE.MeshStandardMaterial({ color: venue.groundAccent, map: tbGroundGrain(8), roughness: .96 }))
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = .004;
  apron.receiveShadow = true;
  environment.group.add(apron);

  /* The court itself: one textured disc carrying every marking. */
  const court = new THREE.Mesh(
    tbGeometry("courtdisc:" + config.courtRadius, () => new THREE.CircleGeometry(config.courtRadius, 72)),
    new THREE.MeshStandardMaterial({ map: tbCourtTexture(venue, config), roughness: .92, transparent: true })
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = .012;
  court.receiveShadow = true;
  environment.group.add(court);
  environment.court = court;

  /* A raised kerb so the boundary reads in three dimensions. */
  const kerb = new THREE.Mesh(
    tbGeometry("kerb:" + config.courtRadius, () => new THREE.TorusGeometry(config.courtRadius + .06, .07, 8, 64)),
    tbStandard(venue.line, { roughness: .7 })
  );
  kerb.rotation.x = Math.PI / 2;
  kerb.position.y = .06;
  environment.group.add(kerb);

  if (venue.tourCity) tbVenueSign(environment.group, venue, config.courtRadius);
  environment.pole = createPole(config);
  environment.group.add(environment.pole);

  applyVenueLighting(scene, venue, environment);
  venue.props.forEach((prop) => tbAddProp(environment, prop, config, venue));
  environment.dust = tbCreateDust(environment, venue);
  return environment;
}

function tbVenueSign(group, venue, radius) {
  const depth = -(radius + 5.5);
  const x = -radius * .62;
  const post = tbStandard(0x3f454a, { roughness: .72 });
  for (const offset of [-2.3, 2.3]) tbTube(group, .1, 4.4, post, [x + offset, 2.2, depth], [0,0,0], 12);
  const texture = tbCanvasTexture("tour-sign:" + venue.tourCity, 512, 160, (context, w, h) => {
    context.fillStyle = "#191f28"; context.fillRect(0, 0, w, h);
    context.fillStyle = "#f4c759"; context.fillRect(14, 14, 6, 132);
    context.font = "bold 45px system-ui"; context.fillText(venue.tourCity, 36, 77, w - 54);
    context.fillStyle = "#f9f0df"; context.font = "bold 25px system-ui"; context.fillText(venue.name, 36, 118, w - 54);
  });
  const material = tbMaterial("tour-sign:" + venue.tourCity, () => new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  const geometry = tbGeometry("tour-sign", () => new THREE.PlaneGeometry(5, 1.56));
  tbMesh(group, geometry, material, [x, 3.7, depth + .105], [1,1,1], [0,0,0], false);
}

function applyVenueLighting(scene, venue, environment) {
  scene.background = new THREE.Color(venue.sky);
  scene.fog = new THREE.Fog(venue.fog, 46, 165);

  const ambient = new THREE.HemisphereLight(venue.sky, venue.ground, venue.ambientIntensity);
  scene.add(ambient);
  environment.lights.ambient = ambient;

  const sun = new THREE.DirectionalLight(venue.sun, venue.sunIntensity);
  /* Dusk venues put the sun near the horizon, which is what makes the pole and
     the players read as silhouettes against the sky. */
  const place = venue.sunPosition || [-16, 26, 19];
  sun.position.set(place[0], place[1], place[2]);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -14;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 76;
  sun.shadow.bias = -.0006;
  scene.add(sun);
  environment.lights.sun = sun;

  /* A dim fill from the camera side so faces are not silhouettes. */
  const fill = new THREE.DirectionalLight(0xffffff, venue.fillIntensity ?? .3);
  fill.position.set(9, 12, -18);
  scene.add(fill);
  environment.lights.fill = fill;
}

/* ------------------------------------------------------------------- props */

function tbAddProp(environment, prop, config, venue) {
  const group = new THREE.Group();
  environment.group.add(group);
  const radius = config.courtRadius;

  if (prop === "fence") {
    const post = tbStandard(0x707a80, { roughness: .5, metalness: .5 });
    const meshMaterial = new THREE.MeshBasicMaterial({
      map: tbCanvasTexture("chain", 64, 64, (context, size) => {
        context.strokeStyle = "rgba(210,220,226,.85)";
        context.lineWidth = 4;
        for (let offset = -size; offset < size * 2; offset += 14) {
          context.beginPath();
          context.moveTo(offset, 0);
          context.lineTo(offset + size, size);
          context.stroke();
          context.beginPath();
          context.moveTo(offset + size, 0);
          context.lineTo(offset, size);
          context.stroke();
        }
      }, { repeat: [18, 3] }),
      transparent: true, alphaTest: .22, side: THREE.DoubleSide
    });
    [-1, 1].forEach((side) => {
      const panel = new THREE.Group();
      group.add(panel);
      environment.fences.push({ panel, z: side * (radius + 9), halfWidth: radius * 1.7, height: 8 });
      const fence = new THREE.Mesh(new THREE.PlaneGeometry(radius * 3.4, 8), meshMaterial);
      fence.position.set(0, 4, side * (radius + 9));
      panel.add(fence);
      for (let index = -5; index <= 5; index += 1) {
        tbTube(panel, .1, 8, post, [index * (radius * 3.4 / 10), 4, side * (radius + 9)], [0, 0, 0], 10);
      }
      tbTube(panel, .1, radius * 3.4, post, [0, 8, side * (radius + 9)], [0, 0, Math.PI / 2], 10);
    });
  }

  if (prop === "trees" || prop === "palms") {
    const trunk = tbStandard(prop === "palms" ? 0x9a7c56 : 0x5c4432, { roughness: .95 });
    const leaves = tbStandard(prop === "palms" ? 0x3e8a4a : 0x36622f, { roughness: .92 });
    const random = tbRandom(prop === "palms" ? 91 : 17);
    for (let index = 0; index < 11; index += 1) {
      const angle = random() * Math.PI * 2;
      const distance = radius + 12 + random() * 22;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      const height = 8 + random() * 7;
      tbTube(group, .42, height, trunk, [x, height / 2, z], [0, 0, (random() - .5) * .16], 10);
      if (prop === "palms") {
        for (let leaf = 0; leaf < 7; leaf += 1) {
          const spin = (leaf / 7) * Math.PI * 2;
          tbBox(group, [4.2, .18, 1.1], leaves,
            [x + Math.cos(spin) * 1.9, height + 1, z + Math.sin(spin) * 1.9], [0, spin, -.42]);
        }
      } else {
        tbSphere(group, 3.4 + random() * 1.4, leaves, [x, height + 1.8, z], [1, .88, 1], 12);
        tbSphere(group, 2.4, leaves, [x + 1.5, height + .4, z - 1], [1, .9, 1], 10);
      }
    }
  }

  if (prop === "benches") {
    const slat = tbStandard(0x8a6a44, { roughness: .9 });
    const frame = tbStandard(0x3d454b, { roughness: .6, metalness: .4 });
    [0, 1, 2, 3].forEach((index) => {
      const angle = Math.PI / 4 + (index / 4) * Math.PI * 2;
      const distance = radius + 5.4;
      const bench = new THREE.Group();
      bench.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
      bench.rotation.y = -angle + Math.PI / 2;
      group.add(bench);
      tbBox(bench, [5.4, .18, 1.5], slat, [0, 1.4, 0]);
      tbBox(bench, [5.4, 1.1, .18], slat, [0, 2.05, -.66], [-.16, 0, 0]);
      [-2.3, 2.3].forEach((x) => {
        tbBox(bench, [.18, 1.4, 1.4], frame, [x, .7, 0]);
      });
    });
  }

  if (prop === "hoop") {
    const pole = tbStandard(0x60696f, { roughness: .5, metalness: .5 });
    const board = tbStandard(0xf1f4f6, { roughness: .5 });
    const rim = tbStandard(0xe0632c, { roughness: .5, metalness: .3 });
    const stand = new THREE.Group();
    stand.position.set(-radius - 15, 0, -6);
    group.add(stand);
    tbTube(stand, .3, 12, pole, [0, 6, 0], [0, 0, 0], 12);
    tbBox(stand, [.4, .4, 3], pole, [0, 11.4, 1.5]);
    tbBox(stand, [.3, 3.6, 6], board, [0, 10.4, 3.2]);
    tbMesh(stand, tbGeometry("rim", () => new THREE.TorusGeometry(.9, .08, 8, 20)), rim,
      [0, 9.2, 4.2], [1, 1, 1], [Math.PI / 2, 0, 0]);
  }

  if (prop === "bleachers") {
    const riser = tbStandard(0x8f959b, { roughness: .8 });
    const seat = tbStandard(venue.p1, { roughness: .7 });
    const seat2 = tbStandard(venue.p2, { roughness: .7 });
    [-1, 1].forEach((side) => {
      const stand = new THREE.Group();
      stand.position.set(0, 0, side * (radius + 8));
      stand.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(stand);
      for (let row = 0; row < 6; row += 1) {
        tbBox(stand, [radius * 3, .5, 2.4], riser, [0, .5 + row * 1.05, row * 2.2]);
        tbBox(stand, [radius * 3, .9, .3], row % 2 ? seat2 : seat, [0, 1.15 + row * 1.05, row * 2.2 - 1]);
      }
    });
  }

  if (prop === "walls") {
    const wall = tbStandard(0x59636d, { roughness: .94 });
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([x, z]) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(radius * 6, 26), wall);
      panel.position.set(x * (radius + 24), 13, z * (radius + 24));
      panel.lookAt(0, 13, 0);
      group.add(panel);
    });
    const ceiling = new THREE.Mesh(new THREE.CircleGeometry(radius + 26, 40), tbStandard(0x2c343c, { roughness: .95 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 26;
    group.add(ceiling);
  }

  if (prop === "banners") {
    const texture = tbCanvasTexture(`banner:${venue.key}`, 512, 128, (context, width, height) => {
      context.fillStyle = tbHex(venue.p1);
      context.fillRect(0, 0, width / 2, height);
      context.fillStyle = tbHex(venue.p2);
      context.fillRect(width / 2, 0, width / 2, height);
      context.fillStyle = "#ffffff";
      context.font = "bold 62px Impact, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("TETHERBALL", width / 2, height / 2);
    });
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: .9, side: THREE.DoubleSide });
    [-1, 1].forEach((side) => {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.4), material);
      banner.position.set(side * (radius + 7), 10, 0);
      banner.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(banner);
    });
  }

  if (prop === "towers") {
    const mast = tbStandard(0x3c454c, { roughness: .55, metalness: .5 });
    const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8e2 });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => {
      const tower = new THREE.Group();
      tower.position.set(sx * (radius + 13), 0, sz * (radius + 13));
      group.add(tower);
      tbTube(tower, .5, 30, mast, [0, 15, 0], [0, 0, 0], 10);
      tbBox(tower, [5.4, .4, .4], mast, [0, 29.4, 0]);
      for (let index = -2; index <= 2; index += 1) {
        tbBox(tower, [.9, .9, .3], lampMaterial, [index * 1.1, 28.6, .2], [0, 0, 0], false);
      }
      const spot = new THREE.SpotLight(0xe9f4ff, .5, 90, .62, .45, 1.2);
      spot.position.set(sx * (radius + 12), 29, sz * (radius + 12));
      spot.target.position.set(0, 3, 0);
      tower.add(spot);
      tower.add(spot.target);
    });
  }

  if (prop === "lamps") {
    const mast = tbStandard(0x3a4249, { roughness: .6, metalness: .4 });
    [0, 1, 2].forEach((index) => {
      const angle = (index / 3) * Math.PI * 2 + .5;
      const x = Math.cos(angle) * (radius + 10);
      const z = Math.sin(angle) * (radius + 10);
      tbTube(group, .28, 18, mast, [x, 9, z], [0, 0, 0], 10);
      tbSphere(group, .7, new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), [x, 18.2, z], [1, 1, 1], 12);
    });
  }

  /* Vertical board fence, the backyard kind, with a slight per-plank wobble. */
  if (prop === "woodfence") {
    const plank = tbStandard(0x6f5334, { roughness: .96 });
    const rail = tbStandard(0x5d452c, { roughness: .96 });
    const random = tbRandom(23);
    const distance = radius + 12;
    /* Three runs, leaving the fourth side open so the court is never boxed in. */
    [0, Math.PI / 2, Math.PI].forEach((facing) => {
      const run = new THREE.Group();
      run.position.set(Math.cos(facing) * distance, 0, Math.sin(facing) * distance);
      run.rotation.y = -facing;
      group.add(run);
      for (let index = -13; index <= 13; index += 1) {
        const height = 5.6 + random() * .5;
        tbBox(run, [.5, 6, .12], plank, [0, height / 2, index * .56], [0, 0, (random() - .5) * .02]);
      }
      [1.4, 4.2].forEach((y) => tbBox(run, [.14, .3, 15.6], rail, [.2, y, 0]));
    });
  }

  /* A house frontage: siding, a lit window and a porch lamp that actually casts. */
  if (prop === "house") {
    const siding = tbStandard(0xb8b3a4, { roughness: .93 });
    const trim = tbStandard(0xe8e6dd, { roughness: .8 });
    const roof = tbStandard(0x3b3f44, { roughness: .95 });
    const house = new THREE.Group();
    house.position.set(radius + 16, 0, -radius * .5);
    house.rotation.y = -Math.PI / 2.4;
    group.add(house);
    tbBox(house, [26, 13, 16], siding, [0, 6.5, 0]);
    tbMesh(house, tbGeometry("houseroof", () => new THREE.ConeGeometry(17.5, 5.2, 4)),
      roof, [0, 15.6, 0], [1, 1, .8], [0, Math.PI / 4, 0]);
    /* Two warm windows and a door, as emissive panels rather than lit geometry. */
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd489 });
    [-6.5, 5].forEach((x) => {
      tbBox(house, [3.4, 4.2, .2], glow, [x, 6.4, 8.1], [0, 0, 0], false);
      tbBox(house, [3.9, 4.7, .16], trim, [x, 6.4, 8.02], [0, 0, 0], false);
    });
    tbBox(house, [3.6, 7, .3], tbStandard(0x53372a, { roughness: .9 }), [-.6, 3.5, 8.1]);
    /* Porch lamp: the small bright source that gives the dusk venues their look. */
    tbSphere(house, .34, glow, [2.4, 8.4, 8.4], [1, 1.3, 1], 10);
    const porch = new THREE.PointLight(0xffb765, 2.1, 46, 1.7);
    porch.position.set(2.4, 8.4, 9);
    house.add(porch);
    environment.lights.porch = porch;
  }

  /* The block-and-brick gym wall with a single wall-pack floodlight on it. */
  if (prop === "schoolwall") {
    const block = tbStandard(0x8c7f70, { roughness: .96 });
    const brick = tbStandard(0x6d3b30, { roughness: .95 });
    const frame = tbStandard(0x2f3439, { roughness: .8 });
    const wall = new THREE.Group();
    wall.position.set(0, 0, -(radius + 9));
    group.add(wall);
    tbBox(wall, [58, 15, 1.6], brick, [0, 7.5, 0]);
    tbBox(wall, [58, 11, 1.7], block, [0, 20.5, 0]);
    tbBox(wall, [58, 1, 2.4], frame, [0, 26.4, 0]);
    /* High windows, dark at this hour. */
    for (let index = -2; index <= 2; index += 1) {
      tbBox(wall, [7, 4.4, .3], tbStandard(0x22303c, { roughness: .5, metalness: .3 }),
        [index * 11, 19, .95], [0, 0, 0], false);
    }
    /* Downpipes, which is what breaks the wall up in the reference. */
    [-19, 6, 21].forEach((x) => tbTube(wall, .3, 15, frame, [x, 7.5, 1.1], [0, 0, 0], 8));
    /* The wall pack: a gooseneck lamp throwing a warm pool across the blacktop. */
    const glow = new THREE.MeshBasicMaterial({ color: 0xffe1a8 });
    tbBox(wall, [.34, .34, 1.5], frame, [13, 12.6, 1.6], [0, 0, 0], false);
    tbMesh(wall, tbGeometry("wallpack", () => new THREE.ConeGeometry(.85, 1.1, 12, 1, true)),
      glow, [13, 12.3, 2.5], [1, 1, 1], [Math.PI * .82, 0, 0], false);
    const flood = new THREE.SpotLight(0xffc078, 3.4, 78, .95, .58, 1.1);
    flood.position.set(13, 12.3, -(radius + 6.4));
    flood.target.position.set(-2, 1, 2);
    group.add(flood);
    group.add(flood.target);
    environment.lights.flood = flood;
  }

  /* A swing set, in the middle distance where it reads as a silhouette. */
  if (prop === "swings") {
    const steel = tbStandard(0x53606b, { roughness: .6, metalness: .35 });
    const seat = tbStandard(0x24282d, { roughness: .9 });
    const set = new THREE.Group();
    set.position.set(-(radius + 15), 0, radius * .7);
    set.rotation.y = .5;
    group.add(set);
    [-6, 6].forEach((x) => {
      tbTube(set, .18, 11.4, steel, [x, 5.6, -1.9], [.32, 0, 0], 8);
      tbTube(set, .18, 11.4, steel, [x, 5.6, 1.9], [-.32, 0, 0], 8);
    });
    tbTube(set, .2, 13.4, steel, [0, 10.9, 0], [0, 0, Math.PI / 2], 8);
    [-3.4, 0, 3.4].forEach((x) => {
      [-.5, .5].forEach((z) => tbTube(set, .035, 7.4, steel, [x + z * .8, 7.1, 0], [0, 0, 0], 5));
      tbBox(set, [1.5, .14, .55], seat, [x, 3.4, 0]);
    });
  }

  if (prop === "lines") {
    /* Faint hopscotch and four-square paint outside the court, for context. */
    const paint = new THREE.MeshBasicMaterial({
      color: venue.line, transparent: true, opacity: .16, side: THREE.DoubleSide
    });
    const patch = new THREE.Mesh(new THREE.RingGeometry(radius + 8, radius + 8.16, 60), paint);
    patch.rotation.x = -Math.PI / 2;
    patch.position.y = .01;
    group.add(patch);
  }

  environment.animated.push(group);
}

/**
 * Dust and pollen drifting over the court. Kicked up by hard hits, so it also
 * doubles as impact feedback without needing its own particle system.
 */
function tbCreateDust(environment, venue) {
  const count = 220;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (Math.random() - .5) * 34;
    positions[index * 3 + 1] = Math.random() * 11;
    positions[index * 3 + 2] = (Math.random() - .5) * 34;
    speeds[index] = .12 + Math.random() * .4;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: venue.dust ?? (venue.key === "night" ? 0xbcd6ea : 0xfff2d4),
    size: .13, transparent: true, opacity: .34, depthWrite: false
  }));
  points.frustumCulled = false;
  environment.group.add(points);
  return { points, speeds, surge: 0 };
}

function updateEnvironment(environment, delta) {
  const dust = environment.dust;
  if (!dust) return;
  const positions = dust.points.geometry.attributes.position.array;
  const lift = 1 + dust.surge * 5;
  for (let index = 0; index < dust.speeds.length; index += 1) {
    const offset = index * 3;
    positions[offset + 1] += dust.speeds[index] * delta * lift;
    positions[offset] += Math.sin(positions[offset + 1] * .6 + index) * delta * .3;
    if (positions[offset + 1] > 12) {
      positions[offset + 1] = 0;
      positions[offset] = (Math.random() - .5) * 34;
      positions[offset + 2] = (Math.random() - .5) * 34;
    }
  }
  dust.points.geometry.attributes.position.needsUpdate = true;
  dust.points.material.opacity = .3 + dust.surge * .32;
  dust.surge = Math.max(0, dust.surge - delta * 1.6);
}

function surgeDust(environment, amount = 1) {
  if (environment.dust) environment.dust.surge = Math.min(1.4, environment.dust.surge + amount);
}

/* -------------------------------------------------------------- debug gizmos */

/**
 * The developer overlay's 3D half: legal-zone discs, the live rope tension bar,
 * the predicted ball path and whatever the AI is currently aiming at. All in one
 * group so the whole thing is a single `visible` toggle.
 */
function createDebugGizmos(config) {
  const group = new THREE.Group();
  group.visible = false;

  const zoneMaterial = (colour) => new THREE.MeshBasicMaterial({
    color: colour, transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false
  });
  /* Each legal half drawn as a clipped half-disc: a circle sector pair. */
  [[1, 0x2f7fd0], [-1, 0xd8352a]].forEach(([side, colour]) => {
    const shape = new THREE.Shape();
    const inner = config.neutralHalfWidth;
    const outer = config.courtRadius;
    const start = Math.acos(Math.min(1, inner / outer));
    shape.moveTo(side * inner, -Math.sqrt(outer * outer - inner * inner));
    shape.lineTo(side * inner, Math.sqrt(outer * outer - inner * inner));
    const steps = 30;
    for (let index = 0; index <= steps; index += 1) {
      const angle = (side > 0 ? start : Math.PI - start) + (side > 0 ? 1 : -1) * (-2 * start) * (index / steps);
      shape.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    }
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), zoneMaterial(colour));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = .05;
    group.add(mesh);
  });

  /* Predicted trajectory: a fixed-length line whose points are rewritten. */
  const trajectoryPoints = 90;
  const trajectoryGeometry = new THREE.BufferGeometry();
  trajectoryGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(trajectoryPoints * 3), 3));
  const trajectory = new THREE.Line(trajectoryGeometry, new THREE.LineBasicMaterial({ color: 0x9dff5e }));
  trajectory.frustumCulled = false;
  group.add(trajectory);

  /* AI target marker. */
  const target = new THREE.Mesh(
    new THREE.RingGeometry(.34, .5, 20),
    new THREE.MeshBasicMaterial({ color: 0xff4fd8, side: THREE.DoubleSide, depthWrite: false })
  );
  target.rotation.x = -Math.PI / 2;
  group.add(target);

  /* Rope tension bar climbing the pole. */
  const tension = new THREE.Mesh(
    new THREE.BoxGeometry(.16, 1, .16),
    new THREE.MeshBasicMaterial({ color: 0xffc63d })
  );
  tension.position.set(1.1, .5, 0);
  group.add(tension);

  group.userData = { trajectory, trajectoryPoints, target, tension };
  return group;
}

function updateDebugGizmos(gizmos, sim, aiTarget) {
  if (!gizmos.visible) return;
  const { trajectory, trajectoryPoints, target, tension } = gizmos.userData;
  const positions = trajectory.geometry.attributes.position.array;
  let written = 0;
  tbPredict(sim, 2.2, (ghost) => {
    if (written >= trajectoryPoints) return true;
    positions[written * 3] = ghost.position.x;
    positions[written * 3 + 1] = ghost.position.y;
    positions[written * 3 + 2] = ghost.position.z;
    written += 1;
    return false;
  }, 1 / 40);
  for (let index = written; index < trajectoryPoints; index += 1) {
    positions[index * 3] = positions[(written - 1) * 3] || 0;
    positions[index * 3 + 1] = positions[(written - 1) * 3 + 1] || 0;
    positions[index * 3 + 2] = positions[(written - 1) * 3 + 2] || 0;
  }
  trajectory.geometry.attributes.position.needsUpdate = true;

  if (aiTarget) {
    target.visible = true;
    target.position.set(aiTarget.x, .07, aiTarget.z);
  } else {
    target.visible = false;
  }

  const height = Math.max(.05, Math.min(9, sim.tension * .55));
  tension.scale.y = height;
  tension.position.y = height / 2;
}
