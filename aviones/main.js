import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { STOPS, HOTSPOTS } from './data.js';

/* ============================================================
   Geometría base (metros). Nariz z=0, cola z=29, +x = estribor.
   Sección = elipse: radio horizontal A, semieje vertical A*B, centro a CY.
   ============================================================ */
const LEN = 29;
const A = 1.95, B = 0.75, CY = 0.85;
const NOSE_R = 1.55, NOSE_LEN = 3.2;
const ROW0 = 6.0, PITCH = 0.8, ROWS = 24;
const CLIP_Y = 1.62;

const ceilY = (x, r = A) => CY + B * Math.sqrt(Math.max(0, r * r - x * x));
const noseR = (z) => NOSE_R + (A - NOSE_R) * Math.min(1, z / NOSE_LEN);
const floorHalf = (z) => { const r = noseR(z); return Math.sqrt(r * r - (CY / B) ** 2); };

/* ---------- escena ---------- */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
RectAreaLightUniformsLib.init();
const scene = new THREE.Scene();
const hotScene = new THREE.Scene();
{
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
}
scene.background = new THREE.Color(0x0c1118);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 150);
camera.rotation.order = 'YXZ';

const root = new THREE.Group();
scene.add(root);
const exterior = new THREE.Group();
exterior.visible = false;
scene.add(exterior);

const colliders = [];            // [minx, maxx, minz, maxz]
const addCol = (x0, x1, z0, z1) => colliders.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]);

/* ---------- utilidades ---------- */
const matCache = new Map();
const lam = (color, extra = {}) => {
  const k = 'L' + color + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, envMapIntensity: 0.45, ...extra }));
  return matCache.get(k);
};
const bas = (color, extra = {}) => {
  const k = 'B' + color + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshBasicMaterial({ color, ...extra }));
  return matCache.get(k);
};
function box(w, h, d, mat, x, y, z, parent = root) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg = 20, parent = root) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function plane(w, h, mat, x, y, z, ry = 0, rx = 0, parent = root) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  parent.add(m);
  return m;
}
function label(text, w, h, bg, fg, fontPx = 64) {
  return canvasTex(256, Math.round(256 * h / w), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${fontPx}px system-ui, sans-serif`;
    const lines = text.split('\n');
    lines.forEach((l, i) => g.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * fontPx * 1.1));
  });
}
// Orientación para un panel pegado a la pared curva: z local = normal hacia dentro, y local = lo más vertical posible.
function wallQuat(nIn) {
  const n = nIn.clone().normalize();
  const y = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
  const x = y.clone().cross(n);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
}
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ============================================================
   Texturas
   ============================================================ */
const skyTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#4a8ad6'); gr.addColorStop(.45, '#cfe5f8'); gr.addColorStop(.52, '#aebfa6'); gr.addColorStop(1, '#6f8265');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const carpetTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#2b3a55'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#34476a';
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
    g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 16, y + 8); g.lineTo(x + 8, y + 16); g.lineTo(x, y + 8); g.fill();
  }
});
carpetTex.wrapS = carpetTex.wrapT = THREE.RepeatWrapping;
carpetTex.repeat.set(2, 2);

function noiseTex(size, repeat) {
  const t = canvasTex(size, size, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let i = 0; i < im.data.length; i += 4) { const v = 110 + rand() * 90; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  return t;
}
const fabricBump = noiseTex(128, 1);
const floorBump = noiseTex(128, 10);
const shellTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, 2);
});
shellTex.wrapS = shellTex.wrapT = THREE.RepeatWrapping;
const windshieldTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#23262c'; g.fillRect(0, 0, w, h);
  const x0 = 150, x1 = 874, y0 = 50, y1 = 345, hy = y0 + 0.52 * (y1 - y0);
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, '#4a8ad6'); gr.addColorStop(.5, '#cfe5f8'); gr.addColorStop(.53, '#aab9a2'); gr.addColorStop(1, '#6a7d62');
  g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.fillStyle = '#3a3d42';
  g.beginPath(); g.moveTo(512 - 7, hy); g.lineTo(512 + 7, hy); g.lineTo(512 + 150, y1); g.lineTo(512 - 150, y1); g.fill();
  g.fillStyle = '#f3f3f3';
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6 + 0.02, t1 = t0 + 0.07;
    const yy0 = hy + t0 * t0 * (y1 - hy), yy1 = hy + t1 * t1 * (y1 - hy);
    g.fillRect(512 - 1 - yy0 * 0 - (yy0 - hy) * 0.03, yy0, 2 + (yy0 - hy) * 0.06, Math.max(1, yy1 - yy0));
  }
  g.fillStyle = '#17191d';
  for (let i = 0; i <= 4; i++) g.fillRect(x0 + (x1 - x0) * i / 4 - 11, y0 - 6, 22, y1 - y0 + 12);
  g.fillRect(x0 - 10, y0 - 10, x1 - x0 + 20, 12);
  g.fillRect(x0 - 10, y1, x1 - x0 + 20, 16);
});

function drawPFD(g, w, h) {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.rect(40, 24, w - 80, h - 48); g.clip();
  g.translate(w / 2, h / 2); g.rotate(-0.07);
  g.fillStyle = '#2f78c8'; g.fillRect(-w, -h * 1.5, w * 2, h * 1.5 + 10);
  g.fillStyle = '#8a5a2b'; g.fillRect(-w, 10, w * 2, h * 1.5);
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-w, 10); g.lineTo(w, 10); g.stroke();
  g.lineWidth = 2; g.font = '12px monospace'; g.fillStyle = '#fff';
  for (const p of [-20, -10, 10, 20]) {
    const y = 10 - p * 3.4, l = Math.abs(p) === 10 ? 38 : 22;
    g.beginPath(); g.moveTo(-l, y); g.lineTo(l, y); g.stroke();
    g.fillText(String(Math.abs(p)), l + 6, y + 4);
  }
  g.restore();
  g.fillStyle = 'rgba(14,16,22,.92)'; g.fillRect(0, 24, 44, h - 48); g.fillRect(w - 50, 24, 50, h - 48);
  g.fillStyle = '#fff'; g.font = 'bold 13px monospace';
  for (let i = -3; i <= 3; i++) {
    g.fillText(String(250 + i * 10), 6, h / 2 + 4 - i * 26);
    g.fillText(String(35 + i * 2) + '00', w - 46, h / 2 + 4 - i * 26);
  }
  g.fillStyle = '#000'; g.fillRect(2, h / 2 - 11, 40, 22); g.fillRect(w - 52, h / 2 - 11, 50, 22);
  g.strokeStyle = '#ffd400'; g.strokeRect(2, h / 2 - 11, 40, 22); g.strokeRect(w - 52, h / 2 - 11, 50, 22);
  g.fillStyle = '#6cff6c'; g.fillText('250', 8, h / 2 + 5); g.fillText('3500', w - 48, h / 2 + 5);
  g.strokeStyle = '#ffd400'; g.lineWidth = 4; g.beginPath();
  g.moveTo(w / 2 - 54, h / 2); g.lineTo(w / 2 - 20, h / 2); g.lineTo(w / 2 - 20, h / 2 + 10);
  g.moveTo(w / 2 + 54, h / 2); g.lineTo(w / 2 + 20, h / 2); g.lineTo(w / 2 + 20, h / 2 + 10); g.stroke();
  g.fillStyle = '#ffd400'; g.fillRect(w / 2 - 3, h / 2 - 3, 6, 6);
  g.fillStyle = 'rgba(14,16,22,.92)'; g.fillRect(44, 0, w - 94, 24);
  g.fillStyle = '#fff'; g.font = 'bold 13px monospace'; g.fillText('330   340   350   360', 62, 17);
}
function drawND(g, w, h) {
  g.fillStyle = '#05080b'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.86;
  g.strokeStyle = '#8fb4c8'; g.lineWidth = 2;
  for (const r of [60, 110, 160]) { g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  g.beginPath();
  for (let a = 1.1; a <= 1.9; a += 0.1) { const c = Math.cos(Math.PI * a), s = Math.sin(Math.PI * a); g.moveTo(cx + c * 160, cy + s * 160); g.lineTo(cx + c * 172, cy + s * 172); }
  g.stroke();
  g.strokeStyle = '#ff4fd8'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - 8); g.lineTo(cx + 20, cy - 90); g.lineTo(cx + 80, cy - 150); g.stroke();
  g.fillStyle = '#36e0ff'; g.beginPath(); g.arc(cx + 20, cy - 90, 5, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 80, cy - 150, 5, 0, 7); g.fill();
  g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx - 10, cy + 4); g.lineTo(cx + 10, cy + 4); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 14px monospace'; g.fillText('HDG 090', 8, 18); g.fillStyle = '#36e0ff'; g.fillText('WPT01', cx + 28, cy - 92);
  g.fillStyle = '#6cff6c'; g.fillText('GS 450', 8, h - 8);
}
function drawECAM(g, w, h, variant) {
  g.fillStyle = '#04070a'; g.fillRect(0, 0, w, h);
  if (variant === 0) {
    for (let i = 0; i < 2; i++) {
      const cx = w * (0.28 + i * 0.44), cy = h * 0.4;
      g.strokeStyle = '#d8dde2'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 44, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = '#6cff6c'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(Math.PI * 1.7) * 44, cy + Math.sin(Math.PI * 1.7) * 44); g.stroke();
      g.fillStyle = '#6cff6c'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.fillText('84.0', cx, cy + 36);
      g.fillStyle = '#36e0ff'; g.font = '13px monospace'; g.fillText('N1 %', cx, cy - 56);
    }
    g.textAlign = 'left'; g.fillStyle = '#6cff6c'; g.font = '14px monospace';
    ['FOB 7420 KG', 'F.FLOW 2×1180', 'EGT 540°C'].forEach((t, i) => g.fillText(t, 14, h * 0.72 + i * 20));
  } else {
    g.fillStyle = '#6cff6c'; g.font = 'bold 15px monospace'; g.fillText('HYD', 14, 24);
    g.fillStyle = '#d8dde2'; g.font = '13px monospace';
    for (const [i, t] of ['GREEN   3000 PSI', 'BLUE    3000 PSI', 'YELLOW  3000 PSI'].entries()) g.fillText(t, 14, 54 + i * 30);
    g.fillStyle = '#6cff6c'; g.font = '13px monospace';
    g.fillText('ELEC  AC1 / AC2 OK', 14, 160); g.fillText('BAT 1 · 2   28 V', 14, 186);
    g.strokeStyle = '#6cff6c'; g.strokeRect(10, 140, w - 20, 60);
  }
}
const overheadTex = canvasTex(256, 270, (g, w, h) => {
  g.fillStyle = '#20252f'; g.fillRect(0, 0, w, h);
  const cols = ['#e9edf1', '#5fd067', '#ffb02e', '#4aa3ff', '#2e3541'];
  for (let y = 10; y < h - 10; y += 22) for (let x = 10; x < w - 10; x += 22) {
    const c = cols[Math.floor(rand() * cols.length)];
    g.fillStyle = '#12151b'; g.fillRect(x, y, 18, 16);
    g.fillStyle = c; g.fillRect(x + 2, y + 2, 14, 7);
  }
  g.strokeStyle = '#4a5363'; g.lineWidth = 2;
  for (const y of [h * 0.3, h * 0.62]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
});

/* ============================================================
   Carcasa
   ============================================================ */
const shellMat = lam(0xe9e5dc, { side: THREE.BackSide, map: shellTex, roughness: 0.85 });
function shellTube(rTop, rBot, len, zCenter) {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, 56, 1, true);
  g.rotateX(Math.PI / 2); g.scale(1, B, 1); g.translate(0, CY, zCenter);
  root.add(new THREE.Mesh(g, shellMat));
}
shellTex.repeat.set(1, 36);
shellTube(A, NOSE_R, NOSE_LEN, NOSE_LEN / 2);
shellTube(A, A, LEN - NOSE_LEN, NOSE_LEN + (LEN - NOSE_LEN) / 2);
{
  const rear = new THREE.CircleGeometry(A, 56);
  rear.rotateY(Math.PI); rear.scale(1, B, 1); rear.translate(0, CY, LEN);
  root.add(new THREE.Mesh(rear, lam(0xdcd8cf)));
  const nose = new THREE.CircleGeometry(NOSE_R, 56);
  nose.scale(1, B, 1); nose.translate(0, CY, 0.001);
  root.add(new THREE.Mesh(nose, bas(0xffffff, { map: windshieldTex })));
}
{
  const s = new THREE.Shape();
  const hw0 = floorHalf(0), hw1 = floorHalf(NOSE_LEN);
  s.moveTo(-hw0, 0); s.lineTo(-hw1, -NOSE_LEN); s.lineTo(-hw1, -LEN); s.lineTo(hw1, -LEN); s.lineTo(hw1, -NOSE_LEN); s.lineTo(hw0, 0);
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
  root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: carpetTex, bumpMap: floorBump, bumpScale: 1.2, roughness: 1, envMapIntensity: 0.1 })));
  box(0.55, 0.004, 19.6, lam(0x56688a), 0, 0.003, ROW0 + 9.2);
}

/* ---------- luces ---------- */
root.add(new THREE.HemisphereLight(0xffffff, 0x8a93a6, 0.55));
[[0, 1.9, 1.6, 0xe8f0ff, 3.2], [0, 2.0, 4.5, 0xfff4e6, 3.2], [0, 2.0, 26.4, 0xfff4e6, 3.2], [-0.9, 1.9, 28.2, 0xffffff, 0.8]].forEach(([x, y, z, c, i], k, arr) => {
  const l = new THREE.PointLight(c, i, k === arr.length - 1 ? 4 : 10, 1.4); l.position.set(x, y, z); root.add(l);
});
// tiras LED del techo de la cabina como luces de área
for (const z of [8.5, 12.5, 16.5, 20.5]) {
  const l = new THREE.RectAreaLight(0xfff2de, 7, 0.5, 3.6);
  l.position.set(0, 2.25, z); l.rotation.x = -Math.PI / 2; root.add(l);
}

/* ============================================================
   Cabina de mando
   ============================================================ */
{
  const dark = lam(0x2a2e36), mid = lam(0x454b57), leather = lam(0x3a3f4b), light = lam(0x6a7282);
  box(1.9, 0.66, 0.16, dark, 0, 0.82, 0.62);                    // panel principal
  box(1.9, 0.09, 0.4, lam(0x1c1f25), 0, 1.19, 0.47);            // visera
  const scr = (x, y, tex) => plane(0.31, 0.3, bas(0xffffff, { map: tex }), x, y, 0.705);
  const t = (fn, v) => canvasTex(256, 256, (g, w, h) => fn(g, w, h, v));
  scr(-0.78, 0.9, t(drawPFD)); scr(-0.42, 0.9, t(drawND));
  scr(-0.02, 1.0, t(drawECAM, 0)); scr(-0.02, 0.7, t(drawECAM, 1));
  scr(0.38, 0.9, t(drawND)); scr(0.74, 0.9, t(drawPFD));
  // pedestal
  box(0.36, 0.5, 1.0, mid, 0, 0.5, 1.35);
  box(0.34, 0.03, 0.5, lam(0x1c1f25), 0, 0.77, 1.5);
  [-0.06, 0.06].forEach((dx) => box(0.035, 0.12, 0.2, lam(0xc9ced6), dx, 0.84, 1.05));
  box(0.04, 0.1, 0.12, lam(0x1c1f25), 0.14, 0.82, 1.0);
  plane(0.3, 0.2, bas(0xffffff, { map: t(drawND) }), 0, 0.775, 1.72, 0, -Math.PI / 2);
  addCol(-0.28, 0.28, 0.85, 1.9);
  // asientos
  [-0.62, 0.62].forEach((sx) => {
    box(0.52, 0.12, 0.52, leather, sx, 0.5, 1.9);
    box(0.5, 0.78, 0.13, leather, sx, 0.9, 2.2);
    box(0.34, 0.2, 0.1, mid, sx, 1.38, 2.22);
    box(0.08, 0.5, 0.08, dark, sx, 0.25, 1.9);
    box(0.5, 0.05, 0.5, dark, sx, 0.03, 1.9);
    box(0.06, 0.05, 0.4, dark, sx + Math.sign(sx) * 0.3, 0.7, 1.85);
    addCol(sx - 0.28, sx + 0.28, 1.6, 2.34);
    // sidestick + consola lateral
    const ox = sx * 1.52;
    box(0.2, 0.06, 0.5, mid, ox, 0.68, 1.5);
    box(0.045, 0.2, 0.045, dark, ox, 0.8, 1.4);
    box(0.055, 0.09, 0.09, lam(0x14161a), ox, 0.93, 1.38);
    box(0.22, 0.62, 0.55, dark, ox, 0.31, 1.5);
    addCol(Math.abs(ox) - 0.12, Math.abs(ox) + 0.2, 1.2, 1.78);
  });
  addCol(-1.7, -0.95, 1.2, 1.78);
  // ventanas laterales
  [-1, 1].forEach((s) => {
    box(0.03, 0.4, 0.62, lam(0x17191d), s * 1.585, 1.5, 1.55);
    plane(0.5, 0.3, bas(0xffffff, { map: skyTex }), s * 1.565, 1.5, 1.55, -s * Math.PI / 2);
  });
  // panel superior
  box(0.9, 0.1, 0.95, lam(0x20252f), 0, 2.04, 1.3);
  plane(0.88, 0.93, bas(0xffffff, { map: overheadTex }), 0, 1.985, 1.3, 0, Math.PI / 2);
  // asiento de observador
  box(0.46, 0.1, 0.46, leather, 0.88, 0.5, 2.7);
  box(0.46, 0.65, 0.1, leather, 0.88, 0.85, 2.95);
  box(0.06, 0.5, 0.06, dark, 0.88, 0.25, 2.7);
  addCol(0.6, 1.2, 2.45, 3.1);
}

/* ---------- mamparo y puerta de cabina ---------- */
function partitionX(x0, x1, z, thick, mat) {
  const s = new THREE.Shape();
  s.moveTo(x0, 0); s.lineTo(x1, 0);
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x0 - x1) * (i / n);
    s.lineTo(x, ceilY(Math.abs(x)) - 0.03);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, z - thick / 2);
  const m = new THREE.Mesh(g, mat); root.add(m); return m;
}
function wallZ(xw, z0, z1, h, t, mat, notch) {
  const s = new THREE.Shape();
  s.moveTo(z0, 0);
  if (notch) { s.lineTo(notch[0], 0); s.lineTo(notch[0], notch[2]); s.lineTo(notch[1], notch[2]); s.lineTo(notch[1], 0); }
  s.lineTo(z1, 0); s.lineTo(z1, h); s.lineTo(z0, h);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(xw, 0, 0);
  const m = new THREE.Mesh(g, mat); root.add(m); return m;
}
const wallMat = lam(0xf0ece4);
{
  const cp = lam(0xe2ded5);
  partitionX(-1.7, -0.35, NOSE_LEN, 0.1, cp);
  partitionX(0.35, 1.7, NOSE_LEN, 0.1, cp);
  addCol(-1.7, -0.3, NOSE_LEN - 0.07, NOSE_LEN + 0.07);
  addCol(0.3, 1.7, NOSE_LEN - 0.07, NOSE_LEN + 0.07);
  box(0.04, 1.95, 0.75, lam(0xd2cdc3), 0.37, 0.98, NOSE_LEN - 0.4);  // hoja abierta
  box(0.05, 0.08, 0.12, lam(0x9aa0aa), 0.34, 1.0, NOSE_LEN - 0.65);
  // asiento plegable de tripulación
  box(0.46, 0.04, 0.3, lam(0x2f3441), -1.0, 0.55, NOSE_LEN + 0.2);
  box(0.46, 0.55, 0.05, lam(0x2f3441), -1.0, 0.95, NOSE_LEN + 0.07);
  box(0.46, 0.04, 0.02, lam(0x333a48), -1.0, 1.2, NOSE_LEN + 0.1);
  box(0.03, 0.55, 0.03, lam(0x888e99), -1.2, 0.3, NOSE_LEN + 0.33);
  box(0.03, 0.55, 0.03, lam(0x888e99), -0.8, 0.3, NOSE_LEN + 0.33);
  addCol(-1.25, -0.74, NOSE_LEN + 0.07, NOSE_LEN + 0.38);
}

/* ============================================================
   Cabina de pasajeros
   ============================================================ */
const seatXs = [0.52, 0.99, 1.46];
{
  const n = ROWS * 6;
  const fab = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, bumpMap: fabricBump, bumpScale: 1.5, envMapIntensity: 0.25 });
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
  const parts = [
    [rb(0.44, 0.1, 0.46, 0.04).rotateX(0.04).translate(0, 0.45, 0), fab(0x2b4a7a)],
    [rb(0.44, 0.62, 0.09, 0.04).rotateX(-0.12).translate(0, 0.8, 0.23), fab(0x2b4a7a)],
    [rb(0.3, 0.15, 0.09, 0.045).rotateX(-0.12).translate(0, 1.2, 0.25), fab(0x4d6a96)],
    [new THREE.BoxGeometry(0.38, 0.3, 0.4).translate(0, 0.2, 0), lam(0x2a2e36, { roughness: 0.5, metalness: 0.6 })],
    [new THREE.BoxGeometry(0.03, 0.05, 0.38).translate(-0.235, 0.6, 0), lam(0x2a2e36)],
  ];
  const dummy = new THREE.Object3D();
  for (const [geo, mat] of parts) {
    const im = new THREE.InstancedMesh(geo, mat, n);
    let k = 0;
    for (let r = 0; r < ROWS; r++) for (const side of [-1, 1]) for (const sx of seatXs) {
      dummy.position.set(side * sx, 0, ROW0 + r * PITCH);
      dummy.updateMatrix(); im.setMatrixAt(k++, dummy.matrix);
    }
    root.add(im);
  }
  const zA = ROW0 - 0.3, zB = ROW0 + (ROWS - 1) * PITCH + 0.3;
  addCol(0.29, 1.75, zA, zB); addCol(-1.75, -0.29, zA, zB);
}
// ventanillas
{
  const rows = ROWS + 1;
  const bez = new THREE.CircleGeometry(1, 28); bez.scale(0.17, 0.235, 1);
  const pane = new THREE.CircleGeometry(1, 28); pane.scale(0.135, 0.195, 1);
  const bi = new THREE.InstancedMesh(bez, bas(0xcfcac0), rows * 2);
  const pi = new THREE.InstancedMesh(pane, bas(0xffffff, { map: skyTex }), rows * 2);
  const y = 1.15;
  const wx = A * Math.sqrt(1 - ((y - CY) / (B * A)) ** 2);
  const nrm = new THREE.Vector3(0.502, -0.14, 0).normalize();
  const dummy = new THREE.Object3D();
  let k = 0;
  for (let r = 0; r < rows; r++) for (const s of [-1, 1]) {
    const nIn = new THREE.Vector3(-s * nrm.x, nrm.y, 0);
    const q = wallQuat(nIn);
    const z = ROW0 - 0.3 + r * PITCH;
    dummy.quaternion.copy(q);
    dummy.position.set(s * wx, y, z).addScaledVector(nIn, 0.004); dummy.updateMatrix(); bi.setMatrixAt(k, dummy.matrix);
    dummy.position.set(s * wx, y, z).addScaledVector(nIn, 0.01); dummy.updateMatrix(); pi.setMatrixAt(k, dummy.matrix);
    k++;
  }
  root.add(bi, pi);
}
// cofres y luces de techo
{
  const binMat = lam(0xf1eee6, { emissive: 0x77746c });
  const seam = lam(0x8d8a84);
  const D = 19.4, z0 = ROW0 - 0.55;
  for (const s of [-1, 1]) {
    const pts = [[0.72, 1.8], [1.5, 1.8], [1.26, 1.95], [0.94, 2.12], [0.72, 2.17]].map(([x, y]) => new THREE.Vector2(x * s, y));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: D, bevelEnabled: false });
    g.translate(0, 0, z0); root.add(new THREE.Mesh(g, binMat));
    for (let k = 0; k <= 12; k++) {
      const z = z0 + k * (D / 12);
      box(0.78, 0.006, 0.012, seam, s * 1.11, 1.799, z);
      box(0.007, 0.35, 0.012, seam, s * 0.72, 1.985, z);
    }
    box(0.04, 0.01, D, bas(0xfff1d8), s * 0.8, 1.795, z0 + D / 2);
  }
  box(0.35, 0.01, D, bas(0xfff8ee), 0, 2.298, z0 + D / 2);
}
// salidas de emergencia sobre el ala
{
  const zs = [ROW0 + 10 * PITCH, ROW0 + 11 * PITCH];
  const y = 1.15, wx = A * Math.sqrt(1 - ((y - CY) / (B * A)) ** 2);
  for (const s of [-1, 1]) {
    const nIn = new THREE.Vector3(-s * 0.502, -0.14, 0).normalize();
    const q = wallQuat(nIn);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(0.46 + (zs[1] - zs[0]), 0.7, 0.006), lam(0xd9a21b));
    fm.position.set(s * wx, y, (zs[0] + zs[1]) / 2).addScaledVector(nIn, 0.002);
    fm.quaternion.copy(q);
    root.add(fm);
    // letrero luminoso EXIT en la parte inferior del cofre
    plane(0.26, 0.09, bas(0xffffff, { map: label('EXIT', 256, 80, '#0a6a2b', '#ffffff', 56) }), s * 0.76, 1.72, (zs[0] + zs[1]) / 2, -s * Math.PI / 2);
  }
}

/* ============================================================
   Zonas delantera y trasera: paredes interiores, puertas, galleys
   ============================================================ */
const steel = lam(0xb4b8bd, { metalness: 0.85, roughness: 0.38, envMapIntensity: 1 }), steelDark = lam(0x7d838b, { metalness: 0.8, roughness: 0.45, envMapIntensity: 1 }), counterMat = lam(0x8b9199, { metalness: 0.5, roughness: 0.3, envMapIntensity: 0.9 });
function liner(s, z0, z1) {
  box(0.04, 1.78, z1 - z0, wallMat, s * 1.5, 0.89, (z0 + z1) / 2);
}
function door(s, z, name) {
  const x = s * 1.455;
  box(0.05, 1.72, 0.98, lam(0xd8d4cb), x, 0.86, z);
  box(0.02, 1.72, 0.04, lam(0x6e7480), s * 1.43, 0.86, z - 0.5);
  box(0.02, 1.72, 0.04, lam(0x6e7480), s * 1.43, 0.86, z + 0.5);
  const win = new THREE.CircleGeometry(1, 24); win.scale(0.11, 0.15, 1);
  const wm = new THREE.Mesh(win, bas(0xffffff, { map: skyTex }));
  wm.position.set(s * 1.427, 1.35, z); wm.rotation.y = -s * Math.PI / 2; root.add(wm);
  box(0.03, 0.05, 0.34, lam(0xc7332a), s * 1.43, 0.98, z);
  plane(0.28, 0.14, bas(0xffffff, { map: label(name + '\nSLIDE ARMED', 280, 140, '#c7332a', '#fff', 42) }), s * 1.428, 0.68, z, -s * Math.PI / 2);
}
function galley(s, z0, z1, withOven) {
  const mid = (z0 + z1) / 2, len = z1 - z0;
  box(0.78, 0.95, len, steel, s * 1.09, 0.475, mid);
  box(0.8, 0.04, len, counterMat, s * 1.09, 0.97, mid);
  const bays = Math.max(1, Math.round(len / 0.6)), bz = len / bays;
  for (let i = 0; i < bays; i++) {
    const z = z0 + bz * (i + 0.5);
    box(0.02, 0.8, bz - 0.06, steelDark, s * 0.69, 0.5, z);
    box(0.03, 0.04, bz * 0.5, lam(0x2a2e36), s * 0.675, 0.85, z);
  }
  box(0.4, 0.4, len, steel, s * 1.28, 1.55, mid);
  for (let i = 0; i < bays; i++) box(0.01, 0.34, 0.012, steelDark, s * 1.07, 1.55, z0 + bz * i);
  box(0.2, 0.3, 0.22, lam(0x23262c), s * 1.3, 1.14, z0 + len * 0.28);                 // cafetera
  box(0.02, 0.08, 0.1, bas(0x7dffa0), s * 1.19, 1.2, z0 + len * 0.28);
  if (withOven) {
    box(0.42, 0.34, 0.46, lam(0x8e949c), s * 1.2, 1.14, z0 + len * 0.7);            // horno
    box(0.01, 0.2, 0.3, bas(0xffa24a), s * 0.985, 1.14, z0 + len * 0.7);
  }
  addCol(s * 0.7, s * 1.6, z0, z1);
}
// zona delantera (3.2 – 5.8)
liner(-1, NOSE_LEN, 5.8); liner(1, NOSE_LEN, 5.8);
door(-1, 3.85, '1L'); door(1, 3.85, '1R');
galley(1, 4.45, 5.65, true);
{
  // armario
  box(0.78, 1.75, 0.9, lam(0xdcd7cd), -1.09, 0.875, 5.0);
  box(0.01, 1.7, 0.012, steelDark, -0.7, 0.875, 5.0);
  box(0.02, 0.2, 0.04, lam(0x2a2e36), -0.69, 0.95, 4.9);
  box(0.02, 0.2, 0.04, lam(0x2a2e36), -0.69, 0.95, 5.1);
  addCol(-1.6, -0.7, 4.5, 5.5);
  // pared divisoria con la cabina
}
// zona trasera (24.9 – 29)
const Z_AFT0 = 24.9;
liner(-1, Z_AFT0, LEN); liner(1, Z_AFT0, LEN);
door(-1, 25.55, '2L'); door(1, 25.55, '2R');
galley(-1, 26.1, 27.3, true); galley(1, 26.1, 27.3, false);

// baños
{
  const bz0 = 27.5, bz1 = LEN - 0.04;
  const lavWall = lam(0xd9e1ea);
  partitionX(-1.5, -0.49, bz0, 0.06, lavWall);
  partitionX(0.49, 1.5, bz0, 0.06, lavWall);
  wallZ(-0.47, bz0, bz1, 2.2, 0.04, lavWall, [27.72, 28.32, 1.98]);
  wallZ(0.51, bz0, bz1, 2.2, 0.04, lavWall);
  // colisiones: paredes + lavabo derecho cerrado
  addCol(-0.54, -0.44, bz0, 27.72);
  addCol(-0.54, -0.44, 28.32, LEN);
  addCol(0.44, 1.6, bz0, LEN);
  // puerta plegada (lav. izquierdo, abierto)
  box(0.015, 1.97, 0.16, lam(0xdad7d0), -0.52, 0.985, 27.8);
  box(0.015, 1.97, 0.16, lam(0xcfcbc2), -0.57, 0.985, 27.93);
  // puerta cerrada (lav. derecho)
  box(0.02, 1.95, 0.6, lam(0xdad7d0), 0.475, 0.975, 28.02);
  box(0.03, 0.05, 0.12, lam(0x9aa0aa), 0.47, 1.0, 27.8);
  plane(0.1, 0.06, bas(0xffffff, { map: label('OCUPADO', 256, 150, '#b02323', '#fff', 38) }), 0.458, 1.2, 28.02, -Math.PI / 2);
  // placas WC encima de las puertas
  [[-0.455, 1], [0.455, -1]].forEach(([x, f]) => {
    plane(0.2, 0.1, bas(0xffffff, { map: label('WC', 256, 128, '#1a2b45', '#fff', 72) }), x, 2.07, 28.02, f * Math.PI / 2);
  });
  // interior del lavabo izquierdo
  box(0.9, 0.003, 1.42, lam(0x8e98a8), -0.99, 0.005, 28.22);
  box(0.4, 0.3, 0.55, lam(0xf6f6f6), -1.25, 0.15, 28.65);            // base
  const bowl = cyl(0.2, 0.15, 0.2, lam(0xffffff), -1.22, 0.42, 28.58, 24);
  bowl.scale.set(1, 1, 1.25);
  box(0.4, 0.5, 0.14, lam(0xf6f6f6), -1.27, 0.62, 28.88);            // cisterna
  box(0.06, 0.06, 0.02, bas(0x59a6ff), -1.27, 0.95, 28.94);
  addCol(-1.55, -1.0, 28.25, LEN);
  // lavabo
  box(0.42, 0.9, 0.62, lam(0x7d8aa0), -1.28, 0.45, 27.9);
  box(0.46, 0.04, 0.66, lam(0xf6f6f6), -1.27, 0.92, 27.9);
  const basin = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), lam(0x8c939c)); basin.rotation.x = -Math.PI / 2; basin.position.set(-1.27, 0.943, 27.9); root.add(basin);
  cyl(0.012, 0.012, 0.14, lam(0xd4d8de), -1.4, 1.0, 27.9, 10);
  box(0.4, 0.014, 0.014, lam(0xd4d8de), -1.31, 1.07, 27.9);
  plane(0.46, 0.62, bas(0xffffff, { map: canvasTex(64, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dbe7f2'); gr.addColorStop(1, '#8aa3bd'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }), -1.478, 1.52, 27.9, Math.PI / 2);
  box(0.05, 0.16, 0.12, lam(0xe0ddd6), -1.45, 1.1, 27.64);          // dispensador
  addCol(-1.55, -1.02, 27.55, 28.25);
  // detector de humo
  cyl(0.05, 0.05, 0.025, lam(0xf2f2f2), -0.95, 2.1, 28.1, 18);
  cyl(0.012, 0.012, 0.03, bas(0xff3b30), -0.95, 2.085, 28.1, 8);
}

/* ============================================================
   Marcadores de información
   ============================================================ */
const hotspots = HOTSPOTS.map((h, i) => {
  const tex = canvasTex(128, 128, (g) => {
    g.fillStyle = 'rgba(255,176,46,.28)'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(64, 64, 42, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#1b1300'; g.font = '700 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), 64, 68);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  sp.position.set(...h.pos);
  sp.renderOrder = 10;
  sp.userData = { index: i, base: 0.26 };
  hotScene.add(sp);
  return sp;
});

/* ============================================================
   Exterior (solo en vista en corte)
   ============================================================ */
{
  const wingMat = lam(0xcdd3da);
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(0.7, -11.2); sh.lineTo(0.7, -16.6); sh.lineTo(15.6, -19.4); sh.lineTo(15.8, -18.1);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, -0.6, 0);
    if (s < 0) g.scale(-1, 1, 1);
    exterior.add(new THREE.Mesh(g, wingMat));
    const eng = new THREE.CylinderGeometry(0.55, 0.5, 2.8, 24); eng.rotateX(Math.PI / 2);
    const em = new THREE.Mesh(eng, wingMat); em.position.set(s * 5.4, -1.15, 13.2); exterior.add(em);
    const ring = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), lam(0x2a2e36)); ring.position.set(s * 5.4, -1.15, 11.79); ring.rotation.y = Math.PI; exterior.add(ring);
    // estabilizador horizontal
    const tp = new THREE.Shape();
    tp.moveTo(1.8, -27.0); tp.lineTo(1.8, -28.6); tp.lineTo(5.6, -29.4); tp.lineTo(5.7, -28.6);
    const tg = new THREE.ExtrudeGeometry(tp, { depth: 0.08, bevelEnabled: false });
    tg.rotateX(-Math.PI / 2); tg.translate(0, 0.35, 0); if (s < 0) tg.scale(-1, 1, 1);
    exterior.add(new THREE.Mesh(tg, wingMat));
  }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), lam(0x6f7d78));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -2.3, 14); exterior.add(ground);
}

/* ============================================================
   Estado, movimiento y colisiones
   ============================================================ */
const st = { mode: 'walk', x: STOPS[0].x, z: STOPS[0].z, yaw: STOPS[0].yaw, pitch: STOPS[0].pitch || 0, eye: STOPS[0].eye, stop: 0 };
const keys = new Set();
const joy = { x: 0, y: 0 };
const R = 0.15;

function walkLimits(z, x) {
  const hw = (z < NOSE_LEN ? floorHalf(z) : 1.5) - 0.12;
  return Math.max(-hw, Math.min(hw, x));
}
function collide() {
  st.z = Math.max(0.9, Math.min(LEN - 0.35, st.z));
  st.x = walkLimits(st.z, st.x);
  for (let it = 0; it < 3; it++) {
    for (const [x0, x1, z0, z1] of colliders) {
      const cx = Math.max(x0, Math.min(st.x, x1)), cz = Math.max(z0, Math.min(st.z, z1));
      let dx = st.x - cx, dz = st.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < R * R) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2); st.x = cx + (dx / d) * R; st.z = cz + (dz / d) * R; }
        else { // centro dentro de la caja: salir por el borde más cercano
          const opts = [[st.x - x0, -1, 0], [x1 - st.x, 1, 0], [st.z - z0, 0, -1], [z1 - st.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
          st.x += opts[1] * (opts[0] + R); st.z += opts[2] * (opts[0] + R);
        }
      }
    }
    st.x = walkLimits(st.z, st.x);
  }
}

let tween = null;
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function flyWalk(to, dur = 1.5) {
  tween = { kind: 'walk', t: 0, dur, from: { x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch, eye: st.eye }, to: { pitch: 0, ...to } };
}
function lookAtPoint(p) {
  const cam = new THREE.Vector3(st.x, st.eye, st.z);
  const d = new THREE.Vector3(...p).sub(cam);
  const yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  tween = { kind: 'look', t: 0, dur: 0.7, from: { yaw: st.yaw, pitch: st.pitch }, to: { yaw: st.yaw + angDiff(st.yaw, yaw), pitch: Math.max(-1.2, Math.min(1.2, pitch)) } };
}

/* ---------- OrbitControls (vista en corte) ---------- */
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.dampingFactor = 0.08;
orbit.maxPolarAngle = Math.PI / 2 - 0.05; orbit.minDistance = 2.5; orbit.maxDistance = 55;
orbit.enabled = false;
let camTween = null;

/* ---------- modos ---------- */
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), CLIP_Y);
function applyClip(on) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o.parent; p; p = p.parent) if (p === exterior) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => { m.clippingPlanes = on ? [clipPlane] : null; m.needsUpdate = true; });
  });
}
const body = document.body;
const btnWalk = document.getElementById('modeWalk'), btnCut = document.getElementById('modeCut');
function setMode(mode) {
  if (mode === st.mode) return;
  st.mode = mode;
  btnWalk.setAttribute('aria-pressed', String(mode === 'walk'));
  btnCut.setAttribute('aria-pressed', String(mode === 'cut'));
  body.classList.toggle('cut', mode === 'cut');
  tween = null; camTween = null;
  if (mode === 'cut') {
    applyClip(true); exterior.visible = true;
    scene.background = new THREE.Color(0xdbe5ee);
    orbit.enabled = true;
    const target = new THREE.Vector3(0, 0.5, 12.5);
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(13, 9.5, 27);
    camTween = { t: 0, dur: 1.4, fromPos: startPos, toPos: endPos, fromT: new THREE.Vector3(st.x, 1, st.z), toT: target };
    document.getElementById('hint').textContent = 'Arrastra para girar · rueda o pellizco para zoom · clic en los números';
  } else {
    applyClip(false); exterior.visible = false;
    scene.background = new THREE.Color(0x0c1118);
    orbit.enabled = false;
    document.getElementById('hint').textContent = 'Arrastra para mirar · W A S D para caminar · ← → para girar · clic en los números';
    placeCamera();
  }
}
btnWalk.onclick = () => setMode('walk');
btnCut.onclick = () => { stopTour(); setMode('cut'); };

function placeCamera() {
  camera.position.set(st.x, st.eye, st.z);
  camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
}

/* ---------- paradas ---------- */
const stopList = document.getElementById('stopList');
STOPS.forEach((s, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<button class="stop" type="button"><span class="n">${i + 1}</span><span><span class="t">${s.name}</span><span class="d">${s.text}</span></span></button>`;
  li.firstChild.onclick = () => { stopTour(); goStop(i); };
  stopList.appendChild(li);
});
function markStop(i) {
  st.stop = i;
  [...stopList.children].forEach((li, k) => { if (k === i) { li.firstChild.setAttribute('aria-current', 'true'); li.scrollIntoView({ block: 'nearest', inline: 'center' }); } else li.firstChild.removeAttribute('aria-current'); });
}
function goStop(i) {
  i = (i + STOPS.length) % STOPS.length;
  const s = STOPS[i];
  markStop(i);
  hideInfo();
  if (st.mode === 'walk') {
    flyWalk({ x: s.x, z: s.z, yaw: s.yaw, eye: s.eye, pitch: s.pitch || 0 });
  } else {
    st.x = s.x; st.z = s.z; st.yaw = s.yaw; st.eye = s.eye;
    const off = camera.position.clone().sub(orbit.target).setLength(11);
    const toT = new THREE.Vector3(s.x, 1, s.z);
    camTween = { t: 0, dur: 1.2, fromPos: camera.position.clone(), toPos: toT.clone().add(off), fromT: orbit.target.clone(), toT };
  }
  const sp = document.activeElement; if (sp && sp.blur && st.mode === 'walk') sp.blur();
}
document.getElementById('next').onclick = () => { stopTour(); goStop(st.stop + 1); };
document.getElementById('prev').onclick = () => { stopTour(); goStop(st.stop - 1); };
markStop(0);

/* ---------- tour guiado ---------- */
const tourBtn = document.getElementById('tourBtn');
let tourRun = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function settle(run) { while (tourRun === run && tween) await sleep(80); }
function stopTour() {
  if (!tourRun) return;
  tourRun = null; tourBtn.textContent = '▶ Tour'; tourBtn.classList.remove('on');
}
async function startTour() {
  if (tourRun) { stopTour(); return; }
  setMode('walk');
  const run = tourRun = {};
  tourBtn.textContent = '■ Detener'; tourBtn.classList.add('on');
  dismissHint();
  for (let i = 0; i < STOPS.length && tourRun === run; i++) {
    goStop(i); await settle(run);
    for (const id of STOPS[i].tour || []) {
      if (tourRun !== run) return;
      const k = HOTSPOTS.findIndex((h) => h.id === id);
      showInfo(k); lookAtPoint(HOTSPOTS[k].pos); await settle(run);
      await sleep(Math.max(4200, HOTSPOTS[k].text.length * 55));
    }
    if (tourRun === run) { hideInfo(); await sleep(300); }
  }
  if (tourRun === run) { stopTour(); goStop(0); }
}
tourBtn.onclick = startTour;

/* ---------- info ---------- */
const info = document.getElementById('info');
function showInfo(i) {
  const h = HOTSPOTS[i];
  document.getElementById('infoTag').textContent = `${i + 1} · ${h.zone}`;
  document.getElementById('infoTitle').textContent = h.title;
  document.getElementById('infoText').textContent = h.text;
  info.hidden = false;
}
function hideInfo() { info.hidden = true; }
document.getElementById('infoClose').onclick = hideInfo;

/* ---------- entrada ---------- */
const hint = document.getElementById('hint');
let hintTimer = setTimeout(() => hint.classList.add('hide'), 9000);
const dismissHint = () => { clearTimeout(hintTimer); hint.classList.add('hide'); };
let isTouch = window.matchMedia('(pointer: coarse)').matches;
if (isTouch) body.classList.add('touch');

let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') { isTouch = true; body.classList.add('touch'); }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (tourRun && drag.moved > 12) stopTour();
  if (st.mode === 'walk' && !tween) {
    st.yaw += dx * 0.0042; st.pitch = Math.max(-1.25, Math.min(1.25, st.pitch + dy * 0.0042));
    dismissHint();
  }
});
const ray = new THREE.Raycaster();
canvas.addEventListener('pointerup', (e) => {
  canvas.classList.remove('dragging');
  if (!drag || e.pointerId !== drag.id) return;
  const wasClick = drag.moved < 6; drag = null;
  if (!wasClick) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const visible = hotspots.filter((h) => h.visible);
  const hit = ray.intersectObjects(visible, false)[0];
  if (hit) {
    const i = hit.object.userData.index;
    showInfo(i);
    if (st.mode === 'walk') lookAtPoint(HOTSPOTS[i].pos);
    dismissHint();
  }
});
canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('dragging'); });
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') hideInfo();
  if (tourRun && ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) stopTour();
  keys.add(e.code); dismissHint();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// joystick táctil
{
  const el = document.getElementById('joy'), knob = el.firstElementChild;
  let pid = null;
  const set = (e) => {
    const r = el.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    joy.x = dx; joy.y = -dy;
    knob.style.transform = `translate(${dx * 32}px, ${dy * 32}px)`;
  };
  el.addEventListener('pointerdown', (e) => { pid = e.pointerId; el.setPointerCapture(pid); set(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pid) set(e); });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

/* ---------- plano ---------- */
const map = document.getElementById('map'), mg = map.getContext('2d');
const MX0 = 14, MX1 = 706, MCY = 100, MK = (MX1 - MX0) / LEN, MKY = 40;   // px por metro (x), aprox
const mpx = (z) => MX0 + z * MK, mpy = (x) => MCY - x * 40;
const ZONES = [
  [0, NOSE_LEN, 'rgba(120,160,255,.22)', 'Cabina'], [NOSE_LEN, 5.8, 'rgba(255,176,46,.2)', 'Entrada'],
  [5.8, Z_AFT0, 'rgba(255,255,255,.07)', 'Pasajeros'], [Z_AFT0, 27.45, 'rgba(255,176,46,.2)', 'Galley'], [27.45, LEN, 'rgba(120,200,255,.25)', 'WC'],
];
function drawMap() {
  mg.clearRect(0, 0, map.width, map.height);
  const hw = (z) => (z < NOSE_LEN ? floorHalf(z) + (noseR(z) - floorHalf(z)) * 0.3 : 1.78) * 40;
  mg.save();
  mg.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) { const z = (i / steps) * LEN; mg[i ? 'lineTo' : 'moveTo'](mpx(z), MCY - hw(z)); }
  for (let i = steps; i >= 0; i--) { const z = (i / steps) * LEN; mg.lineTo(mpx(z), MCY + hw(z)); }
  mg.closePath();
  mg.fillStyle = 'rgba(255,255,255,.05)'; mg.fill(); mg.strokeStyle = 'rgba(255,255,255,.35)'; mg.lineWidth = 2; mg.stroke();
  mg.clip();
  mg.font = '600 15px system-ui, sans-serif'; mg.textAlign = 'center';
  for (const [a, b, c, n] of ZONES) {
    mg.fillStyle = c; mg.fillRect(mpx(a), 0, mpx(b) - mpx(a), map.height);
    mg.fillStyle = 'rgba(255,255,255,.55)'; mg.fillText(n, (mpx(a) + mpx(b)) / 2, 22);
  }
  mg.fillStyle = 'rgba(255,255,255,.18)';
  for (let r = 0; r < ROWS; r++) { const z = ROW0 + r * PITCH; for (const s of [-1, 1]) for (const sx of seatXs) mg.fillRect(mpx(z) - 3, mpy(s * sx) - 5, 6, 10); }
  mg.restore();
  mg.fillStyle = '#ffb02e';
  hotspots.forEach((h) => { mg.beginPath(); mg.arc(mpx(h.position.z), mpy(h.position.x), 4, 0, 7); mg.fill(); });
  const px = st.mode === 'walk' ? st.x : st.x, pz = st.z;
  const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
  const sx = mpx(pz), sy = mpy(px);
  mg.fillStyle = 'rgba(255,255,255,.28)';
  mg.beginPath(); mg.moveTo(sx, sy);
  const spread = 0.62;
  const ang = Math.atan2(-fx, fz);
  mg.arc(sx, sy, 56, ang - spread, ang + spread); mg.closePath(); mg.fill();
  mg.fillStyle = '#fff'; mg.beginPath(); mg.arc(sx, sy, 7, 0, 7); mg.fill();
  mg.fillStyle = '#ffb02e'; mg.beginPath(); mg.arc(sx, sy, 4, 0, 7); mg.fill();
}
map.addEventListener('click', (e) => {
  if (st.mode !== 'walk') return;
  const r = map.getBoundingClientRect();
  const px = ((e.clientX - r.left) / r.width) * map.width, py = ((e.clientY - r.top) / r.height) * map.height;
  const z = (px - MX0) / MK, x = (MCY - py) / 40;
  const eye = z < NOSE_LEN ? 1.5 : 1.65;
  const keep = { x: st.x, z: st.z };
  st.x = x; st.z = z; collide();
  const tx = st.x, tz = st.z; st.x = keep.x; st.z = keep.z;
  flyWalk({ x: tx, z: tz, yaw: st.yaw, eye }, 1.0);
  hideInfo();
});

/* ---------- bucle ---------- */
/* ---------- calidad / postproceso ---------- */
let quality = window.matchMedia('(pointer: coarse)').matches ? 'media' : 'alta';
let composer = null, gtao = null;
function buildComposer() {
  const w = window.innerWidth, h = window.innerHeight;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, w, h);
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 12 });
  composer.addPass(gtao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.6, 0.93));
  composer.addPass(new OutputPass());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
}
const qBtn = document.getElementById('qualityBtn');
function setQuality(q) {
  quality = q;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'alta' ? 2 : 1.5));
  if (q === 'alta' && !composer) buildComposer();
  qBtn.textContent = 'Calidad: ' + (q === 'alta' ? 'alta' : 'media');
  resize();
}
qBtn.onclick = () => setQuality(quality === 'alta' ? 'media' : 'alta');
function renderFrame() {
  const usePost = quality === 'alta' && composer;
  if (usePost) { gtao.enabled = st.mode === 'walk'; composer.render(); } else renderer.render(scene, camera);
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(hotScene, camera); renderer.autoClear = true;
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h; camera.fov = w / h < 0.8 ? 80 : 70; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); setQuality(quality);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;

  if (st.mode === 'walk') {
    if (tween) {
      tween.t += dt / tween.dur;
      const k = ease(Math.min(1, tween.t)), f = tween.from, to = tween.to;
      if (tween.kind === 'walk') {
        st.x = f.x + (to.x - f.x) * k; st.z = f.z + (to.z - f.z) * k;
        st.yaw = f.yaw + angDiff(f.yaw, to.yaw) * k; st.pitch = f.pitch + (to.pitch - f.pitch) * k;
        st.eye = f.eye + (to.eye - f.eye) * k;
      } else { st.yaw = f.yaw + (to.yaw - f.yaw) * k; st.pitch = f.pitch + (to.pitch - f.pitch) * k; }
      if (tween.t >= 1) tween = null;
    } else {
      const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + joy.y;
      const str = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + joy.x;
      const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      st.yaw += turn * 1.8 * dt;
      const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.2 : 1.7) * dt;
      if (fwd || str) {
        st.x += (-Math.sin(st.yaw) * fwd + Math.cos(st.yaw) * str) * sp;
        st.z += (-Math.cos(st.yaw) * fwd - Math.sin(st.yaw) * str) * sp;
        collide();
        if (st.z < NOSE_LEN) st.eye += (1.5 - st.eye) * Math.min(1, dt * 4); else st.eye += (1.65 - st.eye) * Math.min(1, dt * 4);
      }
    }
    placeCamera();
  } else {
    if (camTween) {
      camTween.t += dt / camTween.dur;
      const k = ease(Math.min(1, camTween.t));
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, k);
      orbit.target.lerpVectors(camTween.fromT, camTween.toT, k);
      if (camTween.t >= 1) camTween = null;
    }
    orbit.update();
  }

  // marcadores: en recorrido solo los cercanos; en corte, todos
  const cp = camera.position;
  for (const h of hotspots) {
    const d = h.position.distanceTo(cp);
    if (st.mode === 'walk') {
      h.visible = d < 8;
      const toH = h.position.clone().sub(cp).normalize();
      h.material.opacity = Math.min(1, (8 - d) / 3);
      if (toH.dot(camera.getWorldDirection(new THREE.Vector3())) < -0.2) h.visible = false;
    } else { h.visible = true; h.material.opacity = 1; }
    const k = Math.max(0.5, Math.min(st.mode === 'cut' ? 4 : 2.2, d / 5)) * h.userData.base * (1 + 0.08 * Math.sin(time * 3 + h.userData.index));
    h.scale.set(k, k, 1);
  }
  drawMap();
  renderFrame();
});

placeCamera();
window.__tour = startTour; window.__cam = camera; window.__hot = hotspots; window.__st = st; window.__goStop = goStop; window.__setMode = setMode;
