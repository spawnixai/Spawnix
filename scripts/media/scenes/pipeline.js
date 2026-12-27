// One project goes through setup, verify and snapshot, then becomes many copies.
import { stage, box, boxes, wire, floor, line, mat, seg, ease, out, back, lerp, mix, G, DG, W, TAU } from "../kit.js";
export const meta = { seconds: 9, h: 540 };
const X = [-20, -12, -4, 4, 12, 20], N = ["Project", "Setup", "Verify", "Snapshot", "Copies", "Report"], D = ["your repo at<br>one commit", "install and<br>warm caches", "your command<br>must pass", "stored<br>by hash", "one for<br>each agent", "whose failure<br>was it"];
export default () => {
  const s = stage({ h: 540, fov: 26, pos: [0, 19, 47], look: [0, -.9, 0] });
  s.scene.add(floor(140, 4, -2.02, 0x0a2606));
  const pads = X.map((x, i) => { const p = box(6, .3, 6, 0x121212), e = wire(6, .3, 6, 0x333333); p.position.set(x, -1.8, 0); e.position.copy(p.position); s.scene.add(p, e); const l = s.label(`<b>${N[i]}</b><br><span style="font-size:12.5px">${D[i]}</span>`, [x, -2, 7]); return { p, e, l }; });
  s.text("How a sandbox is made", { left: "40px", top: "30px" }, "h");
  const st = s.text("", { right: "40px", top: "36px", textAlign: "right" });
  const cube = boxes(27, .94); s.scene.add(cube);
  const scan = box(5.2, .08, 5.2, mat(G, { transparent: true, opacity: .55 })); s.scene.add(scan);
  const copies = boxes(27, .8), rep = boxes(9, .86); s.scene.add(copies, rep);
  const shell = wire(3.5, 3.5, 3.5); s.scene.add(shell);
  const stop = [.02, .15, .3, .46, .62, .8];
  return u => {
    const fade = 1 - ease(seg(u, .95, 1));
    let x = X[0]; for (let i = 1; i < 4; i++) x = lerp(x, X[i], ease(seg(u, stop[i] - .045, stop[i] + .02)));
    const grow = seg(u, .17, .28), ok = seg(u, .33, .42), snap = ease(seg(u, .47, .53)), hop = [1, 2, 3].reduce((a, i) => a + Math.sin(seg(u, stop[i] - .045, stop[i] + .02) * Math.PI), 0) * 1.4;
    const born = back(seg(u, 0, .05));
    for (let i = 0; i < 27; i++) {
      const a = i % 3 - 1, b = Math.floor(i / 9), c = Math.floor(i / 3) % 3 - 1, base = b === 0, k = base ? born : back(seg(grow, (i - 9) / 18 * .8, (i - 9) / 18 * .8 + .2));
      const show = base || grow > (i - 9) / 18 * .8, y = -1.1 + b, col = mix(base ? W : 0x8a8a8a, G, ok * 3 - b);
      cube.put(i, x + a, y + hop + (base ? 0 : (1 - k) * 5), c, show ? fade * (base ? k : 1) : 0, show ? fade * (base ? k : 1) : 0, show ? fade * (base ? k : 1) : 0, col);
    }
    cube.flush();
    scan.visible = ok > 0 && ok < 1; scan.position.set(X[2], lerp(-1.6, 2, ok), 0);
    shell.position.set(X[3], -.1, 0); shell.scale.setScalar(Math.max(1e-4, snap * fade)); shell.rotation.y = 0;
    for (let i = 0; i < 27; i++) {
      const d = seg(u, .57 + i * .003, .67 + i * .003), e = ease(d), a = i % 3 - 1, b = Math.floor(i / 9), c = Math.floor(i / 3) % 3 - 1, z = d > 0 ? fade : 0;
      copies.put(i, lerp(X[3], X[4] + a * 1.7, e), lerp(0, -1.1 + b * 1.5, e) + Math.sin(e * Math.PI) * 4, lerp(0, c * 1.7, e), z, z, z, mix(G, 0xffffff, seg(u, .7, .76) * (i === 13 || i === 5 ? 1 : 0)));
    }
    copies.flush();
    const H = [2.6, 3.4, 1.8, 3, 4, 2.4, 3.6, 2.2, 3.1];
    for (let i = 0; i < 9; i++) { const k = out(seg(u, .8 + i * .008, .87 + i * .008)) * fade; rep.put(i, X[5] + (i % 3 - 1) * 1.6, -1.6 + H[i] * k / 2, (Math.floor(i / 3) - 1) * 1.6, k ? 1.2 : 0, H[i] * k, k ? 1.2 : 0, i === 2 ? 0xd9a441 : G); }
    rep.flush();
    const cur = stop.reduce((a, t, i) => u >= t - .02 ? i : a, 0);
    pads.forEach((p, i) => { const on = i === cur && fade > .5; p.e.material.color.set(on ? G : 0x333333); p.l.e.firstChild.style.color = on ? "#39ff14" : "#fff"; });
    st.innerHTML = ["git checkout &lt;sha&gt;", "npm ci", ok < 1 ? "npm test" : "npm test <i>passed</i>", "my-app <i>stored</i>", "27 forks", "report ready"][cur];
    s.render();
  };
};
