// Page behaviour. FA.init(root) runs once per page view; FA.stop() ends timers and observers.
window.FA = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let off = [];
  const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
  // Runs f(dt, now) every frame, only while el is on screen.
  const loop = (el, f) => {
    let id = 0, last = 0, vis = false;
    const tick = n => { id = requestAnimationFrame(tick); const d = Math.min(n - last, 100); last = n; f(d, n); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting === vis) return; vis = e.isIntersecting; cancelAnimationFrame(id); if (vis) { last = performance.now(); id = requestAnimationFrame(tick); } });
    io.observe(el); off.push(() => { io.disconnect(); cancelAnimationFrame(id); });
  };
  const seen = (el, f, th = .35) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); f(); } }, { threshold: th }); io.observe(el); off.push(() => io.disconnect()); };
  const every = (el, ms, f) => { let t = 0; loop(el, d => { if ((t += d) >= ms) { t = 0; f(); } }); };

  /* header, menus, dialog: live for the whole visit */
  function chrome() {
    const hd = $(".hd"); if (!hd) return;
    const btns = $$("[data-menu]", hd), mob = $(".mob"), bg = $(".burger");
    const close = () => { btns.forEach(b => { b.setAttribute("aria-expanded", "false"); $("#" + b.dataset.menu).classList.remove("open"); }); mob.classList.remove("open"); bg.setAttribute("aria-expanded", "false"); };
    const open = b => { close(); b.setAttribute("aria-expanded", "true"); $("#" + b.dataset.menu).classList.add("open"); };
    let tm; const hover = matchMedia("(hover:hover)").matches;
    btns.forEach(b => {
      b.onclick = () => b.getAttribute("aria-expanded") === "true" && !hover ? close() : open(b);
      if (hover) [b, $("#" + b.dataset.menu)].forEach(x => { x.onmouseenter = () => { clearTimeout(tm); if (b.getAttribute("aria-expanded") !== "true") open(b); }; x.onmouseleave = () => { tm = setTimeout(close, 180); }; });
    });
    bg.onclick = () => { const o = !mob.classList.contains("open"); close(); mob.classList.toggle("open", o); bg.setAttribute("aria-expanded", o); };
    addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    document.addEventListener("click", e => {
      if (!e.target.closest(".hd,.mob") || e.target.closest(".menu a,.mob a")) close();
      if (e.target.closest("[data-access]")) { e.preventDefault(); $("#access").showModal(); }
      const ca = e.target.closest("[data-ca]");
      if (ca) navigator.clipboard.writeText(ca.dataset.ca).then(() => { ca.textContent = "Copied"; setTimeout(() => { ca.textContent = "Copy CA"; }, 1600); }, () => { ca.textContent = "Select the address"; });
      const c = e.target.closest("[data-copy]");
      if (c) { const t = c.closest(".cd,.pb").querySelector("pre,p").innerText, was = c.textContent; navigator.clipboard.writeText(t).then(() => c.textContent = "Copied", () => c.textContent = "Select and copy").then(() => setTimeout(() => c.textContent = was, 1600)); }
    });
    $("#access .x").onclick = () => $("#access").close();
    $("#access").onclick = e => { if (e.target.id === "access") e.target.close(); };
    document.addEventListener("submit", async e => {
      const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault();
      const m = $(".msg", f.parentNode) || $(".msg", f), url = document.body.dataset.form;
      if (!url) { m.textContent = "This form is not connected yet, so nothing was sent."; return; }
      m.textContent = "Sending…";
      try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ form: f.dataset.form, ...Object.fromEntries(new FormData(f)) }) }); const a = await r.json().catch(() => ({})); if (!r.ok) { m.textContent = a.message || "That did not go through. Please try again."; return; } f.reset(); m.textContent = a.message || "Received. We will reply by email."; }
      catch { m.textContent = "That did not go through. Please try again."; }
    });
  }

  const account = { token: async () => null };
  const NAME = { starting: "Starting", running: "Working", done: "Finished", limit: "Stopped at the spend limit", stopped: "Stopped", failed: "Failed", refused: "Declined" };
  const make = (tag, cls, t) => { const n = document.createElement(tag); if (cls) n.className = cls; if (t !== undefined) n.textContent = t; return n; };
  const money = c => "$" + (c / 100).toFixed(2), when = s => s.slice(0, 16).replace("T", " ");
  // Talks to our own server as the signed-in visitor.
  const ask = async (path, method = "GET", body) => {
    const t = await account.token(); if (!t) throw Error("Please connect your wallet and sign in.");
    let r; try { r = await fetch(path, { method, headers: { authorization: "Bearer " + t, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) }); } catch { throw Error("The connection was lost. Trying again."); }
    const a = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(a.message || "That did not go through. Please try again."), { status: r.status }); return a;
  };
  // The wallet code is large, so it is loaded only when somebody asks for it.
  function wallet() {
    const { privy: appId, wallet: src } = document.body.dataset, btns = $$("button[data-wallet]"), box = $("#wallet"), say = $("#wa-s");
    if (!appId || !src) { btns.forEach(b => { b.hidden = true; }); return; }
    let now = { state: "off" }, mod;
    const label = t => btns.forEach(b => { b.textContent = t; });
    const change = s => {
      if (s.state === "on" && now.state !== "on") say.textContent = "Wallet connected";
      now = s; btns.forEach(b => b.classList.toggle("on", s.state === "on"));
      label(s.state === "on" ? s.address.slice(0, 6) + "…" + s.address.slice(-4) : s.state === "busy" ? "Loading…" : "Connect wallet");
      document.dispatchEvent(new CustomEvent("spawnix:wallet", { detail: s }));
      if (s.state === "on") $(".wa", box).textContent = s.address; else if (box.open) box.close();
    };
    // A dropped connection is common on a phone. Some browsers remember a failed address, so each try uses its own.
    const fetchCode = (n = 0) => import(n ? `${src}?try=${n}` : src).catch(e => n < 3 ? new Promise(r => setTimeout(r, 600 * (n + 1))).then(() => fetchCode(n + 1)) : Promise.reject(e));
    const load = () => mod ??= fetchCode().then(async m => { await m.start({ appId, onChange: change }); return m; });
    const fail = () => { mod = null; change({ state: "off" }); label("Try again"); say.textContent = "The wallet service could not be loaded."; };
    btns.forEach(b => { b.onclick = async () => {
      if (now.state === "on") { box.showModal(); return; }
      if (!mod) label("Loading…");
      try { (await load()).connect(); } catch { fail(); }
    }; });
    $(".x", box).onclick = () => box.close();
    box.onclick = e => { if (e.target === box) box.close(); };
    $("[data-wallet-copy]").onclick = e => { const b = e.target, note = t => { b.textContent = t; setTimeout(() => { b.textContent = "Copy address"; }, 1600); }; navigator.clipboard.writeText(now.address).then(() => note("Copied"), () => note("Select and copy")); };
    $("[data-wallet-off]").onclick = async () => (await mod).disconnect();
    account.token = async () => mod ? (await mod).token() : null;
    let before = false; try { before = localStorage.getItem("spawnix-wallet") === "1"; } catch { /* storage is off */ }
    if (before) { label("Loading…"); load().catch(fail); }
  }

  /* the page /run */
  function runner(el) {
    const form = $("form", el), msg = $(".msg", el), info = $("[data-info]", el), join = $("[data-join]", el), out = $("[data-out]", el), list = $("[data-list]", el), go = $("button[type=submit]", form);
    const live = r => r.state === "starting" || r.state === "running";
    let cur = null, timer = 0, signed = false, seen = 0;
    const call = (path = "", ...more) => ask("/api/runs" + path, ...more);
    const paint = r => {
      out.hidden = false; $("[data-state]", out).textContent = NAME[r.state] || r.state; $("[data-state]", out).className = live(r) ? "lv" : ""; $("[data-cost]", out).textContent = r.cost === null ? "" : money(r.cost);
      $("[data-task]", out).textContent = (r.repo ? r.repo.replace("https://github.com/", "") + ": " : "") + r.task; $("[data-stop]", out).hidden = !live(r); $("[data-del]", out).hidden = live(r);
      const box = $(".steps", out), low = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      box.replaceChildren(...(r.steps.length ? r.steps.map(s => make("pre", s.t, s.s)) : [make("p", "fine", live(r) ? "The sandbox is starting." : "Nothing was recorded.")])); if (low) box.scrollTop = box.scrollHeight;
    };
    const refresh = async () => {
      const a = await call(), n = a.runs.length; go.disabled = !a.open || !a.left;
      info.textContent = !a.open ? "Runs are closed at the moment." : a.left ? `${a.left} of ${a.perDay} runs left today. Each stops at ${money(a.capCents)}.` : a.full ? "All runs of today are taken. New ones open at 00:00 UTC." : "You have used your runs for today. New ones open at 00:00 UTC.";
      $("[data-past]", el).hidden = !n; list.replaceChildren(...a.runs.map(r => { const b = make("button"); b.append(make("span", "", r.task), make("small", "", `${NAME[r.state] || r.state}, ${r.at.slice(0, 16).replace("T", " ")} UTC`)); b.onclick = () => { open(r.id); out.scrollIntoView({ block: "center" }); }; return b; }));
      return a;
    };
    const open = async id => {
      cur = id; clearTimeout(timer); const mine = ++seen;
      try { const r = await call("/" + id); if (mine !== seen) return; msg.textContent = ""; paint(r); if (live(r)) timer = setTimeout(() => open(id), 3000); else refresh().catch(() => {}); }
      catch (e) { if (mine !== seen) return; msg.textContent = e.message; if (!e.status || e.status >= 500) timer = setTimeout(() => open(id), 6000); }
    };
    form.onsubmit = async e => {
      e.preventDefault(); if (!signed) { $("button[data-wallet]").click(); return; }
      go.disabled = true; msg.textContent = "Starting…";
      try { const r = await call("", "POST", Object.fromEntries(new FormData(form))); msg.textContent = ""; form.reset(); paint(r); await refresh(); open(r.id); }
      catch (x) { msg.textContent = x.message; go.disabled = false; }
    };
    $("[data-stop]", out).onclick = async () => { try { msg.textContent = (await call(`/${cur}/stop`, "POST")).message; } catch (x) { msg.textContent = x.message; } };
    $("[data-del]", out).onclick = async () => { try { await call("/" + cur, "DELETE"); clearTimeout(timer); seen++; out.hidden = true; msg.textContent = "The run was deleted."; await refresh(); } catch (x) { msg.textContent = x.message; } };
    join.onclick = () => $("button[data-wallet]").click();
    document.addEventListener("spawnix:wallet", async ({ detail: s }) => {
      const now = s.state === "on"; if (now === signed) return; signed = now; join.hidden = now;
      if (!now) { clearTimeout(timer); seen++; out.hidden = true; $("[data-past]", el).hidden = true; info.textContent = "Sign in with a wallet to start a run."; go.disabled = false; return; }
      try { const a = await refresh(), r = a.runs.find(x => "#" + x.id === location.hash) || a.runs.find(live); if (r) open(r.id); } catch (x) { msg.textContent = x.message; }
    });
    fetch("/api/runs/open").then(r => r.json()).then(a => { if (!a.open) { info.textContent = "Runs are closed at the moment."; go.disabled = true; } }, () => {});
  }

  function header() {
    const hd = $(".hd"), cta = $("#herocta"); if (!hd) return;
    const s = () => { hd.classList.toggle("on", scrollY > 12); hd.classList.toggle("quiet", cta ? cta.getBoundingClientRect().bottom > 80 : scrollY < 12); };
    on(window, "scroll", s, { passive: true }); s();
  }

  /* hero lanes: steps done once, then the steps that repeat for each copy */
  function demo(el) {
    const D = JSON.parse($("script", el).textContent), box = $(".lanes", el), note = $(".note", el), STEP = .75; let rows = [], k = 0, t = 0;
    const at = (r, f) => r.dot.style.transform = `translateX(${f * (r.tr.clientWidth - 12)}px)`;
    const done = r => { r.ct.textContent = ++r.n; r.un.textContent = r.n === 1 ? "time" : "times"; at(r, 1); };
    const pick = i => {
      const d = D.tabs[i]; k = t = 0; note.textContent = d.note + " " + D.foot;
      $$(".tabs button", el).forEach((b, j) => b.setAttribute("aria-pressed", i === j));
      box.innerHTML = d.steps.map(([n, each]) => `<div class="lane${each ? " us" : ""}"><span class="nm">${n}<\/span><span>${each ? "each run" : "once"}<\/span><span class="trk"><i><\/i><\/span><span class="ct">0<\/span><span class="un">times<\/span><\/div>`).join("");
      rows = $$(".lane", box).map((r, j) => ({ each: d.steps[j][1], dot: $("i", r), tr: $(".trk", r), ct: $(".ct", r), un: $(".un", r), n: 0 }));
      if (still) rows.forEach(done);
    };
    $$(".tabs button", el).forEach((b, i) => b.onclick = () => pick(i)); pick(0);
    if (!still) loop(el, d => { t += d / 1000;
      if (t >= STEP) { t = 0; done(rows[k]); if (++k === rows.length) { k = rows.findIndex(r => r.each); rows.slice(k).forEach(r => at(r, 0)); } }
      at(rows[k], t / STEP); });
  }

  /* 1 install against 20 */
  function race(el) {
    const [a, b] = $$(".bar i", el), A = +el.dataset.a, B = +el.dataset.b, full = 90, em = $("em", $(".g", el)); let t = 0, wait = 0;
    const mk = $(".mark", el), place = () => { const x = $(".bar", el); mk.style.left = x.offsetLeft + x.clientWidth * A / full + "px"; em.style.left = `calc(${A / full * 100}% + 10px)`; };
    place(); on(window, "resize", place);
    const draw = () => { a.style.width = Math.min(t, A) / full * 100 + "%"; b.style.width = Math.min(t, B) / full * 100 + "%"; el.classList.toggle("done1", t >= A); el.classList.toggle("done2", t >= B); };
    if (still) { t = 99; return draw(); }
    loop(el, d => { if (t >= B) { if ((wait += d) > 4500) { t = wait = 0; } else return; } t += d / 1000 * 16; draw(); });
  }

  /* stacked cards */
  function stack(el) {
    const cs = $$(".uc", el), head = $(".uh", el.parentNode), last = cs[cs.length - 1];
    const f = () => { const tops = cs.map(c => c.offsetTop), h = cs[0].parentNode.getBoundingClientRect().top;
      cs.forEach((c, i) => { let k = 0; for (let j = i + 1; j < cs.length; j++) { const gap = tops[j] - tops[i], H = c.offsetHeight; k += Math.max(0, Math.min(1, 1 - (gap - 15 * (j - i)) / H)); }
        c.style.transform = still ? "" : `scale(${1 - k * .013})`; [...c.children].forEach(x => x.style.opacity = Math.max(0, 1 - k * 1.05)); c.style.borderColor = k > .02 ? "#1d4a16" : ""; });
      if (getComputedStyle(head).position === "sticky") head.style.transform = `translateY(${Math.min(0, el.getBoundingClientRect().bottom - last.offsetHeight - parseFloat(getComputedStyle(last).top))}px)`; };
    on(window, "scroll", f, { passive: true }); on(window, "resize", f); f();
  }
  function events(el) {
    const L = JSON.parse(el.dataset.ev); let i = 0;
    const add = () => { if (i >= L.length + 2) { el.innerHTML = ""; i = 0; } const e = L[i++]; if (e) { const d = document.createElement("div"); d.className = "ev " + e[0]; d.textContent = e[1]; const m = document.createElement("em"); m.textContent = e[2]; d.append(m); el.prepend(d); } };
    if (still) { L.forEach(add); return; } add(); every(el, 1300, add);
  }
  function agents(el) { const n = ["claude", "codex", "opencode"]; let i = 0; every(el, 2600, () => el.textContent = n[i = (i + 1) % 3]); }
  function forks(el) {
    const s = $("svg", el), cells = []; let h = "";
    for (let r = 0; r < 10; r++) { const y = 6 + r * 15; h += `<path d="M58 78 L120 ${y + 4}" stroke="#444" stroke-width=".7"/><rect data-h x="120" y="${y}" width="8" height="8" fill="#222"/>`; for (let c = 0; c < 10; c++) h += `<rect data-c x="${138 + c * 11}" y="${y}" width="8" height="8" fill="#1b1b1b"/>`; }
    s.innerHTML = h + `<rect x="50" y="73" width="10" height="10" fill="#39ff14"/><text x="36" y="98">snapshot<\/text><rect x="290" y="6" width="9" height="143" fill="#1a1a1a"/><rect data-m x="290" y="149" width="9" height="0" fill="#bbb"/><path d="M286 22h17" stroke="#39ff14"/><text x="308" y="25" style="fill:#39ff14">cap $120<\/text><text data-v x="308" y="152">$0<\/text>`;
    const H = $$("[data-h]", s), C = $$("[data-c]", s), m = $("[data-m]", s), v = $("[data-v]", s), w = $(".bt2 span", el), bad = [15, 47, 72]; let t = 0;
    const draw = () => { H.forEach((r, i) => r.setAttribute("fill", t > .3 + i * .05 ? "#39ff14" : "#222"));
      C.forEach((r, i) => { const born = .7 + (i % 10) * .07, fin = 1.8 + ((i * 37) % 100) / 32; r.setAttribute("fill", t < born ? "#1b1b1b" : t < fin ? "#666" : bad.includes(i) ? "#d9a441" : "#e2e2e2"); });
      const p = Math.max(0, Math.min(1, (t - 1) / 4)), hh = p * 100; m.setAttribute("height", hh); m.setAttribute("y", 149 - hh); v.setAttribute("y", 152 - hh); v.textContent = "$" + Math.round(p * 84); w.style.opacity = t > 5 ? 1 : 0; };
    if (still) { t = 9; return draw(); } loop(el, d => { t += d / 1000; if (t > 9) t = 0; draw(); });
  }

  /* glass cube */
  function cube(el) {
    const c = $(".cube", el), F = $$(".f", c), B = $$(".sl button", el), w = $(".cubew", el);
    const to = [[-14, -26], [-14, -116], [-14, 154], [-14, 64], [-68, -26], [58, -26]]; // rotation that brings each face forward
    let i = 0, x = -14, y = -26, hold = 0, drag = null, tw = 0;
    const go = k => { i = k; F.forEach((f, j) => f.classList.toggle("a", j === k)); B.forEach((b, j) => b.setAttribute("aria-expanded", j === k)); };
    B.forEach((b, k) => b.onclick = () => { go(k); hold = -9000; }); go(0);
    w.onpointerdown = e => { drag = [e.clientX, e.clientY]; w.setPointerCapture(e.pointerId); };
    w.onpointermove = e => { if (!drag) return; y += (e.clientX - drag[0]) * .5; x = Math.max(-80, Math.min(80, x - (e.clientY - drag[1]) * .5)); drag = [e.clientX, e.clientY]; hold = -4000; };
    w.onpointerup = w.onpointercancel = () => drag = null;
    loop(el, d => { hold += d; tw += d; if (hold > 4200 && !still) { hold = 0; go((i + 1) % 6); }
      if (!drag) { const e = 1 - Math.exp(-d / 420), g = to[i]; let dy = (g[1] + (still ? 0 : Math.sin(tw / 1700) * 7) - y) % 360; if (dy > 180) dy -= 360; if (dy < -180) dy += 360; y += dy * e; x += (g[0] - x) * e; }
      c.style.transform = `rotateX(${x}deg) rotateY(${y}deg)`; });
  }

  /* pricing */
  function pricing(el) {
    const D = JSON.parse($("script", el).textContent), S = D.sizes, sz = $("#p-size"), n = $("#p-n"), h = $("#p-h"), nt = $("#p-nt"), ht = $("#p-ht");
    const MON = 730 * 60, num = v => Math.round(v).toLocaleString("en-US"), fill = r => r.style.setProperty("--p", (r.value - r.min) / (r.max - r.min) * 100 + "%");
    let runs = 2000, min = 30, shown = 0, goal = 0, rate = 0;
    const nice = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
    const dur = m => m < 60 ? Math.round(m) + " min" : m >= MON ? "24/7" : +(m / 60).toFixed(m < 600 ? 1 : 0) + " h";
    const parse = s => { s = s.trim().toLowerCase(); if (/24\s*\/\s*7/.test(s)) return MON; const v = parseFloat(s); if (!(v > 0)) return null; return Math.min(MON, Math.max(1, /h/.test(s) ? v * 60 : /d/.test(s) ? v * 1440 : v)); };
    const show = () => { const s = S[sz.value], hrs = runs * min / 60, cost = hrs * (rate = s[1] * D.v + s[2] * D.g); goal = cost;
      n.value = Math.log10(runs) / 6 * 1000; h.value = Math.log(min) / Math.log(MON) * 1000; [sz, n, h].forEach(fill);
      $("#p-sl").innerHTML = `<b>${s[0]}<\/b>${s[1]} vCPU · ${s[2]} GiB`; if (document.activeElement !== nt) nt.value = num(runs); if (document.activeElement !== ht) ht.value = dur(min);
      $("#p-sum").innerHTML = `${num(runs)} × ${dur(min)} = <b>${num(hrs)} sandbox hours<\/b> a month`; $("#p-hrs").textContent = num(hrs) + " sandbox hours"; };
    sz.oninput = show; n.oninput = () => { runs = nice(10 ** (n.value / 1000 * 6)); show(); }; h.oninput = () => { const m = Math.exp(h.value / 1000 * Math.log(MON)); min = m > MON * .98 ? MON : m < 60 ? Math.round(m) : Math.round(m / 30) * 30; show(); };
    nt.onchange = () => { const v = +nt.value.replace(/[^\d]/g, ""); if (v) runs = Math.min(1e6, v); nt.blur(); show(); }; ht.onchange = () => { const v = parse(ht.value); if (v) min = v; ht.blur(); show(); };
    [nt, ht].forEach(i => i.onkeydown = e => { if (e.key === "Enter") i.blur(); }); show(); shown = goal;
    const amt = $("#p-amt"), put = () => amt.textContent = "$" + (shown < 100 ? shown.toFixed(2) : num(shown)); put();
    const seg = $$(".seg button", el), P = $$(".pc", el); seg.forEach((b, i) => b.onclick = () => { seg.forEach((x, j) => x.setAttribute("aria-pressed", i === j)); P.forEach((x, j) => x.hidden = i !== j); });
    const R = $$(".r5 div", el).map((r, i) => ({ i: $("i", r), e: $("em", r), h: D.use[i] }));
    loop(el, d => { if (shown !== goal) { shown += (goal - shown) * (1 - Math.exp(-d / 90)); if (Math.abs(goal - shown) < Math.max(.004, goal * .0005)) shown = goal; put(); }
      for (const r of R) { r.i.style.width = r.h / D.use[3] * 100 + "%"; const m = r.h * rate; r.e.textContent = "$" + (m < 10 ? m.toFixed(2) : num(m)); } });
  }

  function faq(el) {
    const Q = JSON.parse($("script", el).textContent), box = $(".fb", el), nav = $(".rom", el), R = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"], N = Math.ceil(Q.length / 6);
    nav.innerHTML = R.slice(0, N).map((r, i) => `<button aria-label="Questions page ${i + 1}">${r}<\/button>`).join("");
    const go = k => { [...nav.children].forEach((b, i) => i === k ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")); box.innerHTML = Q.slice(k * 6, k * 6 + 6).map(([q, a], i) => `<details class="qa" style="--i:${i}"><summary>${q}<\/summary><p>${a}<\/p><\/details>`).join(""); };
    [...nav.children].forEach((b, i) => b.onclick = () => go(i)); go(0);
  }

  /* brilliant-cut diamond, ray traced through its 57 facets */
  function diamond(el) {
    const cv = $("canvas", el), gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
    const P = [], rad = Math.PI / 180, add = (ang, az, d, up) => { const s = Math.sin(ang * rad), c = Math.cos(ang * rad); P.push(s * Math.cos(az * rad), up * c, s * Math.sin(az * rad), d); };
    const T = .3; P.push(0, 1, 0, T);
    for (let i = 0; i < 8; i++) { add(34.5, i * 45, Math.sin(34.5 * rad), 1); add(20, i * 45 + 22.5, Math.sin(20 * rad) * .526 + Math.cos(20 * rad) * T, 1); add(41, i * 45 + 11.25, Math.sin(41 * rad) * .985, 1); add(41, i * 45 - 11.25, Math.sin(41 * rad) * .985, 1); add(40.8, i * 45, Math.sin(40.8 * rad), -1); add(42.4, i * 45 + 11.25, Math.sin(42.4 * rad) * .985, -1); add(42.4, i * 45 - 11.25, Math.sin(42.4 * rad) * .985, -1); }
    const N = P.length / 4, fs = `precision highp float;uniform vec4 P[${N}];uniform vec2 R;uniform mat3 M;uniform float T;
float bx(vec3 d,vec3 c,vec3 u,vec3 v,vec2 s){float k=dot(d,c);if(k<=0.)return 0.;vec3 q=d/k;vec2 a=abs(vec2(dot(q,u),dot(q,v)));return smoothstep(s.x+.05,s.x,a.x)*smoothstep(s.y+.05,s.y,a.y);}
float env(vec3 d){float e=.03+.12*max(0.,d.y);
e+=2.6*bx(d,normalize(vec3(.35,.9,.4)),normalize(vec3(1.,-.38,0.)),vec3(0.,-.4,.9),vec2(.42,.3));
e+=1.7*bx(d,normalize(vec3(-.9,.35,.3)),vec3(0.,1.,0.),normalize(vec3(.3,0.,.9)),vec2(.5,.13));
e+=1.5*bx(d,normalize(vec3(.9,-.1,.5)),vec3(0.,1.,0.),normalize(vec3(-.5,0.,.9)),vec2(.6,.1));
e+=1.1*bx(d,normalize(vec3(-.2,-.5,.85)),vec3(1.,0.,0.),vec3(0.,.86,.5),vec2(.16,.16));
e+=.9*bx(d,normalize(vec3(.1,.3,-1.)),vec3(1.,0.,0.),vec3(0.,1.,0.),vec2(.55,.12));return e;}
float tr(vec3 o,vec3 d,float n){float a=1.,s=0.;for(int b=0;b<6;b++){float t=1e3;vec3 m=vec3(0.,1.,0.);for(int i=0;i<${N};i++){float k=dot(P[i].xyz,d);if(k>1e-4){float q=(P[i].w-dot(P[i].xyz,o))/k;if(q<t&&q>-1e-3){t=q;m=P[i].xyz;}}}
o+=d*max(t,0.);float c=dot(d,m),k=1.-n*n*(1.-c*c);if(k>0.){float r0=(n-1.)/(n+1.);r0*=r0;float f=r0+(1.-r0)*pow(1.-sqrt(k),5.);s+=a*(1.-f)*env(M*normalize(n*d+(sqrt(k)-n*c)*m));a*=f;if(a<.02)break;}d=reflect(d,m);o-=m*1e-4;a*=.985;}return s;}
vec4 px(vec2 p){vec3 o=vec3(0.,-.02,5.2)*M,d=normalize(vec3(p*.262,-1.))*M;o+=vec3(0.,-.28,0.);float a=-1e3,z=1e3;vec3 m=vec3(0.);for(int i=0;i<${N};i++){float k=dot(P[i].xyz,d),q=(P[i].w-dot(P[i].xyz,o))/k;if(k<0.){if(q>a){a=q;m=P[i].xyz;}}else z=min(z,q);}if(a>z)return vec4(0.);
vec3 h=o+d*a-m*1e-4;float c=-dot(d,m),f=.17+.83*pow(1.-c,5.);vec3 r=vec3(tr(h,refract(d,m,1./2.385),2.385),tr(h,refract(d,m,1./2.42),2.42),tr(h,refract(d,m,1./2.475),2.475));vec3 q=r*(1.-f)+f*env(M*reflect(d,m));q=1.-exp(-q*1.9);return vec4(q,1.);}
void main(){vec2 p=(gl_FragCoord.xy*2.-R)/R.y;vec4 c=px(p);gl_FragColor=c;}`;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "a"), 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(pr, n), uR = U("R"), uM = U("M"); gl.uniform4fv(U("P"), new Float32Array(P));
    let q = Math.min(devicePixelRatio || 1, 2), slow = 0, spin = .6, vel = 0, drag = null;
    cv.onpointerdown = e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (drag !== null) { vel = (e.clientX - drag) * .01; spin += vel; drag = e.clientX; } }; cv.onpointerup = cv.onpointercancel = () => drag = null;
    loop(el, (d, n) => {
      if (d > 34) { if (++slow > 12 && q > .7) { q *= .75; slow = 0; } } else slow = Math.max(0, slow - .5); // drop resolution on slow phones
      const w = Math.round(cv.clientWidth * q); if (cv.width !== w) { cv.width = cv.height = w; gl.viewport(0, 0, w, w); }
      if (!still && drag === null) { spin += d * .00035 + vel; vel *= .94; }
      const tx = .2 + Math.sin(n / 3100) * .1 * !still, tz = -.36, cy = Math.cos(spin), sy = Math.sin(spin), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz);
      // M = Rz * Rx * Ry, column-major
      const Y = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], X = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]], Z = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul = (a, b) => a.map(r => b[0].map((_, j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])), M = mul(Z, mul(X, Y));
      gl.uniformMatrix3fv(uM, false, [M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]]); gl.uniform2f(uR, w, w); gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  /* footer: suspension bridge at night, drawn from scratch */
  function bridge(cv) {
    const x = cv.getContext("2d"); let W, H, lights = [], base;
    const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
    const build = () => {
      const D = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; if (!W) return; cv.width = W * D; cv.height = H * D; base = document.createElement("canvas"); base.width = cv.width; base.height = cv.height;
      const g = base.getContext("2d"), r = rnd(77); g.scale(D, D); lights = [];
      const small = W < 700, hz = H * (small ? .74 : .7), f = small ? W * 1.15 : Math.min(W * .62, H * 1.3), ox = W * (small ? .5 : .62);
      const pj = (a, b, c) => { const X = a * .8 + c * .6 - 6, Z = -a * .6 + c * .8 + 52; return [ox + X / Z * f, hz - (b - 3) / Z * f, f / Z]; }; // a: along the deck, b: height, c: across
      let k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, "#0000"); k.addColorStop(.42, "#010b01"); k.addColorStop(.69, "#0a3a07"); k.addColorStop(.72, "#062304"); k.addColorStop(1, "#010801"); g.fillStyle = k; g.fillRect(0, 0, W, H);
      // hills and far shore
      [[.05, "#072605", 3], [.028, "#041803", 9]].forEach(([h, c, s]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, hz); for (let i = 0; i <= W; i += 6) g.lineTo(i, hz - H * h * (.45 + .35 * Math.sin(i / W * 7 + s) + .2 * Math.sin(i / W * 19 + s * 2))); g.lineTo(W, hz); g.fill(); });
      for (let i = 0; i < W / 5; i++) { const a = r() * W, b = hz - r() * r() * H * .03; g.fillStyle = `rgba(90,255,60,${.15 + r() * .5})`; g.fillRect(a, b, 1.3, 1.3); g.fillStyle = `rgba(57,255,20,${r() * .09})`; g.fillRect(a - 1, hz + 3, 2.4, H * .05 + r() * H * .13); }
      for (let i = 0; i < 420; i++) { const y = hz + 4 + r() ** 1.6 * (H - hz), l = 8 + (y - hz) * .5 * r(); g.fillStyle = `rgba(57,255,20,${.02 + r() * .05})`; g.fillRect(r() * W, y, l, 1); }
      const line = (p, q, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }, quad = (P, c) => { g.fillStyle = c; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill(); };
      const T = [-34, 22], top = 27, dk = 6.5, sag = a => { if (a < T[0]) return top - (T[0] - a) * .62; if (a > T[1]) return top - (a - T[1]) * .62; const u = (a - (T[0] + T[1]) / 2) / ((T[1] - T[0]) / 2); return dk + 1.6 + (top - dk - 1.6) * u * u; };
      const side = c => { const lo = -64, hi = 46; let pv; for (let a = lo; a <= hi; a += 1) { const h = sag(a); if (h < dk) { pv = null; continue; } const p = pj(a, h, c); if (pv) line(pv, p, Math.max(.7, p[2] * .1), "#1d6c12"); pv = p; if (a % 2 === 0) line(p, pj(a, dk, c), Math.max(.4, p[2] * .035), "rgba(50,150,34,.4)"); if (a % 6 === 0) lights.push([p[0], p[1], Math.max(.7, p[2] * .07), r() * 6]); } };
      const tower = a => { const leg = c => { const w = 1.15; for (const [y0, y1, s] of [[-3, 9, 1.25], [9, 18, 1.08], [18, top + .6, .92]]) { const q = w * s; quad([pj(a - q, y0, c - q), pj(a + q, y0, c - q), pj(a + q, y1, c - q), pj(a - q, y1, c - q)], "#0a2f07"); quad([pj(a + q, y0, c - q), pj(a + q, y0, c + q), pj(a + q, y1, c + q), pj(a + q, y1, c - q)], "#061d04"); line(pj(a - q, y0, c - q), pj(a - q, y1, c - q), 1, "#2f8f20"); line(pj(a, y0, c - q), pj(a, y1, c - q), .7, "#1a5a11"); } };
        leg(5); for (const y of [11, 16.5, 21.5, 25.6]) { quad([pj(a, y, -5), pj(a, y, 5), pj(a, y + 1.9, 5), pj(a, y + 1.9, -5)], "#0c3a08"); line(pj(a, y + 1.9, -5), pj(a, y + 1.9, 5), 1, "#2f8f20"); } leg(-5); const p = pj(a, top + 1.4, 0); lights.push([p[0], p[1], Math.max(1.2, p[2] * .13), 0]); };
      const deck = () => { quad([pj(-64, dk, -5), pj(46, dk, -5), pj(46, dk - 1.5, -5), pj(-64, dk - 1.5, -5)], "#0a2c07"); quad([pj(-64, dk, 5), pj(46, dk, 5), pj(46, dk, -5), pj(-64, dk, -5)], "#0e3f09"); for (let a = -64; a < 46; a += 2) { line(pj(a, dk, -5), pj(a + 1, dk - 1.5, -5), .7, "#1d6a13"); line(pj(a + 1, dk - 1.5, -5), pj(a + 2, dk, -5), .7, "#1d6a13"); if (a % 4 === 0) for (const c of [-4, 4]) { const p = pj(a, dk + 1, c); lights.push([p[0], p[1], Math.max(.6, p[2] * .055), r() * 6]); } } line(pj(-64, dk, -5), pj(46, dk, -5), 1.4, "#3bb527"); };
      side(5); T.forEach(a => { if (a < 0) tower(a); }); deck(); tower(T[1]); side(-5);
      k = g.createLinearGradient(0, hz - H * .12, 0, hz + H * .05); k.addColorStop(0, "#0000"); k.addColorStop(.7, "rgba(40,190,20,.16)"); k.addColorStop(1, "#0000"); g.fillStyle = k; g.fillRect(0, 0, W, H);
      for (let i = 0; i < W * H / 60; i++) { g.fillStyle = `rgba(120,255,90,${r() * .05})`; g.fillRect(r() * W, r() * H, 1, 1); }
      g.globalCompositeOperation = "destination-in"; k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, "#0000"); k.addColorStop(.35, "#0009"); k.addColorStop(.6, "#000d"); k.addColorStop(1, "#0006"); g.fillStyle = k; g.fillRect(0, 0, W, H);
    };
    let t = 0; const draw = () => { if (!W) return; const D = cv.width / W; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(base, 0, 0); x.scale(D, D); x.globalCompositeOperation = "lighter"; for (const [a, b, s, p] of lights) { const o = .55 + .35 * Math.sin(t * 1.3 + p), g = x.createRadialGradient(a, b, 0, a, b, s * 4.5); g.addColorStop(0, `rgba(150,255,120,${o})`); g.addColorStop(.25, `rgba(57,255,20,${o * .45})`); g.addColorStop(1, "#39ff1400"); x.fillStyle = g; x.fillRect(a - s * 5, b - s * 5, s * 10, s * 10); } x.globalCompositeOperation = "source-over"; };
    const ro = new ResizeObserver(() => { build(); draw(); }); ro.observe(cv); off.push(() => ro.disconnect());
    if (!still) every(cv, 70, () => { t += .07; draw(); });
  }

  function filter(el) { const b = $$("button", el), rows = $$("[data-cat]"); b.forEach(x => x.onclick = () => { b.forEach(y => y.setAttribute("aria-pressed", x === y)); rows.forEach(r => r.hidden = x.dataset.f !== "All" && r.dataset.cat !== x.dataset.f); rows.forEach(r => r.style.display = r.hidden ? "none" : ""); }); }

  function console_(el) {
    const T = $$("[role=tab]", el), P = $$("[role=tabpanel]", el), pick = i => { T.forEach((t, j) => { t.setAttribute("aria-selected", i === j); t.tabIndex = i === j ? 0 : -1; }); P.forEach((p, j) => p.hidden = i !== j); };
    T.forEach((t, i) => { t.onclick = () => pick(i); t.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = (i + d + T.length) % T.length; pick(n); T[n].focus(); } }; });
  }

  // The logo as a machine of cubes. It builds itself, then spawns small copies that crawl off over the floor.
  function spawn3d(el) {
    const cv = $("canvas", el), gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true }), d = $(".mk path")?.getAttribute("d");
    if (!gl || !d) { el.classList.add("flat"); return; }
    // cubes: x, y, z, dark, leg weight, leg phase, seed
    const px = new Set(); for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +w; i++) px.add((+x + i) + "," + y);
    const body = (x, y) => y > 1 && y < 13 && x > 2 && x < 12 && (px.has(x + "," + y) || (y === 7) || ((y === 4 || y === 5) && [5, 6, 8, 9].includes(x)));
    const depth = (x, y) => { let k = 0; while (k < 2 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => body(x + a * (k + 1), y + b * (k + 1)))) k++; return k; };
    const V = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < 13; y++) for (let x = 0; x < 15; x++) {
      const b = body(x, y), o = px.has(x + "," + y); if (!b && !o) continue;
      const n = b ? depth(x, y) : 0, leg = !b && y > 1 ? Math.abs(x - 7) - 4 : 0, ph = (x < 7 ? 0 : Math.PI) + (y < 7 ? 0 : y === 7 ? Math.PI : 2 * Math.PI) + (y < 2 ? 1 : 0);
      for (let z = -n; z <= n; z++) { if (!o && z === n && n > 0) continue; V.push(x - 7, 6 - y, z, !o ? 1 : 0, leg, ph, rnd()); }
    }
    const count = V.length / 7, C = []; // one cube: position, normal, face uv
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * .5; n[a] = s; p[(a + 1) % 3] = u * .5; p[(a + 2) % 3] = v * .5; C.push(...p, ...n, u, v); }
    const FL = -7.6, make = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, "#version 300 es\nprecision highp float;" + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); const c = {}; return { p, u: n => c[n] ??= gl.getUniformLocation(p, n) }; };
    const cam = "uniform vec2 A;uniform float E;vec4 view(vec3 w){vec3 e=vec3(0.,E,44.);float a=atan(E+.6,44.),c=cos(a),s=sin(a);vec3 q=w-e;q=vec3(q.x,c*q.y-s*q.z,s*q.y+c*q.z);return vec4(q.x*A.x,q.y*A.y,-q.z*1.02-2.,-q.z);}";
    const cube = make(`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 f;layout(location=3)in vec4 v;layout(location=4)in vec3 g;
uniform vec3 O;uniform vec2 R;uniform float S,B,T,W,M;out vec3 N,Q;out vec2 F;out float K,H,J;${cam}
void main(){float b=clamp(B*1.7-g.z*.7,0.,1.),e=1.-pow(1.-b,3.);vec3 c=v.xyz;c.y+=sin(T*W+g.y)*g.x*.28;c.z+=cos(T*W+g.y)*g.x*.2;if(c.y>4.5)c.x+=sin(T*1.7+c.x)*(c.y-4.5)*.16;
float r=g.z*40.;vec3 far=vec3(cos(r)*(9.+g.z*16.),-7.+g.z*3.,sin(r)*(6.+g.z*9.));c=mix(far,c,e);c.y+=sin(e*3.1416)*3.*(1.-e);
vec3 q=c+p*(.94*mix(.35,1.,e));float cx=cos(R.x),sx=sin(R.x),cy=cos(R.y),sy=sin(R.y);mat3 X=mat3(1.,0.,0.,0.,cx,sx,0.,-sx,cx),Y=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy);
vec3 w=Y*(X*(q*S))+O;N=Y*(X*n);H=w.y-(${FL.toFixed(1)});if(M>.5){w.y=2.*(${FL.toFixed(1)})-w.y;}Q=w;F=f;K=v.w;J=v.y+v.z*.4;gl_Position=view(w);}`,
    `in vec3 N,Q;in vec2 F;in float K,H,J;uniform float L,M,T,P,E,Z;out vec4 o;
void main(){if(H<-.02)discard;vec3 n=normalize(N),w=Q;if(M>.5)w.y=2.*(${FL.toFixed(1)})-w.y;vec3 v=normalize(vec3(0.,E,44.)-w);vec3 l=normalize(vec3(-.35,.62,.85));float d=max(dot(n,l),0.),k=max(dot(n,normalize(vec3(.9,.1,.25))),0.),s=pow(max(dot(n,normalize(l+v)),0.),26.),r=pow(1.-max(dot(n,v),0.),2.5);
float e=smoothstep(.74,.96,max(abs(F.x),abs(F.y)));vec3 g=vec3(.2235,1.,.0784);vec3 c=g*(.12+.92*d+.22*k)+vec3(.75,1.,.7)*s*.45+g*r*.35;c=mix(c,c*.38,e*Z);
float y=mod(T*5.,34.)-9.;c+=g*exp(-pow((J-y)*1.3,2.))*.55;c+=g*P*.5;if(K>.5)c=vec3(.004,.022,.004)+g*(.015*d+P*.1);
float a=L;if(M>.5)a*=.34*exp(-H*.17);o=vec4(min(c,1.)*a,a);}`);
    const floor = make(`layout(location=0)in vec2 a;uniform float X;out vec2 q;${cam}void main(){q=a*vec2(X,26.);gl_Position=view(vec3(q.x,${FL.toFixed(1)},q.y));}`,
    `in vec2 q;uniform float T,X,G;uniform vec4 P[3];out vec4 o;void main(){vec2 c=q/2.6,w=fwidth(c),g=abs(fract(c-.5)-.5)/w;float l=max(1.-min(g.x,1.),1.-min(g.y,1.));float f=smoothstep(1.,.45,abs(q.x)/X)*smoothstep(26.,10.,abs(q.y));
float r=length(q*vec2(1.,1.15)),a=l*.32*f;a+=exp(-r*r/70.)*.2*G;for(int i=0;i<3;i++){float t=P[i].z;if(t<1.){vec2 z=abs(q-P[i].xy);float m=max(z.x,z.y),e=t*22.;a+=exp(-pow((m-e)*1.1,2.))*(1.-t)*.6*f+l*smoothstep(e+1.,e,m)*(1.-t)*.35*f;}}a=min(a,1.);o=vec4(vec3(.2235,1.,.0784)*a,a);}`);
    const buf = (arr, loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); loc(); }, at = (i, n, st, o, dv) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, o * 4); if (dv) gl.vertexAttribDivisor(i, 1); };
    const vaC = gl.createVertexArray(); gl.bindVertexArray(vaC); buf(C, () => { at(0, 3, 8, 0); at(1, 3, 8, 3); at(2, 2, 8, 6); }); buf(V, () => { at(3, 4, 7, 0, 1); at(4, 3, 7, 4, 1); });
    const vaF = gl.createVertexArray(); gl.bindVertexArray(vaF); buf([-1, -1, 1, -1, -1, 1, 1, 1], () => at(0, 2, 2, 0));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let t = still ? 20 : 0, q = Math.min(devicePixelRatio || 1, 2), slow = 0, side = 1, next = 3.1, kick = 0, yaw = 0, pull = 0, drag = null, mx = 0, my = 0, minis = [], pulses = [];
    const spawn = () => { if (minis.length > 7) return; minis.push({ s: side, b: t, z: 1 + Math.random() * 6, v: 3.2 + Math.random() * 1.6 }); pulses.push(t); if (pulses.length > 3) pulses.shift(); side = -side; kick = 1; };
    let x0 = 0;
    cv.onpointerdown = e => { drag = x0 = e.clientX; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { const r = cv.getBoundingClientRect(); if (e.pointerType === "mouse") { mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; } if (drag !== null) { pull += (e.clientX - drag) * .012; drag = e.clientX; } };
    cv.onpointerup = e => { if (drag !== null && Math.abs(e.clientX - x0) < 6 && t > 2) spawn(); drag = null; }; cv.onpointercancel = () => drag = null; cv.onpointerleave = () => { mx = my = 0; };
    const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const frame = ms => {
      const w = Math.round(cv.clientWidth * q), h = Math.round(cv.clientHeight * q); if (!w) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);
      const f = 44 / 9.7, asp = w / h, X = 9.7 * asp + 6, E = 9 - my * 2, list = [];
      const turn = t < 1.4 ? 0 : Math.sin((t - 1.4) * .7) * .55; yaw += (turn + mx * .35 + pull - yaw) * Math.min(1, ms * .006); if (drag === null) pull *= Math.exp(-ms * .0012);
      const flip = still ? 0 : (t % 14 > 11.5 ? ease(Math.min(1, (t % 14 - 11.5) / 2)) * Math.PI * 2 : 0);
      list.push({ o: [0, .5 + Math.sin(t * 1.3) * .32, 0], r: [.05, still ? -.5 : yaw + flip], s: 1 + kick * .035, b: Math.min(1, t / 1.5), w: 2.2, l: 1, p: kick });
      for (const m of minis) {
        const a = Math.min(1, (t - m.b) / 1.25), k = ease(a), run = Math.max(0, t - m.b - 1.25), x = m.s * (3 + k * (Math.min(9.5, (X - 6) * .6) - 3) + run * m.v), far = Math.max(0, Math.min(1, (X - 3 - Math.abs(x)) / 4)); m.dead = far <= 0 && a === 1;
        list.push({ o: [x, .5 * (1 - k) + (FL + 1.75) * k + Math.sin(a * Math.PI) * 2.6 + (a === 1 ? Math.abs(Math.sin(run * 7)) * .55 : 0), -5 * (1 - k) + m.z * k], r: [0, m.s * .6 * k + yaw * (1 - k)], s: .8 - .52 * k, b: 1, w: 14, l: Math.min(1, a * 5) * far, p: (1 - a) * .8 });
      }
      minis = minis.filter(m => !m.dead);
      gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.useProgram(floor.p); gl.uniform2f(floor.u("A"), f / asp, f); gl.uniform1f(floor.u("E"), E); gl.uniform1f(floor.u("X"), X); gl.uniform1f(floor.u("T"), t); gl.uniform1f(floor.u("G"), Math.min(1, t)); const P = []; for (let i = 0; i < 3; i++) P.push(0, 0, pulses[i] === undefined ? 1 : Math.min(1, (t - pulses[i]) / 1.8), 0); gl.uniform4fv(floor.u("P"), P); gl.bindVertexArray(vaF); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST); gl.useProgram(cube.p); gl.bindVertexArray(vaC); gl.uniform2f(cube.u("A"), f / asp, f); gl.uniform1f(cube.u("E"), E); gl.uniform1f(cube.u("T"), t);
      for (const mir of [1, 0]) { if (!mir) gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(cube.u("M"), mir); for (const i of list) { gl.uniform3fv(cube.u("O"), i.o); gl.uniform2fv(cube.u("R"), i.r); gl.uniform1f(cube.u("S"), i.s); gl.uniform1f(cube.u("Z"), i.s < .5 ? .4 : 1); gl.uniform1f(cube.u("B"), i.b); gl.uniform1f(cube.u("W"), i.w); gl.uniform1f(cube.u("L"), i.l); gl.uniform1f(cube.u("P"), i.p); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count); } }
    };
    off.push(() => gl.getExtension("WEBGL_lose_context")?.loseContext());
    if (still) { const once = () => frame(16); once(); on(window, "resize", once); return; }
    loop(el, ms => { if (ms > 34) { if (++slow > 14 && q > .8) { q *= .8; slow = 0; } } else slow = Math.max(0, slow - .5); t += ms / 1000; kick *= Math.exp(-ms * .005); if (t > next) { spawn(); next = t + 2.5; } frame(ms); });
  }

  /* the page /console */
  function panel(el) {
    const msg = $(".msg", el), inn = $("[data-in-view]", el), out = $("[data-out-view]", el), fresh = $("[data-new]", el), form = $(".kf", el); let signed = false;
    const row = (...cells) => { const tr = make("tr"); cells.forEach(c => { const td = make("td"); typeof c === "string" ? td.textContent = c : td.append(c); tr.append(td); }); return tr; };
    const keys = async () => {
      const a = await ask("/api/keys"); $("[data-nokeys]", el).hidden = !!a.keys.length;
      $("[data-keys]", el).replaceChildren(...a.keys.map(k => { const b = make("button", "mini", "Revoke"); let sure = false; b.setAttribute("aria-label", "Revoke " + k.name);
        b.onclick = async () => { if (!sure) { sure = true; b.textContent = "Sure?"; setTimeout(() => { sure = false; b.textContent = "Revoke"; }, 4000); return; } try { msg.textContent = (await ask("/api/keys/" + k.id, "DELETE")).message; fresh.hidden = true; await keys(); } catch (x) { msg.textContent = x.message; } };
        return row(k.name, "spx_…" + k.tail, when(k.at), k.used ? when(k.used) : "Never", b); }));
    };
    const load = async () => {
      const a = await ask("/api/runs"); $("[data-left]", el).textContent = a.left; $("[data-of]", el).textContent = `of ${a.perDay} runs`; $("[data-cap]", el).textContent = money(a.capCents); $("[data-sum]", el).textContent = money(a.runs.reduce((n, r) => n + (r.cost || 0), 0)); $("[data-none]", el).hidden = !!a.runs.length;
      $("[data-runs]", el).replaceChildren(...a.runs.map(r => { const l = make("a", "", r.id.slice(0, 12)); l.href = "/run#" + r.id; const t = make("span", "tsk", r.task); t.title = r.task; return row(l, t, NAME[r.state] || r.state, when(r.at), r.cost === null ? "" : money(r.cost)); }));
      await keys();
    };
    form.onsubmit = async e => { e.preventDefault(); const b = $("button", form); b.disabled = true; try { const k = await ask("/api/keys", "POST", Object.fromEntries(new FormData(form))); form.reset(); msg.textContent = ""; $("pre", fresh).textContent = k.key; fresh.hidden = false; await keys(); } catch (x) { msg.textContent = x.message; } b.disabled = false; };
    $("[data-join]", el).onclick = () => $("button[data-wallet]").click();
    document.addEventListener("spawnix:wallet", async ({ detail: s }) => {
      const now = s.state === "on"; if (now) $("[data-who]", el).textContent = s.address; if (now === signed) return; signed = now; msg.textContent = ""; fresh.hidden = true; $("pre", fresh).textContent = "";
      if (!now) { inn.hidden = true; out.hidden = false; return; }
      try { await load(); inn.hidden = false; out.hidden = true; } catch (x) { signed = false; msg.textContent = x.message; }
    });
  }
  /* the page /login */
  function signin(el) {
    let going = false;
    document.addEventListener("spawnix:wallet", async ({ detail: s }) => {
      if (s.state !== "on" || going) return; going = true; $("[data-say]", el).textContent = "Signed in. Opening the console…";
      // The wallet service saves the sign-in a moment after it reports it. Leaving earlier would lose it.
      await account.token().catch(() => null); await new Promise(r => setTimeout(r, 1200));
      try { localStorage.setItem("spawnix-wallet", "1"); } catch { /* storage is off */ }
      location.href = "/console";
    });
  }

  const parts = { runner, panel, signin, spawn3d, console: console_, demo, race, stack, events, agents, forks, cube, pricing, faq, diamond, bridge, filter };
  return {
    chrome, wallet, stop() { off.forEach(f => f()); off = []; },
    init() { header(); $$("[data-js]").forEach(e => { try { parts[e.dataset.js](e); } catch (x) { console.error(e.dataset.js, x); } }); $$(".pn").forEach(p => seen(p, () => p.classList.add("in"))); if (location.hash === "#request-access") $("#access")?.showModal(); },
  };
})();
FA.chrome();
FA.wallet();
FA.init();
