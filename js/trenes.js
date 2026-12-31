/* ==========================================================================
   trenes.js — Texturas y materiales PBR procedurales de los trenes.
   Cada superficie se dibuja en TRES capas con el mismo trazo (albedo, relieve y brillo/rugosidad), de modo que el mapa normal y el mapa
   de brillo coinciden con lo que se ve: la pintura tiene piel de naranja, rayones y manchas de brillo; los cristales reflejan el cielo y
   la ciudad; la goma es mate y granulada; el aluminio tiene vetas; los bajos tienen mugre y óxido.
   Los mapas de relieve y brillo solo se generan en gráficos Alto y Medio (A.setPbr llama a e.custom). Sin RUN.gr(): no afecta al 1 vs 1.
   ========================================================================== */
RUN.Trains = (function () {
  const B = BABYLON, CFG = RUN.CONFIG; let A = null;
  const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const canvas = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; return cv; };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const clamp = (v) => Math.max(0, Math.min(255, v)) | 0;
  // color apagado (menos saturado, un poco más oscuro): pintura industrial, nada de colores de juguete
  function mute(h, k, f) { const [r, g, b] = hex(h), l = r * 0.3 + g * 0.59 + b * 0.11; return `rgb(${clamp((r + (l - r) * k) * f)},${clamp((g + (l - g) * k) * f)},${clamp((b + (l - b) * k) * f)})`; }
  const lin = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  const fade = (col) => col.replace(/[\d.]+\)$/, "0)");
  function blob(c, x, y, r, col) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, fade(col)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  const gray = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;

  /* Textura en capas: draw(R, {a,h,g}, W, H). a = albedo (la textura), h = relieve, g = brillo (gris = intensidad del especular). */
  function layered(name, W, H, draw, seed, aniso) {
    const S = A.lite ? 0.5 : 1, pw = Math.round(W * S), ph = Math.round(H * S);   // liviano (celulares): mitad de resolución; se dibuja en coordenadas lógicas W x H
    const sc = (c) => { if (S !== 1) c.scale(S, S); return c; };
    const tex = new B.DynamicTexture(name, { width: pw, height: ph }, A.scene, true);
    tex.anisotropicFilteringLevel = aniso || 8;
    const none = canvas(2, 2).getContext("2d");
    draw(rng(seed), { a: sc(tex.getContext()), h: none, g: none }, W, H); tex.update();
    const custom = (e) => {
      const hc = sc(canvas(pw, ph).getContext("2d")), st = new B.DynamicTexture(name + "_s", { width: pw, height: ph }, A.scene, true), nt = new B.DynamicTexture(name + "_n", { width: pw, height: ph }, A.scene, true);
      st.anisotropicFilteringLevel = nt.anisotropicFilteringLevel = 4;
      draw(rng(seed), { a: none, h: hc, g: sc(st.getContext()) }, W, H); st.update();
      const src = hc.getImageData(0, 0, pw, ph).data, hg = new Float32Array(pw * ph), nctx = nt.getContext(), im = nctx.createImageData(pw, ph), d = im.data, gain = 3;
      for (let i = 0, j = 0; i < hg.length; i++, j += 4) hg[i] = src[j] / 255;
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
        const dx = (hg[y * pw + (x + 1) % pw] - hg[y * pw + (x - 1 + pw) % pw]) * gain, dy = (hg[((y + 1) % ph) * pw + x] - hg[((y - 1 + ph) % ph) * pw + x]) * gain;
        const l = Math.hypot(dx, dy, 1), k = (y * pw + x) * 4;
        d[k] = (-dx / l * 0.5 + 0.5) * 255; d[k + 1] = (dy / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255; d[k + 3] = 255;
      }
      nctx.putImageData(im, 0, 0); nt.update();
      e.nrm = nt; e.spc = st;
    };
    return { tex, custom };
  }
  function grainAlbedo(c, W, H, amt) {
    if (W < 16 || W * H > 700000 || (c.canvas && c.canvas.width < W)) return;
    const im = c.getImageData(0, 0, W, H), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    c.putImageData(im, 0, 0);
  }
  function noiseTo(c, W, H, div, amt, alpha) {            // ruido suave escalado (piel de naranja / grano)
    const w = Math.max(2, Math.ceil(W / div)), h = Math.max(2, Math.ceil(H / div)), cv = canvas(w, h), nc = cv.getContext("2d"), im = nc.createImageData(w, h);
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * amt; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    nc.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.globalAlpha = alpha; c.drawImage(cv, 0, 0, W, H); c.globalAlpha = 1;
  }

  /* ---------- Pintura de carrocería: manchas de tono y brillo, piel de naranja, chorreaduras, rayones, descascarados ---------- */
  function paint(L, W, H, col, R) {
    const { a, h, g } = L;
    a.fillStyle = col; a.fillRect(0, 0, W, H); h.fillStyle = gray(128); h.fillRect(0, 0, W, H); g.fillStyle = gray(84); g.fillRect(0, 0, W, H);
    const wrap = (x, y, r, fn) => { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { const X = x + dx, Y = y + dy; if (X > -r && X < W + r && Y > -r && Y < H + r) fn(X, Y); } };
    const n = Math.round(W * H / 14000) + 8;
    for (let i = 0; i < n; i++) {                                         // manchas grandes de tono y de brillo (paneles repintados, sol, lavado)
      const x = R() * W, y = R() * H, r = 40 + R() * 150, t = R() < 0.5;
      wrap(x, y, r, (X, Y) => { blob(a, X, Y, r, t ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.07)"); blob(g, X, Y, r, t ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.18)"); });
    }
    noiseTo(h, W, H, 3, 46, 0.6);                                         // piel de naranja
    noiseTo(g, W, H, 2, 26, 0.35);
    for (let i = 0; i < W / 9; i++) {                                     // chorreaduras de lluvia y mugre
      const x = R() * W, y = R() * H * 0.7, len = 30 + R() * 150, wd = 1 + R() * 3;
      a.fillStyle = lin(a, y, y + len, [[0, "rgba(25,22,18,0)"], [0.3, `rgba(25,22,18,${0.05 + R() * 0.07})`], [1, "rgba(25,22,18,0)"]]); a.fillRect(x, y, wd, len);
      g.fillStyle = lin(g, y, y + len, [[0, "rgba(0,0,0,0)"], [0.3, "rgba(0,0,0,.35)"], [1, "rgba(0,0,0,0)"]]); g.fillRect(x, y, wd, len);
    }
    for (let i = 0; i < W / 22; i++) {                                    // rayones finos de uso (casi horizontales)
      const x = R() * W, y = R() * H, l = 14 + R() * 70, an = (R() - 0.5) * 0.7, x2 = x + Math.cos(an) * l, y2 = y + Math.sin(an) * l;
      for (const [c, s, w] of [[a, "rgba(236,236,240,.2)", 1], [h, gray(86), 1.4], [g, gray(30), 1.4]]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); }
    }
    for (let i = 0; i < W / 40; i++) {                                    // descascarados con metal y óxido
      const x = R() * W, y = R() * H, r = 1.2 + R() * 2.4;
      for (const [c, s] of [[a, R() < 0.5 ? "rgb(70,58,52)" : "rgb(120,90,66)"], [h, gray(70)], [g, gray(24)]]) { c.fillStyle = s; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }
    grainAlbedo(a, W, H, 7);
  }
  /* ---------- Goma y plástico: mate, granulado, con zonas gastadas ---------- */
  function rubber(L, W, H, col, R) {
    const { a, h, g } = L;
    a.fillStyle = col; a.fillRect(0, 0, W, H); h.fillStyle = gray(128); h.fillRect(0, 0, W, H); g.fillStyle = gray(26); g.fillRect(0, 0, W, H);
    noiseTo(h, W, H, 1.5, 90, 0.9); noiseTo(a, W, H, 1.5, 22, 0.5); noiseTo(g, W, H, 2, 30, 0.5);
    for (let i = 0; i < 10; i++) { const x = R() * W, y = R() * H, r = 12 + R() * 40; blob(a, x, y, r, "rgba(110,110,118,.14)"); blob(g, x, y, r, "rgba(255,255,255,.2)"); }
    for (let i = 0; i < 16; i++) { const y = R() * H; a.fillStyle = "rgba(0,0,0,.18)"; a.fillRect(0, y, W, 1); h.fillStyle = gray(96); h.fillRect(0, y, W, 1); }
  }
  /* ---------- Aluminio / cromo satinado: vetas largas, rayones, brillo variable ---------- */
  function brushed(L, W, H, col, R) {
    const { a, h, g } = L;
    a.fillStyle = col; a.fillRect(0, 0, W, H); h.fillStyle = gray(128); h.fillRect(0, 0, W, H); g.fillStyle = gray(165); g.fillRect(0, 0, W, H);
    for (let i = 0; i < H * 1.6; i++) {
      const y = R() * H, t = R() < 0.5, al = 0.05 + R() * 0.1;
      a.fillStyle = t ? `rgba(255,255,255,${al})` : `rgba(0,0,0,${al * 1.2})`; a.fillRect(0, y, W, 1);
      h.fillStyle = gray(t ? 150 : 108); h.fillRect(0, y, W, 1);
      g.fillStyle = gray(t ? 215 : 120); g.fillRect(0, y, W, 1);
    }
    for (let i = 0; i < 18; i++) { const x = R() * W, y = R() * H, r = 10 + R() * 40; blob(a, x, y, r, R() < 0.5 ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.14)"); blob(g, x, y, r, "rgba(0,0,0,.25)"); }
    for (let i = 0; i < 12; i++) { const x = R() * W, y = R() * H, l = 6 + R() * 30, an = R() * 3.14; for (const [c, s] of [[a, "rgba(255,255,255,.3)"], [h, gray(80)], [g, gray(60)]]) { c.strokeStyle = s; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); c.stroke(); } }
    grainAlbedo(a, W, H, 8);
  }
  /* ---------- Acero de los bajos: mugre, aceite, óxido ---------- */
  function grime(L, W, H, col, R, rust) {
    const { a, h, g } = L;
    a.fillStyle = col; a.fillRect(0, 0, W, H); h.fillStyle = gray(128); h.fillRect(0, 0, W, H); g.fillStyle = gray(70); g.fillRect(0, 0, W, H);
    noiseTo(h, W, H, 2, 70, 0.7); noiseTo(g, W, H, 2, 50, 0.5);
    for (let i = 0; i < 26; i++) {
      const x = R() * W, y = R() * H, r = 14 + R() * 60, t = R();
      blob(a, x, y, r, t < rust ? "rgba(120,68,38,.2)" : t < 0.7 ? "rgba(0,0,0,.2)" : "rgba(160,160,170,.08)");
      blob(g, x, y, r, t < rust ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.1)");
    }
    for (let i = 0; i < W / 12; i++) { const x = R() * W, y = R() * H * 0.6, len = 20 + R() * 90; a.fillStyle = lin(a, y, y + len, [[0, "rgba(10,8,6,0)"], [0.4, "rgba(10,8,6,.18)"], [1, "rgba(10,8,6,0)"]]); a.fillRect(x, y, 1 + R() * 2, len); }
    grainAlbedo(a, W, H, 10);
  }

  /* ---------- Cristal: cielo arriba, ciudad abajo, reflejos en diagonal, tonos distintos por ventana, gotas y mugre ---------- */
  const GLASS = [[[0, "#46607f"], [0.4, "#1a283d"], [1, "#090e18"]], [[0, "#3d5a63"], [0.45, "#16282c"], [1, "#080f12"]], [[0, "#4c5a78"], [0.4, "#1d2236"], [1, "#0a0c16"]]];
  function glass(L, x, y, w, h, lit, R, emi) {
    const { a, h: hh, g } = L, gr = GLASS[(R() * 3) | 0], k = 0.7 + R() * 0.5;
    rr(a, x - 5, y - 5, w + 10, h + 10, 10); a.fillStyle = "#0a0c10"; a.fill();                 // marco
    rr(hh, x - 5, y - 5, w + 10, h + 10, 10); hh.fillStyle = gray(70); hh.fill();
    rr(g, x - 5, y - 5, w + 10, h + 10, 10); g.fillStyle = gray(30); g.fill();
    rr(a, x, y, w, h, 8); a.fillStyle = lin(a, y, y + h, gr); a.fill();
    rr(hh, x, y, w, h, 8); hh.fillStyle = gray(132); hh.fill();
    rr(g, x, y, w, h, 8); g.fillStyle = gray(232); g.fill();
    a.save(); rr(a, x, y, w, h, 8); a.clip();
    if (lit) {
      a.fillStyle = lin(a, y, y + h, [[0, "rgba(255,226,160,.62)"], [1, "rgba(255,146,70,.58)"]]); a.fillRect(x, y, w, h);
      for (let i = 0; i < 3; i++) { a.fillStyle = "rgba(40,22,18,.55)"; const sw = w * (0.18 + R() * 0.12), sx = x + (i + 0.3 + R() * 0.2) * w / 3.2; a.fillRect(sx, y + h * (0.58 + R() * 0.1), sw, h * 0.5); }   // asientos y pasajeros
      a.fillStyle = "rgba(205,205,215,.45)"; a.fillRect(x + w * (0.3 + R() * 0.4), y, 2, h);                                                                        // pasamanos
    }
    a.fillStyle = lin(a, y, y + h * 0.45, [[0, `rgba(130,170,235,${0.2 * k})`], [1, "rgba(130,170,235,0)"]]); a.fillRect(x, y, w, h * 0.45);   // reflejo del cielo
    a.fillStyle = `rgba(255,255,255,${0.12 * k})`; a.beginPath(); a.moveTo(x, y + h * 0.85); a.lineTo(x + w * 0.5, y); a.lineTo(x + w * 0.72, y); a.lineTo(x + w * 0.2, y + h); a.lineTo(x, y + h); a.fill();
    a.fillStyle = `rgba(255,255,255,${0.06 * k})`; a.beginPath(); a.moveTo(x + w * 0.62, y + h); a.lineTo(x + w * 0.95, y); a.lineTo(x + w, y); a.lineTo(x + w, y + h * 0.4); a.lineTo(x + w * 0.85, y + h); a.fill();
    a.fillStyle = lin(a, y + h * 0.75, y + h, [[0, "rgba(255,150,80,0)"], [1, "rgba(255,150,80,.12)"]]); a.fillRect(x, y + h * 0.75, w, h * 0.25);        // resplandor de la calle
    a.fillStyle = lin(a, y + h * 0.8, y + h, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.35)"]]); a.fillRect(x, y + h * 0.8, w, h * 0.2);             // mugre abajo
    for (let i = 0; i < 4; i++) { const dx = x + R() * w, len = h * (0.2 + R() * 0.4); a.fillStyle = "rgba(255,255,255,.06)"; a.fillRect(dx, y + R() * h * 0.3, 1.2, len); }   // gotas
    a.restore();
    g.save(); rr(g, x, y, w, h, 8); g.clip(); g.fillStyle = lin(g, y + h * 0.7, y + h, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.45)"]]); g.fillRect(x, y, w, h);
    for (let i = 0; i < 3; i++) { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + R() * w, y, 1.5, h); }
    g.restore();
    return emi;
  }

  /* ====================== NYC SUBWAY (MTA R160 / R179) ======================
     Distribución del lateral, medida sobre el tren del juego (9 m de largo, 2.5 m de alto de chapa): 3 puertas dobles y 6 ventanas
     en el patrón  v P v v P v v P v  (v = ventana, P = puerta). La textura lateral (1024 x 284 px = 8.98 x 2.5 m) y la geometría
     (marcos, burletes) salen de la MISMA tabla, así quedan alineadas al milímetro y nada se estira. */
  const LEN = 8.98, Y0 = 0.5, Y1 = 3.0;
  /* Una especificación por modelo (índice = variante del tren). Textura y geometría salen de la misma tabla (layout/holes).
     0 R160 clásico · 1 R179 moderno · 2 R211 futurista · 3 Redbird vintage. */
  const SPECS = [
    { name: "R160", body: "stainless", seq: "vPvvPvvPv", ww: 0.78, dw: 0.9, gap: 0.15, marg: 0.2, winY: [1.85, 2.47], doorY: [1.72, 2.47], pane: 0.3, litP: 0.85,
      stripe: [1.5, 1.68], stripeCol: ["#1648a8", "#0e3f95", "#0a3180"], skirt: 0.96, cornice: 2.6, grille: [0, 3, 5, 8], rivets: true, num: "8442", tag: "MTA", bullet: ["#ff6319", "F", "#fff"], lampH: 0.95,
      fframe: [24, 32, 208, 108, 14], fwin: [[34, 124, 42, 130], [132, 222, 42, 130]] },
    { name: "R179", body: "stainless", steel: "#a2a9b3", seq: "vvPvvPvvPvv", ww: 0.6, dw: 0.95, gap: 0.09, winY: [1.72, 2.5], doorY: [1.62, 2.5], pane: 0.34, litP: 0.9, darkBand: true,
      stripe: [1.38, 1.5], stripeCol: ["#2a62c4", "#1f55b4", "#17428f"], stripe2: [1.52, 1.545, "#ffb81c"], skirt: 0.9, cornice: 2.6, rivets: false, num: "3118", tag: "MTA", bullet: ["#0039a6", "C", "#fff"],
      fframe: [22, 30, 212, 114, 10], fwin: [[30, 126, 40, 132], [130, 226, 40, 132]] },
    { name: "R211", body: "white", seq: "vPvPvPv", ww: 1.24, dw: 1.0, gap: 0.06, winY: [1.5, 2.6], doorY: [1.42, 2.6], pane: 0.4, litP: 0.2,
      stripe: [1.22, 1.36], stripeCol: ["#2d7be0", "#1f63c6", "#1a52a8"], skirt: 0.7, cornice: 2.78, rivets: false, sleek: true, num: "4207", tag: "R211", bullet: ["#0039a6", "A", "#fff"],
      fframe: [14, 22, 228, 126, 30], fwin: [[22, 234, 30, 134]] },
    { name: "Redbird", body: "red", seq: "vvPvvPvvPvv", ww: 0.56, dw: 0.9, gap: 0.11, winY: [1.86, 2.46], doorY: [1.7, 2.46], pane: 0.26, litP: 0.65,
      stripe: null, skirt: 0.9, cornice: 2.62, rivets: true, flutes: true, cream: [2.6, 2.68], num: "9188", tag: "NYCTA", bullet: ["#00933c", "6", "#fff"],
      fframe: [30, 40, 196, 92, 10], fwin: [[38, 118, 48, 118], [138, 218, 48, 118]] },
  ];
  SPECS.forEach((S, idx) => {
    let sum = 0; for (const ch of S.seq) sum += ch === "v" ? S.ww : S.dw;
    const marg = S.marg != null ? S.marg : (LEN - sum - (S.seq.length - 1) * S.gap) / 2;
    S.idx = idx; S.layout = []; let z = -LEN / 2 + marg;
    for (const ch of S.seq) { const w = ch === "v" ? S.ww : S.dw; S.layout.push({ t: ch, z: z + w / 2, w }); z += w + S.gap; }
    const R = rng(500 + idx); S.holes = [];                                      // aberturas de cristal (ventanas y ventanillas de las hojas de puerta); lit = vagón con luz interior
    S.layout.forEach((e) => {
      const lit = R() < S.litP;
      if (e.t === "v") S.holes.push({ z: e.z, w: e.w, ya: S.winY[0], yb: S.winY[1], lit });
      else for (const sd of [-1, 1]) S.holes.push({ z: e.z + sd * e.w / 4, w: S.pane, ya: S.doorY[0], yb: S.doorY[1], lit });
    });
  });
  const PX = (z, W) => (z / LEN + 0.5) * W, PY = (y, H) => (Y1 - y) / (Y1 - Y0) * H;

  /* Acero inoxidable cepillado: vetas horizontales, manchas de tono, chorreaduras de lluvia */
  function stainless(L, W, H, R, idx, col) {
    brushed(L, W, H, col || "#b3b8be", R);
    const { a, g } = L;
    for (let i = 0; i < 14; i++) { const x = R() * W, y = R() * H, rw = 60 + R() * 200, t = R() < 0.5; a.save(); a.translate(x, y); a.scale(rw / 40, 1); blob(a, 0, 0, 40, t ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.06)"); a.restore(); }
    for (let i = 0; i < W / 14; i++) {
      const x = R() * W, y = R() * H * 0.6, len = 24 + R() * 110;
      a.fillStyle = lin(a, y, y + len, [[0, "rgba(40,36,30,0)"], [0.35, `rgba(40,36,30,${0.04 + R() * 0.06})`], [1, "rgba(40,36,30,0)"]]); a.fillRect(x, y, 1 + R() * 2, len);
      g.fillStyle = lin(g, y, y + len, [[0, "rgba(0,0,0,0)"], [0.35, "rgba(0,0,0,.3)"], [1, "rgba(0,0,0,0)"]]); g.fillRect(x, y, 1 + R() * 2, len);
    }
  }

  /* Desgaste de pintura vieja: óxido en la parte baja, chorreaduras marrones y manchas de hollín (Redbird) */
  function rustWear(L, W, H, R) {
    const { a, h, g } = L;
    for (let i = 0; i < W / 7; i++) {
      const x = R() * W, y = H * (0.3 + R() * 0.55), len = 20 + R() * 120, wd = 1 + R() * 3;
      a.fillStyle = lin(a, y, y + len, [[0, "rgba(110,56,24,0)"], [0.3, `rgba(110,56,24,${0.14 + R() * 0.2})`], [1, "rgba(110,56,24,0)"]]); a.fillRect(x, y, wd, len);
      g.fillStyle = lin(g, y, y + len, [[0, "rgba(0,0,0,0)"], [0.3, "rgba(0,0,0,.4)"], [1, "rgba(0,0,0,0)"]]); g.fillRect(x, y, wd, len);
    }
    for (let i = 0; i < 26; i++) { const x = R() * W, y = H * (0.55 + R() * 0.45), r = 10 + R() * 40; blob(a, x, y, r, "rgba(120,62,28,.3)"); blob(h, x, y, r, "rgba(190,190,190,.25)"); blob(g, x, y, r, "rgba(0,0,0,.4)"); }
    for (let i = 0; i < 12; i++) { const x = R() * W, y = R() * H, r = 20 + R() * 70; blob(a, x, y, r, "rgba(20,14,12,.2)"); }
    for (let i = 0; i < W / 16; i++) { const x = R() * W, y = R() * H, r = 1.5 + R() * 3; a.fillStyle = "rgb(138,98,60)"; a.beginPath(); a.arc(x, y, r, 0, 7); a.fill(); h.fillStyle = gray(70); h.beginPath(); h.arc(x, y, r, 0, 7); h.fill(); }
  }
  function bodyBase(L, W, H, R, S) {
    if (S.body === "white") { paint(L, W, H, "#d9dde3", R); }
    else if (S.body === "red") { paint(L, W, H, "#6c1b1a", R); rustWear(L, W, H, R); }
    else stainless(L, W, H, R, S.idx, S.steel);
  }

  /* ---------- Lateral: chapa de acero inoxidable con franja azul MTA, puertas, juntas, remaches y rejillas; con huecos (alpha) para los cristales ---------- */
  function skinDraw(S) {
    const { layout, holes, idx } = S, STRIPE = S.stripe, SKIRT = S.skirt, CORNICE = S.cornice, DOOR_Y = S.doorY;
    return (R, L, W, H) => {
      const { a, h, g } = L, X = (z) => PX(z, W), Y = (y) => PY(y, H), line = (x0, y0, x1, y1, col, hv, gv, w) => {
        for (const [c, s] of [[a, col], [h, gray(hv)], [g, gray(gv)]]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
      };
      bodyBase(L, W, H, R, S);
      const seams = [X(-LEN / 2)]; layout.forEach((e, i) => { if (i < layout.length - 1) seams.push(X((e.z + e.w / 2 + layout[i + 1].z - layout[i + 1].w / 2) / 2)); }); seams.push(X(LEN / 2));
      for (let i = 0; i < seams.length - 1; i++) {                        // cada panel tiene un tono apenas distinto
        a.fillStyle = R() < 0.5 ? `rgba(255,255,255,${0.01 + R() * 0.05})` : `rgba(0,0,0,${0.01 + R() * 0.06})`; a.fillRect(seams[i], 0, seams[i + 1] - seams[i], H);
      }
      const yc = Y(CORNICE), ys = Y(SKIRT);
      line(0, yc, W, yc, "rgba(25,28,34,.6)", 70, 60, 2); line(0, yc + 2, W, yc + 2, "rgba(255,255,255,.25)", 150, 200, 1);       // juntas horizontales
      line(0, ys, W, ys, "rgba(25,28,34,.6)", 70, 60, 2); line(0, ys + 2, W, ys + 2, "rgba(255,255,255,.22)", 150, 200, 1);
      if (S.rivets) for (const [yy, off] of [[yc - 7, 0], [ys + 8, 4]]) for (let x = 8 + off; x < W; x += 13) {     // remaches
        a.fillStyle = "rgba(255,255,255,.35)"; a.beginPath(); a.arc(x, yy, 1.5, 0, 7); a.fill(); a.fillStyle = "rgba(0,0,0,.35)"; a.beginPath(); a.arc(x + 0.6, yy + 0.8, 1.2, 0, 7); a.fill();
        h.fillStyle = gray(190); h.beginPath(); h.arc(x, yy, 1.5, 0, 7); h.fill(); g.fillStyle = gray(235); g.beginPath(); g.arc(x, yy, 1.5, 0, 7); g.fill();
      }
      seams.slice(1, -1).forEach((x) => { line(x, yc, x, ys, "rgba(30,32,38,.5)", 84, 80, 1.5); line(x + 1.5, yc, x + 1.5, ys, "rgba(255,255,255,.18)", 140, 190, 1); });   // juntas verticales
      if (S.flutes) {                                                                                    // chapa acanalada vertical (Redbird)
        for (let x = 3; x < W; x += 9) {
          if (layout.some((e) => e.t === "P" && x > X(e.z - e.w / 2) - 4 && x < X(e.z + e.w / 2) + 4)) continue;
          for (const [c, st, w] of [[a, "rgba(0,0,0,.28)", 1.6], [h, gray(96), 2], [g, gray(50), 2]]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(x, yc + 4); c.lineTo(x, ys - 3); c.stroke(); }
          for (const [c, st, w] of [[a, "rgba(255,255,255,.1)", 1], [h, gray(168), 1.4]]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(x + 2.5, yc + 4); c.lineTo(x + 2.5, ys - 3); c.stroke(); }
        }
      }
      if (S.cream) { const c0 = Y(S.cream[1]), c1 = Y(S.cream[0]); a.fillStyle = "#cdbf9a"; a.fillRect(0, c0, W, c1 - c0); h.fillStyle = gray(134); h.fillRect(0, c0, W, c1 - c0); g.fillStyle = gray(90); g.fillRect(0, c0, W, c1 - c0); }
      if (STRIPE) {
        const s0 = Y(STRIPE[1]), s1 = Y(STRIPE[0]), sc = S.stripeCol;                                  // franja de color continua
        a.fillStyle = lin(a, s0, s1, [[0, sc[0]], [0.5, sc[1]], [1, sc[2]]]); a.fillRect(0, s0, W, s1 - s0);
        a.fillStyle = "rgba(255,255,255,.28)"; a.fillRect(0, s0, W, 1.5); a.fillStyle = "rgba(0,0,0,.3)"; a.fillRect(0, s1 - 1.5, W, 1.5);
        noiseTo(a, W, H, 3, 12, 0.07);
        h.fillStyle = gray(134); h.fillRect(0, s0, W, s1 - s0); g.fillStyle = gray(96); g.fillRect(0, s0, W, s1 - s0);
        if (S.stripe2) { const t0 = Y(S.stripe2[1]), t1 = Y(S.stripe2[0]); a.fillStyle = S.stripe2[2]; a.fillRect(0, t0, W, t1 - t0); h.fillStyle = gray(134); h.fillRect(0, t0, W, t1 - t0); }
      }
      if (S.darkBand) {                                                                                  // banda oscura continua alrededor de las ventanas (R179)
        let i = 0;
        while (i < layout.length) {
          if (layout[i].t !== "v") { i++; continue; }
          let j = i; while (j + 1 < layout.length && layout[j + 1].t === "v") j++;
          const x0 = X(layout[i].z - layout[i].w / 2 - 0.035), x1 = X(layout[j].z + layout[j].w / 2 + 0.035), y0 = Y(S.winY[1] + 0.05), y1 = Y(S.winY[0] - 0.05);
          rr(a, x0, y0, x1 - x0, y1 - y0, 7); a.fillStyle = "#0d1015"; a.fill(); rr(h, x0, y0, x1 - x0, y1 - y0, 7); h.fillStyle = gray(116); h.fill(); rr(g, x0, y0, x1 - x0, y1 - y0, 7); g.fillStyle = gray(150); g.fill();
          i = j + 1;
        }
      }
      layout.forEach((e, i) => {
        if (e.t === "P") {                                                                              // puertas dobles
          const x0 = X(e.z - e.w / 2), x1 = X(e.z + e.w / 2), y0 = Y(DOOR_Y[1] + 0.13), y1 = Y(SKIRT);
          a.fillStyle = "rgba(255,255,255,.035)"; a.fillRect(x0, y0, x1 - x0, y1 - y0);
          for (const [xa, xb] of [[x0, x1]]) { for (const [c, s, w] of [[a, "rgba(15,16,20,.75)", 2.5], [h, gray(60), 2.5], [g, gray(40), 2.5]]) { c.strokeStyle = s; c.lineWidth = w; c.strokeRect(xa, y0, xb - xa, y1 - y0); } }
          line(X(e.z), y0, X(e.z), y1, "rgba(10,11,14,.85)", 50, 30, 3);                                // unión de las hojas
          for (const s of [-1, 1]) { const gx = X(e.z) + s * 3.5; line(gx, y0, gx, y1, "rgba(255,255,255,.2)", 140, 200, 1); }
          a.fillStyle = lin(a, y1 - 22, y1, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.3)"]]); a.fillRect(x0, y1 - 22, x1 - x0, 22);   // chapa de patada
          for (const s of [-1, 1]) { const bx = X(e.z) + s * 14; a.fillStyle = "#3aa86a"; rr(a, bx - 2, Y(1.45), 4, 9, 2); a.fill(); }       // pulsador
          for (let k = 0; k < 3; k++) { const lx = x0 + (x1 - x0) * (0.25 + k * 0.25), ly = Y(2.9); a.fillStyle = "#14161b"; a.fillRect(lx - 10, ly, 20, 3); h.fillStyle = gray(60); h.fillRect(lx - 10, ly, 20, 3); }   // ventilación sobre la puerta
        } else if (S.grille && S.grille.includes(i)) {                                          // rejillas bajo ventanas
          const cx = X(e.z + (i === 3 ? 0.46 : i === 5 ? -0.46 : 0)), n = 4;
          for (let k = 0; k < n; k++) { const yy = Y(0.9) + k * 8; for (const [c, s] of [[a, "#14161b"], [h, gray(55)], [g, gray(20)]]) { c.fillStyle = s; rr(c, cx - 30, yy, 60, 4, 1.5); c.fill(); } }
          a.strokeStyle = "rgba(0,0,0,.35)"; a.lineWidth = 1.5; a.strokeRect(cx - 34, Y(0.9) - 4, 68, 38);
        }
      });
                                                                 // número de coche y cartel MTA
      a.textAlign = "center"; a.font = "bold 20px Arial, sans-serif"; a.fillStyle = S.body === "red" ? "rgba(225,210,170,.85)" : "rgba(18,20,26,.8)"; a.fillText(S.num, X(layout[0].z), Y(Math.min(1.2, S.skirt + 0.25)));
      a.fillStyle = S.body === "red" ? "rgba(225,210,170,.85)" : "rgba(15,50,130,.85)"; a.font = "bold 18px Arial, sans-serif"; a.fillText(S.tag, X(layout[layout.length - 1].z), Y(Math.min(1.2, S.skirt + 0.25)));
      a.fillStyle = lin(a, Y(1.3), H, [[0, "rgba(36,30,22,0)"], [1, "rgba(36,30,22,.3)"]]); a.fillRect(0, Y(1.3), W, H);               // mugre en la parte baja
      a.save(); a.globalCompositeOperation = "destination-out";                                         // huecos de ventana
      holes.forEach((o) => { rr(a, X(o.z - o.w / 2), Y(o.yb), o.w / LEN * W, (o.yb - o.ya) / (Y1 - Y0) * H, 5); a.fillStyle = "#000"; a.fill(); });
      a.restore();
    };
  }
  /* ---------- Cristales (plano detrás del lateral, hundido 8 cm): se ven por los huecos ---------- */
  function glassDraw(S) {
    const holes = S.holes;
    return (R, L, W, H) => {
      L.a.fillStyle = "#06080c"; L.a.fillRect(0, 0, W, H); L.h.fillStyle = gray(128); L.h.fillRect(0, 0, W, H); L.g.fillStyle = gray(30); L.g.fillRect(0, 0, W, H);
      holes.forEach((o) => glass(L, PX(o.z - o.w / 2, W), PY(o.yb, H), o.w / LEN * W, (o.yb - o.ya) / (Y1 - Y0) * H, o.lit, R));
    };
  }
  function glassEmi(S) {
    const holes = S.holes;
    return (c, W, H) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      holes.forEach((o) => {
        if (!o.lit) return; const x = PX(o.z - o.w / 2, W), y = PY(o.yb, H), w = o.w / LEN * W, h = (o.yb - o.ya) / (Y1 - Y0) * H;
        rr(c, x, y, w, h, 6); c.fillStyle = lin(c, y, y + h, [[0, "#cfae78"], [1, "#b8743a"]]); c.fill();
        c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(x + w * 0.1, y + h * 0.62, w * 0.22, h * 0.4); c.fillRect(x + w * 0.5, y + h * 0.66, w * 0.26, h * 0.36);
      });
    };
  }

  /* ---------- Frente (512 x 512): acero inoxidable, franja azul, parabrisas, cartel de ruta con círculo de color, faros ---------- */
  function frontDraw(S) {
    const [bcol, letter, tcol] = S.bullet, STRIPE = S.stripe;
    return (R, L, W, H) => {
      const { a, h, g } = L;
      bodyBase(L, W, H, R, S);
      for (const c of [a, h, g]) { c.save(); c.scale(W / 256, H / 256); }
      if (STRIPE) {
        const sy0 = (2.99 - STRIPE[1]) / 0.00969, sh = (STRIPE[1] - STRIPE[0]) / 0.00969;                            // misma altura que la franja del lateral
        a.fillStyle = S.stripeCol[1]; a.fillRect(0, sy0, 256, sh); a.fillStyle = "rgba(255,255,255,.28)"; a.fillRect(0, sy0, 256, 1.5); h.fillStyle = gray(134); h.fillRect(0, sy0, 256, sh); g.fillStyle = gray(96); g.fillRect(0, sy0, 256, sh);
      }
      a.fillStyle = "#171a20"; a.fillRect(0, 196, 256, 60); h.fillStyle = gray(116); h.fillRect(0, 196, 256, 60); g.fillStyle = gray(40); g.fillRect(0, 196, 256, 60);
      for (let y = 204; y < 250; y += 7) { a.fillStyle = "rgba(0,0,0,.5)"; a.fillRect(0, y, 256, 2); h.fillStyle = gray(70); h.fillRect(0, y, 256, 2); }
      for (const x of [22, 234]) { a.fillStyle = "rgba(15,16,20,.6)"; a.fillRect(x - 1, 20, 2, 124); h.fillStyle = gray(70); h.fillRect(x - 1, 20, 2, 124); }   // juntas de las esquinas
      const [fx, fy, fw, fh, fr] = S.fframe;
      rr(a, fx, fy, fw, fh, fr); a.fillStyle = "#0a0c10"; a.fill(); rr(h, fx, fy, fw, fh, fr); h.fillStyle = gray(70); h.fill(); rr(g, fx, fy, fw, fh, fr); g.fillStyle = gray(30); g.fill();
      for (const [x0, x1, y0, y1] of S.fwin) {                                                           // ventanas de cabina
        const wh = y1 - y0;
        rr(a, x0, y0, x1 - x0, wh, 8); a.fillStyle = lin(a, y0, y1, [[0, "#4a6485"], [0.45, "#1a283d"], [1, "#0a1019"]]); a.fill();
        rr(h, x0, y0, x1 - x0, wh, 8); h.fillStyle = gray(132); h.fill(); rr(g, x0, y0, x1 - x0, wh, 8); g.fillStyle = gray(232); g.fill();
        a.save(); rr(a, x0, y0, x1 - x0, wh, 8); a.clip();
        a.fillStyle = "rgba(255,255,255,.13)"; a.beginPath(); a.moveTo(x0, y1); a.lineTo(x0 + 56, y0); a.lineTo(x0 + 72, y0); a.lineTo(x0 + 16, y1); a.fill();
        a.fillStyle = lin(a, y0, y0 + 38, [[0, "rgba(140,180,240,.22)"], [1, "rgba(140,180,240,0)"]]); a.fillRect(x0, y0, x1 - x0, 38);
        a.fillStyle = lin(a, y1 - 20, y1, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.4)"]]); a.fillRect(x0, y1 - 20, x1 - x0, 20);
        a.restore();
      }
      if (S.sleek) { a.fillStyle = "#2d7be0"; a.fillRect(40, 150, 176, 3); h.fillStyle = gray(150); h.fillRect(40, 150, 176, 3); }
      rr(a, 66, 6, 124, 20, 3); a.fillStyle = "#0b0c0f"; a.fill(); rr(h, 66, 6, 124, 20, 3); h.fillStyle = gray(90); h.fill(); rr(g, 66, 6, 124, 20, 3); g.fillStyle = gray(200); g.fill();   // cartel de destino
      a.fillStyle = bcol; a.beginPath(); a.arc(84, 16, 8, 0, 7); a.fill(); a.fillStyle = tcol; a.font = "bold 11px Arial, sans-serif"; a.textAlign = "center"; a.fillText(letter, 84, 20);
      a.fillStyle = "#f2d27a"; a.font = "bold 9px Arial, sans-serif"; a.textAlign = "left"; a.fillText("TIMES SQ-42 ST", 97, 19);
      a.fillStyle = lin(a, 140, 196, [[0, "rgba(20,16,12,0)"], [1, "rgba(20,16,12,.3)"]]); a.fillRect(0, 140, 256, 56);
      for (const c of [a, h, g]) c.restore();
    };
  }
  const frontEmiFor = (S) => {
    const [bcol, letter, tcol] = S.bullet;
    return (c, W, H) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      c.fillStyle = bcol; c.beginPath(); c.arc(84, 16, 8, 0, 7); c.fill(); c.fillStyle = tcol; c.font = "bold 11px Arial, sans-serif"; c.textAlign = "center"; c.fillText(letter, 84, 20);
      c.fillStyle = "#f2d27a"; c.font = "bold 9px Arial, sans-serif"; c.textAlign = "left"; c.fillText("TIMES SQ-42 ST", 97, 19);
    };
  };
  const dynTex = (name, W, H, draw) => { const t = new B.DynamicTexture(name, { width: W, height: H }, A.scene, true); draw(t.getContext(), W, H); t.update(); return t; };
  function stdMat(key, tex, o) {
    const m = new B.StandardMaterial("tm_" + key, A.scene);
    m.diffuseTexture = tex; m.specularColor = new B.Color3(o.spec, o.spec, o.spec);
    if (o.emi) m.emissiveTexture = o.emi;
    A.mats[key] = m; return m;
  }

  return {
    spec: SPECS, layout: SPECS[0].layout, holes: SPECS[0].holes, LEN,
    // laterales y frentes (uno por color); se llama desde A.makeDetailTextures
    textures() {
      A = RUN.assets;
      CFG.trainColors.forEach((color, idx) => {
        const S = SPECS[idx % SPECS.length];
        const K = layered("tx_trK" + idx, 1024, 284, skinDraw(S), 700 + idx, 8); K.tex.hasAlpha = true;
        const km = stdMat("trainSkin" + idx, K.tex, { spec: 0.3 }); km.transparencyMode = 1; km.alphaCutOff = 0.5;       // 1 = alpha test: los huecos se recortan
        A.pbr(km, K.tex, { n: 0.8, s: 0.65, p: 80, r: 0.3, custom: K.custom });
        const G = layered("tx_trG" + idx, 1024, 284, glassDraw(S), 800 + idx, 8);
        stdMat("trainGlass" + idx, G.tex, { spec: 0.9, emi: dynTex("trSE" + idx, 1024, 284, glassEmi(S)) });
        A.pbr(A.mats["trainGlass" + idx], G.tex, { n: 0.2, s: 0.95, p: 220, r: 0.7, custom: G.custom });
        const F = layered("tx_trF" + idx, 512, 512, frontDraw(S), 900 + idx, 8);
        stdMat("trainFront" + idx, F.tex, { spec: 0.25, emi: dynTex("trFE" + idx, 256, 256, frontEmiFor(S)) });
        A.pbr(A.mats["trainFront" + idx], F.tex, { n: 0.8, s: 0.6, p: 80, r: 0.35, custom: F.custom });
      });
    },
    // pintura de la carrocería (material train0..n, ya creado): textura mosaico 512 con UV en metros (ver world.js)
    paint() {
      A = RUN.assets;
      CFG.trainColors.forEach((color, i) => {
        const m = A.mats["train" + i]; if (!m) return;
        const P = layered("tx_steel" + i, 512, 512, (R, L, W, H) => bodyBase(L, W, H, R, SPECS[i % SPECS.length]), 100 + i, 8);
        m.diffuseTexture = P.tex; m.diffuseColor = new B.Color3(1, 1, 1); m.specularColor = new B.Color3(0.3, 0.3, 0.3);
        A.pbr(m, P.tex, { n: 0.5, s: 0.55, p: 70, r: 0.3, custom: P.custom });
      });
    },
    // goma, cromo, bajos, ruedas y luces: materiales compartidos por todos los trenes
    aux() {
      A = RUN.assets;
      const M = A.mat, defs = [
        ["trRubber", "#17181c", 0.1, 256, (R, L, W, H) => rubber(L, W, H, "#1a1b20", R), 31, { n: 0.7, s: 0.12, p: 10, r: 0 }],
        ["trChrome", "#a9b2c2", 0.7, 256, (R, L, W, H) => brushed(L, W, H, "#9aa2b0", R), 32, { n: 0.4, s: 0.8, p: 110, r: 0.55 }],
        ["trDark", "#1b1e27", 0.35, 256, (R, L, W, H) => grime(L, W, H, "#262a33", R, 0.12), 33, { n: 0.6, s: 0.4, p: 50, r: 0.3 }],
        ["trWheel", "#272b35", 0.5, 256, (R, L, W, H) => grime(L, W, H, "#2b2e36", R, 0.4), 34, { n: 0.7, s: 0.5, p: 60, r: 0.35 }],
      ];
      defs.forEach(([key, col, sp, sz, draw, seed, pb]) => {
        const m = M(key, col, { spec: sp }), T = layered("tx_" + key, sz, sz, draw, seed, 4);
        m.diffuseTexture = T.tex; m.diffuseColor = new B.Color3(1, 1, 1);
        A.pbr(m, T.tex, Object.assign({ custom: T.custom }, pb));
      });
      M("trLedB", "#5ab4ff", { emissive: true }); M("trTail", "#ff2a2a", { emissive: true }); M("trSignal", "#46ff8a", { emissive: true }); M("trPlate", "#d8d5c6", { spec: 0.3 });
    },
  };
})();
