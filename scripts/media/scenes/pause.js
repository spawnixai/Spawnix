// A sandbox works, sleeps with its memory kept, and carries on. The meter runs only while it is awake.
import { stage, beetle, wire, floor, boxes, box, seg, ease, lerp, mix, clamp, G, DG, W, TAU } from "../kit.js";
export const meta = { seconds: 8, h: 540 };
export default () => {
  const s = stage({ h: 540, fov: 28, pos: [0, 11, 46], look: [0, -1, 0] }), M = 48;
  s.scene.add(floor(140, 3, -6.02, 0x0a2606));
  const b = beetle(); b.scale.setScalar(.62); s.scene.add(b); const c = wire(12.6, 11, 9); c.position.set(-11, -.4, 0); s.scene.add(c);
  const bars = boxes(M, .86); s.scene.add(bars);
  s.text("Sleep when idle, pay when awake", { left: "40px", top: "30px" }, "h");
  const st = s.text("", { left: "41px", top: "76px" });
  s.label("one hour each bar, two working days", [11.2, -7.4, 0]);
  const cost = s.label("", [11.2, 4.4, 0]); cost.e.style.fontSize = "17px";
  // 48 hours: awake 9-17 on both days
  const awake = h => { const d = h % 24; return d >= 9 && d < 17; };
  return u => {
    const run = seg(u, .02, .92), end = ease(seg(u, .94, 1)), h = run * 48, on = [9, 33].reduce((a, t) => a + ease(seg(h, t - .7, t + .3)) - ease(seg(h, t + 7.5, t + 8.5)), 0);
    const hrs = Math.min(8, Math.max(0, h - 9)) + Math.min(8, Math.max(0, h - 33));
    b.position.set(-11, lerp(-2.6, .2, on) + Math.sin(u * TAU * 8) * .2 * on, 0); b.rotation.set(lerp(-1.1, .05, on), Math.sin(u * TAU * 2) * .5 * on, 0); b.pose(u * TAU * 16, on, mix(0x14500b, G, on));
    c.material.color.copy(mix(0x3a3a3a, G, on));
    for (let i = 0; i < M; i++) { const k = ease(seg(h, i, i + 1)) * (1 - end), a = awake(i), y = a ? 7 : .5; bars.put(i, -.6 + i * .5, -5.9 + y * k / 2, 0, k ? .46 : 0, y * k, k ? 1.6 : 0, a ? G : 0x4a4a4a); } bars.flush();
    st.innerHTML = on > .5 ? "state <i>awake</i>, billed by the second" : "state <b>paused</b>, memory and files kept, not billed";
    cost.set(end > .5 ? "&nbsp;" : `<b>${hrs.toFixed(1)} h</b> billed of ${Math.floor(h)} h &nbsp; <i>$${(hrs * .432).toFixed(2)}</i>`);
    s.render();
  };
};
