// We Feel Fine — six movements rendered on one canvas (Streamlit CCv2 component).
// Reimagines Harris & Kamvar's 2006 Processing applet: Madness, Murmurs, Montage,
// Mobs, Metrics, Mounds. Python passes {feelings, globalCounts, movement, mob, summary}.

const STATE = new WeakMap();
const PINK = "#ff1a75";
const WEATHER_COLORS = { sunny: "#ffd400", cloudy: "#9fd3ff", rainy: "#8a8f98", snowy: "#ffffff" };

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y - s * 0.1, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y - s * 0.1, x, y, x, y + s * 0.3);
}

function wrap(ctx, text, maxW) {
  const words = text.split(" "), lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function makeParticle(f, W, H) {
  const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 4;
  return {
    f, x: W / 2, y: H / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
    r: 1.5 + Math.sqrt(f.SENT_LEN) / 4.2, tx: null, ty: null, alpha: 1, seed: Math.random() * 1000,
  };
}

// ---------- layouts for structured movements ----------
function layoutMobs(st) {
  const { particles, W, H, mob } = st, top = 70, bottom = H - 40;
  const unknown = [];
  particles.forEach((p) => { p.tx = null; p.ty = null; p.color = p.f.COLOR; p.wobble = null; });
  if (mob === "feeling") {
    const groups = {};
    particles.forEach((p) => (groups[p.f.FEELING] ||= []).push(p));
    const rows = Object.entries(groups).sort((a, b) => b[1].length - a[1].length).slice(0, 18);
    const rowH = (bottom - top) / rows.length;
    st.labels = [];
    rows.forEach(([feel, ps], i) => {
      ps.sort((a, b) => b.f.SENT_LEN - a.f.SENT_LEN);
      const y = top + i * rowH + rowH / 2;
      st.labels.push({ text: `${feel}  ${ps.length}`, x: 20, y, color: ps[0].f.COLOR });
      ps.forEach((p, j) => { p.tx = 150 + j * Math.min(9, (W - 180) / ps.length); p.ty = y; });
    });
    particles.forEach((p) => { if (p.tx === null) { p.tx = W + 40; p.ty = H / 2; } });
    return;
  }
  st.labels = [];
  if (mob === "gender") {
    const cols = { male: W * 0.25, female: W * 0.5, unknown: W * 0.78 };
    const buckets = { male: [], female: [], unknown: [] };
    particles.forEach((p) => buckets[p.f.GENDER || "unknown"].push(p));
    for (const [g, ps] of Object.entries(buckets)) {
      const cx = cols[g], cy = H / 2 + 10;
      ps.forEach((p, i) => {
        const t = i / Math.max(ps.length, 1);
        let x, y;
        if (g === "female") { // circle + cross below
          if (t < 0.7) { const a = (t / 0.7) * Math.PI * 2; x = cx + Math.cos(a) * 90; y = cy - 50 + Math.sin(a) * 90; }
          else if (t < 0.88) { x = cx; y = cy + 40 + ((t - 0.7) / 0.18) * 110; }
          else { x = cx - 45 + ((t - 0.88) / 0.12) * 90; y = cy + 100; }
          p.color = "#ff5fa2";
        } else if (g === "male") { // circle + arrow up-right
          if (t < 0.72) { const a = (t / 0.72) * Math.PI * 2; x = cx + Math.cos(a) * 90; y = cy + 20 + Math.sin(a) * 90; }
          else if (t < 0.9) { const u = (t - 0.72) / 0.18; x = cx + 64 + u * 80; y = cy - 44 - u * 80; }
          else { const u = (t - 0.9) / 0.1; x = cx + 144 - (u < 0.5 ? u * 2 * 55 : 0); y = cy - 124 + (u >= 0.5 ? (u - 0.5) * 2 * 55 : 0); }
          p.color = "#3d7bff";
        } else { [x, y] = questionMark(cx, cy, t); }
        p.tx = x + (Math.random() - 0.5) * 8; p.ty = y + (Math.random() - 0.5) * 8;
      });
      st.labels.push({ text: `${g} · ${ps.length}`, x: cx - 40, y: H - 30, color: "#bbb" });
    }
    return;
  }
  if (mob === "age") {
    const bands = ["10s", "20s", "30s", "40s", "50s", "60s"];
    const bw = (W * 0.7) / bands.length;
    const counts = {};
    particles.forEach((p) => {
      const b = p.f.AGE_BAND;
      if (!b) { unknown.push(p); return; }
      const i = bands.indexOf(b), n = (counts[b] = (counts[b] || 0) + 1) - 1;
      const perRow = Math.floor(bw / 7) - 1;
      p.tx = 40 + i * bw + (n % perRow) * 7 + 6; p.ty = bottom - Math.floor(n / perRow) * 7;
    });
    bands.forEach((b, i) => st.labels.push({ text: `${b} · ${counts[b] || 0}`, x: 40 + i * bw + 6, y: bottom + 22, color: "#bbb" }));
    unknown.forEach((p, i) => { const [x, y] = questionMark(W * 0.86, H / 2, i / unknown.length); p.tx = x; p.ty = y; });
    return;
  }
  if (mob === "weather") {
    const types = ["sunny", "cloudy", "rainy", "snowy"];
    particles.forEach((p) => {
      const i = types.indexOf(p.f.WEATHER);
      p.color = WEATHER_COLORS[p.f.WEATHER]; p.wobble = p.f.WEATHER; p.col = (i + 0.5) * (W / 4);
    });
    types.forEach((t, i) => {
      const n = particles.filter((p) => p.f.WEATHER === t).length;
      st.labels.push({ text: `${t} · ${n}`, x: i * (W / 4) + W / 8 - 30, y: H - 24, color: WEATHER_COLORS[t] });
    });
    return;
  }
  if (mob === "location") {
    particles.forEach((p) => {
      p.tx = ((p.f.LON + 180) / 360) * (W - 40) + 20 + (Math.random() - 0.5) * 14;
      p.ty = ((90 - p.f.LAT) / 180) * (H - 110) + 70 + (Math.random() - 0.5) * 14;
    });
  }
}

function questionMark(cx, cy, t) {
  if (t < 0.6) { const a = Math.PI * 1.1 - (t / 0.6) * Math.PI * 1.6; return [cx + Math.cos(a) * 60, cy - 80 + Math.sin(a) * 60]; }
  if (t < 0.9) return [cx, cy - 20 + ((t - 0.6) / 0.3) * 70];
  const a = t * 60; return [cx + Math.cos(a) * 6, cy + 90 + Math.sin(a) * 6];
}

// ---------- per-movement drawing ----------
function drawParticle(ctx, p, color) {
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = color || p.color || p.f.COLOR;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function stepMadness(st, ctx) {
  const { particles, W, H, mouse } = st, hx = 46, hy = H - 70;
  for (const p of particles) {
    const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
    const slow = mouse.in && d < 90 ? 0.6 : 0.995; // freeze near the cursor so feelings can be caught
    p.vx *= slow; p.vy *= slow;
    const hd = Math.hypot(p.x - hx, p.y - hy);
    if (hd < 140) { p.vx += (hx - p.x) * 0.0009 - (p.y - hy) * 0.002; p.vy += (hy - p.y) * 0.0009 + (p.x - hx) * 0.002; }
    if (Math.hypot(p.vx, p.vy) < 0.25 && !(mouse.in && d < 90)) { p.vx += (Math.random() - 0.5) * 0.6; p.vy += (Math.random() - 0.5) * 0.6; }
    p.x += p.vx; p.y += p.vy;
    if (p.x < p.r || p.x > W - p.r) { p.vx *= -1; p.x = Math.max(p.r, Math.min(W - p.r, p.x)); }
    if (p.y < 40 + p.r || p.y > H - p.r) { p.vy *= -1; p.y = Math.max(40 + p.r, Math.min(H - p.r, p.y)); }
    drawParticle(ctx, p);
  }
}

function stepTargets(st, ctx) {
  const { particles, W, H, t } = st;
  for (const p of particles) {
    if (p.wobble) { // Mobs (weather): motion expresses the weather itself
      const cx = p.col, cy = H / 2 + 20;
      if (p.wobble === "sunny") { const a = t * 0.04 + p.seed; const rr = 60 + (p.seed % 40); p.tx = cx + Math.cos(a) * rr; p.ty = cy + Math.sin(a) * rr; }
      else if (p.wobble === "cloudy") { p.tx = cx + Math.sin(t * 0.01 + p.seed) * 90; p.ty = 120 + (p.seed % 300) + Math.sin(t * 0.02 + p.seed) * 10; }
      else if (p.wobble === "rainy") { p.ty = ((p.seed * 7 + t * 6) % (H - 110)) + 70; p.tx = cx + ((p.seed * 13) % 160) - 80; p.x = p.tx; p.y = p.ty; drawParticle(ctx, p); continue; }
      else { p.tx = cx + ((p.seed * 13) % 160) - 80 + Math.sin(t * 0.03 + p.seed) * 20; p.ty = ((p.seed * 5 + t * 1.2) % (H - 110)) + 70; }
    }
    if (p.tx === null) continue;
    p.x += (p.tx - p.x) * 0.08; p.y += (p.ty - p.y) * 0.08;
    drawParticle(ctx, p);
  }
  if (st.mob === "location") { // faint graticule as the world map
    ctx.strokeStyle = "#222"; ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 30) { const x = ((lon + 180) / 360) * (W - 40) + 20; ctx.beginPath(); ctx.moveTo(x, 70); ctx.lineTo(x, H - 40); ctx.stroke(); }
    for (let lat = -60; lat <= 90; lat += 30) { const y = ((90 - lat) / 180) * (H - 110) + 70; ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(W - 20, y); ctx.stroke(); }
  }
  ctx.font = "13px Georgia, serif";
  for (const l of st.labels || []) { ctx.fillStyle = l.color; ctx.fillText(l.text, l.x, l.y + 4); }
}

function drawMurmurs(st, ctx) {
  const { W, H, t, sorted } = st;
  // one new sentence roughly every 1.8 seconds, typed letter by letter
  const idx = Math.max(10, sorted.length - 120) + Math.floor(t / 110), lineH = (H - 90) / 11;
  ctx.font = "15px Georgia, serif";
  for (let k = 0; k < 11; k++) {
    const i = idx - k; if (i < 0) break;
    const f = sorted[i % sorted.length];
    const age = t % 110, typed = k === 0 ? Math.min(f.SENTENCE.length, Math.floor(age / 1.4)) : f.SENTENCE.length;
    ctx.globalAlpha = Math.max(0.08, 1 - k * 0.09);
    const y = 76 + k * lineH;
    ctx.fillStyle = f.COLOR; ctx.beginPath(); ctx.arc(30, y - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e8e8e8";
    const text = f.SENTENCE.slice(0, typed);
    const shown = ctx.measureText(text).width > W - 80 ? wrap(ctx, text, W - 80)[0] + "…" : text;
    ctx.fillText(shown, 46, y);
    ctx.fillStyle = "#777"; ctx.font = "11px Georgia, serif";
    ctx.fillText(meta(f), 46, y + 16); ctx.font = "15px Georgia, serif";
  }
  ctx.globalAlpha = 1;
}

function meta(f) {
  const bits = [f.GENDER, f.AGE_BAND ? "in their " + f.AGE_BAND : null, f.CITY ? "in " + f.CITY : null, f.WEATHER ? "when it was " + f.WEATHER : null].filter(Boolean);
  return bits.join(", ") + "  ·  " + f.POSTED_AT;
}

function drawMontage(st, ctx) {
  const { W, H, feelings } = st;
  const tiles = feelings.slice(0, 48), cols = 8, tw = (W - 20) / cols, th = (H - 60) / 6;
  st.tiles = [];
  tiles.forEach((f, i) => {
    const x = 10 + (i % cols) * tw, y = 50 + Math.floor(i / cols) * th;
    // no photos in this dataset: each tile is a generative "photograph" of the feeling
    const g = ctx.createRadialGradient(x + tw * ((f.ID % 7) / 7), y + th * ((f.ID % 5) / 5), 4, x + tw / 2, y + th / 2, tw);
    g.addColorStop(0, f.COLOR); g.addColorStop(1, "#050505");
    ctx.fillStyle = g; ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(x + 2, y + th - 22, tw - 4, 20);
    ctx.fillStyle = "#fff"; ctx.font = "12px Georgia, serif"; ctx.fillText("i feel " + f.FEELING, x + 8, y + th - 8);
    st.tiles.push({ x, y, w: tw, h: th, f });
  });
}

function drawMetrics(st, ctx) {
  const { W, H, feelings, globalCounts } = st;
  const n = feelings.length, gTot = Object.values(globalCounts).reduce((a, b) => a + b, 0);
  const counts = {};
  feelings.forEach((f) => (counts[f.FEELING] = (counts[f.FEELING] || 0) + 1));
  const rows = Object.entries(counts)
    .map(([k, c]) => ({ k, c, exp: (globalCounts[k] / gTot) * n, color: feelings.find((f) => f.FEELING === k).COLOR }))
    .filter((r) => r.c >= 2).map((r) => ({ ...r, ratio: r.c / r.exp }))
    .sort((a, b) => b.ratio - a.ratio).slice(0, 8);
  ctx.font = "13px Georgia, serif"; ctx.fillStyle = "#999";
  ctx.fillText("Most salient feelings in this population vs. everyone (\u201chow is this group different?\u201d)", 20, 62);
  const rowH = (H - 100) / 8, maxC = Math.max(1, ...rows.map((r) => Math.max(r.c, r.exp)));
  rows.forEach((r, i) => {
    const y = 90 + i * rowH + rowH / 2;
    ctx.fillStyle = "#d0021b"; ctx.beginPath(); ctx.arc(46, y, Math.min(24, rowH / 2 - 4), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 13px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(r.ratio.toFixed(1) + "x", 46, y + 5); ctx.textAlign = "left";
    ctx.fillStyle = r.color; ctx.font = "20px Georgia, serif"; ctx.fillText(r.k, 86, y + 7);
    const bx = W * 0.42, bw = W * 0.5;
    ctx.fillStyle = r.color; ctx.fillRect(bx, y - 12, (r.c / maxC) * bw, 10);
    ctx.fillStyle = "#555"; ctx.fillRect(bx, y + 2, (r.exp / maxC) * bw, 10);
    ctx.fillStyle = "#aaa"; ctx.font = "11px Georgia, serif";
    ctx.fillText(`${r.c} here · ${r.exp.toFixed(1)} expected`, bx + (Math.max(r.c, r.exp) / maxC) * bw + 8, y + 2);
  });
  if (!rows.length) { ctx.fillStyle = "#888"; ctx.fillText("Not enough feelings in this population to compare.", 20, 120); }
}

function drawMounds(st, ctx) {
  const { W, H, globalCounts, colors, t, mouse } = st;
  const list = Object.entries(globalCounts).sort((a, b) => b[1] - a[1]);
  const max = list[0][1], base = H - 50;
  let x = 30 - st.moundScroll;
  st.moundHits = [];
  list.forEach(([k, c], i) => {
    const r = 18 + Math.sqrt(c / max) * 90;
    const cx = x + r, dx = mouse.in ? cx - mouse.x : 999;
    const bend = Math.abs(dx) < r * 1.5 ? Math.sign(dx) * (r * 1.5 - Math.abs(dx)) * 0.15 : 0;
    const jig = Math.sin(t * 0.08 + i) * (2 + st.jiggle);
    ctx.fillStyle = colors[k];
    ctx.beginPath();
    ctx.moveTo(cx - r, base);
    ctx.bezierCurveTo(cx - r, base - r * 1.2 + jig, cx - r * 0.4 + bend, base - r * 2 - jig, cx + bend, base - r * 2 + jig);
    ctx.bezierCurveTo(cx + r * 0.4 + bend, base - r * 2 - jig, cx + r, base - r * 1.2 - jig, cx + r, base);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ddd"; ctx.font = "13px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(k, cx + bend, base - r * 2 - 22);
    ctx.fillStyle = "#777"; ctx.font = "10px Georgia, serif";
    ctx.fillText(`#${i + 1} · ${c}`, cx + bend, base - r * 2 - 9); ctx.textAlign = "left";
    st.moundHits.push({ x: cx - r, w: 2 * r, k });
    x += 2 * r + 14;
  });
  st.moundWidth = x + st.moundScroll;
  st.jiggle *= 0.95;
  if (mouse.in && mouse.x > W - 60) st.moundScroll = Math.min(st.moundWidth - W + 30, st.moundScroll + 6);
  if (mouse.in && mouse.x < 60) st.moundScroll = Math.max(0, st.moundScroll - 6);
  // scrollbar representing the entire database of feelings
  const sw = W - 60, thumb = Math.max(40, (W / st.moundWidth) * sw);
  ctx.fillStyle = "#222"; ctx.fillRect(30, H - 22, sw, 6);
  ctx.fillStyle = PINK; ctx.fillRect(30 + (st.moundScroll / Math.max(1, st.moundWidth - W)) * (sw - thumb), H - 22, thumb, 6);
}

function drawCard(st, ctx) {
  const f = st.open; if (!f) return;
  const { W, H } = st, w = Math.min(560, W - 80);
  ctx.font = "20px Georgia, serif";
  const lines = wrap(ctx, f.SENTENCE, w - 40);
  const h = 70 + lines.length * 28, x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = "rgba(0,0,0,.88)"; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = f.COLOR; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "#fff";
  lines.forEach((l, i) => ctx.fillText(l, x + 20, y + 38 + i * 28));
  ctx.fillStyle = f.COLOR; ctx.font = "12px Georgia, serif";
  ctx.fillText("feeling: " + f.FEELING + "   ·   " + meta(f), x + 20, y + h - 18);
}

function drawChrome(st, ctx) {
  const { W, H } = st;
  ctx.fillStyle = "#d0021b"; ctx.fillRect(0, 0, W, 30); // the red population bar
  ctx.fillStyle = "#fff"; ctx.font = "13px Georgia, serif";
  ctx.fillText(st.summary, 12, 20);
  ctx.textAlign = "right"; ctx.fillText(st.movement.toUpperCase() + (st.movement === "mobs" ? " · " + st.mob : ""), W - 12, 20); ctx.textAlign = "left";
  if (st.movement === "madness") { ctx.save(); ctx.fillStyle = PINK; heartPath(ctx, 46, H - 92, 44); ctx.globalAlpha = 0.85; ctx.fill(); ctx.restore(); }
  if (!st.open && ["madness", "mobs"].includes(st.movement)) {
    ctx.fillStyle = "#555"; ctx.font = "11px Georgia, serif"; ctx.fillText("click any feeling", W - 110, H - 10);
  }
}

// ---------- component entry ----------
export default function (component) {
  const { data, parentElement } = component;
  const canvas = parentElement.querySelector("canvas");
  const wrapEl = parentElement.querySelector(".wff");
  let st = STATE.get(parentElement);
  if (!st) {
    st = { t: 0, mouse: { x: -999, y: -999, in: false }, particles: [], open: null, moundScroll: 0, jiggle: 0, labels: [] };
    STATE.set(parentElement, st);
    const resize = () => {
      st.W = wrapEl.clientWidth || 900; st.H = 640;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = st.W * dpr; canvas.height = st.H * dpr;
      canvas.style.width = st.W + "px"; canvas.style.height = st.H + "px";
      canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
      if (st.movement === "mobs") layoutMobs(st);
    };
    st.resize = resize;
    st.ro = new ResizeObserver(resize); st.ro.observe(wrapEl);
    resize();
    const loop = () => {
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, st.W, st.H);
      if (st.movement === "madness") stepMadness(st, ctx);
      else if (st.movement === "murmurs") drawMurmurs(st, ctx);
      else if (st.movement === "montage") drawMontage(st, ctx);
      else if (st.movement === "mobs") stepTargets(st, ctx);
      else if (st.movement === "metrics") drawMetrics(st, ctx);
      else if (st.movement === "mounds") drawMounds(st, ctx);
      drawChrome(st, ctx);
      drawCard(st, ctx);
      st.t++;
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
  }

  // re-hydrate from Python on every run (idempotent)
  const sig = JSON.stringify([data.movement, data.mob, data.feelings.length, data.feelings[0]?.ID, data.feelings.at(-1)?.ID]);
  st.feelings = data.feelings; st.globalCounts = data.globalCounts; st.colors = data.colors;
  st.summary = data.summary; st.movement = data.movement; st.mob = data.mob;
  st.sorted = [...data.feelings].sort((a, b) => (a.POSTED_AT < b.POSTED_AT ? -1 : 1));
  if (sig !== st.sig) {
    const W = st.W, H = st.H, prev = new Map(st.particles.map((p) => [p.f.ID, p]));
    st.particles = data.feelings.map((f) => { const p = prev.get(f.ID) || makeParticle(f, W, H); p.f = f; return p; });
    st.open = null; st.sig = sig;
    if (st.movement === "mobs") layoutMobs(st);
    if (st.movement === "madness") st.particles.forEach((p) => { if (Math.hypot(p.vx, p.vy) < 1) { p.vx = (Math.random() - 0.5) * 6; p.vy = (Math.random() - 0.5) * 6; } });
  }

  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.onmousemove = (e) => Object.assign(st.mouse, pos(e), { in: true });
  canvas.onmouseleave = () => (st.mouse.in = false);
  canvas.onclick = (e) => {
    const { x, y } = pos(e);
    if (st.open) { st.open = null; return; }
    if (st.movement === "montage") { const tl = (st.tiles || []).find((t) => x > t.x && x < t.x + t.w && y > t.y && y < t.y + t.h); if (tl) st.open = tl.f; return; }
    if (st.movement === "mounds") { st.jiggle = 14; return; }
    let best = null, bd = 14;
    for (const p of st.particles) { const d = Math.hypot(p.x - x, p.y - y) - p.r; if (d < bd) { bd = d; best = p; } }
    if (best) st.open = best.f;
  };

  return () => { cancelAnimationFrame(st.raf); st.ro.disconnect(); STATE.delete(parentElement); };
}
