import * as THREE from 'three';
import { GLTFLoader } from 'https://esm.sh/three@0.187.0/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'https://esm.sh/three@0.187.0/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader();

function loadGltfAsync(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

// Нормализует материал, чтобы AI-модели не были чёрными без HDRI
function normalizeHeroMaterial(mat, objName = '') {
  if (!mat) return;

  if ('metalness' in mat) mat.metalness = 0.0;
  if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 0.8, 0.75);
  if ('envMapIntensity' in mat) mat.envMapIntensity = 1.25;
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.needsUpdate = true;
  }

  const lowerName = objName.toLowerCase();
  if (lowerName.includes('crystal') || lowerName.includes('visor') || lowerName.includes('gem')) {
    mat.emissive = mat.emissive || new THREE.Color('#38bdf8');
    mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, 0.75);
  }

  mat.needsUpdate = true;
}

// Ищет клип анимации по списку ключевых слов
function findClip(clips, keywords) {
  return clips.find((clip) => {
    const name = (clip.name || '').toLowerCase();
    return keywords.some((kw) => name.includes(kw));
  }) || null;
}

// Подбирает ключевые слова клипа под класс героя и тип действия (ATK / S1 / S2 / S3 / ULT)
function getActionKeywords(actionType, heroRole) {
  const act = String(actionType || 'ATK').toUpperCase();

  if (act === 'ULT') return ['ult', 'ultimate', 'special', 'storm', 'cast', 'attack'];
  if (act === 'S1') return heroRole === 'warrior' ? ['dash', 'leap', 's1', 'attack'] : ['buff', 'shield', 's1', 'cast', 'attack'];
  if (act === 'S2') return heroRole === 'archer' ? ['rapid', 'shoot', 's2', 'attack'] : ['fireball', 'slash', 's2', 'cast', 'attack'];
  if (act === 'S3') return heroRole === 'archer' ? ['volley', 'rain', 's3', 'attack'] : ['wall', 'wave', 's3', 'cast', 'attack'];

  if (heroRole === 'archer') return ['shoot', 'bow', 'arrow', 'attack', 'fire'];
  if (heroRole === 'mage') return ['cast', 'spell', 'magic', 'orb', 'attack'];
  return ['slash', 'swing', 'strike', 'attack', 'hit'];
}

// Лёгкое кольцо прокаста на полу вокруг героя (не бьёт по FPS)
function createCastRing(colorHex = '#38bdf8') {
  const geo = new THREE.RingGeometry(0.48, 0.66, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.04;
  return mesh;
}

export async function createHeroModel({
  url,
  targetHeight = 1.8,
  facingOffset = 0,
  castShadow = true,
  heroRole = '',
}) {
  const gltf = await loadGltfAsync(url);

  // Клонируем скелет, чтобы каждый герой двигался независимо
  const model = cloneSkeleton(gltf.scene);

  const parts = {};
  model.traverse((obj) => {
    if (obj.name) parts[obj.name] = obj;
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((mat) => normalizeHeroMaterial(mat, obj.name || ''));
    }
  });

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (size.y > 0) {
    model.scale.setScalar(targetHeight / size.y);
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

  const castRing = createCastRing('#38bdf8');
  root.add(castRing);

  const clips = gltf.animations || [];
  const mixer = clips.length > 0 ? new THREE.AnimationMixer(model) : null;

  const idleClip = findClip(clips, ['idle', 'stand', 'breath']) || clips[0] || null;
  const walkClip = findClip(clips, ['walk']);
  const runClip = findClip(clips, ['run', 'sprint']);
  const genericAttackClip = findClip(clips, ['attack', 'slash', 'shoot', 'cast', 'hit', 'strike']);

  const idleAction = mixer && idleClip ? mixer.clipAction(idleClip) : null;
  const walkAction = mixer && walkClip ? mixer.clipAction(walkClip) : null;
  const runAction = mixer && runClip ? mixer.clipAction(runClip) : null;

  let currentBaseAction = null;
  if (idleAction) {
    idleAction.play();
    currentBaseAction = idleAction;
  }

  const crystal = parts['Arcane crystal'] || null;
  let chargeAmount = 0;

  function setCharge(value) {
    chargeAmount = THREE.MathUtils.clamp(value, 0, 1);
    if (crystal && crystal.material) {
      crystal.material.emissive = crystal.material.emissive || new THREE.Color(0x00ffff);
      crystal.material.emissive.setHex(0x22f3ff);
      crystal.material.emissiveIntensity = 0.2 + chargeAmount * 2.2;
    }
  }

  let isPlayingActionClip = false;
  let activeActionClip = null;
  let actionAccentTimer = 0;
  let actionAccentDuration = 0.34;
  let actionAccentType = 'ATK';
  let actionAccentRole = heroRole;

  const slotColorMap = {
    S1: '#38bdf8',
    S2: '#a855f7',
    S3: '#22c55e',
    ULT: '#f97316',
    ATK: '#facc15'
  };

  // Запускает анимацию атаки или прокаст скилла ('ATK', 'S1', 'S2', 'S3', 'ULT')
  function playAction(options = {}) {
    const opts = typeof options === 'string' ? { actionType: options } : (options || {});
    const actionType = String(opts.actionType || opts.slot || 'ATK').toUpperCase();
    const role = opts.role || heroRole;

    actionAccentType = actionType;
    actionAccentRole = role;
    actionAccentDuration = actionType === 'ULT' ? 0.56 : actionType === 'ATK' ? 0.28 : 0.42;
    actionAccentTimer = actionAccentDuration;

    castRing.material.color.set(slotColorMap[actionType] || '#fbbf24');
    castRing.scale.set(0.85, 0.85, 1);

    if (role === 'mage' || actionType === 'ULT') {
      setCharge(1);
    }

    const chosenClip = findClip(clips, getActionKeywords(actionType, role)) || genericAttackClip;

    if (mixer && chosenClip) {
      const action = mixer.clipAction(chosenClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
      action.reset();

      const timeScale = actionType === 'ULT' ? 0.88 : role === 'archer' && actionType === 'S2' ? 1.35 : 1.15;
      action.setEffectiveTimeScale(timeScale);

      if (currentBaseAction && currentBaseAction !== action) {
        action.crossFadeFrom(currentBaseAction, 0.08, false);
      }
      action.play();
      activeActionClip = action;
      currentBaseAction = action;
      isPlayingActionClip = true;
    }
  }

  function playSkill(slot, role) {
    playAction({ actionType: slot, role });
  }

  function triggerAction(options) {
    playAction(options);
  }

  if (mixer) {
    mixer.addEventListener('finished', (e) => {
      if (isPlayingActionClip && e.action === activeActionClip) {
        isPlayingActionClip = false;
        activeActionClip = null;
        if (idleAction && currentBaseAction === e.action) {
          idleAction.reset().crossFadeFrom(e.action, 0.1, true).play();
          currentBaseAction = idleAction;
        }
      }
    });
  }

  function update(dt, elapsed = 0, moveInput = 0) {
    const safeDt = Math.min(dt, 0.05);
    const moveAmount =
      typeof moveInput === 'boolean'
        ? (moveInput ? 1 : 0)
        : THREE.MathUtils.clamp(Number(moveInput) || 0, 0, 1);

    const isMoving = moveAmount > 0.05;

    if (!isPlayingActionClip) {
      let nextAction = idleAction;
      if (isMoving) {
        if (moveAmount >= 0.65 && runAction) nextAction = runAction;
        else if (walkAction) nextAction = walkAction;
        else if (runAction) nextAction = runAction;
      }

      if (mixer && nextAction && nextAction !== currentBaseAction) {
        nextAction.reset();
        if (currentBaseAction) {
          nextAction.crossFadeFrom(currentBaseAction, 0.14, true);
        }
        nextAction.play();
        currentBaseAction = nextAction;
      }
    }

    if (currentBaseAction && !isPlayingActionClip) {
      if (!isMoving) {
        currentBaseAction.setEffectiveTimeScale(1);
      } else if (currentBaseAction === walkAction) {
        currentBaseAction.setEffectiveTimeScale(0.75 + moveAmount * 0.75);
      } else if (currentBaseAction === runAction) {
        currentBaseAction.setEffectiveTimeScale(0.9 + moveAmount * 0.35);
      }
    }

    if (mixer) {
      mixer.update(safeDt);
    }

    // Движение: наклон вперёд + лёгкий перекат из стороны в сторону, чтобы бег не выглядел жёстко
    if (isMoving && actionAccentTimer === 0) {
      const sway = Math.sin(elapsed * (7.5 + moveAmount * 4.0)) * 0.035 * moveAmount;
      visual.rotation.x = THREE.MathUtils.lerp(visual.rotation.x, 0.05 + moveAmount * 0.07, Math.min(1, safeDt * 10));
      visual.rotation.z = THREE.MathUtils.lerp(visual.rotation.z, sway, Math.min(1, safeDt * 10));
      visual.position.y = THREE.MathUtils.lerp(visual.position.y, Math.abs(Math.cos(elapsed * 9)) * 0.025 * moveAmount, Math.min(1, safeDt * 12));
    } else if (actionAccentTimer === 0) {
      visual.position.y = THREE.MathUtils.lerp(visual.position.y, 0, Math.min(1, safeDt * 12));
      visual.rotation.z = THREE.MathUtils.lerp(visual.rotation.z, 0, Math.min(1, safeDt * 12));
      visual.rotation.x = THREE.MathUtils.lerp(visual.rotation.x, 0, Math.min(1, safeDt * 12));
    }

    // Прокаст скилла: фаза замаха (0..0.55) и выброса/рывка (0.55..1) + кольцо каста
    if (actionAccentTimer > 0) {
      actionAccentTimer = Math.max(0, actionAccentTimer - safeDt);
      const progress = 1 - actionAccentTimer / actionAccentDuration;
      const isWindup = progress < 0.55;
      const windupT = isWindup ? progress / 0.55 : 1;
      const releaseT = isWindup ? 0 : (progress - 0.55) / 0.45;
      const arch = Math.sin(progress * Math.PI);

      // Кольцо прокаста расширяется и гаснет
      castRing.material.opacity = arch * 0.85;
      const ringScale = 0.8 + progress * 0.7;
      castRing.scale.set(ringScale, ringScale, 1);
      castRing.rotation.z += safeDt * 5.5;

      if (actionAccentType === 'ULT') {
        visual.position.y = isWindup ? windupT * 0.16 : Math.max(0, (1 - releaseT) * 0.16);
        visual.rotation.x = isWindup ? -windupT * 0.12 : releaseT * 0.14;
        if (crystal) crystal.rotation.y += safeDt * 24 * arch;
      } else if (actionAccentRole === 'archer') {
        visual.position.z = isWindup ? -windupT * 0.1 : releaseT * 0.08;
        visual.rotation.x = actionAccentType === 'S3' ? -arch * 0.1 : -windupT * 0.05;
      } else if (actionAccentRole === 'mage') {
        visual.position.y = arch * 0.09;
        visual.rotation.z = Math.sin(progress * Math.PI * 2) * 0.05;
        if (crystal) crystal.rotation.y += safeDt * 18 * arch;
      } else {
        // Воин: замах назад и резкий выпад вперёд
        const lunge = isWindup ? -windupT * 0.08 : Math.sin(releaseT * Math.PI) * (actionAccentType === 'S1' ? 0.26 : 0.16);
        visual.position.z = lunge;
        visual.rotation.x = isWindup ? -windupT * 0.08 : (1 - releaseT) * (actionAccentType === 'S1' ? 0.14 : 0.09);
      }
    } else {
      visual.position.z = THREE.MathUtils.lerp(visual.position.z, 0, Math.min(1, safeDt * 14));
      if (castRing.material.opacity > 0) {
        castRing.material.opacity = Math.max(0, castRing.material.opacity - safeDt * 4.5);
      }
    }

    if (chargeAmount > 0 && actionAccentTimer === 0) {
      setCharge(Math.max(0, chargeAmount - safeDt * 1.5));
    }
  }

  return {
    root,
    visual,
    parts,
    update,
    playAction,
    playSkill,
    triggerAction,
    setCharge,
  };
}
