// The example report from the docs: 1,000 runs, 41 task failures, 3 environment failures.
import { stage, boxes, floor, seg, ease, out, rng, lerp, mix, G, W, TAU } from "../kit.js";
export const meta = { seconds: 8, h: 560 };
export default () => {
  const s = stage({ h: 560, fov: 28, pos: [6, 30, 45], look: [0, -1.5, 0] }), r = rng(29), N = 1000;
  const m = boxes(N, .84); s.scene.add(m, floor(160, 2, -2.6, 0x0a2606));
  const bad = new Map(); while (bad.size < 44) { const i = Math.floor(r() * N); if (!bad.has(i) && i % 40 > 2 && i % 40 < 37 && i > 80) bad.set(i, bad.size < 3 ? "env" : "task"); }
  s.text("Whose failure was it", { left: "40px", top: "30px" }, "h");
  s.text("Example report, invented numbers", { left: "41px", top: "72px", fontSize: "13px" });
  const st = s.text("", { right: "40px", top: "32px", textAlign: "right", lineHeight: "1.7" });
  return u => {
    const end = ease(seg(u, .92, 1)); let ok = 0, env = 0, task = 0;
    for (let i = 0; i < N; i++) {
      const a = i % 40, b = Math.floor(i / 40), x = a - 19.5, z = b - 12 + 1.5, d = (a + b * .6) / 55, on = seg(u, d * .42, d * .42 + .05), k = bad.get(i);
      const wave = Math.sin(on * Math.PI) * 1.2, up = k ? out(seg(u, .5 + (i % 7) * .008, .6 + (i % 7) * .008)) * (1 - end) : 0, lit = on * (1 - end);
      if (on >= 1 && end < .5) k === "env" ? env++ : k === "task" ? task++ : ok++;
      const h = 1 + (k === "env" ? up * 6 : up * 2.6), col = k === "env" ? W : k === "task" ? 0xd9a441 : 0x24a80d;
      m.put(i, x, -2.1 + h / 2 - .5 + wave, z, 1, h, 1, mix(0x1a1a1a, k ? mix(0x24a80d, col, seg(u, .47, .52)) : col, lit));
    }
    m.flush();
    const show = u > .47 && end < .5;
    st.innerHTML = `runs <b>${ok + env + task}</b> / 1000<br><span style="opacity:${show ? 1 : .25}">task failures <span class="w">${show ? 41 : 0}</span>, yours<br>environment failures <b>${show ? 3 : 0}</b>, ours</span>`;
    s.render();
  };
};
