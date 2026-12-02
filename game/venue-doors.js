(function () {
  function create(THREE, parent, { x, z, width, height = 2.5, rotation = 0, direction = 1, gate = false }) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotation;
    parent.add(root);
    const metal = new THREE.MeshStandardMaterial({ color: gate ? 0x455a50 : 0x344851, roughness: .68 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x496574, roughness: .28, transparent: true, opacity: .72 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xb8c5bf, roughness: .40 });
    const add = (frame, material, px, y, w, h, d = .09) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      part.position.set(px, y, 0);
      part.castShadow = material !== glass;
      part.receiveShadow = true;
      frame.add(part);
    };
    const leafWidth = width / 2 - .075;
    const leaves = [-1, 1].map(side => {
      const leaf = new THREE.Group();
      leaf.position.x = side * (width / 2 - .045);
      const center = -.5 * side * leafWidth;
      for (const edge of [0, -side * (leafWidth - .053)])
        add(leaf, metal, edge - side * .027, height / 2, .065, height);
      for (const y of gate ? [.13, height * .55, height -.045] : [.06, height *.36, height-.05])
        add(leaf, metal, center, y, leafWidth, .09);
      if (gate) for (let index=1; index<7; index++) {
        add(leaf, metal, -side * leafWidth * index / 7, height / 2, .05, height-.12);
      } else {
        add(leaf, metal, center, height*.19, leafWidth-.06, height*.31);
        add(leaf, glass, center, height*.671, leafWidth-.14, height*.60, .045);
        add(leaf, trim, -side*(leafWidth-.17), height*.44, .085, .27, .16);
      }
      root.add(leaf);
      return leaf;
    });
    let openness = 0;
    const sine = Math.sin(rotation), cosine = Math.cos(rotation);
    const local = (px, pz) => [(px-x)*cosine-(pz-z)*sine,(px-x)*sine+(pz-z)*cosine];
    return {
      root,
      blocks(px, pz, pad) {
        const [across, depth] = local(px,pz);
        return openness < .60 && Math.abs(across) < width/2+pad && Math.abs(depth) < .08+pad;
      },
      update(positions, dt) {
        let requested = false;
        for (const p of positions) {
          const [across, depth] = local(p.x,p.z);
          if (Math.abs(across)<width/2+.58 && Math.abs(depth)<Math.max(2.2,width*.68) && (p.y??0)<height) requested=true;
        }
        const next = Math.max(0,Math.min(1,openness+dt*(requested?4.6:-2.25)));
        if (openness === next) return;
        openness = next;
        const angle = direction*openness*openness*(3-2*openness)*1.48;
        leaves[0].rotation.y = angle;
        leaves[1].rotation.y = -angle;
      },
    };
  }
  globalThis.SportVenueDoors = { create };
})();
