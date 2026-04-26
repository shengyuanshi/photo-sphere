import * as THREE from "./assets/vendor/three/build/three.module.js";

const PHOTO_COUNT = 60;
const photos = Array.from({ length: PHOTO_COUNT }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");
  return {
    url: `./assets/photos/photo-${number}.jpg`,
    label: `Photo ${number}`
  };
});

const canvas = document.querySelector("#photoSphere");
const counter = document.querySelector("#counter");
const loadBar = document.querySelector("#loadBar");
const viewer = document.querySelector("#viewer");
const viewerImage = document.querySelector("#viewerImage");
const viewerCaption = document.querySelector("#viewerCaption");
const closeViewer = document.querySelector("#closeViewer");
const prevPhoto = document.querySelector("#prevPhoto");
const nextPhoto = document.querySelector("#nextPhoto");
const backgroundMusic = document.querySelector("#backgroundMusic");
const musicToggle = document.querySelector("#musicToggle");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x030305, 8, 18);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0.2, 9.2);

const sphere = new THREE.Group();
scene.add(sphere);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const loader = new THREE.TextureLoader();
const cards = [];
const targetRotation = new THREE.Vector2(-0.12, 0.32);
const rotation = new THREE.Vector2(-0.12, 0.32);
const pointerState = {
  active: false,
  moved: false,
  x: 0,
  y: 0,
  lastInputAt: 0
};
const startTime = performance.now();
let resumeSpinTimer = 0;

let loadedCount = 0;
let selectedIndex = -1;
let autoSpin = true;
let musicEnabled = true;

initCards();
loadPhotosGradually();
bindEvents();
startMusic();
renderer.setAnimationLoop(render);

function initCards() {
  const geometry = new THREE.PlaneGeometry(1.08, 1.08);
  const placeholderMaterials = [
    new THREE.MeshBasicMaterial({ color: 0xf8f3ec, transparent: true, opacity: 0.96, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: 0xd9dce2, transparent: true, opacity: 0.76, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: 0xb9c3ca, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
  ];

  photos.forEach((photo, index) => {
    const mesh = new THREE.Mesh(geometry, placeholderMaterials[index % placeholderMaterials.length].clone());
    const position = fibonacciSphere(index, photos.length, 3.25);
    mesh.position.copy(position);
    mesh.lookAt(0, 0, 0);
    mesh.rotateY(Math.PI);
    mesh.scale.setScalar(0.001);
    mesh.userData = {
      index,
      photo,
      loaded: false,
      appear: 0,
      textureFade: 0,
      baseOpacity: mesh.material.opacity,
      delay: index * 34
    };
    sphere.add(mesh);
    cards.push(mesh);
  });
}

function fibonacciSphere(index, total, radius) {
  const offset = 2 / total;
  const increment = Math.PI * (3 - Math.sqrt(5));
  const y = index * offset - 1 + offset / 2;
  const r = Math.sqrt(1 - y * y);
  const phi = index * increment;
  return new THREE.Vector3(Math.cos(phi) * r * radius, y * radius, Math.sin(phi) * r * radius);
}

function loadPhotosGradually() {
  photos.forEach((photo, index) => {
    window.setTimeout(() => {
      loader.load(
        photo.url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;

          const card = cards[index];
          card.material.dispose();
          card.material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            toneMapped: false
          });
          card.userData.loaded = true;
          card.userData.textureFade = 0;
          loadedCount += 1;
          updateLoadState();
        },
        undefined,
        () => {
          const card = cards[index];
          card.material.color.set(0xe8dfd2);
          card.userData.failed = true;
          loadedCount += 1;
          updateLoadState();
        }
      );
    }, index * 70);
  });
}

function updateLoadState() {
  counter.textContent = `${loadedCount} / ${photos.length}`;
  loadBar.style.width = `${(loadedCount / photos.length) * 100}%`;
}

function bindEvents() {
  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("mouseup", resumeAutoSpin);
  window.addEventListener("touchend", resumeAutoSpin);
  window.addEventListener("blur", resumeAutoSpin);
  canvas.addEventListener("lostpointercapture", resumeAutoSpin);
  canvas.addEventListener("click", onCanvasClick);
  closeViewer.addEventListener("click", closePhoto);
  prevPhoto.addEventListener("click", () => showPhoto(selectedIndex - 1));
  nextPhoto.addEventListener("click", () => showPhoto(selectedIndex + 1));
  musicToggle.addEventListener("click", toggleMusic);
  window.addEventListener("pointerdown", unlockMusic, { once: true });
  window.addEventListener("keydown", unlockMusic, { once: true });
  window.addEventListener("keydown", onKeyDown);
}

function startMusic() {
  backgroundMusic.volume = 0.58;
  backgroundMusic.play().then(updateMusicState).catch(() => {
    musicToggle.classList.remove("is-playing");
  });
}

function unlockMusic() {
  if (musicEnabled && backgroundMusic.paused) startMusic();
}

function toggleMusic() {
  musicEnabled = !musicEnabled;
  if (musicEnabled) {
    startMusic();
  } else {
    backgroundMusic.pause();
    updateMusicState();
  }
}

function updateMusicState() {
  const isPlaying = musicEnabled && !backgroundMusic.paused;
  musicToggle.classList.toggle("is-playing", isPlaying);
  musicToggle.setAttribute("aria-pressed", String(isPlaying));
  musicToggle.setAttribute("aria-label", isPlaying ? "关闭背景音乐" : "打开背景音乐");
}

function onPointerDown(event) {
  window.clearTimeout(resumeSpinTimer);
  pointerState.active = true;
  pointerState.moved = false;
  pointerState.x = event.clientX;
  pointerState.y = event.clientY;
  pointerState.lastInputAt = performance.now();
  autoSpin = false;
  canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
  if (!pointerState.active) return;
  window.clearTimeout(resumeSpinTimer);
  pointerState.lastInputAt = performance.now();
  const dx = event.clientX - pointerState.x;
  const dy = event.clientY - pointerState.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) pointerState.moved = true;
  targetRotation.y += dx * 0.006;
  targetRotation.x += dy * 0.004;
  targetRotation.x = THREE.MathUtils.clamp(targetRotation.x, -1.1, 1.1);
  pointerState.x = event.clientX;
  pointerState.y = event.clientY;
}

function onPointerUp(event) {
  pointerState.active = false;
  resumeAutoSpin();
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
}

function resumeAutoSpin() {
  pointerState.active = false;
  window.clearTimeout(resumeSpinTimer);
  resumeSpinTimer = window.setTimeout(() => {
    if (!pointerState.active && selectedIndex < 0) autoSpin = true;
  }, 120);
}

function onCanvasClick(event) {
  if (pointerState.moved) return;
  const hit = pickCard(event.clientX, event.clientY);
  if (hit) showPhoto(hit.object.userData.index);
}

function pickCard(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(cards, false);
  return hits.find((hit) => hit.object.userData.loaded);
}

function showPhoto(index) {
  selectedIndex = (index + photos.length) % photos.length;
  const photo = photos[selectedIndex];
  viewerImage.src = photo.url;
  viewerCaption.textContent = `${selectedIndex + 1} / ${photos.length}`;
  viewer.setAttribute("aria-hidden", "false");
  document.body.classList.add("is-viewing");
  autoSpin = false;
  focusSelectedCard();
}

function closePhoto() {
  selectedIndex = -1;
  viewer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("is-viewing");
}

function focusSelectedCard() {
  const card = cards[selectedIndex];
  if (!card) return;
  const worldPosition = card.position.clone().normalize();
  targetRotation.y = Math.atan2(worldPosition.x, worldPosition.z);
  targetRotation.x = -Math.asin(worldPosition.y) * 0.72;
}

function onKeyDown(event) {
  if (event.key === "Escape") {
    closePhoto();
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    if (selectedIndex >= 0) showPhoto(selectedIndex - 1);
    else targetRotation.y -= 0.34;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    if (selectedIndex >= 0) showPhoto(selectedIndex + 1);
    else targetRotation.y += 0.34;
  }

  if (event.key === "ArrowUp" && selectedIndex < 0) {
    event.preventDefault();
    targetRotation.x -= 0.24;
  }

  if (event.key === "ArrowDown" && selectedIndex < 0) {
    event.preventDefault();
    targetRotation.x += 0.24;
  }
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function render() {
  if (pointerState.active && performance.now() - pointerState.lastInputAt > 360) {
    resumeAutoSpin();
  }

  if (autoSpin && !pointerState.active && selectedIndex < 0) targetRotation.y += 0.0022;

  rotation.x += (targetRotation.x - rotation.x) * 0.08;
  rotation.y += (targetRotation.y - rotation.y) * 0.08;
  sphere.rotation.set(rotation.x, rotation.y, 0);

  const elapsed = performance.now() - startTime;

  cards.forEach((card, index) => {
    if (elapsed > card.userData.delay) {
      card.userData.appear = Math.min(1, card.userData.appear + 0.055);
    }

    if (card.userData.loaded) {
      card.userData.textureFade = Math.min(1, card.userData.textureFade + 0.045);
      card.material.opacity = easeOutCubic(card.userData.textureFade);
    } else {
      card.material.opacity = card.userData.baseOpacity * easeOutCubic(card.userData.appear);
    }

    const baseScale = card.userData.loaded ? 1 : 0.9;
    const selectedBoost = index === selectedIndex ? 1.42 : 1;
    const appearScale = THREE.MathUtils.lerp(0.001, baseScale, easeOutBack(card.userData.appear));
    card.scale.setScalar(appearScale * selectedBoost);

    const worldPosition = new THREE.Vector3();
    card.getWorldPosition(worldPosition);
    const distanceFromCamera = worldPosition.distanceTo(camera.position);
    card.renderOrder = Math.round(1000 - distanceFromCamera * 10);
  });

  renderer.render(scene, camera);
}

function easeOutCubic(value) {
  return 1 - Math.pow(1 - value, 3);
}

function easeOutBack(value) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(value - 1, 3) + c1 * Math.pow(value - 1, 2);
}
