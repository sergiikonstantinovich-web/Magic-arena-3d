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

function _createGrassTexture() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cCtx = colorCanvas.getContext('2d');

  cCtx.fillStyle = '#3b7340';
  cCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 3 + Math.random() * 7;
    const shade = Math.random();
    if (shade < 0.32) {
      cCtx.strokeStyle = 'rgba(44, 92, 48, 0.45)';
    } else if (shade < 0.76) {
      cCtx.strokeStyle = 'rgba(98, 162, 84, 0.48)';
    } else {
      cCtx.strokeStyle = 'rgba(148, 194, 102, 0.36)';
    }
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (Math.random() - 0.5) * 2.5, y - len);
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function _createDirtTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d8be9a';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const tone = Math.random();
    if (tone < 0.32) {
      ctx.fillStyle = 'rgba(176, 147, 110, 0.25)';
    } else if (tone < 0.76) {
      ctx.fillStyle = 'rgba(228, 206, 174, 0.34)';
    } else {
      ctx.fillStyle = 'rgba(244, 232, 210, 0.3)';
    }
    ctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function _buildCenterClearing(scene, dirtTex) {
  const clearingGroup = new THREE.Group();

  const rimGeo = new THREE.CircleGeometry(1, 32);
  rimGeo.rotateX(-Math.PI / 2);
  const rimMat = new THREE.MeshLambertMaterial({ color: '#9c805e' });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.scale.set(CENTER_CLEARANCE.radiusX + 0.55, 1, CENTER_CLEARANCE.radiusZ + 0.55);
  rimMesh.position.set(0, 0.012, 0);
  clearingGroup.add(rimMesh);

  const groundGeo = new THREE.CircleGeometry(1, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ map: dirtTex, color: '#fbf0df' });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.scale.set(CENTER_CLEARANCE.radiusX, 1, CENTER_CLEARANCE.radiusZ);
  groundMesh.position.set(0, 0.02, 0);
  clearingGroup.add(groundMesh);

  const rockMat = new THREE.MeshLambertMaterial({ color: '#8a93a0' });
  const stoneCount = 16;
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
    clearingGroup.add(stone);
  }

  scene.add(clearingGroup);
}

function _buildGrass(scene) {
  const count = 260;
  const bladeGeo = new THREE.ConeGeometry(0.12, 0.58, 4);
  bladeGeo.translate(0, 0.29, 0);

  const bladeMat = new THREE.MeshLambertMaterial({ color: '#6eb05d' });
  const grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, count);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = ['#488249', '#5c9952', '#73b360', '#8ac472'];

  const halfW = ARENA_SIZE.width * 0.5 - 1.0;
  const halfD = ARENA_SIZE.depth * 0.5 - 1.0;

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 5) {
    attempts++;
    const x = (Math.random() * 2 - 1) * halfW;
    const z = (Math.random() * 2 - 1) * halfD;

    if (_isNearCenterClearing(x, z, 0.4)) continue;
    if (Math.hypot(x - SPAWN_POINT.x, z - SPAWN_POINT.z) < 3.2) continue;

    dummy.position.set(x, 0.02, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    const s = 0.75 + Math.random() * 0.65;
    dummy.scale.set(s, s, s);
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

function _createLightPine(scale = 1, variant = 0) {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshLambertMaterial({ color: '#573a22' });
  const needlePalette = [
    ['#1e4a29', '#275a33', '#306a3c'],
    ['#193e23', '#224f2c', '#2b5f37'],
    ['#24522e', '#2f643a', '#397545']
  ];
  const shades = needlePalette[variant % needlePalette.length];

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.38 * scale, 2.0 * scale, 6),
    trunkMat
  );
  trunk.position.y = 1.0 * scale;
  tree.add(trunk);

  const tiers = [
    { r: 1.65, h: 1.8, y: 1.8, color: shades[0] },
    { r: 1.32, h: 1.6, y: 2.65, color: shades[1] },
    { r: 0.92, h: 1.35, y: 3.4, color: shades[2] }
  ];

  tiers.forEach((tier) => {
    const mat = new THREE.MeshLambertMaterial({ color: tier.color });
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * scale, tier.h * scale, 7),
      mat
    );
    cone.position.y = tier.y * scale;
    tree.add(cone);
  });

  return tree;
}

function _buildForest(scene) {
  const forestGroup = new THREE.Group();
  const halfW = ARENA_SIZE.width * 0.5;
  const halfD = ARENA_SIZE.depth * 0.5;
  const positions = [];

  for (let x = -halfW - 2.2; x <= halfW + 2.2; x += 4.5) {
    positions.push({ x, z: -halfD - 2.2, s: 1.0 });
    positions.push({ x, z: halfD + 2.1, s: 0.96 });
  }

  for (let z = -halfD - 2.2; z <= halfD + 2.2; z += 4.5) {
    positions.push({ x: -halfW - 2.2, z, s: 1.0 });
    if (Math.hypot(halfW + 2.2 - SPAWN_POINT.x, z - SPAWN_POINT.z) > 4.0) {
      positions.push({ x: halfW + 2.2, z, s: 0.96 });
    }
  }

  positions.forEach((p, idx) => {
    const tree = _createLightPine(p.s, idx);
    tree.position.set(p.x, 0, p.z);
    tree.rotation.y = idx * 1.1;
    forestGroup.add(tree);
  });

  scene.add(forestGroup);
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#213529');
  scene.fog = new THREE.Fog('#213529', 70, 145);

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 14.5, 11.2);
  camera.lookAt(0, 0, -0.5);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance'
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  // Лёгкий рассеянный свет без тяжёлых теней и PMREM
  const hemiLight = new THREE.HemisphereLight('#e2e8f0', '#365434', 1.25);
  scene.add(hemiLight);

  const grassTex = _createGrassTexture();
  const dirtTex = _createDirtTexture();

  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE.width + 24, ARENA_SIZE.depth + 20);
  const floorMat = new THREE.MeshLambertMaterial({ map: grassTex });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  _buildCenterClearing(scene, dirtTex);
  _buildGrass(scene);
  _buildForest(scene);

  const spawnMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.05, 16),
    new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide })
  );
  spawnMarker.rotation.x = -Math.PI / 2;
  spawnMarker.position.set(SPAWN_POINT.x, 0.05, SPAWN_POINT.z);
  scene.add(spawnMarker);

  const borderMat = new THREE.MeshLambertMaterial({ color: '#8c6d4f' });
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
    scene.add(mesh);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer };
}
