// Requests leave a sandbox through an allow-list. Everything else stops at the wall and is logged.
import { stage, beetle, box, wire, floor, line, mat, seg, ease, out, lerp, mix, clamp, THREE, G, DG, W, TAU } from "../kit.js";
export const meta = { seconds: 6, h: 560 };
export default () => {
  const s = stage({ h: 560, fov: 28, pos: [2, 17, 47], look: [1, -.4, 0] });
  s.scene.add(floor(140, 3, -5.02, 0x0a2606));
  const b = beetle(); b.scale.setScalar(.42); b.position.set(-13, -.6, 0); s.scene.add(b);
  const c = wire(9, 8.6, 9, G); c.position.set(-13, -.7, 0); s.scene.add(c);
  const wall = box(.5, 8.6, 20, mat(0x39ff14, { transparent: true, opacity: .13, depthWrite: false })); wall.position.set(1, -.7, 0); const we = wire(.5, 8.6, 20, DG); we.position.copy(wall.position); s.scene.add(wall, we);
  const H = [["github.com", 1, -7.4, 2.2], ["registry.npmjs.org", 1, 0, 0], ["unknown-host.example", 0, 7.4, -2.2]];
  const hosts = H.map(([n, ok, z, y]) => { const m = box(2.6, 2.6, 2.6, ok ? 0x1fa80a : 0x2a2a2a); m.position.set(11.4, y - .6, z); s.scene.add(m, line([[-8.5, y - .6, z * .3], [1, y - .6, z], [10, y - .6, z]], ok ? DG : 0x444444)); s.label(ok ? `<b>${n}</b><br>allowed` : `<b>${n}</b><br><span class="w">egress_denied</span>`, [13.4, y - .6, z], "r"); return m; });
  const pk = []; H.forEach(([, ok, z, y], h) => { for (let i = 0; i < 4; i++) { const m = box(.8, .8, .8, ok ? G : 0xd9a441); s.scene.add(m); pk.push({ m, ok, z, y: y - .6, h, k: i / 4 + h * .09 }); } });
  const hit = box(.6, 2.6, 2.6, mat(0xd9a441, { transparent: true, opacity: 0 })); hit.position.set(1, -2.8, 7.4); s.scene.add(hit);
  s.text("Network on your terms", { left: "40px", top: "30px" }, "h");
  s.text("spawnix sandbox create --allow <i>github.com,registry.npmjs.org</i>", { left: "41px", top: "76px" });
  s.label("sandbox", [-13, -6.6, 4.5]); s.label("allow-list", [1, -6.4, 10.5]);
  return u => {
    s.cam.position.x = 2 + Math.sin(u * TAU) * 4; s.cam.lookAt(1, -.4, 0);
    b.rotation.y = .5 + Math.sin(u * TAU) * .5; b.pose(u * TAU * 4); let flash = 0; const glow = [0, 0, 0];
    for (const p of pk) {
      const t = (u + p.k) % 1; let x, y = p.y, z, a = 1;
      if (p.ok) { const e = t; x = lerp(-8.5, 10, e); a = Math.min(1, e * 12, (1 - e) * 12); if (e > .94) glow[p.h] = (1 - e) / .06; }
      else { const e = Math.min(1, t / .45); x = lerp(-8.5, .3, e); if (t > .45) { const q = seg(t, .45, .7); x = .3 - q * 3; y = p.y + Math.sin(q * Math.PI) * 1.4 - q * q * 2.2; a = 1 - seg(t, .58, .7); flash = Math.max(flash, 1 - q * 1.6); } a = Math.min(a, t * 12); }
      z = x < 1 ? lerp(p.z * .3, p.z, clamp((x + 8.5) / 9.5)) : p.z; p.m.position.set(x, y, z); p.m.scale.setScalar(Math.max(1e-4, a)); p.m.rotation.set(t * TAU, t * TAU, 0);
    }
    hosts.forEach((m, i) => H[i][1] && m.material.color.copy(mix(0x1fa80a, 0x9cff88, glow[i]))); hit.material.opacity = clamp(flash) * .8;
    s.render();
  };
};
