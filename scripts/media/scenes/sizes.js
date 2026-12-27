// The eight sizes of the price list. Width is vCPU, height is memory.
import { stage, box, wire, floor, seg, back, ease, G, TAU, mat } from "../kit.js";
export const meta = { seconds: 6, h: 540 };
const S = [["Micro", 1, 1], ["Small", 2, 4], ["Compact", 2, 8], ["Medium", 4, 16], ["Large", 8, 16], ["Large+", 8, 32], ["XL", 16, 32], ["XL+", 16, 64]];
export default () => {
  const s = stage({ h: 540, fov: 27, pos: [0, 12, 52], look: [0, 1.4, 0] }); s.scene.add(floor(140, 3, -5.02, 0x0a2606));
  const B = S.map(([n, c, g], i) => { const w = 1 + Math.sqrt(c) * .62, h = .7 + Math.sqrt(g) * 1.22, x = (i - 3.5) * 5.1, p = new Array(0), m = box(w, h, w, [0x1fa80a, 0x39ff14][i % 2]), e = wire(w, h, w, 0x9cff88); s.scene.add(m, e); s.label(`<b>${n}</b><br><span style="font-size:12.5px">${c} vCPU<br>${g} GiB</span>`, [x, -7.2, 2]); const l = s.label(`<i>$${(c * .048 + g * .015).toFixed(3)}</i>`, [x, h - 4, 0]); return { m, e, h, x, l }; });
  s.text("Two rates, eight sizes", { left: "40px", top: "30px" }, "h");
  s.text("$0.048 per vCPU-hour + $0.015 per GiB-hour<br>price of one hour awake, billed by the second", { left: "41px", top: "76px" });
  return u => {
    s.cam.position.x = Math.sin(u * TAU) * 5; s.cam.lookAt(0, 1.4, 0);
    B.forEach((b, i) => { const k = Math.max(1e-3, back(seg(u, .02 + i * .03, .16 + i * .03)) * (1 - ease(seg(u, .93, 1)))); for (const o of [b.m, b.e]) { o.position.set(b.x, -5 + b.h * k / 2, 0); o.scale.y = k; o.rotation.y = u * TAU / 4 + i * .2; } b.l.p.y = -5 + b.h * k + 1.1; b.l.a = seg(k, .6, 1); });
    s.render();
  };
};
