// The picture that X, Discord and others show next to a link.
import { stage, beetle, floor } from "../kit.js";
export const meta = { seconds: 1, h: 630 };
export default () => {
  const s = stage({ h: 630, fov: 31, pos: [0, 8, 46], look: [0, -.4, 0] }); s.scene.add(floor(120, 3, -7.6, 0x1c6111));
  const put = (x, y, z, k, r, p) => { const b = beetle(); b.position.set(x, y, z); b.scale.setScalar(k); b.rotation.set(.06, r, 0); b.pose(p); s.scene.add(b); };
  put(12, 1.6, 0, 1, -.42, 1); put(1.5, -5.7, 9, .27, -.7, 2); put(-9, -5.7, 12, .27, -.7, 4); put(19, -5.7, 6, .24, .6, 3);
  s.text("Spawnix", { left: "64px", top: "150px" }, "wm");
  s.text("Isolated sandboxes for AI agents", { left: "71px", top: "300px", fontSize: "36px" }, "h");
  s.text("Build a machine once. Check it.<br>Give every agent its own copy.", { left: "72px", top: "366px", fontSize: "20px" });
  return () => s.render();
};
