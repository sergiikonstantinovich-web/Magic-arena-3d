import * as THREE from 'three';

// Горизонтальная арена (~в 3 раза больше исходной 24x14)
export const ARENA_SIZE = { width: 72, depth: 42 };

// Точка спавна мобов в верхнем правом углу арены (+X, -Z)
export const SPAWN_POINT = {
  x: ARENA_SIZE.width / 2 - 2.5,
  y: 0.425,
  z: -ARENA_SIZE.depth / 2 + 2.5
};

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#181d2b');
  scene.fog = new THREE.Fog('#181d2b', 65, 135);

  // MOBA-камера: чуть меньший FOV даёт более «стратегический» плоский ракурс без сильных искажений по краям
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 22, 17);
  camera.lookAt(0, 0, -0.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  // Свет
  const hemiLight = new THREE.HemisphereLight('#b8d4ff', '#2a3245', 0.9);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight('#fff4e0', 1.45);
  dirLight.position.set(24, 42, 22);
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

  // Пол арены
  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE.width, ARENA_SIZE.depth);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#2b3448', roughness: 0.85 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Сетка по размеру арены (сохраняем масштаб ячеек)
  const grid = new THREE.GridHelper(ARENA_SIZE.width, 36, '#3d4963', '#343f56');
  grid.scale.set(1, 1, ARENA_SIZE.depth / ARENA_SIZE.width);
  grid.position.y = 0.01;
  scene.add(grid);

  // Маркер точки спавна в верхнем правом углу, чтобы сразу видеть, откуда лезут мобы
  const spawnMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.05, 24),
    new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide })
  );
  spawnMarker.rotation.x = -Math.PI / 2;
  spawnMarker.position.set(SPAWN_POINT.x, 0.03, SPAWN_POINT.z);
  scene.add(spawnMarker);

  // Бортики по периметру
  const borderMat = new THREE.MeshStandardMaterial({ color: '#465472', roughness: 0.6 });
  const wallThickness = 0.8;
  const wallHeight = 0.9;

  const borders = [
    { w: ARENA_SIZE.width + wallThickness * 2, d: wallThickness, x: 0, z: -ARENA_SIZE.depth / 2 },
    { w: ARENA_SIZE.width + wallThickness * 2, d: wallThickness, x: 0, z: ARENA_SIZE.depth / 2 },
    { w: wallThickness, d: ARENA_SIZE.depth, x: -ARENA_SIZE.width / 2, z: 0 },
    { w: wallThickness, d: ARENA_SIZE.depth, x: ARENA_SIZE.width / 2, z: 0 }
  ];

  borders.forEach(b => {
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
