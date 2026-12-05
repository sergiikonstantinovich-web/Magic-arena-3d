import * as THREE from 'three';
import { GLTFLoader } from 'https://esm.sh/three@0.187.0/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

function loadGltfAsync(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

/**
 * Создаёт управляемый контейнер вокруг загруженной glTF/glb-модели.
 * root — объект, который двигается и поворачивается в мире.
 * visual — сама модель, которую удобно наклонять/трясти отдельно от направления движения.
 */
export async function createHeroModel({
  url,
  targetHeight = 1.8,
  facingOffset = 0, // если модель смотрит не туда — поставь Math.PI или +-Math.PI / 2
  castShadow = true,
}) {
  const gltf = await loadGltfAsync(url);
  const model = gltf.scene;

  const parts = {};
  model.traverse((obj) => {
    if (obj.name) {
      parts[obj.name] = obj;
    }
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = true;

      if (obj.material) {
        if ('envMapIntensity' in obj.material) {
          obj.material.envMapIntensity = 1.25;
        }
        const lowerName = (obj.name || '').toLowerCase();
        if (lowerName.includes('crystal') || lowerName.includes('visor') || lowerName.includes('gem')) {
          obj.material.emissive = obj.material.emissive || new THREE.Color('#38bdf8');
          obj.material.emissiveIntensity = Math.max(obj.material.emissiveIntensity || 0, 0.75);
        }
      }
    }
  });

  // Выравниваем модель по высоте и ставим ступнями на y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (size.y > 0) {
    const scale = targetHeight / size.y;
    model.scale.setScalar(scale);
  }

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBox.min.y;
  model.position.x -= (scaledBox.min.x + scaledBox.max.x) * 0.5;
  model.position.z -= (scaledBox.min.z + scaledBox.max.z) * 0.5;

  const root = new THREE.Group();
  const visual = new THREE.Group();
  visual.rotation.y = facingOffset;
  visual.add(model);
  root.add(visual);

  // Специальная подсветка кристалла мага (если он есть в модели)
  const crystal = parts['Arcane crystal'] || null;
  let chargeAmount = 0; // 0..1 для каста/умения

  function setCharge(value) {
    chargeAmount = THREE.MathUtils.clamp(value, 0, 1);
    if (crystal && crystal.material) {
      crystal.material.emissive = crystal.material.emissive || new THREE.Color(0x00ffff);
      crystal.material.emissive.setHex(0x22f3ff);
      crystal.material.emissiveIntensity = 0.2 + chargeAmount * 2.2;
    }
  }

  // Лёгкий импульс при выстреле или касте умения
  let actionPulse = 0;
  function triggerAction() {
    actionPulse = 1;
  }

  // Вызывать каждый кадр: update(dt, elapsed, isMoving)
  function update(dt, elapsed, isMoving = false) {
    // 1. Лёгкое «дыхание»
    const breathSpeed = isMoving ? 9 : 3.2;
    const breathAmp = isMoving ? 0.035 : 0.015;
    visual.scale.y = 1 + Math.sin(elapsed * breathSpeed) * breathAmp;

    // 2. Лёгкий шаг/покачивание при движении
    if (isMoving) {
      visual.position.y = Math.abs(Math.sin(elapsed * 10)) * 0.05;
      visual.rotation.z = Math.sin(elapsed * 10) * 0.06;
      visual.rotation.x = 0.08; // лёгкий наклон вперёд
    } else {
      visual.position.y = THREE.MathUtils.lerp(visual.position.y, 0, Math.min(1, dt * 12));
      visual.rotation.z = THREE.MathUtils.lerp(visual.rotation.z, 0, Math.min(1, dt * 12));
      visual.rotation.x = THREE.MathUtils.lerp(visual.rotation.x, 0, Math.min(1, dt * 12));
    }

    // 3. Импульс атаки / скилла
    if (actionPulse > 0) {
      actionPulse = Math.max(0, actionPulse - dt * 4);
      visual.position.z = Math.sin(actionPulse * Math.PI) * 0.14;
      if (crystal) {
        crystal.rotation.y += dt * 18 * actionPulse;
      }
    } else {
      visual.position.z = 0;
    }

    // Плавное затухание свечения кристалла, если каст не удерживается
    if (chargeAmount > 0 && actionPulse === 0) {
      setCharge(Math.max(0, chargeAmount - dt * 1.5));
    }
  }

  return {
    root,
    visual,
    parts,
    update,
    triggerAction,
    setCharge,
  };
}
