// Shared parts of the README scenes. Every scene is a pure function of u, the position in the loop (0 to 1),
// so frames can be rendered one by one and the last frame meets the first.
import * as THREE from "three";
export { THREE };
export const G = 0x39ff14, DG = 0x1fa80a, W = 0xffffff, WARN = 0xd9a441, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (u, a, b) => clamp((u - a) / (b - a));
export const ease = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
export const out = x => 1 - (1 - x) ** 3;
export const back = x => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
export const rng = (s = 7) => () => (s = s * 16807 % 2147483647) / 2147483647;

export function stage({ w = 1200, h = 560, fov = 30, pos = [0, 9, 40], look = [0, 0, 0] } = {}) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(w, h); r.setPixelRatio(1); r.setClearColor(0x000000); document.body.append(r.domElement);
  Object.assign(document.body.style, { width: w + "px", height: h + "px" });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov, w / h, .1, 400);
  cam.position.set(...pos); cam.lookAt(...look);
  scene.add(new THREE.AmbientLight(W, .5));
  const key = new THREE.DirectionalLight(W, 1.9); key.position.set(-5, 16, 9); scene.add(key);
  const side = new THREE.DirectionalLight(W, .9); side.position.set(14, 4, 4); scene.add(side);
  const labels = [], v = new THREE.Vector3();
  // Text pinned to a point in the scene.
  const label = (html, p, cls = "") => {
    const e = document.createElement("div"); e.className = "l " + cls; e.innerHTML = html; document.body.append(e);
    const o = { e, p: new THREE.Vector3(...p), a: 1, set(html) { if (e.innerHTML !== html) e.innerHTML = html; } }; labels.push(o); return o;
  };
  const text = (html, css, cls = "") => { const e = document.createElement("div"); e.className = "t " + cls; e.innerHTML = html; Object.assign(e.style, css); document.body.append(e); return e; };
  const render = () => {
    cam.updateMatrixWorld(); r.render(scene, cam);
    for (const l of labels) { v.copy(l.p).project(cam); l.e.style.left = (v.x + 1) / 2 * w + "px"; l.e.style.top = (1 - v.y) / 2 * h + "px"; l.e.style.opacity = l.a; }
  };
  return { scene, cam, label, text, render, w, h };
}

export const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
export const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.isMaterial ? m : mat(m));
export const wire = (w, h, d, c = G, a = 1) => new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: a }));
export function floor(size, step, y, c = 0x0f3d08) {
  const g = new THREE.GridHelper(size, Math.round(size / step), c, c); g.position.y = y; return g;
}
export const line = (pts, c = DG, a = 1) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: a }));

// Many boxes in one draw call. put(i, x, y, z, sx, sy, sz, colour)
export function boxes(n, bevel = .92) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(bevel, bevel, bevel), mat(W), n), o = new THREE.Object3D(), c = new THREE.Color();
  m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, c.set(W));
  m.put = (i, x, y, z, sx, sy, sz, col, ry = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(col)); };
  m.flush = () => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };
  return m;
}
export const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t));

// The logo as a body of cubes, taken from the same 15 x 13 pixel grid as the site.
const ROWS = ["....1.....1....", ".....1...1.....", "1....11111....1", "1...1111111...1", ".1.11..1..11.1.", "..111..1..111..", "...111111111...", "111.........111", "...111111111...", "..11111111111..", ".1.111111111.1.", "1...1111111...1", "1....11111....1"];
export function beetle() {
  const px = (x, y) => ROWS[y]?.[x] === "1", V = [];
  const body = (x, y) => y > 1 && x > 2 && x < 12 && (px(x, y) || y === 7 || ((y === 4 || y === 5) && [5, 6, 8, 9].includes(x)));
  const depth = (x, y) => { let k = 0; while (k < 2 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => body(x + a * (k + 1), y + b * (k + 1)))) k++; return k; };
  for (let y = 0; y < 13; y++) for (let x = 0; x < 15; x++) {
    const b = body(x, y), o = px(x, y); if (!b && !o) continue;
    const n = b ? depth(x, y) : 0;
    for (let z = -n; z <= n; z++) { if (!o && z === n && n > 0) continue; V.push({ x: x - 7, y: 6 - y, z, dark: !o, leg: !b && y > 1 ? Math.abs(x - 7) - 4 : 0, ph: (x < 7 ? 0 : Math.PI) + (y < 7 ? 0 : y === 7 ? Math.PI : TAU) }); }
  }
  const m = boxes(V.length, .86), g = new THREE.Group(); g.add(m);
  // walk: whole number of leg cycles per loop keeps it seamless
  g.pose = (phase, amp = 1, colour = G) => { V.forEach((v, i) => m.put(i, v.x, v.y + Math.sin(phase + v.ph) * v.leg * .28 * amp, v.z + Math.cos(phase + v.ph) * v.leg * .2 * amp, 1, 1, 1, v.dark ? 0x041803 : colour)); m.flush(); };
  g.cubes = V; g.mesh = m; g.pose(0); return g;
}
