// The beetle turns once per loop and sends small copies out over the grid.
import { stage, beetle, floor, seg, ease, out, lerp, TAU, G } from "../kit.js";
export const meta = { seconds: 6, h: 520 };
export default () => {
  const s = stage({ h: 520, fov: 28, pos: [0, 8, 46], look: [0, -.6, 0] });
  s.scene.add(floor(120, 3, -7.6, 0x1c6111));
  const main = beetle(); main.position.set(11.2, 1, 0); s.scene.add(main);
  const minis = Array.from({ length: 4 }, (_, i) => { const b = beetle(); s.scene.add(b); return { b, k: i / 4, z: [10.5, 1, 13, 4][i], dir: i % 2 ? 1 : -1 }; });
  s.text("Spawnix", { left: "56px", top: "128px" }, "wm");
  s.text("Isolated sandboxes for AI agents", { left: "62px", top: "272px" }, "h");
  s.text("Build a machine once. Check it.<br>Give every agent its own copy.", { left: "63px", top: "330px", fontSize: "17px" });
  return u => {
    main.rotation.set(.08, Math.sin(u * TAU) * .6, 0); main.position.y = 1 + Math.sin(u * TAU * 2) * .25; main.pose(u * TAU * 4);
    for (const m of minis) {
      const t = (u + m.k) % 1, a = out(seg(t, 0, .2)), go = seg(t, .16, 1), gone = 1 - seg(t, .9, 1);
      const x = 11.2 + m.dir * (a * 5 + go * (m.dir < 0 ? 25 : 9));
      m.b.position.set(x, lerp(1, -5.9, a) + Math.sin(a * Math.PI) * 3 + (a === 1 ? Math.abs(Math.sin(go * TAU * 5)) * .4 : 0), lerp(-3, m.z, a));
      m.b.scale.setScalar(.24 * Math.min(1, a * 3) * ease(gone) + 1e-4); m.b.rotation.y = m.dir * .7; m.b.pose(t * TAU * 12);
    }
    s.render();
  };
};
