// Arvoyo ürün görüntüleyici: 3D Tasarımlar projesindeki modelleri (preview mesh) çizer.
// Sürükle = döndür, sayfayı kaydırınca ürün yavaşça döner.
import * as THREE from 'three';
import { RoomEnvironment } from './RoomEnvironment.js';
import { toCreasedNormals } from './BufferGeometryUtils.js';

const SCREEN = 0x1c2b38; // telefon ekranı parçasının rengi
const cache = {};

function load(file) {
  return cache[file] ??= fetch(new URL(file, import.meta.url)).then(r => r.json());
}

function decode(part) {
  const P = part.points, n = P.length / 3, pos = new Float32Array(P.length), a = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { a[k] += P[3 * i + k]; pos[3 * i + k] = a[k]; }
  const C = part.corners, idx = new Uint32Array(C.length);
  let c = 0;
  for (let i = 0; i < C.length; i++) { c += C[i]; idx[i] = c; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// Telefon ekranında uygulamanın gerçek ekran görüntüsü (Hava)
let screenTex = null;
function screenTexture() {
  if (screenTex) return screenTex;
  screenTex = new THREE.TextureLoader().load(new URL('ekran-hava.png', import.meta.url).href, () => dispatchEvent(new Event('arvoyo-tex')));
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;
  return screenTex;
}

function build(data) {
  const group = new THREE.Group();
  for (const part of data) {
    let g = decode(part);
    const isScreen = part.copies.some(c => c.color === SCREEN);
    if (isScreen) {
      g.computeBoundingBox();
      const b = g.boundingBox, p = g.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        uv[2 * i] = (p.getX(i) - b.min.x) / (b.max.x - b.min.x || 1);
        uv[2 * i + 1] = (p.getZ(i) - b.min.z) / (b.max.z - b.min.z || 1);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.computeVertexNormals();
    } else {
      g = toCreasedNormals(g, Math.PI / 5);
    }
    for (const c of part.copies) {
      const mat = isScreen
        ? new THREE.MeshBasicMaterial({ map: screenTexture(), side: THREE.DoubleSide })
        : new THREE.MeshPhysicalMaterial({ color: c.color, roughness: 0.42, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.4 });
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.matrix.fromArray(c.matrix);
      group.add(m);
    }
  }
  return group;
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function viewer(canvas, file, opt = {}) {
  const { dark = false, tilt = 0.32, spin = 0.9, start = -0.9, fit = 1.15, lift = 0 } = opt;
  let renderer, scene, camera, eye, pivot, raf = 0, visible = false, drag = 0, vel = 0, down = null, ready = false;

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(r.height, 1);
    camera.updateProjectionMatrix();
    camera.position.copy(eye).multiplyScalar(Math.max(1, 0.8 / camera.aspect));
    frame();
  }

  function progress() {
    const r = canvas.getBoundingClientRect();
    return Math.min(Math.max(1 - (r.top + r.height) / (innerHeight + r.height), 0), 1);
  }

  function frame() {
    if (!ready) return;
    const scroll = reduce ? 0 : progress() * spin * Math.PI;
    pivot.rotation.z = start + scroll + drag;
    renderer.render(scene, camera);
  }

  function loop() {
    raf = 0;
    if (!down && Math.abs(vel) > 0.0005) { drag += vel; vel *= 0.93; }
    frame();
    if (visible && (down || Math.abs(vel) > 0.0005)) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

  async function init() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = dark ? 1.5 : 1.0;
    scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const key = new THREE.DirectionalLight(0xffffff, dark ? 3 : 1.4);
    key.position.set(-1, -2, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(dark ? 0xe9ffb0 : 0xffffff, dark ? 1.6 : 0.6);
    rim.position.set(2, 3, 1.5);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, dark ? 1.2 : 0.3);
    fill.position.set(0, -3, 1);
    scene.add(fill);

    const model = build(await load(file));
    const box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    model.position.set(-c.x, -c.y, -c.z);
    pivot = new THREE.Group();
    pivot.add(model);
    scene.add(pivot);

    const R = Math.max(s.x, s.y, s.z);
    camera = new THREE.PerspectiveCamera(28, 1, R / 50, R * 20);
    camera.up.set(0, 0, 1);
    const d = R * 2.6 * fit;
    camera.position.set(0, -d * Math.cos(tilt), d * Math.sin(tilt) + lift * R);
    camera.lookAt(0, 0, lift * R * 0.4);
    eye = camera.position.clone();
    ready = true;
    new ResizeObserver(size).observe(canvas);
    size();
    canvas.closest('figure')?.classList.add('on');
  }

  const io = new IntersectionObserver(es => {
    for (const e of es) {
      visible = e.isIntersecting;
      if (visible && !renderer) init();
      if (visible) kick();
    }
  }, { rootMargin: '300px' });
  io.observe(canvas);

  addEventListener('scroll', () => { if (visible) kick(); }, { passive: true });
  addEventListener('arvoyo-tex', () => frame());

  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, last: e.clientX, h: null };
    canvas.setPointerCapture(e.pointerId);
    vel = 0; kick();
  });
  canvas.addEventListener('pointermove', e => {
    if (!down) return;
    if (down.h === null && (Math.abs(e.clientX - down.x) > 6 || Math.abs(e.clientY - down.y) > 6)) down.h = Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y);
    if (!down.h) return;
    const dx = (e.clientX - down.last) * 0.01;
    drag += dx; vel = dx; down.last = e.clientX; kick();
  });
  const up = () => { down = null; kick(); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}
export { build, load };
