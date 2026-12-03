import * as THREE from 'three';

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

function _buildArcher(group, config) {
  const mainMat = new THREE.MeshStandardMaterial({
    color: config.color,
    roughness: 0.45
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#7c4a27',
    roughness: 0.8
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: config.visorColor,
    emissive: config.visorColor,
    emissiveIntensity: 0.45,
    roughness: 0.25
  });
  const bowMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.55
  });

  // Более стройный корпус
  const torso = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.05, 10), mainMat)
  );
  torso.position.set(0, 0.72, 0);
  group.add(torso);

  // Голова + капюшон
  const head = _attachShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), mainMat)
  );
  head.position.set(0, 1.42, 0.02);
  group.add(head);

  const hoodTail = _attachShadow(
    new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 8), mainMat)
  );
  hoodTail.position.set(0, 1.38, -0.34);
  hoodTail.rotation.x = -0.85;
  group.add(hoodTail);

  // Акцент взгляда/визора
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.2), visorMat);
  visor.position.set(0, 1.44, 0.28);
  group.add(visor);

  // Колчан за спиной (-Z)
  const quiver = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.68, 8), leatherMat)
  );
  quiver.position.set(-0.16, 0.96, -0.34);
  quiver.rotation.x = 0.25;
  group.add(quiver);

  // Лук спереди/сбоку (+Z)
  const bowArc = _attachShadow(
    new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 16, Math.PI * 1.15), bowMat)
  );
  bowArc.position.set(0.38, 0.92, 0.42);
  bowArc.rotation.y = Math.PI / 2;
  bowArc.rotation.x = -0.57 * Math.PI;
  group.add(bowArc);
}

function _buildMage(group, config) {
  const robeMat = new THREE.MeshStandardMaterial({
    color: config.color,
    roughness: 0.48
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#4c1d95',
    roughness: 0.7
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: config.visorColor,
    emissive: config.visorColor,
    emissiveIntensity: 0.75,
    roughness: 0.2
  });
  const staffMat = new THREE.MeshStandardMaterial({
    color: '#6b4423',
    roughness: 0.82
  });

  // Мантия (расширяется книзу)
  const robe = _attachShadow(
    new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.25, 12), robeMat)
  );
  robe.position.set(0, 0.65, 0);
  group.add(robe);

  // Голова
  const head = _attachShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), robeMat)
  );
  head.position.set(0, 1.4, 0.02);
  group.add(head);

  // Колпак мага
  const hatBrim = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.06, 14), trimMat)
  );
  hatBrim.position.set(0, 1.62, 0.02);
  group.add(hatBrim);

  const hatCone = _attachShadow(
    new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.62, 12), robeMat)
  );
  hatCone.position.set(0, 1.92, 0.02);
  hatCone.rotation.x = -0.1;
  group.add(hatCone);

  // Светящиеся глаза/акцент
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.18), crystalMat);
  visor.position.set(0, 1.42, 0.26);
  group.add(visor);

  // Посох с кристаллом справа-впереди
  const staff = _attachShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.65, 8), staffMat)
  );
  staff.position.set(0.46, 0.85, 0.36);
  group.add(staff);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat);
  orb.position.set(0.46, 1.76, 0.36);
  group.add(orb);
}

export function buildHeroVisual(group, config = {}) {
  while (group.children.length > 0) {
    const child = group.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }

  const id = config.id || 'warrior';
  if (id === 'archer') {
    _buildArcher(group, config);
  } else if (id === 'mage') {
    _buildMage(group, config);
  } else {
    _buildWarrior(group, config);
  }

  return group;
}
