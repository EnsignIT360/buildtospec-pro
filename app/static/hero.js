/* buildtospec.pro hero animation — scroll-driven Airbnb-style miniature contractor diorama.
   Beat 0: Hero — finished cottage exterior on oak plinth
   Beat 1: Client intake — worker with clipboard talking to customer by the porch
   Beat 2: Measurements & specs — finish strips away to 2x4 framing + animated 3D measuring overlays
   Beat 3: AI photo compliance — phone scanning the open Bedroom with a photo + scan beam
   Beat 4: One-click progress reports — phone displays compiled spec report (67%)
   Beat 5: Run the AI check — final findings & exportable score right before login prompt
   Beat 6: Login CTA — phone lowers & cottage re-dresses cleanly */
(function () {
  const container = document.getElementById('hero3d');
  if (!container || !window.THREE) return;

  // Enable proper sRGB -> linear -> sRGB color management in Three.js r149
  // so hex colors render rich and saturated instead of chalky/washed-out.
  if (THREE.ColorManagement) {
    THREE.ColorManagement.legacyMode = false;
    if ('enabled' in THREE.ColorManagement) {
      THREE.ColorManagement.enabled = true;
    }
  }

  // ---------- renderer & color pipeline ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }
  if ('ACESFilmicToneMapping' in THREE) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
  }
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 150);

  function syncViewportSize() {
    const w = container.clientWidth || window.innerWidth || 960;
    const h = container.clientHeight || window.innerHeight || 480;
    const aspect = w / Math.max(1, h);
    // Keep horizontal span comfortable on narrow portrait phones without excessive fisheye
    const minHFovHalf = Math.tan((46 * Math.PI) / 360);
    const neededVFovDeg = (2 * Math.atan(minHFovHalf / Math.max(0.42, aspect)) * 180) / Math.PI;
    camera.fov = Math.min(58, Math.max(36, neededVFovDeg));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
  }
  syncViewportSize();

  // ---------- studio lighting (warm sculpted key + natural fill) ----------
  const hemi = new THREE.HemisphereLight(0xfff5e8, 0xb69582, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe6c7, 1.55);
  sun.position.set(10, 18, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 42;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0xffcfd6, 0.45);
  rim.position.set(-10, 9, -9);
  scene.add(rim);

  const interiorLight = new THREE.PointLight(0xffcb80, 0.55, 11, 1.5);
  interiorLight.position.set(0, 2.9, 0.2);
  scene.add(interiorLight);

  // ---------- easing & timing helpers ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const P = (t, start, end) => clamp01((t - start) / (end - start));
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOutBack = (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const TOTAL = 23;

  function setTexSRGB(tex) {
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if ('encoding' in tex && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }

  // ---------- beveled toy-like geometry helpers ----------
  function roundedRectShape(w, d, r) {
    const s = new THREE.Shape();
    const hw = w / 2;
    const hd = d / 2;
    const rr = Math.min(r, hw * 0.9, hd * 0.9);
    s.moveTo(-hw + rr, -hd);
    s.lineTo(hw - rr, -hd);
    s.absarc(hw - rr, -hd + rr, rr, -Math.PI / 2, 0, false);
    s.lineTo(hw, hd - rr);
    s.absarc(hw - rr, hd - rr, rr, 0, Math.PI / 2, false);
    s.lineTo(-hw + rr, hd);
    s.absarc(-hw + rr, hd - rr, rr, Math.PI / 2, Math.PI, false);
    s.lineTo(-hw, -hd + rr);
    s.absarc(-hw + rr, -hd + rr, rr, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  function roundedBoxGeo(w, h, d, r = 0.08, bevel = 0.03) {
    const b = Math.min(bevel, w * 0.15, h * 0.25, d * 0.15);
    const shape = roundedRectShape(Math.max(0.02, w - 2 * b), Math.max(0.02, d - 2 * b), Math.max(0.01, r - b));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.02, h - 2 * b),
      bevelEnabled: b > 0.001,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
      curveSegments: 8,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }

  function gableGeo(w, wallH, peakH, thickness) {
    const s = new THREE.Shape();
    const hw = w / 2;
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, wallH);
    s.lineTo(0, wallH + peakH);
    s.lineTo(-hw, wallH);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -thickness / 2);
    return geo;
  }

  // ---------- vibrant Airbnb miniature palette ----------
  const M = {
    woodOak: new THREE.MeshStandardMaterial({ color: 0xc88a55, roughness: 0.72 }),
    woodWalnut: new THREE.MeshStandardMaterial({ color: 0x7d4c29, roughness: 0.78 }),
    lumber: new THREE.MeshStandardMaterial({ color: 0xe3b172, roughness: 0.76 }),
    lumberBeam: new THREE.MeshStandardMaterial({ color: 0xcf944f, roughness: 0.76 }),
    subfloor: new THREE.MeshStandardMaterial({ color: 0xdab07b, roughness: 0.85 }),
    trimWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
    sidingCream: new THREE.MeshStandardMaterial({ color: 0xf7e6d2, roughness: 0.82 }),
    drywallPainted: new THREE.MeshStandardMaterial({ color: 0xfefaf4, roughness: 0.75 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xd4c7ba, roughness: 0.9 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6fb85c, roughness: 0.92 }),
    roofCoral: new THREE.MeshStandardMaterial({ color: 0xff5a5f, roughness: 0.5 }),
    roofCoralDark: new THREE.MeshStandardMaterial({ color: 0xd93c42, roughness: 0.56 }),
    chimney: new THREE.MeshStandardMaterial({ color: 0xc2594b, roughness: 0.82 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.82 }),
    winGlow: new THREE.MeshStandardMaterial({
      color: 0xffd56b,
      emissive: 0xffa733,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    }),
    doorCoral: new THREE.MeshStandardMaterial({ color: 0xee4c50, roughness: 0.52 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xf3bd42, roughness: 0.3, metalness: 0.65 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6d452a, roughness: 0.88 }),
    blossom1: new THREE.MeshStandardMaterial({ color: 0xff8da1, roughness: 0.76 }),
    blossom2: new THREE.MeshStandardMaterial({ color: 0xffb8c6, roughness: 0.78 }),
    leaf1: new THREE.MeshStandardMaterial({ color: 0x57a651, roughness: 0.84 }),
    leaf2: new THREE.MeshStandardMaterial({ color: 0x41883d, roughness: 0.88 }),
    flowerYellow: new THREE.MeshStandardMaterial({ color: 0xffd54a, roughness: 0.6 }),
    flowerCoral: new THREE.MeshStandardMaterial({ color: 0xff5a5f, roughness: 0.6 }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xc96545, roughness: 0.78 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf3c39b, roughness: 0.75 }),
    hardhat: new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 }),
    vest: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 }),
    denim: new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.85 }),
    sweater: new THREE.MeshStandardMaterial({ color: 0x4d9380, roughness: 0.85 }),
    pantsDark: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }),
    hairDark: new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.85 }),
    measureGold: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.4 }),
    measureCoral: new THREE.MeshStandardMaterial({ color: 0xff5a5f, emissive: 0xff5a5f, emissiveIntensity: 0.4, roughness: 0.4 }),
    scanBeam: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    scanLaser: new THREE.MeshBasicMaterial({ color: 0xff5a5f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    phoneBody: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.45 }),
    phoneRim: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.7 }),
    flash: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, toneMapped: false }),
  };

  function makeBox(w, h, d, mat, r = 0.05, bevel = 0.015, shadow = true) {
    const m = new THREE.Mesh(roundedBoxGeo(w, h, d, r, bevel), mat);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    return m;
  }

  // ---------- transparent shadow-catcher ground ----------
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(45, 45),
    new THREE.ShadowMaterial({ color: 0x522e24, opacity: 0.16 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  // ---------- diorama plinth & yard ----------
  const diorama = new THREE.Group();
  scene.add(diorama);

  const plinthGroup = new THREE.Group();
  diorama.add(plinthGroup);

  const plinthFoot = makeBox(12.2, 0.22, 10.0, M.woodWalnut, 0.9, 0.04);
  plinthFoot.position.y = 0.11;
  plinthGroup.add(plinthFoot);

  const plinthTop = makeBox(12.8, 0.52, 10.6, M.woodOak, 0.95, 0.06);
  plinthTop.position.y = 0.46;
  plinthGroup.add(plinthTop);

  const grassPad = makeBox(12.1, 0.22, 9.9, M.grass, 0.8, 0.05);
  grassPad.position.y = 0.80;
  grassPad.castShadow = false;
  plinthGroup.add(grassPad);

  const BASE_Y = 0.90;

  // Stepping-stone garden path
  [
    [0.0, 3.35, 0.95, 0.55],
    [0.12, 4.05, 0.82, 0.48],
    [-0.08, 4.68, 0.76, 0.44],
  ].forEach(([px, pz, pw, pd]) => {
    const stone = makeBox(pw, 0.08, pd, M.stone, 0.2, 0.02);
    stone.position.set(px, BASE_Y + 0.02, pz);
    plinthGroup.add(stone);
  });

  // White picket fence
  const fenceGroup = new THREE.Group();
  diorama.add(fenceGroup);
  function addFenceRun(xStart, xEnd, zPos, count) {
    const railTop = makeBox(Math.abs(xEnd - xStart) + 0.15, 0.06, 0.06, M.trimWhite, 0.02, 0.01);
    railTop.position.set((xStart + xEnd) / 2, BASE_Y + 0.38, zPos);
    const railBot = makeBox(Math.abs(xEnd - xStart) + 0.15, 0.06, 0.06, M.trimWhite, 0.02, 0.01);
    railBot.position.set((xStart + xEnd) / 2, BASE_Y + 0.16, zPos);
    fenceGroup.add(railTop, railBot);
    for (let i = 0; i < count; i++) {
      const px = lerp(xStart, xEnd, i / Math.max(1, count - 1));
      const picket = makeBox(0.11, 0.54, 0.07, M.trimWhite, 0.03, 0.015);
      picket.position.set(px, BASE_Y + 0.27, zPos);
      fenceGroup.add(picket);
    }
  }
  addFenceRun(-5.1, -2.1, 4.35, 7);
  addFenceRun(2.1, 5.1, 4.35, 7);

  // Coral mailbox
  const mailbox = new THREE.Group();
  const mbPost = makeBox(0.1, 0.72, 0.1, M.trimWhite, 0.03, 0.01);
  mbPost.position.y = 0.36;
  const mbBox = makeBox(0.28, 0.22, 0.4, M.doorCoral, 0.08, 0.02);
  mbBox.position.y = 0.76;
  mailbox.add(mbPost, mbBox);
  mailbox.position.set(1.25, BASE_Y, 4.1);
  diorama.add(mailbox);

  // ---------- trees & shrubs ----------
  const propItems = [];
  function addProp(obj, delay) {
    diorama.add(obj);
    propItems.push({ obj, delay });
    return obj;
  }

  function makeBlossomTree(scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 1.55, 12), M.trunk);
    trunk.position.y = 0.78;
    trunk.castShadow = true;
    g.add(trunk);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.85, 10), M.trunk);
    branch.position.set(0.32, 1.32, 0.08);
    branch.rotation.z = -0.55;
    branch.castShadow = true;
    g.add(branch);
    [
      [0, 1.95, 0, 0.88, M.blossom1],
      [-0.56, 1.82, 0.26, 0.62, M.blossom2],
      [0.62, 1.85, 0.18, 0.64, M.blossom1],
      [0.12, 2.38, -0.24, 0.66, M.blossom2],
      [-0.22, 2.25, 0.38, 0.52, M.leaf1],
      [0.36, 2.28, -0.35, 0.48, M.blossom1],
    ].forEach(([x, y, z, r, mat]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
      puff.position.set(x, y, z);
      puff.scale.y = 0.86;
      puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    });
    g.scale.setScalar(scale);
    return g;
  }

  function makeLeafTree(scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.35, 12), M.trunk);
    trunk.position.y = 0.68;
    trunk.castShadow = true;
    g.add(trunk);
    [
      [0, 1.65, 0, 0.76, M.leaf1],
      [-0.4, 1.5, 0.22, 0.52, M.leaf2],
      [0.42, 1.58, -0.18, 0.54, M.leaf1],
      [0.04, 2.15, 0.05, 0.56, M.leaf2],
    ].forEach(([x, y, z, r, mat]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
      puff.position.set(x, y, z);
      puff.scale.y = 0.92;
      puff.castShadow = true;
      g.add(puff);
    });
    g.scale.setScalar(scale);
    return g;
  }

  function makeBush(hasFlowers = true) {
    const g = new THREE.Group();
    [
      [0, 0.26, 0, 0.34, M.leaf1],
      [-0.26, 0.21, 0.12, 0.24, M.leaf2],
      [0.25, 0.22, -0.08, 0.26, M.leaf1],
    ].forEach(([x, y, z, r, mat]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      s.position.set(x, y, z);
      s.scale.y = 0.85;
      s.castShadow = true;
      g.add(s);
    });
    if (hasFlowers) {
      [
        [-0.12, 0.44, 0.16, M.flowerCoral],
        [0.16, 0.42, 0.12, M.flowerYellow],
        [0.02, 0.49, -0.1, M.flowerCoral],
      ].forEach(([x, y, z, mat]) => {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mat);
        f.position.set(x, y, z);
        g.add(f);
      });
    }
    return g;
  }

  const treeLeft = makeBlossomTree(1.06);
  treeLeft.position.set(-4.35, BASE_Y, 1.45);
  addProp(treeLeft, 0.25);

  const treeRight = makeLeafTree(0.95);
  treeRight.position.set(4.45, BASE_Y, -1.65);
  addProp(treeRight, 0.35);

  const treeBack = makeBlossomTree(0.78);
  treeBack.position.set(-4.1, BASE_Y, -3.15);
  addProp(treeBack, 0.42);

  [
    [-2.5, 3.25, true, 0.46],
    [2.5, 3.25, true, 0.48],
    [4.25, 1.55, false, 0.50],
    [4.45, 2.35, true, 0.54],
    [-4.55, 3.15, true, 0.56],
    [3.85, -3.25, false, 0.52],
  ].forEach(([x, z, fl, d]) => {
    const b = makeBush(fl);
    b.position.set(x, BASE_Y, z);
    addProp(b, d);
  });

  // ---------- the house: timber framing core + strippable finish shell ----------
  const house = new THREE.Group();
  house.position.y = BASE_Y;
  diorama.add(house);

  const W = 6.4;
  const D = 5.0;
  const WALL_H = 2.35;
  const SLAB_H = 0.32;

  // Stone foundation + timber rim joists + raw subfloor planks (no furniture!)
  const foundation = makeBox(W + 0.32, 0.22, D + 0.32, M.stone, 0.14, 0.03);
  foundation.position.y = 0.11;
  house.add(foundation);

  const subfloorGroup = new THREE.Group();
  house.add(subfloorGroup);

  const rimFloor = makeBox(W, 0.14, D, M.lumberBeam, 0.06, 0.015);
  rimFloor.position.y = 0.25;
  subfloorGroup.add(rimFloor);

  // Subtle unsealed subfloor plank strips across the floor deck
  const plankCount = 10;
  const plankD = (D - 0.3) / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const pz = -D / 2 + 0.15 + plankD * (i + 0.5);
    const plank = makeBox(W - 0.24, 0.04, plankD - 0.035, i % 2 === 0 ? M.subfloor : M.lumber, 0.015, 0.005);
    plank.position.set(0, SLAB_H + 0.01, pz);
    subfloorGroup.add(plank);
  }

  // Porch deck + steps (stays as bare wood porch!)
  const porchDeck = makeBox(2.2, 0.2, 0.95, M.woodOak, 0.08, 0.02);
  porchDeck.position.set(0, 0.2, D / 2 + 0.46);
  const porchStep = makeBox(1.5, 0.12, 0.45, M.woodOak, 0.06, 0.015);
  porchStep.position.set(0, 0.07, D / 2 + 1.05);
  house.add(porchDeck, porchStep);

  // ---------- 2x4 timber stud wall builder ----------
  // Builds a crisp miniature timber frame centered at (0,0,0) along X with openings:
  // openings = [{ x, w, yBottom, h }]
  function makeStudWall(length, height, thick = 0.14, openings = [], studSpacing = 0.54) {
    const wg = new THREE.Group();
    const plateH = 0.075;
    // Sole plate + double top plate
    const sole = makeBox(length, plateH, thick, M.lumberBeam, 0.015, 0.006);
    sole.position.y = plateH / 2;
    const top1 = makeBox(length, plateH, thick, M.lumberBeam, 0.015, 0.006);
    top1.position.y = height - plateH * 1.5;
    const top2 = makeBox(length, plateH, thick, M.lumberBeam, 0.015, 0.006);
    top2.position.y = height - plateH / 2;
    wg.add(sole, top1, top2);

    const studW = 0.075;
    const clearH = height - plateH * 3;
    const clearBaseY = plateH;

    function insideOpening(sx) {
      return openings.find((op) => sx > op.x - op.w / 2 - 0.04 && sx < op.x + op.w / 2 + 0.04);
    }

    const count = Math.max(2, Math.round(length / studSpacing));
    for (let i = 0; i <= count; i++) {
      const sx = lerp(-length / 2 + studW / 2, length / 2 - studW / 2, i / count);
      const op = insideOpening(sx);
      if (!op) {
        const stud = makeBox(studW, clearH, thick * 0.92, M.lumber, 0.012, 0.005);
        stud.position.set(sx, clearBaseY + clearH / 2, 0);
        wg.add(stud);
      } else {
        // Cripple studs below window sill
        if (op.yBottom > plateH + 0.16) {
          const cripH = op.yBottom - plateH;
          const crip = makeBox(studW, cripH, thick * 0.92, M.lumber, 0.01, 0.004);
          crip.position.set(sx, plateH + cripH / 2, 0);
          wg.add(crip);
        }
        // Cripple studs above header
        const headTop = op.yBottom + op.h + 0.14;
        const remH = height - plateH * 2 - headTop;
        if (remH > 0.08) {
          const topCrip = makeBox(studW, remH, thick * 0.92, M.lumber, 0.01, 0.004);
          topCrip.position.set(sx, headTop + remH / 2, 0);
          wg.add(topCrip);
        }
      }
    }

    // Framing around each window / door opening (king studs, header, sill)
    openings.forEach((op) => {
      [-1, 1].forEach((side) => {
        const kx = op.x + side * (op.w / 2 + studW / 2);
        const king = makeBox(studW, clearH, thick * 0.95, M.lumberBeam, 0.012, 0.005);
        king.position.set(kx, clearBaseY + clearH / 2, 0);
        wg.add(king);
      });
      const header = makeBox(op.w + studW * 2, 0.14, thick, M.lumberBeam, 0.015, 0.006);
      header.position.set(op.x, op.yBottom + op.h + 0.07, 0);
      wg.add(header);
      if (op.yBottom > plateH + 0.05) {
        const sill = makeBox(op.w + 0.04, 0.075, thick, M.lumberBeam, 0.015, 0.005);
        sill.position.set(op.x, op.yBottom - 0.037, 0);
        wg.add(sill);
      }
    });

    return wg;
  }

  // ---------- permanent timber framing skeleton (exposed when finish strips away!) ----------
  const framingGroup = new THREE.Group();
  framingGroup.position.y = SLAB_H;
  house.add(framingGroup);

  // Back exterior stud wall
  const frameBack = makeStudWall(W, WALL_H, 0.16, [{ x: 1.4, w: 0.85, yBottom: 1.05, h: 0.72 }]);
  frameBack.position.set(0, 0, -D / 2 + 0.09);
  framingGroup.add(frameBack);

  // Left exterior stud wall (bedroom window rough opening)
  const frameLeft = makeStudWall(D - 0.32, WALL_H, 0.16, [{ x: -0.95, w: 1.02, yBottom: 0.85, h: 0.95 }]);
  frameLeft.rotation.y = Math.PI / 2;
  frameLeft.position.set(-W / 2 + 0.09, 0, 0);
  framingGroup.add(frameLeft);

  // Right exterior stud wall (kitchen window rough opening)
  const frameRight = makeStudWall(D - 0.32, WALL_H, 0.16, [{ x: -0.95, w: 1.02, yBottom: 0.85, h: 0.95 }]);
  frameRight.rotation.y = Math.PI / 2;
  frameRight.position.set(W / 2 - 0.09, 0, 0);
  framingGroup.add(frameRight);

  // Note: front wall has no framing so the cutaway room & phone inspection have a clear unobstructed view

  // Interior room partition stud walls (Bath/Bedroom-Kitchen & Bedroom/Kitchen)
  const partH = 1.95;
  // Back partition with framed doorway into Bath (x around 0.2)
  const framePartHoriz = makeStudWall(W - 0.34, partH, 0.13, [{ x: 0.15, w: 0.85, yBottom: 0.08, h: 1.55 }], 0.52);
  framePartHoriz.position.set(0, 0, -0.25);
  framingGroup.add(framePartHoriz);

  // Vertical partition between Bedroom (left) and Kitchen (right), with framed doorway
  const framePartVert = makeStudWall(D / 2 - 0.08, partH, 0.13, [{ x: -0.55, w: 0.78, yBottom: 0.08, h: 1.55 }], 0.5);
  framePartVert.rotation.y = Math.PI / 2;
  framePartVert.position.set(-0.05, 0, 1.06);
  framingGroup.add(framePartVert);

  // Bedroom interior contractor finish progress (visible inside Bedroom bay!):
  // Painted drywall panels on the inner Bedroom walls + Honey Oak baseboard trim (NO furniture!)
  const bedroomFinish = new THREE.Group();
  framingGroup.add(bedroomFinish);

  // Painted drywall on Bedroom left wall (cut around window) & back partition
  const bedDrywallBack = makeBox(2.85, 1.72, 0.04, M.drywallPainted, 0.015, 0.005);
  bedDrywallBack.position.set(-1.58, 0.86, -0.17);
  const bedDrywallLeftBot = makeBox(0.04, 0.84, 2.4, M.drywallPainted, 0.015, 0.005);
  bedDrywallLeftBot.position.set(-W / 2 + 0.19, 0.42, 1.05);
  const bedDrywallLeftA = makeBox(0.04, 1.72, 0.6, M.drywallPainted, 0.015, 0.005);
  bedDrywallLeftA.position.set(-W / 2 + 0.19, 0.86, 0.15);
  const bedDrywallLeftB = makeBox(0.04, 1.72, 0.72, M.drywallPainted, 0.015, 0.005);
  bedDrywallLeftB.position.set(-W / 2 + 0.19, 0.86, 1.92);
  bedroomFinish.add(bedDrywallBack, bedDrywallLeftBot, bedDrywallLeftA, bedDrywallLeftB);

  // Crisp Honey Oak baseboard trim installed along bedroom walls
  const trimBack = makeBox(2.86, 0.15, 0.055, M.woodOak, 0.015, 0.008);
  trimBack.position.set(-1.58, 0.075, -0.14);
  const trimLeft = makeBox(0.055, 0.15, 2.42, M.woodOak, 0.015, 0.008);
  trimLeft.position.set(-W / 2 + 0.22, 0.075, 1.05);
  const trimRight = makeBox(0.055, 0.15, 1.02, M.woodOak, 0.015, 0.008);
  trimRight.position.set(-0.14, 0.075, 1.78);
  bedroomFinish.add(trimBack, trimLeft, trimRight);

  // Exposed timber roof trusses (revealed briefly as coral roof strips off!)
  const trussGroup = new THREE.Group();
  trussGroup.position.y = SLAB_H + WALL_H - 0.02;
  house.add(trussGroup);

  const PEAK_H = 1.85;
  const rafterLen = Math.hypot(D / 2 + 0.2, PEAK_H);
  const rafterAngle = Math.atan2(PEAK_H, D / 2);

  [-2.85, -1.72, -0.58, 0.58, 1.72, 2.85].forEach((tx) => {
    const truss = new THREE.Group();
    const chord = makeBox(0.08, 0.09, D + 0.1, M.lumberBeam, 0.01, 0.005);
    chord.position.y = 0.045;
    const rafL = makeBox(0.08, 0.09, rafterLen, M.lumber, 0.01, 0.005);
    rafL.rotation.x = rafterAngle;
    rafL.position.set(0, PEAK_H / 2 + 0.02, D / 4 + 0.04);
    const rafR = makeBox(0.08, 0.09, rafterLen, M.lumber, 0.01, 0.005);
    rafR.rotation.x = -rafterAngle;
    rafR.position.set(0, PEAK_H / 2 + 0.02, -(D / 4 + 0.04));
    const kingPost = makeBox(0.075, PEAK_H - 0.12, 0.08, M.lumberBeam, 0.01, 0.004);
    kingPost.position.y = PEAK_H / 2;
    truss.add(chord, rafL, rafR, kingPost);
    truss.position.x = tx;
    trussGroup.add(truss);
  });
  const ridgeBeam = makeBox(W + 0.2, 0.12, 0.09, M.lumberBeam, 0.015, 0.005);
  ridgeBeam.position.y = PEAK_H + 0.02;
  trussGroup.add(ridgeBeam);

  // ---------- strippable exterior finish shell (siding, windows, door, porch canopy, roof) ----------
  const finishWalls = [];
  function addFinishPanel(mesh, dirX, dirY, dirZ) {
    house.add(mesh);
    finishWalls.push({ mesh, basePos: mesh.position.clone(), dir: new THREE.Vector3(dirX, dirY, dirZ) });
    return mesh;
  }

  const WT_FINISH = 0.1;
  // Outer siding panels wrapping the 4 stud walls
  const sidBack = makeBox(W + 0.14, WALL_H + 0.06, WT_FINISH, M.sidingCream, 0.03, 0.015);
  sidBack.position.set(0, SLAB_H + WALL_H / 2, -D / 2 - 0.02);
  addFinishPanel(sidBack, 0, 0.4, -1.6);

  const sidLeft = makeBox(WT_FINISH, WALL_H + 0.06, D + 0.14, M.sidingCream, 0.03, 0.015);
  sidLeft.position.set(-W / 2 - 0.02, SLAB_H + WALL_H / 2, 0);
  addFinishPanel(sidLeft, -1.6, 0.4, 0);

  const sidRight = makeBox(WT_FINISH, WALL_H + 0.06, D + 0.14, M.sidingCream, 0.03, 0.015);
  sidRight.position.set(W / 2 + 0.02, SLAB_H + WALL_H / 2, 0);
  addFinishPanel(sidRight, 1.6, 0.4, 0);

  // Front siding facade + door + windows (strips outward & fades!)
  const frontSidingGroup = new THREE.Group();
  frontSidingGroup.position.set(0, 0, 0);
  const sidFront = makeBox(W + 0.14, WALL_H + 0.06, WT_FINISH, M.sidingCream, 0.03, 0.015);
  sidFront.position.set(0, SLAB_H + WALL_H / 2, D / 2 + 0.02);
  frontSidingGroup.add(sidFront);

  // Front door + frame + glowing porthole + porch lantern
  const doorFrame = makeBox(1.12, 1.88, 0.12, M.trimWhite, 0.04, 0.015);
  doorFrame.position.set(0, SLAB_H + 0.94, D / 2 + 0.07);
  const doorLeaf = makeBox(0.92, 1.74, 0.14, M.doorCoral, 0.04, 0.015);
  doorLeaf.position.set(0, SLAB_H + 0.89, D / 2 + 0.09);
  const doorGlass = makeBox(0.46, 0.42, 0.16, M.winGlow, 0.04, 0.01, false);
  doorGlass.position.set(0, SLAB_H + 1.32, D / 2 + 0.1);
  const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), M.brass);
  doorKnob.position.set(0.32, SLAB_H + 0.86, D / 2 + 0.19);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.winGlow);
  lantern.position.set(0.75, SLAB_H + 1.48, D / 2 + 0.2);
  frontSidingGroup.add(doorFrame, doorLeaf, doorGlass, doorKnob, lantern);

  function makeWindowUnit(w = 0.95, h = 0.95, hasFlowerBox = true) {
    const wg = new THREE.Group();
    const frame = makeBox(w + 0.16, h + 0.16, 0.1, M.trimWhite, 0.04, 0.015);
    const glass = makeBox(w, h, 0.12, M.winGlow, 0.02, 0.01, false);
    const barV = makeBox(0.06, h, 0.14, M.trimWhite, 0.01, 0.005, false);
    const barH = makeBox(w, 0.06, 0.14, M.trimWhite, 0.01, 0.005, false);
    const sill = makeBox(w + 0.28, 0.1, 0.2, M.woodOak, 0.03, 0.01);
    sill.position.set(0, -h / 2 - 0.06, 0.05);
    wg.add(frame, glass, barV, barH, sill);
    if (hasFlowerBox) {
      const box = makeBox(w + 0.06, 0.18, 0.22, M.terracotta, 0.04, 0.01);
      box.position.set(0, -h / 2 - 0.18, 0.1);
      wg.add(box);
      [-0.25, 0, 0.25].forEach((fx, idx) => {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), M.leaf1);
        leaf.position.set(fx, -h / 2 - 0.04, 0.12);
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 8, 8),
          idx % 2 === 0 ? M.flowerCoral : M.flowerYellow
        );
        fl.position.set(fx, -h / 2 + 0.04, 0.14);
        wg.add(leaf, fl);
      });
    }
    return wg;
  }

  const frontWinL = makeWindowUnit(1.12, 0.94, true);
  frontWinL.position.set(-1.85, SLAB_H + 1.38, D / 2 + 0.08);
  const frontWinR = makeWindowUnit(1.12, 0.94, true);
  frontWinR.position.set(1.85, SLAB_H + 1.38, D / 2 + 0.08);
  frontSidingGroup.add(frontWinL, frontWinR);
  addFinishPanel(frontSidingGroup, 0, 0.5, 1.8);

  const leftWin = makeWindowUnit(1.0, 0.92, true);
  leftWin.rotation.y = -Math.PI / 2;
  leftWin.position.set(-W / 2 - 0.08, SLAB_H + 1.38, 0.95);
  addFinishPanel(leftWin, -1.8, 0.4, 0);

  const rightWin = makeWindowUnit(1.0, 0.92, true);
  rightWin.rotation.y = Math.PI / 2;
  rightWin.position.set(W / 2 + 0.08, SLAB_H + 1.38, 0.95);
  addFinishPanel(rightWin, 1.8, 0.4, 0);

  // Porch canopy + posts (lifts off cleanly with finish!)
  const porchCanopy = new THREE.Group();
  const postL = makeBox(0.12, 1.85, 0.12, M.trimWhite, 0.04, 0.01);
  postL.position.set(-0.9, SLAB_H + 0.92, D / 2 + 0.8);
  const postR = makeBox(0.12, 1.85, 0.12, M.trimWhite, 0.04, 0.01);
  postR.position.set(0.9, SLAB_H + 0.92, D / 2 + 0.8);
  const porchAwning = makeBox(2.25, 0.16, 1.05, M.roofCoral, 0.06, 0.02);
  porchAwning.position.set(0, SLAB_H + 1.9, D / 2 + 0.45);
  porchAwning.rotation.x = 0.22;
  porchCanopy.add(postL, postR, porchAwning);
  house.add(porchCanopy);

  // ---------- pitched coral-terracotta roof + gable + dormer + chimney ----------
  const roofGroup = new THREE.Group();
  house.add(roofGroup);

  const ROOF_BASE_Y = SLAB_H + WALL_H - 0.05;

  const gableL = new THREE.Mesh(gableGeo(D + 0.1, 0.04, PEAK_H, 0.16), M.sidingCream);
  gableL.rotation.y = Math.PI / 2;
  gableL.position.set(-W / 2 - 0.02, ROOF_BASE_Y, 0);
  gableL.castShadow = true;

  const gableR = new THREE.Mesh(gableGeo(D + 0.1, 0.04, PEAK_H, 0.16), M.sidingCream);
  gableR.rotation.y = Math.PI / 2;
  gableR.position.set(W / 2 + 0.02, ROOF_BASE_Y, 0);
  gableR.castShadow = true;
  roofGroup.add(gableL, gableR);

  const slopeAngle = Math.atan2(PEAK_H, D / 2);
  const slopeLen = Math.hypot(D / 2 + 0.45, PEAK_H + 0.25);

  function makeRoofSlope(dir) {
    const sg = new THREE.Group();
    const slab = makeBox(W + 0.72, 0.2, slopeLen, M.roofCoral, 0.08, 0.03);
    sg.add(slab);
    for (let i = -2; i <= 2; i++) {
      const batten = makeBox(W + 0.68, 0.05, 0.14, M.roofCoralDark, 0.02, 0.01);
      batten.position.set(0, 0.1, i * 0.56);
      sg.add(batten);
    }
    sg.rotation.x = dir * slopeAngle;
    sg.position.set(0, ROOF_BASE_Y + PEAK_H / 2 + 0.04, dir * (D / 4 + 0.12));
    return sg;
  }
  roofGroup.add(makeRoofSlope(1), makeRoofSlope(-1));

  const ridgeCap = makeBox(W + 0.78, 0.22, 0.28, M.roofCoralDark, 0.08, 0.025);
  ridgeCap.position.set(0, ROOF_BASE_Y + PEAK_H + 0.1, 0);
  roofGroup.add(ridgeCap);

  // Dormer window
  const dormer = new THREE.Group();
  const dormerBody = makeBox(1.25, 0.9, 1.1, M.sidingCream, 0.05, 0.02);
  const dormerRoof = makeBox(1.42, 0.18, 1.25, M.roofCoralDark, 0.06, 0.02);
  dormerRoof.position.y = 0.52;
  const dormerWin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 20), M.winGlow);
  dormerWin.rotation.x = Math.PI / 2;
  dormerWin.position.set(0, 0.05, 0.53);
  const dormerRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.05, 10, 24), M.trimWhite);
  dormerRing.position.set(0, 0.05, 0.56);
  dormer.add(dormerBody, dormerRoof, dormerWin, dormerRing);
  dormer.position.set(-1.35, ROOF_BASE_Y + 0.95, 1.05);
  roofGroup.add(dormer);

  // Chimney + smoke
  const chimney = makeBox(0.68, 1.45, 0.68, M.chimney, 0.06, 0.02);
  chimney.position.set(1.75, ROOF_BASE_Y + PEAK_H - 0.15, -0.75);
  const chimneyCap = makeBox(0.84, 0.14, 0.84, M.stone, 0.05, 0.02);
  chimneyCap.position.set(1.75, ROOF_BASE_Y + PEAK_H + 0.58, -0.75);
  roofGroup.add(chimney, chimneyCap);

  const smokePuffs = [0, 1, 2].map((i) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.22 - i * 0.03, 12, 10), M.smoke.clone());
    p.position.set(1.75, ROOF_BASE_Y + PEAK_H + 0.85, -0.75);
    roofGroup.add(p);
    return { mesh: p, offset: i / 3 };
  });

  // ---------- zone highlight & pill badges ----------
  const plan = new THREE.Group();
  plan.position.y = BASE_Y + SLAB_H + 0.05;
  scene.add(plan);

  const bedGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff5a5f,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const bedGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 2.35), bedGlowMat);
  bedGlow.rotation.x = -Math.PI / 2;
  bedGlow.position.set(-1.55, 0.04, 1.05);
  plan.add(bedGlow);

  function makeBadge(text, x, z, bgHex, fgHex, borderHex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 140;
    const g = c.getContext('2d');
    g.shadowColor = 'rgba(15, 23, 42, 0.24)';
    g.shadowBlur = 16;
    g.shadowOffsetY = 6;
    g.fillStyle = bgHex;
    g.beginPath();
    g.roundRect(24, 20, 464, 92, 46);
    g.fill();
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    if (borderHex) {
      g.strokeStyle = borderHex;
      g.lineWidth = 5;
      g.stroke();
    }
    g.fillStyle = fgHex;
    g.font = '800 44px Inter, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
    const tex = setTexSRGB(new THREE.CanvasTexture(c));
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false });
    const s = new THREE.Sprite(mat);
    s.scale.set(2.25, 0.62, 1);
    s.position.set(x, 2.15, z);
    plan.add(s);
    return s;
  }

  const badgeBed = makeBadge('BEDROOM', -1.65, 1.05, '#ff5a5f', '#ffffff', null);
  const badgeKit = makeBadge('KITCHEN', 1.85, 1.12, '#ffffff', '#15803d', '#86efac');
  const badgeBath = makeBadge('BATH', 0, -1.25, '#ffffff', '#4338ca', '#a5b4fc');

  // ---------- Beat 1: Worker with clipboard talking to customer ----------
  const intakePeople = new THREE.Group();
  diorama.add(intakePeople);

  function buildPerson(shirtMat, pantsMat, hasHardHat) {
    const p = new THREE.Group();
    // Shoes & legs
    [-0.08, 0.08].forEach((lx) => {
      const shoe = makeBox(0.11, 0.08, 0.16, M.trunk, 0.03, 0.01);
      shoe.position.set(lx, 0.04, 0.02);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10), pantsMat);
      leg.position.set(lx, 0.25, 0);
      leg.castShadow = true;
      p.add(shoe, leg);
    });
    // Torso
    const torso = makeBox(0.32, 0.42, 0.2, shirtMat, 0.08, 0.02);
    torso.position.y = 0.62;
    p.add(torso);
    // Head
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.99;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), M.skin);
    head.castShadow = true;
    headGroup.add(head);
    [-0.055, 0.055].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), M.phoneBody);
      eye.position.set(ex, 0.02, 0.14);
      headGroup.add(eye);
    });
    if (hasHardHat) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), M.hardhat);
      dome.position.y = 0.04;
      dome.castShadow = true;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 18), M.hardhat);
      brim.position.set(0, 0.05, 0.02);
      headGroup.add(dome, brim);
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), M.hairDark);
      hair.position.set(0, 0.03, -0.02);
      hair.rotation.x = -0.25;
      headGroup.add(hair);
    }
    p.add(headGroup);
    return { group: p, head: headGroup };
  }

  const worker = buildPerson(M.vest, M.denim, true);
  // Worker arms + oak clipboard with paper
  const wArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10), M.vest);
  wArmL.position.set(-0.2, 0.62, 0.14);
  wArmL.rotation.set(0.95, 0, 0.2);
  const wArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10), M.vest);
  wArmR.position.set(0.2, 0.62, 0.14);
  wArmR.rotation.set(0.95, 0, -0.2);
  const clipboard = new THREE.Group();
  const board = makeBox(0.26, 0.03, 0.34, M.woodOak, 0.02, 0.006);
  const paper = makeBox(0.21, 0.015, 0.27, M.trimWhite, 0.01, 0.003, false);
  paper.position.y = 0.018;
  const clipMetal = makeBox(0.1, 0.025, 0.04, M.phoneRim, 0.01, 0.004, false);
  clipMetal.position.set(0, 0.025, -0.13);
  clipboard.add(board, paper, clipMetal);
  clipboard.position.set(0.04, 0.64, 0.30);
  clipboard.rotation.x = 0.55;
  worker.group.add(wArmL, wArmR, clipboard);
  worker.group.position.set(-0.92, BASE_Y, 3.68);
  worker.group.rotation.y = 0.92;
  intakePeople.add(worker.group);

  const customer = buildPerson(M.sweater, M.pantsDark, false);
  const cArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10), M.sweater);
  cArmR.position.set(-0.2, 0.64, 0.12);
  cArmR.rotation.set(0.7, 0, 0.35);
  const cArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10), M.sweater);
  cArmL.position.set(0.2, 0.58, 0.04);
  cArmL.rotation.set(0.2, 0, -0.15);
  customer.group.add(cArmR, cArmL);
  customer.group.position.set(0.12, BASE_Y, 3.88);
  customer.group.rotation.y = -1.25;
  intakePeople.add(customer.group);

  // ---------- Beat 2: Animated 3D measuring overlays ----------
  const measureGroup = new THREE.Group();
  measureGroup.position.y = BASE_Y + SLAB_H;
  diorama.add(measureGroup);

  function makeMeasureTag(text, bgHex, fgHex) {
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 110;
    const g = c.getContext('2d');
    g.shadowColor = 'rgba(15, 23, 42, 0.22)';
    g.shadowBlur = 12;
    g.fillStyle = bgHex;
    g.beginPath();
    g.roundRect(18, 16, 324, 74, 37);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = fgHex;
    g.font = '800 40px Inter, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 180, 54);
    const tex = setTexSRGB(new THREE.CanvasTexture(c));
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false });
    const s = new THREE.Sprite(mat);
    s.scale.set(1.45, 0.44, 1);
    measureGroup.add(s);
    return s;
  }

  // Bedroom Width bar (x: -3.02 .. -0.08, len = 2.94)
  const mWidthBar = makeBox(2.94, 0.055, 0.055, M.measureCoral, 0.02, 0.008, false);
  mWidthBar.position.set(-1.55, 0.16, 2.48);
  const mWidthTickL = makeBox(0.05, 0.24, 0.05, M.measureCoral, 0.01, 0.005, false);
  mWidthTickL.position.set(-3.02, 0.16, 2.48);
  const mWidthTickR = makeBox(0.05, 0.24, 0.05, M.measureCoral, 0.01, 0.005, false);
  mWidthTickR.position.set(-0.08, 0.16, 2.48);
  const tagWidth = makeMeasureTag('3.8 m', '#ff5a5f', '#ffffff');
  tagWidth.position.set(-1.55, 0.52, 2.52);

  // Bedroom Length bar (z: -0.2 .. 2.35, len = 2.55)
  const mLenBar = makeBox(0.055, 0.055, 2.55, M.measureGold, 0.02, 0.008, false);
  mLenBar.position.set(-0.18, 1.98, 1.07);
  const mLenTickA = makeBox(0.22, 0.05, 0.05, M.measureGold, 0.01, 0.005, false);
  mLenTickA.position.set(-0.18, 1.98, -0.2);
  const mLenTickB = makeBox(0.22, 0.05, 0.05, M.measureGold, 0.01, 0.005, false);
  mLenTickB.position.set(-0.18, 1.98, 2.35);
  const tagLen = makeMeasureTag('3.2 m', '#f59e0b', '#ffffff');
  tagLen.position.set(-0.22, 1.62, 1.07);

  // Vertical Height ruler at Bedroom left corner (inside wall line so it never clips left edge)
  const mHeightBar = makeBox(0.06, WALL_H, 0.06, M.measureGold, 0.02, 0.008, false);
  mHeightBar.position.set(-2.96, WALL_H / 2, 2.36);
  const tagHeight = makeMeasureTag('2.4 m', '#1e293b', '#ffffff');
  tagHeight.position.set(-2.55, WALL_H + 0.18, 2.36);

  // Spec callout tag + animated sweeping laser ruler across Bedroom floor
  const tagSpec = makeMeasureTag('WARM WHITE', '#ffffff', '#1e293b');
  tagSpec.scale.set(1.9, 0.48, 1);
  tagSpec.position.set(-1.55, 2.38, -0.2);

  const mLaser = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.08), M.scanLaser.clone());
  mLaser.rotation.x = -Math.PI / 2;
  mLaser.position.set(-1.55, 0.08, 1.05);

  measureGroup.add(
    mWidthBar, mWidthTickL, mWidthTickR,
    mLenBar, mLenTickA, mLenTickB,
    mHeightBar, mLaser
  );

  // ---------- Beat 3: 3D photo scan beam between phone & Bedroom ----------
  const scanGroup = new THREE.Group();
  scene.add(scanGroup);
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 4, 1, true), M.scanBeam);
  scanCone.rotation.x = Math.PI / 2;
  scanCone.rotation.z = Math.PI / 4;
  scanCone.position.set(-1.45, BASE_Y + 1.55, 2.55);
  const scanSweep = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.75), M.scanLaser);
  scanSweep.position.set(-1.55, BASE_Y + SLAB_H + 0.9, 0.9);
  scanGroup.add(scanCone, scanSweep);

  // ---------- sleek smartphone + contractor checklist / photo-scan UI ----------
  const phone = new THREE.Group();
  const phoneShell = new THREE.Mesh(roundedBoxGeo(2.34, 4.66, 0.2, 0.34, 0.045), M.phoneBody);
  phoneShell.castShadow = true;
  const phoneBezel = new THREE.Mesh(roundedBoxGeo(2.4, 4.72, 0.12, 0.36, 0.03), M.phoneRim);
  phone.add(phoneBezel, phoneShell);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 660;
  screenCanvas.height = 1320;
  const screenTex = setTexSRGB(new THREE.CanvasTexture(screenCanvas));
  const screenShape = roundedRectShape(2.12, 4.44, 0.24);
  const screenGeo = new THREE.ShapeGeometry(screenShape, 12);
  const posAttr = screenGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = (posAttr.getX(i) + 1.06) / 2.12;
    uvArr[i * 2 + 1] = (posAttr.getY(i) + 2.22) / 4.44;
  }
  screenGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.105;
  phone.add(screen);

  const flash = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.4), M.flash);
  flash.position.z = 0.14;
  phone.add(flash);

  phone.position.set(0, -10, 5.8);
  phone.rotation.x = -0.04;
  scene.add(phone);

  let lastDrawKey = '';
  function drawScreen(t, mode = 'report', scanSweepPos = 0.5, highlightExport = false, force = false) {
    const key = `${mode}:${Math.round(clamp01(t) * 80)}:${Math.round(scanSweepPos * 40)}:${highlightExport ? 1 : 0}`;
    if (!force && key === lastDrawKey) return;
    lastDrawKey = key;

    const g = screenCanvas.getContext('2d');
    const Wc = 660;
    const Hc = 1320;

    if (mode === 'scan') {
      // Live AI Photo Camera Viewfinder scanning the Bedroom
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, Wc, Hc);

      g.fillStyle = '#1e293b';
      g.beginPath();
      g.roundRect(240, 26, 180, 34, 17);
      g.fill();

      g.fillStyle = '#38bdf8';
      g.font = '800 24px Inter, system-ui, sans-serif';
      g.fillText('AI PHOTO COMPLIANCE', 44, 108);
      g.fillStyle = '#ffffff';
      g.font = '800 42px Inter, system-ui, sans-serif';
      g.fillText('Scanning Bedroom...', 44, 162);

      // Large live viewfinder framing the empty Bedroom (drywall, trim, bare subfloor)
      const vx = 44;
      const vy = 210;
      const vw = 572;
      const vh = 680;
      g.save();
      g.beginPath();
      g.roundRect(vx, vy, vw, vh, 28);
      g.clip();
      g.fillStyle = '#fefaf4';
      g.fillRect(vx, vy, vw, 490);
      // Exposed timber corner studs
      g.fillStyle = '#e3b172';
      g.fillRect(vx, vy, 28, vh);
      g.fillRect(vx + vw - 28, vy, 28, vh);
      g.fillRect(vx + 56, vy, 16, 490);
      // Window rough opening
      g.fillStyle = '#ffd56b';
      g.beginPath();
      g.roundRect(230, 285, 200, 145, 10);
      g.fill();
      g.strokeStyle = '#cf944f';
      g.lineWidth = 10;
      g.stroke();
      // Raw subfloor planks
      g.fillStyle = '#dab07b';
      g.fillRect(vx, vy + 490, vw, 190);
      g.strokeStyle = '#b9864c';
      g.lineWidth = 3;
      for (let px = vx + 40; px < vx + vw; px += 85) {
        g.beginPath();
        g.moveTo(px, vy + 490);
        g.lineTo(px - 35, vy + vh);
        g.stroke();
      }
      // Honey oak baseboard trim
      g.fillStyle = '#c88a55';
      g.fillRect(vx + 28, vy + 462, vw - 56, 28);

      // Animated AI scan laser sweep across the room photo
      const scanY = vy + 30 + scanSweepPos * (vh - 60);
      const grad = g.createLinearGradient(0, scanY - 50, 0, scanY + 50);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(1, 'rgba(255, 90, 95, 0)');
      g.fillStyle = grad;
      g.fillRect(vx, scanY - 50, vw, 100);
      g.strokeStyle = '#ff5a5f';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(vx, scanY);
      g.lineTo(vx + vw, scanY);
      g.stroke();

      // Viewfinder corner reticle brackets
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      const bLen = 44;
      const pad = 22;
      [
        [vx + pad, vy + pad, 1, 1],
        [vx + vw - pad, vy + pad, -1, 1],
        [vx + pad, vy + vh - pad, 1, -1],
        [vx + vw - pad, vy + vh - pad, -1, -1],
      ].forEach(([bx, by, dx, dy]) => {
        g.beginPath();
        g.moveTo(bx + dx * bLen, by);
        g.lineTo(bx, by);
        g.lineTo(bx, by + dy * bLen);
        g.stroke();
      });
      g.restore();

      // Bottom camera status & shutter ring
      g.fillStyle = '#1e293b';
      g.beginPath();
      g.roundRect(44, 932, 572, 160, 26);
      g.fill();
      g.fillStyle = '#e2e8f0';
      g.font = '700 26px Inter, system-ui, sans-serif';
      g.fillText('GEMINI VISION INSPECTING', 74, 992);
      g.fillStyle = '#94a3b8';
      g.font = '500 24px Inter, system-ui, sans-serif';
      g.fillText('Walls painted • Oak trim • Subfloor', 74, 1040);

      // Shutter button
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(330, 1192, 54, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ff5a5f';
      g.beginPath();
      g.arc(330, 1192, 42, 0, Math.PI * 2);
      g.fill();

      screenTex.needsUpdate = true;
      return;
    }

    // Report & AI Check Checklist UI
    g.fillStyle = '#faf8f5';
    g.fillRect(0, 0, Wc, Hc);

    g.fillStyle = '#0f172a';
    g.beginPath();
    g.roundRect(240, 26, 180, 34, 17);
    g.fill();

    g.fillStyle = '#ff5a5f';
    g.font = '800 26px Inter, system-ui, sans-serif';
    g.fillText('BUILDTOSPEC.PRO', 44, 108);

    g.fillStyle = '#1e293b';
    g.font = '800 46px Inter, system-ui, sans-serif';
    g.fillText('Master Bedroom', 44, 166);

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(40, 198, 580, 238, 28);
    g.fill();
    g.strokeStyle = '#ece5dd';
    g.lineWidth = 3;
    g.stroke();

    // Mini framed room photo thumbnail
    g.save();
    g.beginPath();
    g.roundRect(56, 214, 548, 170, 20);
    g.clip();
    g.fillStyle = '#fefaf4';
    g.fillRect(56, 214, 548, 122);
    g.fillStyle = '#e3b172';
    g.fillRect(56, 214, 18, 170);
    g.fillRect(92, 214, 12, 122);
    g.fillRect(586, 214, 18, 170);
    g.fillStyle = '#dab07b';
    g.fillRect(56, 336, 548, 48);
    g.strokeStyle = '#c4935a';
    g.lineWidth = 2;
    for (let px = 110; px < 600; px += 70) {
      g.beginPath();
      g.moveTo(px, 336);
      g.lineTo(px - 22, 384);
      g.stroke();
    }
    g.fillStyle = '#c88a55';
    g.fillRect(74, 322, 512, 14);
    g.fillStyle = '#ffd56b';
    g.beginPath();
    g.roundRect(275, 232, 110, 68, 6);
    g.fill();
    g.strokeStyle = '#cf944f';
    g.lineWidth = 6;
    g.stroke();
    g.restore();

    g.fillStyle = '#64748b';
    g.font = '600 22px Inter, system-ui, sans-serif';
    g.fillText('FRAMING & FINISH • GEMINI VISION', 60, 416);

    const items = [
      { text: 'Walls painted', sub: 'Warm White • 2 coats', ok: true },
      { text: 'Trim installed', sub: 'Honey Oak baseboards', ok: true },
      { text: 'Floor sealed', sub: 'Bare subfloor exposed', ok: false },
    ];
    items.forEach((it, i) => {
      const y = 472 + i * 170;
      const p = clamp01((t - (0.1 + i * 0.22)) / 0.18);
      const ep = easeOutBack(p);

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(40, y, 580, 144, 26);
      g.fill();
      g.strokeStyle = '#ebe5df';
      g.lineWidth = 2.5;
      g.stroke();

      g.fillStyle = '#1e293b';
      g.font = '700 34px Inter, system-ui, sans-serif';
      g.fillText(it.text, 72, y + 62);

      g.fillStyle = '#64748b';
      g.font = '500 24px Inter, system-ui, sans-serif';
      g.fillText(it.sub, 72, y + 104);

      const cx = 556;
      const cy = y + 72;
      g.fillStyle = p > 0 ? (it.ok ? '#dcfce7' : '#fee2e2') : '#f1f5f9';
      g.beginPath();
      g.arc(cx, cy, 34 * (p > 0 ? lerp(0.85, 1, Math.min(1, ep)) : 1), 0, Math.PI * 2);
      g.fill();

      if (p > 0.02) {
        const r = 16;
        g.strokeStyle = it.ok ? '#16a34a' : '#ef4444';
        g.lineWidth = 8;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const sp = smooth(p);
        if (it.ok) {
          g.beginPath();
          g.moveTo(cx - r * 0.65, cy + 2);
          g.lineTo(lerp(cx - r * 0.65, cx - r * 0.1, sp), lerp(cy + 2, cy + r * 0.65, sp));
          g.lineTo(lerp(cx - r * 0.1, cx + r * 0.75, sp), lerp(cy + r * 0.65, cy - r * 0.55, sp));
          g.stroke();
        } else {
          g.beginPath();
          g.moveTo(cx - r * 0.55, cy - r * 0.55);
          g.lineTo(lerp(cx - r * 0.55, cx + r * 0.55, sp), lerp(cy - r * 0.55, cy + r * 0.55, sp));
          g.moveTo(cx + r * 0.55, cy - r * 0.55);
          g.lineTo(lerp(cx + r * 0.55, cx - r * 0.55, sp), lerp(cy - r * 0.55, cy + r * 0.55, sp));
          g.stroke();
        }
      }
    });

    g.fillStyle = highlightExport ? '#fff5f5' : '#ffffff';
    g.beginPath();
    g.roundRect(40, 1004, 580, 210, 28);
    g.fill();
    g.strokeStyle = highlightExport ? '#ff5a5f' : '#ebe5df';
    g.lineWidth = highlightExport ? 4 : 2.5;
    g.stroke();

    const pct = smooth(clamp01(t / 0.86)) * (2 / 3);
    g.fillStyle = '#64748b';
    g.font = '700 24px Inter, system-ui, sans-serif';
    g.fillText(highlightExport ? 'REPORT READY TO EXPORT' : 'COMPLETION SCORE', 72, 1058);

    g.fillStyle = '#1e293b';
    g.font = '800 54px Inter, system-ui, sans-serif';
    g.fillText(Math.round(pct * 100) + '%', 72, 1126);

    g.fillStyle = '#ff5a5f';
    g.font = '700 26px Inter, system-ui, sans-serif';
    g.fillText('2 of 3 passed', 415, 1118);

    g.fillStyle = '#ffe9ea';
    g.beginPath();
    g.roundRect(72, 1158, 516, 26, 13);
    g.fill();
    if (pct > 0.01) {
      g.fillStyle = '#ff5a5f';
      g.beginPath();
      g.roundRect(72, 1158, Math.max(26, 516 * pct), 26, 13);
      g.fill();
    }

    screenTex.needsUpdate = true;
  }
  drawScreen(0, 'report', 0.5, false, true);

  // ---------- scroll-story DOM wiring ----------
  const beatEls = Array.from(document.querySelectorAll('[data-beat]'));
  const railEl = document.querySelector('.rail');
  const railBtns = [];

  function scrollToBeat(idx) {
    const target = beatEls[idx];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  beatEls.forEach((el, idx) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      scrollToBeat(idx);
    });
    if (railEl) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const titleEl = el.querySelector('h1, h2');
      btn.title = titleEl ? titleEl.textContent.trim() : `Section ${idx + 1}`;
      btn.setAttribute('aria-label', btn.title);
      btn.addEventListener('click', () => scrollToBeat(idx));
      railEl.appendChild(btn);
      railBtns.push(btn);
    }
  });

  // Compute fractional beat progress [0..9] from element centers vs viewport center
  let lastFocusedIdx = -1;
  function computeScrollBeat() {
    if (!beatEls.length) return 0;
    const vh = window.innerHeight || 800;
    const focusY = vh * 0.52;
    const centers = beatEls.map((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height * 0.5;
    });

    // Update focused class on closest beat card
    let bestIdx = 0;
    let bestDist = Infinity;
    centers.forEach((cy, i) => {
      const d = Math.abs(cy - focusY);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    if (bestIdx !== lastFocusedIdx) {
      lastFocusedIdx = bestIdx;
      beatEls.forEach((el, i) => el.classList.toggle('is-focused', i === bestIdx));
      railBtns.forEach((b, i) => b.classList.toggle('active', i === bestIdx));
      document.body.classList.toggle('in-beats', bestIdx >= 1 && bestIdx <= 5);
    }

    if (focusY <= centers[0]) return 0;
    const last = centers.length - 1;
    if (focusY >= centers[last]) return last;
    for (let i = 0; i < last; i++) {
      if (focusY >= centers[i] && focusY <= centers[i + 1]) {
        const span = Math.max(1, centers[i + 1] - centers[i]);
        return i + clamp01((focusY - centers[i]) / span);
      }
    }
    return 0;
  }

  // ---------- camera keyframes indexed by beat [0..6] ----------
  const camKeys = [
    [0.0, new THREE.Vector3(11.6, 8.2, 13.6), new THREE.Vector3(0, 1.85, 0)],
    [1.0, new THREE.Vector3(3.6, 3.8, 9.4), new THREE.Vector3(-0.4, 1.75, 3.7)],
    [2.0, new THREE.Vector3(0.4, 12.2, 9.6), new THREE.Vector3(-0.1, 1.4, 0.4)],
    [3.0, new THREE.Vector3(-1.0, 4.4, 14.8), new THREE.Vector3(0.4, 2.65, 3.6)],
    [4.0, new THREE.Vector3(0, 3.15, 14.3), new THREE.Vector3(0, 3.15, 5.8)],
    [5.0, new THREE.Vector3(0, 3.05, 13.6), new THREE.Vector3(0, 2.85, 5.8)],
    [6.0, new THREE.Vector3(11.6, 8.2, 13.6), new THREE.Vector3(0, 1.85, 0)],
  ];

  function camAt(b) {
    for (let i = 0; i < camKeys.length - 1; i++) {
      const [b0, p0, l0] = camKeys[i];
      const [b1, p1, l1] = camKeys[i + 1];
      if (b <= b1) {
        const k = smooth(P(b, b0, b1));
        return {
          pos: p0.clone().lerp(p1, k),
          look: l0.clone().lerp(l1, k),
        };
      }
    }
    const [, p, l] = camKeys[camKeys.length - 1];
    return { pos: p.clone(), look: l.clone() };
  }

  // ---------- scroll-driven + living-idle animation loop ----------
  const clock = new THREE.Clock();
  let currentBeat = computeScrollBeat();

  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());
    const idleT = clock.elapsedTime;

    const targetBeat = computeScrollBeat();
    currentBeat += (targetBeat - currentBeat) * (1 - Math.exp(-9 * dt));
    const b = currentBeat;

    // Gentle living breeze sway on trees
    propItems.forEach(({ obj, delay }) => {
      obj.rotation.z = Math.sin(idleT * 1.4 + delay * 6) * 0.02;
    });

    // Beat 1: Worker with clipboard talking to customer
    worker.head.rotation.x = Math.sin(idleT * 2.4) * 0.09;
    worker.head.rotation.y = Math.sin(idleT * 1.5) * 0.14;
    clipboard.rotation.x = 0.55 + Math.sin(idleT * 2.1) * 0.06;
    customer.head.rotation.x = Math.sin(idleT * 2.1 + 1.2) * 0.08;
    cArmR.rotation.x = 0.7 + Math.sin(idleT * 1.9) * 0.12;

    // Open-framing window across Beats 1.4 -> 5.75
    const openAmount = smooth(P(b, 1.35, 2.0)) * (1 - smooth(P(b, 5.3, 5.95)));
    const peopleVis = 1 - smooth(P(b, 1.45, 2.0)) * (1 - smooth(P(b, 5.4, 5.95)));
    intakePeople.scale.setScalar(Math.max(0.001, peopleVis));
    intakePeople.visible = peopleVis > 0.02;

    // Roof & porch canopy strip first
    const roofLift = clamp01(openAmount * 1.35);
    roofGroup.position.y = lerp(0, 6.2, roofLift);
    roofGroup.scale.setScalar(Math.max(0.001, 1 - roofLift));
    roofGroup.visible = roofGroup.scale.x > 0.015;

    porchCanopy.position.y = lerp(0, 4.5, roofLift);
    porchCanopy.scale.setScalar(Math.max(0.001, 1 - roofLift));
    porchCanopy.visible = porchCanopy.scale.x > 0.015;

    // Chimney smoke drifts continuously while roof is on
    smokePuffs.forEach((sp) => {
      const cycle = (idleT * 0.35 + sp.offset) % 1;
      sp.mesh.position.y = ROOF_BASE_Y + PEAK_H + 0.72 + cycle * 1.25;
      sp.mesh.position.x = 1.75 + Math.sin(cycle * Math.PI * 2) * 0.14;
      const puffScale = Math.sin(cycle * Math.PI) * (1 - roofLift);
      sp.mesh.scale.setScalar(Math.max(0.001, puffScale));
      sp.mesh.material.opacity = 0.7 * Math.sin(cycle * Math.PI) * (1 - roofLift);
    });

    // Exterior siding strips outward to expose 2x4 stud framing
    const strip = smooth(clamp01((openAmount - 0.15) / 0.55));
    finishWalls.forEach(({ mesh, basePos, dir }) => {
      mesh.position.copy(basePos).addScaledVector(dir, strip * 2.2);
      const sc = Math.max(0.001, 1 - strip);
      mesh.scale.setScalar(sc);
      mesh.visible = sc > 0.015;
    });

    // Roof trusses lift cleanly
    const trussLift = smooth(clamp01((openAmount - 0.38) / 0.52));
    trussGroup.position.y = lerp(SLAB_H + WALL_H - 0.02, SLAB_H + WALL_H + 5.5, trussLift);
    trussGroup.scale.setScalar(Math.max(0.001, 1 - trussLift));
    trussGroup.visible = trussGroup.scale.x > 0.015;

    // Beat 2: Animated 3D measuring overlays (width, length, height, laser sweep)
    const measVis = smooth(P(b, 1.65, 2.0)) * (1 - smooth(P(b, 2.55, 2.95)));
    measureGroup.visible = measVis > 0.01;
    const mDraw = smooth(clamp01(measVis * 1.25));
    mWidthBar.scale.x = Math.max(0.001, mDraw);
    mLenBar.scale.z = Math.max(0.001, mDraw);
    mHeightBar.scale.y = Math.max(0.001, mDraw);
    mHeightBar.position.y = (WALL_H * mDraw) / 2;
    [mWidthTickL, mWidthTickR, mLenTickA, mLenTickB].forEach((tk) => tk.scale.setScalar(Math.max(0.001, mDraw)));
    [tagWidth, tagLen, tagHeight, tagSpec].forEach((tg, idx) => {
      tg.material.opacity = measVis;
      if (idx === 3) tg.position.y = 2.38 + Math.sin(idleT * 2.5) * 0.05;
    });
    const laserCycle = 0.5 + 0.5 * Math.sin(idleT * 2.6);
    mLaser.position.z = lerp(-0.1, 2.2, laserCycle);
    mLaser.material.opacity = measVis * 0.75;

    // Room badges appear on Beat 2 and transition into Bedroom focus
    const otherAlpha = smooth(P(b, 1.65, 2.0)) * (1 - smooth(P(b, 2.55, 2.9)));
    const bedAlpha = smooth(P(b, 1.65, 2.0)) * (1 - smooth(P(b, 3.25, 3.65)));

    badgeBed.material.opacity = bedAlpha;
    badgeBed.position.y = 2.15 + Math.sin(idleT * 2.4) * 0.06;
    badgeKit.material.opacity = otherAlpha;
    badgeKit.position.y = 2.05 + Math.sin(idleT * 2.4 + 1) * 0.06;
    badgeBath.material.opacity = otherAlpha;
    badgeBath.position.y = 2.05 + Math.sin(idleT * 2.4 + 2) * 0.06;

    // Warm bedroom floor pulse during Beats 2.4 - 3.6
    const bedFocus = smooth(P(b, 2.35, 2.85)) * (1 - smooth(P(b, 3.6, 4.1)));
    bedGlowMat.opacity = bedFocus * 0.22 * (0.65 + 0.35 * Math.sin(idleT * 3.8));

    // Beats 3 - 5: Smartphone rises to scan Bedroom photo (Beat 3), then shows report & AI check (Beats 4-5)
    const phoneIn = smooth(P(b, 2.45, 2.95));
    const phoneOut = smooth(P(b, 5.3, 5.8));
    const phoneVis = phoneIn * (1 - phoneOut);
    const phoneCenterBlend = smooth(P(b, 3.45, 3.95));

    const phoneY = lerp(-9.5, lerp(3.25, 3.15, phoneCenterBlend), phoneVis);
    const phoneX = lerp(-0.15, 0, phoneCenterBlend);
    const phoneZ = lerp(5.65, 5.8, phoneCenterBlend);
    phone.position.set(phoneX, phoneY, phoneZ);
    phone.visible = phoneY > -8.8;
    phone.rotation.y = lerp(-0.24, 0, phoneCenterBlend) + Math.sin(idleT * 1.1) * 0.02;

    // 3D Photo scan beam & sweeping laser across Bedroom during Beat 3
    const scanVis = smooth(P(b, 2.65, 3.0)) * (1 - smooth(P(b, 3.45, 3.85)));
    scanGroup.visible = scanVis > 0.01;
    const sweepPos = 0.5 + 0.5 * Math.sin(idleT * 2.8);
    M.scanBeam.opacity = scanVis * 0.14;
    M.scanLaser.opacity = scanVis * 0.62;
    scanSweep.position.y = BASE_Y + SLAB_H + lerp(0.2, 1.75, sweepPos);

    // Shutter flash between Scan (Beat 3) and Report (Beat 4)
    const flashEnv = P(b, 3.45, 3.65) * (1 - P(b, 3.68, 3.95));
    M.flash.opacity = flashEnv * 0.92;

    // Screen switches from live photo scan (Beat 3) to AI compliance checklist/report (Beats 4-5)
    if (b < 3.6) {
      drawScreen(1, 'scan', sweepPos, false);
    } else {
      const reportProg = smooth(P(b, 3.65, 4.15));
      const highlightExport = b >= 4.55;
      drawScreen(reportProg, 'report', 0.5, highlightExport);
    }

    // Camera update:
    // - Desktop (>= 880px): shift scene right during Beats 1..5 to sit cleanly beside left cards
    // - Portrait mobile (< 880px): pull back slightly for full width & frame scene in upper half above bottom cards
    const cam = camAt(b);
    const vw = container.clientWidth || window.innerWidth || 960;
    const vh = container.clientHeight || window.innerHeight || 480;
    const aspect = vw / Math.max(1, vh);
    const isDesktop = vw >= 880;
    const inCardBeats = smooth(P(b, 0.25, 0.9)) * (1 - smooth(P(b, 5.2, 5.85)));

    if (isDesktop) {
      cam.look.x -= 2.35 * inCardBeats;
      cam.pos.x -= 1.35 * inCardBeats;
    } else if (aspect < 1.0) {
      const narrow = clamp01((0.95 - aspect) / 0.5);
      const phoneBeat = smooth(P(b, 3.3, 4.1)) * (1 - smooth(P(b, 5.2, 5.85)));
      const distScale = lerp(1.0, lerp(1.32, 1.08, phoneBeat), narrow);
      const offset = cam.pos.clone().sub(cam.look).multiplyScalar(distScale);
      cam.pos.copy(cam.look).add(offset);
      cam.look.y -= 1.45 * inCardBeats;
      cam.pos.y -= 0.55 * inCardBeats;
    }

    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    renderer.render(scene, camera);
  }
  tick();

  window.addEventListener('resize', syncViewportSize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(syncViewportSize).observe(container);
  }
})();
