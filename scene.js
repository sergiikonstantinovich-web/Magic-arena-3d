import * as THREE from 'three';

// Горизонтальная арена (~в 3 раза больше исходной 24x14)
export const ARENA_SIZE = { width: 72, depth: 42 };

// Точка спавна мобов в верхнем правом углу арены (+X, -Z)
export const SPAWN_POINT = {
  x: ARENA_SIZE.width / 2 - 2.5,
  y: 0.425,
  z: -ARENA_SIZE.depth / 2 + 2.5
};

const CENTER_CLEARANCE = {
  radiusX: 11.5,
  radiusZ: 8.5
};

// Чёткая фактурная текстура дёрна и почвы без размытых "клякс" + рельеф (bumpMap)
function _createRichGroundTextures() {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Плотная природная база тёмно-зелёного грунта
  cCtx.fillStyle = '#345931';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Мелкие кусочки почвы и плотного мха (без крупных размытых пятен)
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 4.5;
    const pick = Math.random();

    if (pick < 0.35) {
      cCtx.fillStyle = 'rgba(26, 44, 24, 0.55)';
      bCtx.fillStyle = 'rgba(55, 55, 55, 0.5)';
    } else if (pick < 0.72) {
      cCtx.fillStyle = 'rgba(74, 118, 56, 0.48)';
      bCtx.fillStyle = 'rgba(175, 175, 175, 0.42)';
    } else {
      cCtx.fillStyle = 'rgba(104, 86, 58, 0.36)';
      bCtx.fillStyle = 'rgba(110, 110, 110, 0.35)';
    }
    cCtx.fillRect(x, y, r, r);
    bCtx.fillRect(x, y, r, r);
  }

  // Тонкие чёткие травинки — создают живую фактуру вместо "жёваной бумаги"
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 6;
    const dx = (Math.random() - 0.5) * 3.5;
    const pick = Math.random();

    if (pick < 0.48) {
      cCtx.strokeStyle = 'rgba(116, 168, 74, 0.52)';
      bCtx.strokeStyle = 'rgba(205, 205, 205, 0.42)';
    } else if (pick < 0.88) {
      cCtx.strokeStyle = 'rgba(24, 42, 22, 0.55)';
      bCtx.strokeStyle = 'rgba(60, 60, 60, 0.45)';
    } else {
      cCtx.strokeStyle = 'rgba(148, 134, 82, 0.4)';
      bCtx.strokeStyle = 'rgba(150, 150, 150, 0.3)';
    }

    cCtx.lineWidth = 1.15;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + dx, y - len);
    cCtx.stroke();

    bCtx.lineWidth = 1.15;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y - len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(28, 18);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(28, 18);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

// Фактурная текстура каменных/кирпичных плит арены + рельеф (bumpMap)
function _createArenaStoneTextures() {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#8e8476';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const tileH = size / rows;
  const tileW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    const y = r * tileH;

    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset;
      const shade = (Math.random() - 0.5) * 18;
      cCtx.fillStyle = `rgb(${142 + shade}, ${132 + shade}, ${118 + shade})`;
      cCtx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);

      bCtx.fillStyle = `rgb(${148 + shade}, ${148 + shade}, ${148 + shade})`;
      bCtx.fillRect(x + 3, y + 3, tileW - 6, tileH - 6);
    }

    cCtx.strokeStyle = 'rgba(42, 38, 34, 0.65)';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(30, 30, 30, 0.9)';
    bCtx.lineWidth = 6;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    const y = r * tileH;
    for (let c = 0; c <= cols; c++) {
      const x = c * tileW + offset;
      cCtx.strokeStyle = 'rgba(42, 38, 34, 0.65)';
      cCtx.lineWidth = 4;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x, y + tileH);
      cCtx.stroke();

      bCtx.strokeStyle = 'rgba(30, 30, 30, 0.9)';
      bCtx.lineWidth = 6;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + tileH);
      bCtx.stroke();
    }
  }

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 38;
    const grad = cCtx.createRadialGradient(x, y, 1, x, y, r);
    if (i % 2 === 0) {
      grad.addColorStop(0, 'rgba(195, 184, 166, 0.22)');
      grad.addColorStop(1, 'rgba(195, 184, 166, 0)');
      bCtx.fillStyle = 'rgba(185, 185, 185, 0.14)';
    } else {
      grad.addColorStop(0, 'rgba(65, 60, 53, 0.24)');
      grad.addColorStop(1, 'rgba(65, 60, 53, 0)');
      bCtx.fillStyle = 'rgba(80, 80, 80, 0.15)';
    }
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const dark = Math.random() > 0.5;
    cCtx.fillStyle = dark ? 'rgba(52, 47, 41, 0.24)' : 'rgba(212, 202, 184, 0.2)';
    bCtx.fillStyle = dark ? 'rgba(60, 60, 60, 0.25)' : 'rgba(195, 195, 195, 0.22)';
    cCtx.fillRect(x, y, 2, 2);
    bCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

// Скелеты на каменной арене
function _buildSkeletonOnArena(scene) {
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#ece5d5',
    roughness: 0.68,
    metalness: 0.03
  });

  function createSkeletonMesh() {
    const skelGroup = new THREE.Group();

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), boneMat);
    skull.scale.set(0.95, 1.05, 1.15);
    skull.position.set(0, 0.14, -1.35);
    skull.castShadow = true;
    skelGroup.add(skull);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.18), boneMat);
    jaw.position.set(0, 0.06, -1.42);
    skelGroup.add(jaw);

    for (let i = 0; i < 8; i++) {
      const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 8), boneMat);
      vert.rotation.x = Math.PI / 2;
      vert.position.set(0, 0.07, -1.05 + i * 0.2);
      skelGroup.add(vert);
    }

    for (let r = 0; r < 5; r++) {
      const rz = -0.92 + r * 0.18;
      const widthScale = 1.0 - Math.abs(r - 2) * 0.14;
      const ribGeo = new THREE.TorusGeometry(0.28 * widthScale, 0.034, 8, 14, Math.PI);
      ribGeo.rotateX(Math.PI / 2);
      ribGeo.rotateY(Math.PI);
      const rib = new THREE.Mesh(ribGeo, boneMat);
      rib.position.set(0, 0.08, rz);
      rib.castShadow = true;
      skelGroup.add(rib);
    }

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.24), boneMat);
    pelvis.position.set(0, 0.07, 0.45);
    skelGroup.add(pelvis);

    const armGeo = new THREE.CylinderGeometry(0.038, 0.034, 0.78, 8);
    armGeo.rotateX(Math.PI / 2);

    const leftArm = new THREE.Mesh(armGeo, boneMat);
    leftArm.position.set(-0.44, 0.06, -0.52);
    leftArm.rotation.y = -0.45;
    skelGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, boneMat);
    rightArm.position.set(0.44, 0.06, -0.52);
    rightArm.rotation.y = 0.45;
    skelGroup.add(rightArm);

    const legGeo = new THREE.CylinderGeometry(0.045, 0.038, 0.95, 8);
    legGeo.rotateX(Math.PI / 2);

    const leftLeg = new THREE.Mesh(legGeo, boneMat);
    leftLeg.position.set(-0.18, 0.06, 0.98);
    leftLeg.rotation.y = -0.14;
    skelGroup.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, boneMat);
    rightLeg.position.set(0.18, 0.06, 0.98);
    rightLeg.rotation.y = 0.14;
    skelGroup.add(rightLeg);

    return skelGroup;
  }

  const mainSkel = createSkeletonMesh();
  mainSkel.position.set(-5.8, 0.025, -3.4);
  mainSkel.rotation.y = 0.65;
  scene.add(mainSkel);

  const sideSkel = createSkeletonMesh();
  sideSkel.scale.setScalar(0.88);
  sideSkel.position.set(7.6, 0.025, 4.2);
  sideSkel.rotation.y = -1.1;
  scene.add(sideSkel);
}

// Каменные тропинки по арене
function _buildPaths(scene, stoneTex) {
  const pathGroup = new THREE.Group();
  const pathMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.03,
    color: '#c2b6a4',
    roughness: 0.86,
    metalness: 0.04,
    receiveShadow: true
  });

  const curves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(8.5, 0.015, -5.8),
      new THREE.Vector3(19.5, 0.015, -10.5),
      new THREE.Vector3(29.0, 0.015, -15.0)
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-9.5, 0.015, 4.5),
      new THREE.Vector3(-19.0, 0.015, 9.5),
      new THREE.Vector3(-29.5, 0.015, 13.5)
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.5, 0.015, 7.8),
      new THREE.Vector3(12.5, 0.015, 12.8),
      new THREE.Vector3(22.0, 0.015, 15.2)
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.0, 0.015, -8.2),
      new THREE.Vector3(-15.5, 0.015, -13.0),
      new THREE.Vector3(-26.0, 0.015, -15.5)
    ])
  ];

  curves.forEach((curve, idx) => {
    const geo = new THREE.TubeGeometry(curve, 28, idx === 2 ? 1.3 : 1.55, 8, false);
    geo.scale(1, 0.025, 1);
    const mesh = new THREE.Mesh(geo, pathMat);
    mesh.receiveShadow = true;
    pathGroup.add(mesh);
  });

  scene.add(pathGroup);
}

// Объекты на арене: колонны, факелы, щиты, копья, сундуки, бочки, валуны и брёвна
function _buildArenaProps(scene, stoneTex) {
  const propsGroup = new THREE.Group();

  const pillarMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.035,
    color: '#a3998b',
    roughness: 0.82,
    metalness: 0.06
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#5c4028',
    roughness: 0.88,
    metalness: 0.02
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#6e4b2e',
    roughness: 0.84,
    metalness: 0.05
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#7c8b9e',
    roughness: 0.38,
    metalness: 0.82
  });
  const shieldTrimMat = new THREE.MeshStandardMaterial({
    color: '#a61b1b',
    roughness: 0.58,
    metalness: 0.25
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#787f8a',
    roughness: 0.82,
    metalness: 0.08
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#fb923c'
  });

  const pillars = [
    { x: -16.5, z: -12.5, h: 4.4, broken: false },
    { x: -16.5, z: 12.5, h: 2.3, broken: true },
    { x: 16.5, z: -12.5, h: 3.1, broken: true },
    { x: 16.5, z: 12.5, h: 4.4, broken: false },
    { x: 0, z: -15.5, h: 4.8, broken: false },
    { x: 0, z: 15.5, h: 2.6, broken: true },
    { x: -28.5, z: -4.5, h: 3.5, broken: true },
    { x: 28.5, z: 4.5, h: 4.0, broken: false }
  ];

  pillars.forEach((p) => {
    const colGroup = new THREE.Group();

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 1.45), pillarMat);
    base.position.y = 0.18;
    base.castShadow = true;
    base.receiveShadow = true;
    colGroup.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, p.h, 14), pillarMat);
    shaft.position.y = 0.36 + p.h * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    colGroup.add(shaft);

    if (!p.broken) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 1.5), pillarMat);
      cap.position.y = 0.36 + p.h + 0.16;
      cap.castShadow = true;
      colGroup.add(cap);

      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.22, 0.26, 10), rockMat);
      brazier.position.y = 0.36 + p.h + 0.45;
      colGroup.add(brazier);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.55, 8), flameMat);
      flame.position.y = 0.36 + p.h + 0.8;
      colGroup.add(flame);
    }

    colGroup.position.set(p.x, 0, p.z);
    propsGroup.add(colGroup);
  });

  const crates = [
    { x: -24.0, z: -11.0, s: 0.95, rotY: 0.25 },
    { x: -22.6, z: -10.3, s: 0.75, rotY: -0.4 },
    { x: 23.0, z: 11.5, s: 0.9, rotY: 0.6 },
    { x: 24.4, z: 10.8, s: 0.72, rotY: -0.2 },
    { x: -12.0, z: -14.5, s: 0.85, rotY: 0.5 },
    { x: 11.8, z: 14.2, s: 0.82, rotY: -0.35 }
  ];

  crates.forEach((c) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(c.s, c.s, c.s), woodMat);
    box.position.set(c.x, c.s * 0.5, c.z);
    box.rotation.y = c.rotY;
    box.castShadow = true;
    box.receiveShadow = true;
    propsGroup.add(box);
  });

  const chests = [
    { x: -21.2, z: -11.4, rotY: 0.35 },
    { x: 21.4, z: 10.6, rotY: -0.55 },
    { x: -10.2, z: 14.8, rotY: 0.8 }
  ];

  chests.forEach((ch) => {
    const chestGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.6, 0.68), barrelMat);
    body.position.y = 0.3;
    body.castShadow = true;
    chestGroup.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.11, 0.12, 0.72), metalMat);
    trim.position.y = 0.46;
    chestGroup.add(trim);

    chestGroup.position.set(ch.x, 0, ch.z);
    chestGroup.rotation.y = ch.rotY;
    propsGroup.add(chestGroup);
  });

  const barrels = [
    { x: -23.5, z: -9.4, r: 0.38, h: 0.92 },
    { x: 23.8, z: 12.6, r: 0.38, h: 0.92 },
    { x: 22.2, z: 12.2, r: 0.34, h: 0.82 },
    { x: -13.2, z: -13.8, r: 0.36, h: 0.88 },
    { x: 13.4, z: 13.6, r: 0.36, h: 0.88 }
  ];

  barrels.forEach((b) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(b.r, b.r * 0.92, b.h, 12), barrelMat);
    barrel.position.set(b.x, b.h * 0.5, b.z);
    barrel.castShadow = true;
    propsGroup.add(barrel);
  });

  const weaponSpots = [
    { x: -15.2, z: -11.5, rotY: 0.6 },
    { x: 15.2, z: 11.4, rotY: -0.7 },
    { x: 11.5, z: -13.8, rotY: 0.2 },
    { x: -18.2, z: 11.8, rotY: 1.0 }
  ];

  weaponSpots.forEach((sp) => {
    const wGroup = new THREE.Group();

    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 16), shieldTrimMat);
    shield.rotation.x = Math.PI / 2.4;
    shield.position.y = 0.44;
    shield.castShadow = true;
    wGroup.add(shield);

    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), metalMat);
    boss.position.set(0, 0.44, 0.06);
    wGroup.add(boss);

    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), woodMat);
    spear.position.set(0.55, 0.95, -0.1);
    spear.rotation.z = -0.12;
    spear.castShadow = true;
    wGroup.add(spear);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), metalMat);
    tip.position.set(0.66, 1.92, -0.1);
    tip.rotation.z = -0.12;
    wGroup.add(tip);

    wGroup.position.set(sp.x, 0, sp.z);
    wGroup.rotation.y = sp.rotY;
    propsGroup.add(wGroup);
  });

  const logsData = [
    { x: -18.5, z: -6.5, rotY: 0.45, len: 3.4, r: 0.26 },
    { x: 18.0, z: 6.5, rotY: -0.7, len: 3.6, r: 0.28 },
    { x: -14.5, z: 14.2, rotY: 1.15, len: 3.0, r: 0.24 },
    { x: 14.5, z: -15.2, rotY: -0.35, len: 3.2, r: 0.25 },
    { x: -27.5, z: 8.5, rotY: 0.8, len: 3.5, r: 0.27 }
  ];

  logsData.forEach((d) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 1.06, d.len, 10), woodMat);
    cyl.rotation.z = Math.PI / 2;
    cyl.rotation.y = d.rotY;
    cyl.position.set(d.x, d.r * 0.85, d.z);
    cyl.castShadow = true;
    propsGroup.add(cyl);
  });

  const rockClusters = [
    { x: -25.5, z: 2.0, count: 4 },
    { x: 25.5, z: -2.5, count: 4 },
    { x: -8.0, z: -16.5, count: 3 },
    { x: 27.5, z: 6.5, count: 4 },
    { x: -21.0, z: 14.0, count: 4 },
    { x: 9.5, z: 15.0, count: 3 }
  ];

  rockClusters.forEach((cluster, cIdx) => {
    for (let i = 0; i < cluster.count; i++) {
      const ang = i * 2.1 + cIdx;
      const dist = i === 0 ? 0 : 0.72 + i * 0.22;
      const rx = cluster.x + Math.cos(ang) * dist;
      const rz = cluster.z + Math.sin(ang) * dist;
      const scale = (i === 0 ? 0.68 : 0.42) + (i % 2) * 0.12;

      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 1), rockMat);
      stone.position.set(rx, scale * 0.45, rz);
      stone.scale.set(1.25, 0.72, 1.05);
      stone.rotation.set(i * 0.6, ang, 0.2);
      stone.castShadow = true;
      stone.receiveShadow = true;
      propsGroup.add(stone);
    }
  });

  scene.add(propsGroup);
}

// Колизей + зрители
function _buildColosseumAndCrowd(scene, stoneTex) {
  const colosseumGroup = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.035,
    color: '#9c9284',
    roughness: 0.82,
    metalness: 0.06
  });
  const standMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.03,
    color: '#82796d',
    roughness: 0.85,
    metalness: 0.05
  });

  const halfW = ARENA_SIZE.width * 0.5 + 1.2;
  const halfD = ARENA_SIZE.depth * 0.5 + 1.2;

  const tiers = [
    { inset: 0.0, h: 1.3, d: 2.2 },
    { inset: 2.1, h: 2.5, d: 2.2 },
    { inset: 4.2, h: 3.6, d: 2.2 }
  ];

  tiers.forEach((tier) => {
    const w = (halfW + tier.inset) * 2;
    const depth = (halfD + tier.inset) * 2;
    const zBack = -halfD - tier.inset - tier.d * 0.5;
    const zFront = halfD + tier.inset + tier.d * 0.5;
    const xLeft = -halfW - tier.inset - tier.d * 0.5;
    const xRight = halfW + tier.inset + tier.d * 0.5;

    const backStand = new THREE.Mesh(new THREE.BoxGeometry(w, tier.h, tier.d), standMat);
    backStand.position.set(0, tier.h * 0.5, zBack);
    backStand.receiveShadow = true;
    colosseumGroup.add(backStand);

    const frontStand = new THREE.Mesh(new THREE.BoxGeometry(w, tier.h * 1.05, tier.d), standMat);
    frontStand.position.set(0, tier.h * 0.525, zFront);
    frontStand.receiveShadow = true;
    colosseumGroup.add(frontStand);

    const sideLen = depth - tier.d * 2;
    const leftStand = new THREE.Mesh(new THREE.BoxGeometry(tier.d, tier.h * 0.95, sideLen), standMat);
    leftStand.position.set(xLeft, tier.h * 0.475, 0);
    colosseumGroup.add(leftStand);

    const rightStand = new THREE.Mesh(new THREE.BoxGeometry(tier.d, tier.h * 0.95, sideLen), standMat);
    rightStand.position.set(xRight, tier.h * 0.475, 0);
    colosseumGroup.add(rightStand);
  });

  const outerZ = -halfD - 6.6;
  const colGeo = new THREE.BoxGeometry(1.35, 6.4, 1.35);
  for (let x = -halfW - 5.0; x <= halfW + 5.0; x += 5.5) {
    const col = new THREE.Mesh(colGeo, wallMat);
    col.position.set(x, 3.2, outerZ);
    col.castShadow = true;
    colosseumGroup.add(col);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry((halfW + 6.5) * 2, 0.8, 2.2), wallMat);
  cornice.position.set(0, 6.75, outerZ);
  colosseumGroup.add(cornice);

  scene.add(colosseumGroup);

  const spectatorGeo = new THREE.CapsuleGeometry(0.26, 0.56, 5, 8);
  spectatorGeo.translate(0, 0.54, 0);
  const spectatorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02
  });

  const seats = [];
  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    const maxX = halfW + tier.inset;

    const backY = tier.h;
    const backZ = -halfD - tier.inset - tier.d * 0.5 + (t % 2 === 0 ? -0.25 : 0.25);
    for (let x = -maxX + 1.2; x <= maxX - 1.2; x += 1.6) {
      if (Math.random() < 0.92) {
        seats.push({ x, y: backY, z: backZ + (Math.random() - 0.5) * 0.35 });
      }
    }

    if (t < 2) {
      const frontY = tier.h * 1.05;
      const frontZ = halfD + tier.inset + tier.d * 0.5 - 0.15;
      for (let x = -maxX + 1.4; x <= maxX - 1.4; x += 1.7) {
        if (Math.random() < 0.9) {
          seats.push({ x, y: frontY, z: frontZ + (Math.random() - 0.5) * 0.25 });
        }
      }
    }
  }

  for (let z = -halfD + 2; z <= halfD - 2; z += 2.1) {
    if (Math.random() < 0.7) {
      seats.push({ x: -halfW - 1.1, y: 1.25, z });
      seats.push({ x: halfW + 1.1, y: 1.25, z });
    }
  }

  const crowdMesh = new THREE.InstancedMesh(spectatorGeo, spectatorMat, seats.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const tunicPalette = [
    '#a61c1c', '#1d4ed8', '#92400e', '#3f6212',
    '#6b21a8', '#b45309', '#334155', '#be123c'
  ];

  seats.forEach((s, idx) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, (Math.random() - 0.5) * 0.4, 0);
    const sc = 0.95 + Math.random() * 0.22;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);

    color.set(tunicPalette[idx % tunicPalette.length]);
    crowdMesh.setColorAt(idx, color);
  });

  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  scene.add(crowdMesh);
}

// Каменная арена с камнями по краю
function _buildCenterClearing(scene, stoneTex) {
  const clearingGroup = new THREE.Group();

  const rimGeo = new THREE.CircleGeometry(1, 56);
  rimGeo.rotateX(-Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#5c564e',
    roughness: 0.85,
    metalness: 0.05,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.03
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.scale.set(CENTER_CLEARANCE.radiusX + 0.55, 1, CENTER_CLEARANCE.radiusZ + 0.55);
  rimMesh.position.set(0, 0.012, 0);
  rimMesh.receiveShadow = true;
  clearingGroup.add(rimMesh);

  const groundGeo = new THREE.CircleGeometry(1, 56);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.05,
    color: '#dfd6c7',
    roughness: 0.82,
    metalness: 0.05
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.scale.set(CENTER_CLEARANCE.radiusX, 1, CENTER_CLEARANCE.radiusZ);
  groundMesh.position.set(0, 0.02, 0);
  groundMesh.receiveShadow = true;
  clearingGroup.add(groundMesh);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#7c828c',
    roughness: 0.82,
    metalness: 0.08
  });
  const stoneCount = 24;
  for (let i = 0; i < stoneCount; i++) {
    const angle = (i / stoneCount) * Math.PI * 2;
    const sx = Math.cos(angle) * (CENTER_CLEARANCE.radiusX + 0.25);
    const sz = Math.sin(angle) * (CENTER_CLEARANCE.radiusZ + 0.25);
    const stone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.35 + (i % 3) * 0.12, 1),
      rockMat
    );
    stone.position.set(sx, 0.15, sz);
    stone.scale.set(1.25, 0.68, 1.0);
    stone.rotation.set(i * 0.5, angle, 0.15);
    stone.castShadow = true;
    stone.receiveShadow = true;
    clearingGroup.add(stone);
  }

  scene.add(clearingGroup);
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#233827');
  scene.fog = new THREE.Fog('#233827', 85, 170);

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 14.5, 11.2);
  camera.lookAt(0, 0, -0.5);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight('#f8fafc', '#45633f', 1.45);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight('#fffbeb', 1.55);
  dirLight.position.set(18, 28, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 85;
  const d = 38;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  const groundTex = _createRichGroundTextures();
  const stoneTex = _createArenaStoneTextures();

  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE.width + 36, ARENA_SIZE.depth + 32);
  const floorMat = new THREE.MeshStandardMaterial({
    map: groundTex.map,
    bumpMap: groundTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.0
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  _buildCenterClearing(scene, stoneTex);
  _buildSkeletonOnArena(scene);
  _buildPaths(scene, stoneTex);
  _buildArenaProps(scene, stoneTex);
  _buildColosseumAndCrowd(scene, stoneTex);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer };
}
