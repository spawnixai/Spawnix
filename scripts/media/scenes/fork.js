// One snapshot becomes 200 copies. Each copy keeps only its own changes (the white part on top).
import { stage, boxes, wire, floor, box, seg, ease, out, lerp, rng, clamp, G, DG, W, TAU } from "../kit.js";
export const meta = { seconds: 7, h: 560 };
export default () => {
  const s = stage({ h: 560, fov: 28, pos: [5, 22, 43], look: [0, -.9, 0] }), r = rng(11), N = 200;
  s.scene.add(floor(120, 2, -3.02, 0x0a2606));
  const snap = boxes(64, .9), base = boxes(N, .9), top = boxes(N, .9), edge = wire(5, 5, 5); s.scene.add(snap, base, top, edge);
  const C = Array.from({ length: N }, (_, i) => { const a = i % 20, b = Math.floor(i / 20), x = (a - 9.5) * 1.72, z = (b - 4.5) * 1.72 + 3.2; return { x, z, d: Math.hypot(x, z - 3) / 18, h: .1 + r() ** 3 * 1.8, w: r() }; });
  s.text("One snapshot, 200 copies", { left: "40px", top: "30px" }, "h");
  const st = s.text("", { right: "40px", top: "34px", textAlign: "right" });
  s.text("<i>■</i> shared with the snapshot &nbsp; <b>■</b> written by one agent", { left: "40px", bottom: "26px" });
  return u => {
    const end = ease(seg(u, .9, 1)), fl = Math.sin(u * TAU) * .25; let n = 0;
    for (let i = 0; i < 64; i++) snap.put(i, (i % 4 - 1.5), 5.6 + (Math.floor(i / 16) - 1.5) + fl, (Math.floor(i / 4) % 4 - 1.5) - 6, 1, 1, 1, G); snap.flush(); edge.position.set(0, 5.6 + fl, -6);
    C.forEach((c, i) => {
      const t0 = .06 + c.d * .34, k = seg(u, t0, t0 + .13), e = ease(k), z = k > 0 ? 1 - end : 0; if (k >= 1) n++;
      base.put(i, lerp(0, c.x, e), lerp(5, -2.35, e) + Math.sin(e * Math.PI) * 2.5, lerp(-6, c.z, e), z * 1.35, z * 1.35, z * 1.35, 0x2bc70f);
      const g = out(seg(u, t0 + .16 + c.w * .1, t0 + .4 + c.w * .1)) * c.h * z; top.put(i, c.x, -1.72 + g / 2, c.z, g ? 1.35 : 0, g, g ? 1.35 : 0, W);
    }); base.flush(); top.flush();
    st.innerHTML = `<b>${end > .5 ? 0 : n}</b> / 200 ready<br>spawnix run --snapshot my-app --count 200`;
    s.render();
  };
};
