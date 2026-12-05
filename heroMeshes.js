import * as THREE from 'three';
import { createHeroModel } from './heroRig.js';

const MODEL_CONFIGS = {
  warrior: {
    url: './models/warrior.glb',
    targetHeight: 2.15,
    facingOffset: 0
  },
  archer: {
    url: './models/archer.glb',
    targetHeight: 2.05,
    facingOffset: 0
  },
  mage: {
    url: './models/mage.glb',
    targetHeight: 2.1,
    facingOffset: 0
  }
};



function _attachShadow(mesh, cast = true, receive = false) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function _buildWarrior(group, config) {
  const mainMat = new THREE.MeshStandardMaterial({
    color: config.color,
    roughness: 0.42
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.55,
    metalness: 0.25
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: config.visorColor,
    emissive: config.visorColor,
    emissiveIntensity: 0.45,
    roughness: 0.25
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.3,
    metalness: 0.35
  });

  // Плотный корпус
  const torso = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.05, 10), mainMat)
  );
  torso.position.set(0, 0.72, 0);
  group.add(torso);

  // Голова / шлем
  const head = _attachShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), mainMat)
  );
  head.position.set(0, 1.44, 0.02);
  group.add(head);

  // Визор (вперёд по +Z)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), visorMat);
  visor.position.set(0, 1.46, 0.32);
  group.add(visor);

  // Наплечники
  const shoulderGeo = new THREE.BoxGeometry(0.28, 0.26, 0.46);
  const leftPauldron = _attachShadow(new THREE.Mesh(shoulderGeo, darkMetalMat));
  leftPauldron.position.set(-0.54, 1.12, 0.02);
  leftPauldron.rotation.z = 0.22;
  group.add(leftPauldron);

  const rightPauldron = _attachShadow(new THREE.Mesh(shoulderGeo, darkMetalMat));
  rightPauldron.position.set(0.54, 1.12, 0.02);
  rightPauldron.rotation.z = -0.22;
  group.add(rightPauldron);

  // Щит на левой руке (-X)
  const shield = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 12), darkMetalMat)
  );
  shield.rotation.z = Math.PI / 2;
  shield.position.set(-0.68, 0.85, 0.25);
  group.add(shield);

  const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), visorMat);
  shieldBoss.position.set(-0.75, 0.85, 0.25);
  group.add(shieldBoss);

  // Меч в правой руке (+X)
  const hilt = _attachShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), darkMetalMat)
  );
  hilt.position.set(0.58, 0.82, 0.48);
  group.add(hilt);

  const blade = _attachShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.95), bladeMat)
  );
  blade.position.set(0.58, 0.82, 0.98);
  group.add(blade);
}

function _buildPlaceholder(group, config, fallbackColor = '#94a3b8') {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: config.color || fallbackColor,
    roughness: 0.5
  });
  const placeholder = _attachShadow(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 6, 10), bodyMat)
  );
  placeholder.position.set(0, 0.77, 0);
  placeholder.name = '__placeholder__';
  group.add(placeholder);
  return placeholder;
}

function _attachGltfHero(group, id, config) {
  const modelCfg = MODEL_CONFIGS[id];
  const placeholder = _buildPlaceholder(group, config, id === 'archer' ? '#4ade80' : '#c084fc');
  const loadToken = Symbol(id);
  group.userData.loadToken = loadToken;
  group.userData.rig = null;

  createHeroModel({
    url: modelCfg.url,
    targetHeight: modelCfg.targetHeight,
    facingOffset: modelCfg.facingOffset
  })
    .then((rig) => {
      // Если группу успели пересобрать — не добавляем старую модель
      if (group.userData.loadToken !== loadToken) return;

      if (placeholder.parent === group) {
        group.remove(placeholder);
        placeholder.geometry?.dispose();
        placeholder.material?.dispose();
      }

      group.userData.rig = rig;
      group.add(rig.root);
    })
    .catch((err) => {
      console.warn(`[heroMeshes] Не удалось загрузить модель для "${id}":`, err);
    });
}

export function buildHeroVisual(group, config = {}) {
  group.userData.loadToken = null;
  group.userData.rig = null;

  while (group.children.length > 0) {
    const child = group.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }

  const id = config.id || 'warrior';
  if (MODEL_CONFIGS[id]) {
    _attachGltfHero(group, id, config);
  } else {
    _buildWarrior(group, config);
  }


  return group;
}
