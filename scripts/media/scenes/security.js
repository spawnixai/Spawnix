// Six promises, one for each face of the box. The box turns, the sandbox inside stays where it is.
import { stage, beetle, floor, wire, THREE, seg, ease, G, W, TAU } from "../kit.js";
export const meta = { seconds: 9, h: 560 };
const F = [["Closed to everyone", "No sandbox can see, reach or<br>address another."], ["Attacked by us first", "We try to break out before<br>anyone else does."], ["Network on your terms", "Open, off, or a list of<br>domains you name."], ["Keys kept outside", "A bound secret never<br>enters the sandbox."], ["Clean snapshots", "Secrets stay out of the<br>snapshots you build."], ["Code that stays yours", "Encrypted at rest and never<br>used for training."]];
export default () => {
  const s = stage({ h: 560, fov: 28, pos: [0, 5, 42], look: [0, 0, 0] }); s.scene.add(floor(140, 3, -8.6, 0x0a2606));
  const box = new THREE.Group(), A = 9.6; box.position.set(-9, 0, 0); s.scene.add(box); box.add(wire(A, A, A, G));
  const R = [[0, 0], [0, Math.PI / 2], [0, Math.PI], [0, -Math.PI / 2], [-Math.PI / 2, 0], [Math.PI / 2, 0]];
  const faces = R.map(([x, y], i) => { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.fillStyle = "#39ff14"; g.font = "400 84px Doto"; g.font = "900 110px Doto"; g.fillText("0" + (i + 1), 34, 122); g.fillStyle = "#fff"; g.font = "500 31px Martian"; F[i][0].split(" ").reduce((l, w) => { const t = l[l.length - 1]; (t + " " + w).length > 16 ? l.push(w) : l[l.length - 1] = (t + " " + w).trim(); return l; }, [""]).forEach((t, k, a) => g.fillText(t, 34, 478 - (a.length - 1 - k) * 42));
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const h = new THREE.Group(), pane = new THREE.Mesh(new THREE.PlaneGeometry(A, A), new THREE.MeshBasicMaterial({ color: G, transparent: true, opacity: .03, depthWrite: false, side: THREE.DoubleSide })), t = new THREE.Mesh(new THREE.PlaneGeometry(A, A), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })); h.rotation.set(x, y, 0); pane.position.z = t.position.z = A / 2; h.add(pane, t); box.add(h); return { pane, t }; });
  const b = beetle(); b.scale.setScalar(.27); b.position.set(-9, 0, 0); s.scene.add(b);
  s.text("Sealed on every side", { left: "620px", top: "64px" }, "h");
  const L = F.map(([a, d], i) => s.text("", { left: "621px", top: 128 + i * 62 + "px", width: "540px" }));
  // yaw and pitch that bring each face to the front
  const Q = [[0, 0], [0, -Math.PI / 2], [0, -Math.PI], [0, -Math.PI * 1.5], [Math.PI / 2, -TAU], [-Math.PI / 2, -TAU], [0, -TAU]];
  return u => {
    const k = u * 6, i = Math.min(5, Math.floor(k)), e = ease(seg(k - i, .66, 1)), sway = Math.sin(u * TAU * 3) * .12;
    box.rotation.set(Q[i][0] + (Q[i + 1][0] - Q[i][0]) * e + .16, Q[i][1] + (Q[i + 1][1] - Q[i][1]) * e + .34 + sway, 0); b.rotation.y = .3 + Math.sin(u * TAU) * .5; b.pose(u * TAU * 6);
    const cur = e > .5 ? (i + 1) % 6 : i; faces.forEach((f, j) => { f.pane.material.opacity = j === cur ? .16 : .02; f.t.material.opacity = j === cur ? 1 : .12; });
    L.forEach((l, j) => l.innerHTML = j === cur ? `<i>0${j + 1} ${F[j][0]}</i><br><span style="font-size:13px">${F[j][1].replace("<br>", " ")}</span>` : `<span class="dim">0${j + 1}</span> ${F[j][0]}`);
    s.render();
  };
};
