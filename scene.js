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

function _isNearCenterClearing(x, z, padding = 1.4) {
  const rx = CENTER_CLEARANCE.radiusX + padding;
  const rz = CENTER_CLEARANCE.radiusZ + padding;
  const norm = (x * x) / (rx * rx) + (z * z) / (rz * rz);
  return norm < 1.0;
}

function _createGrassTextures() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext('2d');

  // Более светлый зелёный фон поляны
  cCtx.fillStyle = '#3b7340';
  cCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 4 + Math.random() * 9;
    const shade = Math.random();
    if (shade < 0.32) {
      cCtx.strokeStyle = 'rgba(44, 92, 48, 0.45)';
    } else if (shade < 0.76) {
      cCtx.strokeStyle = 'rgba(98, 162, 84, 0.48)';
    } else {
      cCtx.strokeStyle = 'rgba(148, 194, 102, 0.36)';
    }
    cCtx.lineWidth = 1 + Math.random() * 1.2;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (Math.random() - 0.5) * 3, y - len);
    cCtx.stroke();
  }

  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 18;
    const grad = cCtx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, 'rgba(120, 148, 86, 0.14)');
    grad.addColorStop(1, 'rgba(120, 148, 86, 0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 185 + Math.floor(Math.random() * 65);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 9);
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(14, 9);

  return { map, roughnessMap };
}

function _createDirtTextures() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Тёплый бежевый оттенок центральной площадки
  ctx.fillStyle = '#d8be9a';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const tone = Math.random();
    if (tone < 0.32) {
      ctx.fillStyle = 'rgba(176, 147, 110, 0.25)';
    } else if (tone < 0.76) {
      ctx.fillStyle = 'rgba(228, 206, 174, 0.34)';
    } else {
      ctx.fillStyle = 'rgba(244, 232, 210, 0.3)';
    }
    const s = 1 + Math.random() * 2.5;
    ctx.fillRect(x, y, s, s);
  }

  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(245, 236, 220, 0.42)' : 'rgba(156, 128, 94, 0.32)';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      2 + Math.random() * 4,
      1.5 + Math.random() * 2.5,
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function _createBarkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#573a22';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 256;
    const h = 10 + Math.random() * 28;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(42, 26, 14, 0.55)' : 'rgba(116, 82, 52, 0.45)';
    ctx.fillRect(x, y, 1.5 + Math.random() * 2, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function _buildCenterClearing(scene, dirtTex) {
  const clearingGroup = new THREE.Group();

  const rimGeo = new THREE.CircleGeometry(1, 48);
  rimGeo.rotateX(-Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#9c805e',
    roughness: 0.9
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.scale.set(CENTER_CLEARANCE.radiusX + 0.55, 1, CENTER_CLEARANCE.radiusZ + 0.55);
  rimMesh.position.set(0, 0.012, 0);
  rimMesh.receiveShadow = true;
  clearingGroup.add(rimMesh);

  const groundGeo = new THREE.CircleGeometry(1, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: dirtTex,
    color: '#fbf0df',
    roughness: 0.88,
    metalness: 0.02
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.scale.set(CENTER_CLEARANCE.radiusX, 1, CENTER_CLEARANCE.radiusZ);
  groundMesh.position.set(0, 0.02, 0);
  groundMesh.receiveShadow = true;
  clearingGroup.add(groundMesh);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#8a93a0',
    roughness: 0.84
  });
  const stoneCount = 18;
  for (let i = 0; i < stoneCount; i++) {
    const angle = (i / stoneCount) * Math.PI * 2;
    const sx = Math.cos(angle) * (CENTER_CLEARANCE.radiusX + 0.25);
    const sz = Math.sin(angle) * (CENTER_CLEARANCE.radiusZ + 0.25);
    const stone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.34 + (i % 3) * 0.14, 0),
      rockMat
    );
    stone.position.set(sx, 0.16, sz);
    stone.scale.set(1.25, 0.72, 1.0);
    stone.rotation.set(i * 0.5, angle, 0.15);
    stone.castShadow = true;
    stone.receiveShadow = true;
    clearingGroup.add(stone);
  }

  scene.add(clearingGroup);
}

function _buildGrass(scene) {
  const count = 560;
  const bladeGeo = new THREE.ConeGeometry(0.12, 0.62, 5);
  bladeGeo.translate(0, 0.31, 0);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#6eb05d',
    roughness: 0.84
  });

  const grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, count);
  grassMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = ['#488249', '#5c9952', '#73b360', '#8ac472'];

  const halfW = ARENA_SIZE.width * 0.5 - 1.0;
  const halfD = ARENA_SIZE.depth * 0.5 - 1.0;

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 6) {
    attempts++;
    const x = (Math.random() * 2 - 1) * halfW;
    const z = (Math.random() * 2 - 1) * halfD;

    if (_isNearCenterClearing(x, z, 0.4)) continue;
    if (Math.hypot(x - SPAWN_POINT.x, z - SPAWN_POINT.z) < 3.2) continue;

    dummy.position.set(x, 0.02, z);
    dummy.rotation.set(
      (Math.random() - 0.5) * 0.28,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.28
    );
    const s = 0.72 + Math.random() * 0.75;
    dummy.scale.set(s, s * (0.8 + Math.random() * 0.5), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placed, dummy.matrix);

    color.set(palette[placed % palette.length]);
    grassMesh.setColorAt(placed, color);
    placed++;
  }

  grassMesh.count = placed;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);
}

function _createRealisticPine(scale = 1, variant = 0, barkTex = null) {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: barkTex ? '#ffffff' : '#573a22',
    roughness: 0.92
  });

  const needlePalette = [
    ['#1e4a29', '#275a33', '#306a3c'],
    ['#193e23', '#224f2c', '#2b5f37'],
    ['#24522e', '#2f643a', '#397545']
  ];
  const shades = needlePalette[variant % needlePalette.length];

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.42 * scale, 2.2 * scale, 9),
    trunkMat
  );
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const tiers = [
    { r: 1.72, h: 1.9, y: 1.85, color: shades[0], rotY: 0.2 },
    { r: 1.42, h: 1.75, y: 2.75, color: shades[1], rotY: 1.1 },
    { r: 1.08, h: 1.55, y: 3.55, color: shades[2], rotY: 2.0 },
    { r: 0.68, h: 1.25, y: 4.25, color: shades[2], rotY: 0.7 }
  ];

  tiers.forEach((tier, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: tier.color,
      roughness: 0.82,
      flatShading: false
    });
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * scale, tier.h * scale, 10),
      mat
    );
    cone.position.y = tier.y * scale;
    cone.rotation.y = tier.rotY;
    cone.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.025;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  });

  return tree;
}

function _buildRocks(scene) {
  const rockGroup = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#8a93a0',
    roughness: 0.84
  });

  const spots = [
    { x: -22, z: -11, s: 0.62 },
    { x: -19, z: 12, s: 0.54 },
    { x: 21, z: 12, s: 0.65 },
    { x: 18, z: -14, s: 0.52 },
    { x: -28, z: 2, s: 0.56 },
    { x: 27, z: -2, s: 0.58 }
  ];

  spots.forEach((pt, idx) => {
    if (_isNearCenterClearing(pt.x, pt.z, 1.5)) return;
    if (Math.hypot(pt.x - SPAWN_POINT.x, pt.z - SPAWN_POINT.z) < 3.5) return;

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(pt.s, 0),
      rockMat
    );
    rock.position.set(pt.x, pt.s * 0.45, pt.z);
    rock.scale.set(1.25, 0.72, 1.0);
    rock.rotation.set(idx * 0.4, idx * 0.9, 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    rockGroup.add(rock);
  });

  scene.add(rockGroup);
}

function _buildForest(scene, barkTex) {
  const forestGroup = new THREE.Group();
  const halfW = ARENA_SIZE.width * 0.5;
  const halfD = ARENA_SIZE.depth * 0.5;

  const positions = [];

  for (let x = -halfW - 2.2; x <= halfW + 2.2; x += 4.0) {
    positions.push({ x, z: -halfD - 2.2, s: 0.96 + (Math.abs(Math.round(x)) % 3) * 0.14 });
    positions.push({ x, z: halfD + 2.1, s: 0.94 + (Math.abs(Math.round(x)) % 4) * 0.12 });
  }

  for (let z = -halfD - 2.2; z <= halfD + 2.2; z += 3.9) {
    positions.push({ x: -halfW - 2.2, z, s: 1.0 + (Math.abs(Math.round(z)) % 3) * 0.14 });
    if (Math.hypot(halfW + 2.2 - SPAWN_POINT.x, z - SPAWN_POINT.z) > 4.0) {
      positions.push({ x: halfW + 2.2, z, s: 0.96 + (Math.abs(Math.round(z)) % 3) * 0.12 });
    }
  }

  const innerClusters = [
    { x: -halfW + 1.9, z: -halfD + 1.9, s: 1.05 },
    { x: -halfW + 5.1, z: -halfD + 1.9, s: 0.94 },
    { x: -halfW + 8.3, z: -halfD + 1.9, s: 0.88 },
    { x: -halfW + 1.9, z: -halfD + 5.0, s: 0.96 },
    { x: -halfW + 1.9, z: -halfD + 8.1, s: 0.88 },
    { x: -halfW + 4.7, z: -halfD + 4.6, s: 0.86 },

    { x: -halfW + 1.9, z: halfD - 1.9, s: 1.05 },
    { x: -halfW + 5.1, z: halfD - 1.9, s: 0.94 },
    { x: -halfW + 8.3, z: halfD - 1.9, s: 0.88 },
    { x: -halfW + 1.9, z: halfD - 5.0, s: 0.96 },
    { x: -halfW + 1.9, z: halfD - 8.1, s: 0.88 },
    { x: -halfW + 4.7, z: halfD - 4.6, s: 0.86 },

    { x: halfW - 6.8, z: -halfD + 1.9, s: 0.94 },
    { x: halfW - 10.0, z: -halfD + 1.9, s: 0.88 },
    { x: halfW - 1.9, z: -halfD + 6.8, s: 0.94 },
    { x: halfW - 1.9, z: -halfD + 10.0, s: 0.88 },

    { x: halfW - 1.9, z: halfD - 1.9, s: 1.05 },
    { x: halfW - 5.1, z: halfD - 1.9, s: 0.94 },
    { x: halfW - 8.3, z: halfD - 1.9, s: 0.88 },
    { x: halfW - 1.9, z: halfD - 5.0, s: 0.96 },
    { x: halfW - 1.9, z: halfD - 8.1, s: 0.88 },
    { x: halfW - 4.7, z: halfD - 4.6, s: 0.86 }
  ];

  innerClusters.forEach((p) => {
    if (!_isNearCenterClearing(p.x, p.z, 1.5) && Math.hypot(p.x - SPAWN_POINT.x, p.z - SPAWN_POINT.z) > 3.2) {
      positions.push(p);
    }
  });

  positions.forEach((p, idx) => {
    const tree = _createRealisticPine(p.s, idx, barkTex);
    tree.position.set(p.x, 0, p.z);
    tree.rotation.y = idx * 1.15;
    tree.rotation.z = ((idx % 3) - 1) * 0.02;
    forestGroup.add(tree);
  });

  scene.add(forestGroup);
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#213529');
  scene.fog = new THREE.Fog('#213529', 68, 140);

  // MOBA-камера: чуть меньший FOV даёт более «стратегический» плоский ракурс без сильных искажений по краям
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 22, 17);
  camera.lookAt(0, 0, -0.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  document.body.appendChild(renderer.domElement);

  // Мягкий рассеянный свет сверху
  const hemiLight = new THREE.HemisphereLight('#cce2fb', '#365434', 0.95);
  scene.add(hemiLight);

  // Статичный диагональный свет справа-снизу (+X, +Z), не слишком яркий, с тенями от камней и объектов
  const dirLight = new THREE.DirectionalLight('#ffedd0', 1.05);
  dirLight.position.set(28, 22, 26);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 140;
  const d = 46;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  const grassTex = _createGrassTextures();
  const dirtTex = _createDirtTextures();
  const barkTex = _createBarkTexture();

  // Пол арены — текстурированная травяная поляна
  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE.width + 28, ARENA_SIZE.depth + 24);
  const floorMat = new THREE.MeshStandardMaterial({
    map: grassTex.map,
    roughnessMap: grassTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Центральная площадка, травка, камни и ёлочки
  _buildCenterClearing(scene, dirtTex);
  _buildGrass(scene);
  _buildRocks(scene);
  _buildForest(scene, barkTex);

  // Маркер точки спавна в верхнем правом углу, чтобы сразу видеть, откуда лезут мобы
  const spawnMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.05, 24),
    new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide })
  );
  spawnMarker.rotation.x = -Math.PI / 2;
  spawnMarker.position.set(SPAWN_POINT.x, 0.05, SPAWN_POINT.z);
  scene.add(spawnMarker);

  // Бортики по периметру
  const borderMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: '#8c6d4f',
    roughness: 0.85
  });
  const wallThickness = 0.8;
  const wallHeight = 0.9;

  const borders = [
    { w: ARENA_SIZE.width + wallThickness * 2, d: wallThickness, x: 0, z: -ARENA_SIZE.depth / 2 },
    { w: ARENA_SIZE.width + wallThickness * 2, d: wallThickness, x: 0, z: ARENA_SIZE.depth / 2 },
    { w: wallThickness, d: ARENA_SIZE.depth, x: -ARENA_SIZE.width / 2, z: 0 },
    { w: wallThickness, d: ARENA_SIZE.depth, x: ARENA_SIZE.width / 2, z: 0 }
  ];

  borders.forEach((b) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, wallHeight, b.d), borderMat);
    mesh.position.set(b.x, wallHeight / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer };
}
