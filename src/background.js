// Page background: a pixel grid with a slow green swell, and small beetles that walk the grid,
// leave a trail and now and then spawn a second one. It lies behind the content and takes no clicks.
(() => {
  const start = () => {
    const cv = document.createElement("canvas"), g = cv.getContext("2d"); if (!g) return;
    cv.className = "bgx"; cv.setAttribute("aria-hidden", "true"); document.body.prepend(cv);
    const logo = document.querySelector(".mk path"), shape = new Path2D(logo ? logo.getAttribute("d") : "M4 2h7v9H4z");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, S = 32, DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    let W = 0, H = 0, cols = 0, rows = 0, max = 0, bugs = [], rings = [], px = -999, py = -999, glow = 0, next = 0, last = 0;
    const rnd = n => Math.floor(Math.random() * n);
    const size = () => {
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || (w === W && h === H)) return;
      const D = Math.min(devicePixelRatio || 1, 2); W = w; H = h; cv.width = W * D; cv.height = H * D; g.setTransform(D, 0, 0, D, 0, 0);
      cols = Math.ceil(W / S) + 1; rows = Math.ceil(H / S) + 1; max = Math.max(4, Math.min(11, Math.round(W * H / 105000)));
      bugs = bugs.filter(b => b.x < cols && b.y < rows);
    };
    // True where the page shows text, so the beetles can walk round it.
    const busy = (x, y) => {
      const e = document.elementFromPoint(x * S, y * S); if (!e || e === document.body || e === document.documentElement) return false;
      return /^(A|BUTTON|INPUT|SVG|PATH|LABEL|SELECT|TEXTAREA|CANVAS)$/i.test(e.tagName) || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    };
    const add = (x, y, d, t) => { bugs.push({ x, y, d, p: 0, v: 1.5 + Math.random() * 1.1, born: t, end: t + 11000 + Math.random() * 12000, q: 1, tr: [[x, y, t, 1]] }); rings.push([x, y, t]); };
    const turn = (b, t) => {
      b.x += DIR[b.d][0]; b.y += DIR[b.d][1]; b.tr.push([b.x, b.y, t, b.q < .6 ? .4 : 1]); if (b.tr.length > 14) b.tr.shift();
      if (Math.random() < .13 && bugs.length < max && t < b.end - 3000) add(b.x, b.y, (b.d + (Math.random() < .5 ? 1 : 3)) % 4, t);
      else if (Math.random() < .3) b.d = (b.d + (Math.random() < .5 ? 1 : 3)) % 4;
      const free = d => !busy(b.x + DIR[d][0], b.y + DIR[d][1]);
      if (!free(b.d)) { const o = [(b.d + 1) % 4, (b.d + 3) % 4].filter(free); if (o.length) b.d = o[rnd(o.length)]; }
      if (b.x < -1 || b.y < -1 || b.x > cols || b.y > rows) b.end = Math.min(b.end, t);
    };
    const draw = t => {
      g.clearRect(0, 0, W, H); const s = t / 1000;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const X = x * S, Y = y * S, w = Math.sin(x * .31 + s * .55 + Math.sin(y * .23 - s * .3) * 1.7) * Math.sin(y * .27 - s * .42 + x * .09);
        const m = glow * Math.max(0, 1 - Math.hypot(X - px, Y - py) / 170), a = .13 + Math.max(0, w) * .34 + m * .6, r = a > .36 ? 3 : 2;
        g.fillStyle = w > .12 || m > .05 ? `rgba(57,255,20,${a.toFixed(2)})` : `rgba(150,175,145,${a.toFixed(2)})`; g.fillRect(X - r / 2, Y - r / 2, r, r);
      }
      g.lineWidth = 1.5;
      for (const b of bugs) {
        const life = Math.min(1, (t - b.born) / 500) * Math.max(0, Math.min(1, (b.end - t) / 1200 + 1)), dx = DIR[b.d][0], dy = DIR[b.d][1];
        const X = (b.x + dx * b.p) * S, Y = (b.y + dy * b.p) * S, pts = [...b.tr, [b.x + dx * b.p, b.y + dy * b.p, t, b.q]];
        for (let i = 1; i < pts.length; i++) {
          const a = Math.max(0, 1 - (t - pts[i][2]) / 5200) * .5 * life * pts[i][3]; if (a < .01) continue;
          g.strokeStyle = `rgba(57,255,20,${a.toFixed(3)})`; g.beginPath(); g.moveTo(pts[i - 1][0] * S, pts[i - 1][1] * S); g.lineTo(pts[i][0] * S, pts[i][1] * S); g.stroke();
        }
        g.save(); g.translate(X, Y); g.rotate(b.d * Math.PI / 2 + Math.sin(s * 11 + b.born) * .09); g.scale(1.25, 1.25); g.translate(-7.5, -6.5);
        g.fillStyle = "#000"; g.globalAlpha = life; g.fillRect(3, 1, 9, 11); g.fillStyle = "#39ff14"; g.globalAlpha = .7 * life * b.q; g.fill(shape); g.restore();
      }
      rings = rings.filter(r => t - r[2] < 1100);
      for (const [x, y, b] of rings) { const k = (t - b) / 1100, r = 8 + k * 34; g.strokeStyle = `rgba(57,255,20,${((1 - k) * .55).toFixed(3)})`; g.strokeRect(x * S - r, y * S - r, r * 2, r * 2); }
    };
    const tick = t => {
      requestAnimationFrame(tick); const d = t - last; if (d < 30) return; last = t; size(); if (!W) return;
      const dt = Math.min(d, 100) / 1000; glow += ((px > -900 ? 1 : 0) - glow) * Math.min(1, dt * 5);
      if (t > next && bugs.length < max) {
        let x, y, k = 0; do { x = 1 + rnd(cols - 2); y = 1 + rnd(rows - 2); } while (++k < 8 && busy(x, y)); add(x, y, rnd(4), t); next = t + (bugs.length < 4 ? 260 : 1500);
      }
      for (const b of [...bugs]) if (t < b.end) {
        if (t > (b.ck || 0)) { b.ck = t + 120; b.over = busy(b.x + DIR[b.d][0] * b.p, b.y + DIR[b.d][1] * b.p); } b.q += ((b.over ? .3 : 1) - b.q) * Math.min(1, dt * 7);
        b.p += b.v * dt; if (b.p >= 1) { b.p = 0; turn(b, t); } }
      bugs = bugs.filter(b => t < b.end + 1200); draw(t);
    };
    if (still) { const once = () => { size(); if (W) draw(4000); }; once(); addEventListener("resize", once); return; }
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") { px = e.clientX; py = e.clientY; } }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { px = -999; });
    requestAnimationFrame(tick);
  };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();
