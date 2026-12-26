// Arvoyo ürün görüntüleyici: 3D Tasarımlar projesindeki modelleri (preview mesh) çizer.
// Sürükle = döndür, sayfayı kaydırınca ürün yavaşça döner.
import * as THREE from 'three';
import { RoomEnvironment } from './RoomEnvironment.js';
import { toCreasedNormals } from './BufferGeometryUtils.js';

const SCREEN = new Set([0x1c2b38, 0x1b2530]); // telefon ekranı parçasının rengi (T008, T009)
const BODY = 0x26282a; // gövde: siyah (Seyhun 2026-12-25)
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
    const isScreen = part.copies.some(c => SCREEN.has(c.color));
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
        : (c.color === BODY ? new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.32, metalness: 0.1 }) : new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.4, metalness: 0.05 }));
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.matrix.fromArray(c.matrix);
      group.add(m);
    }
  }
  return group;
}


function stage(canvas, dark) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = dark ? 1.5 : 1.0;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, dark ? 3 : 1.4);
  key.position.set(-1, -2, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, dark ? 2.2 : 0.6);
  rim.position.set(2, 3, 1.5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, dark ? 1.2 : 0.3);
  fill.position.set(0, -3, 1);
  scene.add(fill);
  return { renderer, scene };
}

function centered(model) {
  const box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  model.position.set(-c.x, -c.y, -c.z);
  const group = new THREE.Group();
  group.add(model);
  return { group, R: Math.max(s.x, s.y, s.z) };
}

// 3D incele: tam ekran, her yöne döndür (sürükle), yakınlaştır (iki parmak / tekerlek)
let insp = null;
export function inspect(file, opt = {}) {
  const dlg = document.getElementById('i3d'), canvas = dlg.querySelector('canvas');
  if (!insp) {
    const s = stage(canvas, true);
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 1e6);
    camera.up.set(0, 0, 1);
    insp = { ...s, camera, yaw: 0, pitch: 0.25, zoom: 1, R: 1, pivot: null, raf: 0, pts: new Map(), pinch: 0 };
    const draw = () => {
      insp.raf = 0;
      if (!insp.pivot) return;
      const r = canvas.getBoundingClientRect();
      insp.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      insp.renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / Math.max(r.height, 1);
      const d = insp.R * 2.6 * insp.zoom * Math.max(1, 0.8 / camera.aspect);
      camera.near = insp.R / 50; camera.far = insp.R * 50;
      camera.updateProjectionMatrix();
      camera.position.set(0, -d * Math.cos(insp.pitch), d * Math.sin(insp.pitch));
      camera.lookAt(0, 0, 0);
      insp.pivot.rotation.z = insp.yaw;
      insp.renderer.render(insp.scene, camera);
    };
    insp.kick = () => { if (!insp.raf) insp.raf = requestAnimationFrame(draw); };
    new ResizeObserver(() => insp.kick()).observe(canvas);
    addEventListener('arvoyo-tex', () => insp.kick());
    const dist = () => { const [a, b] = [...insp.pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      insp.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (insp.pts.size === 2) insp.pinch = dist();
    });
    canvas.addEventListener('pointermove', e => {
      const p = insp.pts.get(e.pointerId);
      if (!p) return;
      if (insp.pts.size === 1) {
        insp.yaw += (e.clientX - p.x) * 0.01;
        insp.pitch = Math.min(1.45, Math.max(-1.2, insp.pitch + (e.clientY - p.y) * 0.01));
      }
      p.x = e.clientX; p.y = e.clientY;
      if (insp.pts.size === 2) {
        const d = dist();
        insp.zoom = Math.min(2.2, Math.max(0.35, insp.zoom * insp.pinch / d));
        insp.pinch = d;
      }
      insp.kick();
    });
    const up = e => insp.pts.delete(e.pointerId);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      insp.zoom = Math.min(2.2, Math.max(0.35, insp.zoom * Math.exp(e.deltaY * 0.001)));
      insp.kick();
    }, { passive: false });
    dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  }
  dlg.querySelector('h3').textContent = opt.title || '';
  dlg.showModal();
  if (insp.pivot) { insp.scene.remove(insp.pivot); insp.pivot = null; }
  insp.yaw = opt.start ?? 0; insp.pitch = 0.25; insp.zoom = 1;
  insp.kick();
  load(file).then(data => {
    const { group, R } = centered(build(data));
    insp.pivot = group; insp.R = R;
    insp.scene.add(group);
    insp.kick();
  });
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function viewer(canvas, file, opt = {}) {
  const { dark = false, tilt = 0.32, spin = 0.9, start = -0.9, fit = 1.15, lift = 0, top = false, wide = 0.8 } = opt;
  let renderer, scene, camera, eye, pivot, raf = 0, visible = false, drag = 0, vel = 0, down = null, ready = false;

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(r.height, 1);
    camera.updateProjectionMatrix();
    camera.position.copy(eye).multiplyScalar(Math.max(1, wide / camera.aspect));
    frame();
  }

  function progress() {
    // top: sayfanın başında ön yüz bize bakar, aşağı indikçe döner
    if (top) return Math.min(Math.max(scrollY / innerHeight, 0), 1);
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
    ({ renderer, scene } = stage(canvas, dark));
    const { group, R } = centered(build(await load(file)));
    pivot = group;
    scene.add(pivot);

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
