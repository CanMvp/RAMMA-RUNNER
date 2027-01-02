/* ==========================================================================
   mobiliario.js — Mobiliario urbano con geometría real y materiales con relieve.
   Bancos, cestos, hidrantes, buzones, bolardos, gabinetes, canteros, alcorques, farolas, estructuras de carteles
   y el detalle de las vallas, cajones, contenedor y cartel bajo de los obstáculos.

   Cómo está hecho (barato aunque tenga mucho detalle):
   · Cada objeto se ARMA UNA SOLA VEZ con muchas piezas (cajas, cilindros, esferas, toros) y se FUNDE en una malla por material
     (igual que el detalle de los trenes). En el mundo solo se instancia esa malla: pocas mallas, muy pocos draw calls.
   · Las UV se calculan en METROS (mismo tamaño de textura en toda pieza, con la veta/cepillado siguiendo el largo de la pieza).
   · Cada vértice lleva oclusión horneada: lo que está pegado al piso se oscurece (apoyo húmedo sobre la vereda).
   · Los materiales son StandardMaterial con textura dibujada por código + mapa de relieve y de brillo derivados (A.pbr), igual que
     el resto del juego: solo en calidad Alta y Media; en Baja/Muy baja quedan con textura y sin mapas.
   · Las mallas hacen sombra y reciben sombra: los detalles proyectan sombras propias.
   · No usa RUN.gr(): es solo visual y no afecta la pista del 1 vs 1. No toca colisiones ni medidas de los obstáculos.
   ========================================================================== */
RUN.Mobiliario = (function () {
  "use strict";
  const B = BABYLON, A = RUN.assets, R = Math.random;
  const U = { tile: {}, defs: {}, cache: {}, ready: false };

  /* ------------------------- texturas procedurales (se dibujan una vez) ------------------------- */
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  function tex(name, w, h, draw) {
    const t = new B.DynamicTexture("ut_" + name, { width: w, height: h }, A.scene, true);
    t.anisotropicFilteringLevel = 4;
    draw(t.getContext(), w, h); t.update();
    return t;
  }
  function blot(c, w, h, n, r0, r1, col, a) {                    // manchas suaves que se repiten en los bordes (la textura no marca costura)
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, r = r0 + R() * (r1 - r0);
      for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) {
        const X = x + ox, Y = y + oy;
        if (X + r < 0 || X - r > w || Y + r < 0 || Y - r > h) continue;
        const g = c.createRadialGradient(X, Y, 0, X, Y, r);
        g.addColorStop(0, rgb(col, a * (0.5 + R() * 0.5))); g.addColorStop(1, rgb(col, 0));
        c.fillStyle = g; c.fillRect(X - r, Y - r, r * 2, r * 2);
      }
    }
  }
  function speck(c, w, h, n, a, s) {
    for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "235,235,245"},${R() * a})`; c.fillRect(R() * w, R() * h, s, s); }
  }
  function scratches(c, w, h, n, a) {                           // rayas finas de uso, casi todas a lo largo de la pieza (eje v)
    c.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, l = 6 + R() * 34, ang = R() < 0.75 ? Math.PI / 2 + (R() - 0.5) * 0.25 : R() * 6.28;
      c.strokeStyle = `rgba(${R() < 0.7 ? "225,228,235" : "10,10,14"},${a * (0.3 + R())})`; c.lineWidth = 0.5 + R() * 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l); c.stroke();
    }
  }
  function chips(c, w, h, n, under, metal) {                    // pintura saltada: borde oscuro + metal al descubierto
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, r = 1.4 + R() * 4.2;
      const poly = (k, col) => { c.fillStyle = col; c.beginPath(); for (let j = 0; j < 7; j++) { const a = j / 7 * 6.28 + R() * 0.4, rr = r * k * (0.65 + R() * 0.7); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
      poly(1.25, rgb(under, 0.75)); poly(0.8, rgb(metal, 0.7));
    }
  }
  function paintTex(name, base, o) {
    o = o || {};
    return tex(name, o.s || 256, o.s || 256, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      blot(c, w, h, 26, 16, 46, [0, 0, 0], 0.13); blot(c, w, h, 16, 12, 34, [255, 255, 255], 0.07);
      speck(c, w, h, w * h / 16, 0.15, 1);
      if (o.dirt) blot(c, w, h, o.dirt, 22, 60, [58, 44, 30], 0.16);
      if (o.rust) blot(c, w, h, o.rust, 5, 16, [128, 62, 24], 0.34);
      if (o.chips) chips(c, w, h, o.chips, o.under || [20, 18, 18], [170, 172, 178]);
      scratches(c, w, h, o.scr === undefined ? 40 : o.scr, 0.2);
    });
  }
  function brushedTex(name, base, dirt) {
    return tex(name, 256, 256, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x++) { c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * 0.17})`; c.fillRect(x, 0, 1, h); }
      for (let i = 0; i < 70; i++) { const x = R() * w, y = R() * h; c.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.13})`; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 2, y + 20 + R() * 100); c.stroke(); }
      blot(c, w, h, 14, 14, 40, [20, 20, 26], 0.12); if (dirt) blot(c, w, h, dirt, 18, 50, [64, 50, 38], 0.16);
      speck(c, w, h, w * h / 60, 0.12, 1);
    });
  }
  function woodTex(name, base, grey) {
    return tex(name, 256, 256, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x++) {                              // fibras: columnas claras y oscuras con ondulación
        const n = 0.5 + 0.5 * Math.sin(x * 0.17 + Math.sin(x * 0.043) * 3.2) * 0.7 + (R() - 0.5) * 0.35;
        c.fillStyle = n > 0.5 ? `rgba(255,232,196,${(n - 0.5) * 0.38})` : `rgba(24,12,4,${(0.5 - n) * 0.42})`; c.fillRect(x, 0, 1, h);
      }
      for (let i = 0; i < 52; i++) {                             // vetas onduladas
        const x0 = R() * w, amp = R() * 3.2, ph = R() * 6.3;
        c.strokeStyle = `rgba(34,16,6,${0.07 + R() * 0.18})`; c.lineWidth = 0.6 + R() * 1.3; c.beginPath();
        for (let y = 0; y <= h; y += 8) { const X = x0 + Math.sin(y * 0.022 + ph) * amp; y ? c.lineTo(X, y) : c.moveTo(X, y); }
        c.stroke();
      }
      for (let k = 0; k < 2; k++) {                              // nudos
        const x = 30 + R() * (w - 60), y = 30 + R() * (h - 60);
        for (let r = 2; r < 17; r += 2.6) { c.strokeStyle = `rgba(30,14,5,${0.34 - r * 0.012})`; c.lineWidth = 1.1; c.beginPath(); c.ellipse(x, y, r * 0.62, r * 1.6, 0, 0, 6.3); c.stroke(); }
        c.fillStyle = "rgba(20,8,2,.5)"; c.beginPath(); c.ellipse(x, y, 2.4, 5, 0, 0, 6.3); c.fill();
      }
      for (let i = 0; i < 6; i++) { const x = R() * w, y = R() * h; c.strokeStyle = "rgba(10,4,0,.55)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 3, y + 30 + R() * 80); c.stroke(); }   // grietas
      blot(c, w, h, 22, 14, 40, grey ? [170, 165, 155] : [60, 40, 22], grey ? 0.2 : 0.12);                          // desgaste
      speck(c, w, h, w * h / 40, 0.12, 1);
    });
  }
  function concreteTex(name, base) {
    return tex(name, 256, 256, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      blot(c, w, h, 40, 18, 56, [0, 0, 0], 0.15); blot(c, w, h, 30, 14, 44, [255, 255, 255], 0.09); blot(c, w, h, 10, 20, 60, [70, 60, 40], 0.12);
      for (let i = 0; i < w * h / 240; i++) {                    // poros de aire con borde claro abajo
        const x = R() * w, y = R() * h, r = 0.7 + R() * 1.7;
        c.fillStyle = "rgba(0,0,0,.38)"; c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill();
        c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(x - r * 0.6, y + r, r * 1.4, 0.8);
      }
      for (let k = 0; k < 3; k++) { let x = R() * w, y = R() * h; c.strokeStyle = "rgba(0,0,0,.34)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 7; j++) { x += (R() - 0.5) * 18; y += 6 + R() * 12; c.lineTo(x, y); } c.stroke(); }
      speck(c, w, h, w * h / 8, 0.28, 1.2);
    });
  }
  function graniteTex(name, base) {
    return tex(name, 256, 256, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      blot(c, w, h, 20, 20, 60, [0, 0, 0], 0.14); blot(c, w, h, 14, 16, 40, [200, 200, 210], 0.09);
      const pal = [[36, 38, 44], [205, 205, 212], [118, 94, 88], [150, 154, 164], [70, 72, 80]];
      for (let i = 0; i < w * h / 4; i++) { const p = pal[(R() * pal.length) | 0]; c.fillStyle = rgb(p, 0.35 + R() * 0.5); const s = 1 + (R() < 0.15 ? 1 : 0); c.fillRect(R() * w, R() * h, s, s); }
      for (let i = 0; i < 90; i++) { c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(R() * w, R() * h, 1, 1); }   // mica
    });
  }
  function rubberTex(name) {
    return tex(name, 128, 128, (c, w, h) => {
      c.fillStyle = "rgb(30,31,35)"; c.fillRect(0, 0, w, h);
      blot(c, w, h, 14, 10, 30, [255, 255, 255], 0.07); blot(c, w, h, 10, 10, 30, [0, 0, 0], 0.2);
      speck(c, w, h, w * h / 6, 0.22, 1); scratches(c, w, h, 14, 0.1);
    });
  }
  function reflTex(name, base) {                                 // lámina retrorreflectiva con trama de microprismas
    return tex(name, 128, 128, (c, w, h) => {
      c.fillStyle = rgb(base, 1); c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 6) for (let x = ((y / 6) % 2) * 3; x < w; x += 6) {
        c.fillStyle = "rgba(255,255,255,.28)"; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + 3, y); c.lineTo(x + 6, y + 3); c.lineTo(x + 3, y + 6); c.closePath(); c.fill();
        c.strokeStyle = "rgba(0,0,0,.14)"; c.lineWidth = 0.7; c.stroke();
      }
      blot(c, w, h, 10, 10, 30, [40, 34, 26], 0.2); speck(c, w, h, w * h / 20, 0.14, 1);
    });
  }
  function bagTex(name) {                                        // bolsa de plástico negro: pliegues con reflejos
    return tex(name, 256, 256, (c, w, h) => {
      c.fillStyle = "rgb(18,19,24)"; c.fillRect(0, 0, w, h);
      blot(c, w, h, 24, 14, 40, [255, 255, 255], 0.1);
      for (let i = 0; i < 60; i++) {
        const x = R() * w, y = R() * h, l = 20 + R() * 70, a = R() * 6.3; c.lineCap = "round";
        c.strokeStyle = `rgba(${R() < 0.6 ? "255,255,255" : "0,0,0"},${0.1 + R() * 0.3})`; c.lineWidth = 1 + R() * 3;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.6 + (R() - 0.5) * 20, y + Math.sin(a) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
      }
      speck(c, w, h, w * h / 24, 0.12, 1);
    });
  }
  function cardTex(name) {
    return tex(name, 128, 128, (c, w, h) => {
      c.fillStyle = "rgb(168,128,84)"; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 4) { c.fillStyle = `rgba(0,0,0,${0.06 + R() * 0.06})`; c.fillRect(x, 0, 1.5, h); }
      blot(c, w, h, 12, 10, 34, [50, 34, 20], 0.22); blot(c, w, h, 8, 10, 30, [230, 210, 170], 0.14); speck(c, w, h, w * h / 10, 0.14, 1);
    });
  }
  function warnTex(name) {                                       // chapa de advertencia (UV de la cara, no en metros)
    return tex(name, 128, 128, (c, w, h) => {
      c.fillStyle = "#e9b50f"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#15171c"; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h);
      c.beginPath(); c.moveTo(w / 2, 20); c.lineTo(w - 22, h - 26); c.lineTo(22, h - 26); c.closePath(); c.lineWidth = 7; c.strokeStyle = "#15171c"; c.lineJoin = "round"; c.stroke();
      c.fillStyle = "#15171c"; c.font = "900 46px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("!", w / 2, h * 0.6);
      blot(c, w, h, 6, 10, 26, [40, 30, 20], 0.25); speck(c, w, h, w * h / 12, 0.2, 1);
    });
  }

  /* ------------------------- materiales ------------------------- */
  function mk(key, t, o) {
    if (A.mats[key]) return A.mats[key];
    const m = new B.StandardMaterial("um_" + key, A.scene), s = o.spec;
    m.diffuseTexture = t; m.specularColor = new B.Color3(s, s, s);
    m.emissiveColor = o.emi ? new B.Color3(o.emi[0], o.emi[1], o.emi[2]) : new B.Color3(0.035, 0.04, 0.05);     // apenas levanta las sombras: nada queda negro puro
    if (o.tile) U.tile[key] = o.tile;
    A.mats[key] = m;
    if (o.pbr) A.pbr(m, t, o.pbr);
    return m;
  }
  function init() {
    if (U.ready) return; U.ready = true;
    mk("u_iron", paintTex("iron", [28, 30, 36], { chips: 14, rust: 7, scr: 36 }), { spec: 0.3, tile: 1, pbr: { n: 0.9, s: 0.42, p: 36, r: 0.18 } });
    mk("u_steel", paintTex("steel", [80, 88, 100], { chips: 10, scr: 46, dirt: 8 }), { spec: 0.45, tile: 1, pbr: { n: 0.6, s: 0.58, p: 60, r: 0.36 } });
    mk("u_alu", brushedTex("alu", [172, 178, 188], 6), { spec: 0.8, tile: 0.5, pbr: { n: 0.3, s: 0.92, p: 90, r: 0.55 } });
    mk("u_sign", brushedTex("signback", [138, 146, 156], 14), { spec: 0.4, tile: 1, pbr: { n: 0.35, s: 0.5, p: 40, r: 0.3 } });
    mk("u_wood", woodTex("wood", [150, 104, 62]), { spec: 0.14, tile: 0.6, pbr: { n: 1.2, s: 0.2, p: 14, r: 0.05 } });
    mk("u_woodW", woodTex("woodw", [116, 92, 66], true), { spec: 0.08, tile: 0.6, pbr: { n: 1.3, s: 0.14, p: 10 } });
    mk("u_conc", concreteTex("conc", [126, 131, 140]), { spec: 0.1, tile: 1, pbr: { n: 1.3, s: 0.12, p: 12, r: 0.06 } });
    mk("u_granite", graniteTex("granite", [96, 98, 106]), { spec: 0.42, tile: 0.6, pbr: { n: 0.6, s: 0.5, p: 48, r: 0.14 } });
    mk("u_hyd", paintTex("hyd", [188, 34, 34], { chips: 30, rust: 6, scr: 30, under: [60, 20, 16] }), { spec: 0.5, tile: 0.6, pbr: { n: 0.9, s: 0.55, p: 48, r: 0.28 } });
    mk("u_mail", paintTex("mail", [32, 88, 170], { chips: 16, scr: 40, dirt: 8, under: [14, 22, 40] }), { spec: 0.5, tile: 1, pbr: { n: 0.7, s: 0.55, p: 48, r: 0.3 } });
    mk("u_cab", paintTex("cab", [98, 114, 112], { chips: 12, scr: 34, dirt: 12, under: [40, 46, 46] }), { spec: 0.35, tile: 1, pbr: { n: 0.6, s: 0.4, p: 40, r: 0.2 } });
    mk("u_dump", paintTex("dump", [38, 112, 76], { chips: 34, rust: 10, scr: 20, dirt: 10, under: [18, 40, 28] }), { spec: 0.3, tile: 1, pbr: { n: 0.8, s: 0.4, p: 36, r: 0.2 } });
    mk("u_lid", paintTex("lid", [48, 52, 60], { chips: 6, scr: 30, dirt: 10 }), { spec: 0.25, tile: 1, pbr: { n: 0.8, s: 0.3, p: 24, r: 0.1 } });
    mk("u_white", paintTex("white", [228, 231, 236], { chips: 18, scr: 28, dirt: 10, under: [90, 90, 96] }), { spec: 0.4, tile: 0.8, emi: [0.05, 0.05, 0.055], pbr: { n: 0.6, s: 0.5, p: 40, r: 0.2 } });
    mk("u_cone", paintTex("cone", [255, 112, 22], { scr: 30, dirt: 14, under: [140, 50, 8] }), { spec: 0.55, tile: 0.6, emi: [0.12, 0.05, 0.01], pbr: { n: 0.5, s: 0.62, p: 50, r: 0.2 } });
    mk("u_rubber", rubberTex("rubber"), { spec: 0.12, tile: 0.5, pbr: { n: 0.6, s: 0.18, p: 18 } });
    mk("u_refl", reflTex("refl", [232, 236, 240]), { spec: 0.6, tile: 0.3, emi: [0.13, 0.13, 0.14], pbr: { n: 0.7, s: 0.8, p: 70, r: 0.3 } });
    mk("u_hazY", reflTex("hazy", [255, 196, 24]), { spec: 0.6, tile: 0.3, emi: [0.2, 0.15, 0.02], pbr: { n: 0.7, s: 0.8, p: 70, r: 0.3 } });
    mk("u_bag", bagTex("bag"), { spec: 0.65, tile: 0.8, pbr: { n: 0.9, s: 0.8, p: 70, r: 0.3 } });
    mk("u_card", cardTex("card"), { spec: 0.04, tile: 0.5, pbr: { n: 1.1, s: 0.08, p: 8 } });
    mk("u_warn", warnTex("warn"), { spec: 0.3, emi: [0.12, 0.1, 0.02] });      // sin "tile": conserva la UV de la cara
  }

  /* ------------------------- armado de mallas ------------------------- */
  const _m = new B.Matrix(), _v = new B.Vector3(), _w = new B.Vector3();
  const unitCache = {};
  function unit(kind, o) {
    const lite = !!(window.RUN && RUN.assets && RUN.assets.lite);      // celulares: menos facetas (a tamaño de pantalla no se nota)
    const tc = lite ? Math.max(7, Math.round((o.t || 14) * 0.6)) : (o.t || 14);
    const tt = lite ? Math.max(6, Math.round((o.t || 10) * 0.6)) : (o.t || 10);
    const sg = lite ? Math.max(5, Math.round((o.seg || 8) * 0.7)) : (o.seg || 8);
    const key = kind + (o.dt === undefined ? "" : "d" + o.dt) + (o.t || "") + (o.seg || "") + (o.th || "") + (lite ? "L" : "");
    if (unitCache[key]) return unitCache[key];
    let d;
    if (kind === "box") d = B.VertexData.CreateBox({ size: 1 });
    else if (kind === "cyl") d = B.VertexData.CreateCylinder({ height: 1, diameterTop: o.dt === undefined ? 1 : o.dt, diameterBottom: 1, tessellation: tc, subdivisions: 1 });
    else if (kind === "sph") d = B.VertexData.CreateSphere({ diameter: 1, segments: sg });
    else d = B.VertexData.CreateTorus({ diameter: 1, thickness: o.th || 0.1, tessellation: tt });
    return (unitCache[key] = d);
  }
  const dominant = (v) => { const a = Math.abs(v.x), b = Math.abs(v.y), c = Math.abs(v.z); return a >= b && a >= c ? 0 : b >= c ? 1 : 2; };

  function addPart(G, kind, mkey, o) {
    const vd = unit(kind, o);
    let p = vd.positions, nr = vd.normals;
    const uv = vd.uvs, ix = vd.indices;
    if (o.wr) {                                                  // esfera arrugada (bolsas): desplaza por ruido y recalcula las normales
      p = p.slice(); for (let i = 0; i < p.length; i += 3) {
        const x = p[i] * 2, y = p[i + 1] * 2, z = p[i + 2] * 2, f = 1 + o.wr * (Math.sin(x * 5.1 + y * 3.3 + 1) * Math.sin(z * 4.7 + x * 2.9) + 0.5 * Math.sin(y * 9 + z * 7.3) + 0.3 * Math.sin(x * 13 - z * 11));
        p[i] *= f; p[i + 1] *= f; p[i + 2] *= f;
      }
      nr = []; B.VertexData.ComputeNormals(p, ix, nr);
    }
    const sx = o.sx === undefined ? 1 : o.sx, sy = o.sy === undefined ? 1 : o.sy, sz = o.sz === undefined ? 1 : o.sz;
    B.Matrix.RotationYawPitchRollToRef(o.ry || 0, o.rx || 0, o.rz || 0, _m);
    const tile = U.tile[mkey], g = G[mkey] || (G[mkey] = { p: [], n: [], u: [], c: [], i: [] });
    const base = g.p.length / 3, X = o.x || 0, Y = o.y || 0, Z = o.z || 0;
    let ga = 1;
    if (tile) {                                                  // eje de la veta / cepillado = lado más largo de la pieza (en el espacio del objeto)
      const dims = [Math.abs(sx), Math.abs(sy), Math.abs(sz)];
      let li = kind === "box" ? (dims[0] >= dims[1] && dims[0] >= dims[2] ? 0 : dims[1] >= dims[2] ? 1 : 2) : 1;
      if (o.g !== undefined) li = o.g;
      _v.set(li === 0 ? 1 : 0, li === 1 ? 1 : 0, li === 2 ? 1 : 0); B.Vector3.TransformNormalToRef(_v, _m, _w); ga = dominant(_w);
    }
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const lx = p[3 * i] * sx, ly = p[3 * i + 1] * sy, lz = p[3 * i + 2] * sz;
      B.Vector3.TransformCoordinatesFromFloatsToRef(lx, ly, lz, _m, _v);
      const wx = _v.x + X, wy = _v.y + Y, wz = _v.z + Z;
      B.Vector3.TransformNormalFromFloatsToRef(nr[3 * i] / sx, nr[3 * i + 1] / sy, nr[3 * i + 2] / sz, _m, _w); _w.normalize();
      g.p.push(wx, wy, wz); g.n.push(_w.x, _w.y, _w.z);
      let u = uv[2 * i], v = uv[2 * i + 1];
      if (tile) {
        if (kind === "cyl" && Math.abs(nr[3 * i + 1]) < 0.9) { u *= Math.PI * Math.max(Math.abs(sx), Math.abs(sz)) / tile; v *= Math.abs(sy) / tile; }
        else if (kind === "cyl") { u = lx / tile; v = lz / tile; }
        else if (kind === "sph") { u *= Math.PI * Math.abs(sx) / tile; v *= Math.PI * 0.5 * Math.abs(sy) / tile; }
        else if (kind === "tor") { u *= Math.PI * Math.abs(sx) / tile; v *= Math.PI * Math.abs(sy) * (o.th || 0.1) / tile; }
        else {                                                   // caja: proyección plana en metros según la cara
          const a = dominant(_w), wp = [wx, wy, wz], oth = [0, 1, 2].filter((k) => k !== a);
          if (a === ga) { u = wp[oth[0]]; v = wp[oth[1]]; } else { v = wp[ga]; u = wp[oth.find((k) => k !== ga)]; }
          u /= tile; v /= tile;
        }
      }
      g.u.push(u, v);
      const k = o.ao === false ? 1 : 0.55 + 0.45 * Math.min(1, Math.max(0, wy) / 0.5);     // oclusión de apoyo en el piso
      g.c.push(k, k, k, 1);
    }
    for (let j = 0; j < ix.length; j++) g.i.push(ix[j] + base);
  }
  function bake(name, parts, cast) {
    init();
    const G = {};
    for (const [kind, mkey, o] of parts) addPart(G, kind, mkey, o || {});
    return Object.keys(G).map((mkey) => {
      const g = G[mkey], vd = new B.VertexData();
      vd.positions = g.p; vd.normals = g.n; vd.uvs = g.u; vd.colors = g.c; vd.indices = g.i;
      const m = new B.Mesh("ub:" + name + ":" + mkey, A.scene); vd.applyToMesh(m);
      m.material = A.mats[mkey]; m.hasVertexAlpha = false; m.isPickable = false; m.receiveShadows = true;
      m.position.y = -500; m.freezeWorldMatrix();
      if (A.shadow && cast.indexOf(mkey) >= 0) A.shadow.addShadowCaster(m);
      return m;
    });
  }
  function def(name, cast, fn) { U.defs[name] = { cast, fn }; }
  U.build = function (name) {
    if (U.cache[name]) return U.cache[name];
    const d = U.defs[name]; if (!d) return null;
    const parts = []; d.fn((kind, mkey, o) => parts.push([kind, mkey, o]));
    return (U.cache[name] = bake(name, parts, d.cast));
  };
  /* Instancia un objeto armado bajo "root". Devuelve false si ese objeto no existe (el código viejo de world.js hace de respaldo). */
  U.spawn = function (name, root) {
    let srcs; try { srcs = U.build(name); } catch (e) { console.warn("[Ramma Runner] Mobiliario:", name, e); return false; }
    if (!srcs) return false;
    for (const s of srcs) { const i = s.createInstance("u"); i.position.setAll(0); i.rotation.setAll(0); i.scaling.setAll(1); i.parent = root; i.isPickable = false; }   // createInstance copia la posición de la malla madre (y = -500)
    return true;
  };
  U.has = (name) => !!U.defs[name];

  /* ------------------------- atajos de modelado ------------------------- */
  const PI = Math.PI, H = PI / 2;
  function bolt(add, mat, x, y, z, d, axis) {                    // tornillo hexagonal (axis: "y" arriba, "x"/"z" de costado)
    add("cyl", mat, Object.assign({ x, y, z, sx: d, sy: d * 0.55, sz: d, t: 6, ao: false }, axis === "x" ? { rz: H } : axis === "z" ? { rx: H } : {}));
  }
  function ring(add, mat, x, y, z, d, h, t) { add("cyl", mat, { x, y, z, sx: d, sy: h, sz: d, t: t || 16 }); }

  /* ======================= BANCO ======================= */
  def("bench", ["u_wood", "u_iron"], (add) => {
    for (let k = 0; k < 5; k++) add("box", "u_wood", { x: -0.25 + k * 0.105, y: 0.46, sx: 0.085, sy: 0.045, sz: 1.8 });              // asiento: 5 tablones con luz entre sí
    for (let k = 0; k < 3; k++) add("box", "u_wood", { x: 0.27 + k * 0.034, y: 0.66 + k * 0.118, sx: 0.034, sy: 0.095, sz: 1.8, rz: -0.17 });    // respaldo inclinado
    for (const z of [-0.78, 0, 0.78]) {
      const side = z !== 0;
      add("box", "u_iron", { x: -0.04, y: 0.415, z, sx: 0.56, sy: 0.04, sz: side ? 0.075 : 0.05 });                                   // travesaño del asiento
      add("box", "u_iron", { x: -0.24, y: 0.22, z, sx: 0.055, sy: 0.44, sz: side ? 0.075 : 0.05 });                                   // pata delantera
      add("box", "u_iron", { x: -0.24, y: 0.035, z, sx: 0.11, sy: 0.07, sz: side ? 0.11 : 0.08 });                                    // pie ensanchado
      add("box", "u_iron", { x: 0.24, y: 0.5, z, sx: 0.055, sy: 0.98, sz: side ? 0.075 : 0.05, rz: -0.17 });                           // pata trasera = parante del respaldo
      add("box", "u_iron", { x: 0.2, y: 0.035, z, sx: 0.14, sy: 0.07, sz: side ? 0.11 : 0.08 });
      if (side) {
        add("box", "u_iron", { x: -0.04, y: 0.705, z, sx: 0.5, sy: 0.04, sz: 0.075 });                                                // apoyabrazos
        add("box", "u_iron", { x: -0.24, y: 0.57, z, sx: 0.045, sy: 0.27, sz: 0.06 });
        add("sph", "u_iron", { x: -0.29, y: 0.705, z, sx: 0.09, sy: 0.07, sz: 0.09, seg: 6 });
        add("cyl", "u_iron", { x: 0.0, y: 0.23, z, sx: 0.23, sy: 0.07, sz: 0.23, rx: H, t: 12 });                                      // aro decorativo de fundición
        add("cyl", "u_iron", { x: 0.0, y: 0.23, z, sx: 0.15, sy: 0.075, sz: 0.15, rx: H, t: 12 });
        add("box", "u_iron", { x: 0.07, y: 0.23, z, sx: 0.2, sy: 0.03, sz: 0.06 });
      }
    }
    for (const z of [-0.78, 0, 0.78]) for (let k = 0; k < 5; k++) bolt(add, "u_alu", -0.25 + k * 0.105, 0.486, z, 0.026);                    // tornillos de cada tablón
    for (const z of [-0.78, 0.78]) for (let k = 0; k < 3; k++) bolt(add, "u_alu", 0.27 + k * 0.034 - 0.02, 0.66 + k * 0.118, z, 0.026, "x");
    add("box", "u_iron", { x: 0.31, y: 0.55, z: 0, sx: 0.04, sy: 0.14, sz: 0.04 });                                                  // refuerzo central del respaldo
  });

  /* ======================= CESTO ======================= */
  def("bin", ["u_steel", "u_alu", "u_iron"], (add) => {
    ring(add, "u_iron", 0, 0.03, 0, 0.52, 0.06, 20);                                                                                // zócalo
    add("cyl", "u_steel", { y: 0.555, sx: 0.58, sy: 0.9, sz: 0.58, dt: 0.95, t: 22 });                                              // cuerpo
    for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; add("box", "u_steel", { x: Math.cos(a) * 0.29, y: 0.56, z: Math.sin(a) * 0.29, sx: 0.022, sy: 0.8, sz: 0.045, ry: -a }); }   // nervaduras
    for (const y of [0.16, 0.56, 0.93]) ring(add, "u_alu", 0, y, 0, 0.615, 0.035, 22);                                              // aros de acero
    add("sph", "u_steel", { y: 0.99, sx: 0.64, sy: 0.3, sz: 0.64, seg: 12 });                                                       // tapa abovedada
    add("tor", "u_alu", { y: 0.995, sx: 0.64, sy: 0.64, sz: 0.64, th: 0.06, t: 12 });
    add("sph", "u_alu", { y: 1.13, sx: 0.1, sy: 0.07, sz: 0.1, seg: 6 });
    // boca (del lado de la calle): marco de aluminio y hueco oscuro
    add("box", "u_iron", { x: -0.268, y: 0.8, sx: 0.05, sy: 0.24, sz: 0.34 });
    add("box", "u_alu", { x: -0.285, y: 0.935, sx: 0.04, sy: 0.03, sz: 0.4 }); add("box", "u_alu", { x: -0.285, y: 0.665, sx: 0.04, sy: 0.03, sz: 0.4 });
    for (const z of [-0.2, 0.2]) add("box", "u_alu", { x: -0.285, y: 0.8, z, sx: 0.04, sy: 0.27, sz: 0.03 });
    add("box", "u_alu", { x: -0.3, y: 0.94, sx: 0.03, sy: 0.03, sz: 0.34, rz: 0.3 });                                                // visera
    add("box", "u_alu", { x: -0.292, y: 0.44, z: 0.0, sx: 0.015, sy: 0.17, sz: 0.17 });                                              // plaqueta
    add("box", "u_iron", { x: -0.3, y: 0.3, z: -0.18, sx: 0.03, sy: 0.07, sz: 0.05 });                                               // cierre con candado
    bolt(add, "u_alu", -0.296, 0.44, -0.07, 0.02, "x"); bolt(add, "u_alu", -0.296, 0.44, 0.07, 0.02, "x");
  });

  /* ======================= HIDRANTE ======================= */
  def("hydrant", ["u_hyd", "u_alu"], (add) => {
    ring(add, "u_hyd", 0, 0.03, 0, 0.46, 0.06, 18);                                                                                 // brida de apoyo
    for (let k = 0; k < 4; k++) { const a = k * H + PI / 4; bolt(add, "u_alu", Math.cos(a) * 0.17, 0.075, Math.sin(a) * 0.17, 0.05); }
    add("cyl", "u_hyd", { y: 0.2, sx: 0.31, sy: 0.28, sz: 0.31, dt: 0.92, t: 18 });                                                 // barril inferior
    ring(add, "u_hyd", 0, 0.36, 0, 0.35, 0.05, 18);
    add("cyl", "u_hyd", { y: 0.5, sx: 0.27, sy: 0.24, sz: 0.27, dt: 0.96, t: 18 });                                                 // barril superior
    ring(add, "u_hazY", 0, 0.58, 0, 0.278, 0.035, 18);                                                                              // banda reflectiva
    ring(add, "u_hyd", 0, 0.63, 0, 0.34, 0.045, 18);                                                                                // brida de la tapa
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; bolt(add, "u_alu", Math.cos(a) * 0.145, 0.66, Math.sin(a) * 0.145, 0.032); }
    add("sph", "u_hyd", { y: 0.7, sx: 0.3, sy: 0.22, sz: 0.3, seg: 10 });                                                           // cúpula
    add("cyl", "u_hyd", { y: 0.83, sx: 0.12, sy: 0.08, sz: 0.12, t: 12 });
    add("cyl", "u_alu", { y: 0.89, sx: 0.085, sy: 0.07, sz: 0.085, t: 5 });                                                         // tuerca pentagonal de operación
    for (const z of [-1, 1]) {                                                                                                      // salidas laterales con tapa y cadenita
      add("cyl", "u_hyd", { y: 0.46, z: z * 0.2, sx: 0.14, sy: 0.17, sz: 0.14, rx: H, t: 14 });
      add("cyl", "u_hyd", { y: 0.46, z: z * 0.115, sx: 0.19, sy: 0.04, sz: 0.19, rx: H, t: 14 });
      add("cyl", "u_alu", { y: 0.46, z: z * 0.295, sx: 0.165, sy: 0.05, sz: 0.165, rx: H, t: 14 });
      add("cyl", "u_alu", { y: 0.46, z: z * 0.325, sx: 0.07, sy: 0.03, sz: 0.07, rx: H, t: 6 });
      add("tor", "u_alu", { x: 0.0, y: 0.4, z: z * 0.27, sx: 0.09, sy: 0.09, sz: 0.09, th: 0.12, t: 8, rx: H });
    }
    add("cyl", "u_hyd", { x: -0.2, y: 0.4, sx: 0.2, sy: 0.17, sz: 0.2, rz: H, t: 16 });                                              // boca grande hacia la calle
    add("cyl", "u_hyd", { x: -0.12, y: 0.4, sx: 0.25, sy: 0.04, sz: 0.25, rz: H, t: 16 });
    add("cyl", "u_alu", { x: -0.285, y: 0.4, sx: 0.225, sy: 0.05, sz: 0.225, rz: H, t: 16 });
    add("cyl", "u_alu", { x: -0.315, y: 0.4, sx: 0.08, sy: 0.03, sz: 0.08, rz: H, t: 6 });
  });

  /* ======================= CONOS ======================= */
  def("cones", ["u_cone", "u_rubber"], (add) => {
    for (const [x, z, ry] of [[-0.4, 0, 0.3], [0.4, 0.3, 1.1], [0, -0.5, 2.0]]) {
      add("box", "u_rubber", { x, y: 0.02, z, sx: 0.5, sy: 0.04, sz: 0.5, ry });                                                    // base cuadrada con bisel
      add("box", "u_rubber", { x, y: 0.055, z, sx: 0.42, sy: 0.03, sz: 0.42, ry });
      add("cyl", "u_cone", { x, y: 0.37, z, sx: 0.34, sy: 0.6, sz: 0.34, dt: 0.16, t: 20, ao: true });                              // cuerpo cónico
      const r = (y) => 0.17 - (0.17 - 0.027) * (y - 0.07) / 0.6;                                                                   // radio del cono a esa altura
      for (const [y0, y1] of [[0.25, 0.34], [0.39, 0.46]]) add("cyl", "u_refl", { x, y: (y0 + y1) / 2, z, sx: r(y0) * 2 + 0.008, sy: y1 - y0, sz: r(y0) * 2 + 0.008, dt: (r(y1) * 2 + 0.008) / (r(y0) * 2 + 0.008), t: 20 });   // bandas reflectivas
      add("cyl", "u_cone", { x, y: 0.7, z, sx: 0.07, sy: 0.04, sz: 0.07, t: 10 });
    }
  });

  /* ======================= BUZÓN ======================= */
  def("mailbox", ["u_mail", "u_iron"], (add) => {
    add("box", "u_iron", { y: 0.05, sx: 0.58, sy: 0.1, sz: 0.98 });                                                                 // zócalo
    add("box", "u_mail", { y: 0.46, sx: 0.5, sy: 0.72, sz: 0.88 });                                                                 // cuerpo
    add("cyl", "u_mail", { y: 0.82, sx: 0.5, sy: 0.88, sz: 0.5, rx: H, t: 24 });                                                    // techo curvo
    for (const y of [0.3, 0.62]) add("box", "u_mail", { y, sx: 0.525, sy: 0.03, sz: 0.9 });                                         // costillas de refuerzo
    add("box", "u_mail", { x: -0.3, y: 0.7, sx: 0.07, sy: 0.03, sz: 0.52 });                                                        // visera de la boca
    add("box", "u_iron", { x: -0.256, y: 0.63, sx: 0.02, sy: 0.06, sz: 0.44 });                                                     // ranura
    add("box", "u_alu", { x: -0.262, y: 0.69, sx: 0.025, sy: 0.04, sz: 0.5 }); add("box", "u_alu", { x: -0.262, y: 0.57, sx: 0.025, sy: 0.03, sz: 0.5 });
    add("box", "u_mail", { x: -0.262, y: 0.35, sx: 0.025, sy: 0.3, sz: 0.66 });                                                     // puerta de retiro, con juntas oscuras
    for (const z of [-0.335, 0.335]) add("box", "u_iron", { x: -0.264, y: 0.35, z, sx: 0.02, sy: 0.3, sz: 0.016 });
    for (const y of [0.2, 0.5]) add("box", "u_iron", { x: -0.264, y, sx: 0.02, sy: 0.016, sz: 0.68 });
    add("box", "u_alu", { x: -0.285, y: 0.42, z: 0.12, sx: 0.035, sy: 0.04, sz: 0.24 });                                            // manija
    add("box", "u_iron", { x: -0.28, y: 0.28, z: 0.2, sx: 0.03, sy: 0.07, sz: 0.07 });
    for (const z of [-0.435, 0.435]) { add("box", "u_refl", { x: 0, y: 0.5, z: z * 1.01, sx: 0.28, sy: 0.24, sz: 0.012 }); add("box", "u_alu", { x: 0, y: 0.5, z: z * 1.03, sx: 0.3, sy: 0.26, sz: 0.006 }); }
    for (let k = 0; k < 7; k++) { const z = -0.34 + k * 0.113; bolt(add, "u_alu", -0.262, 0.77, z, 0.025, "x"); bolt(add, "u_alu", -0.262, 0.13, z, 0.025, "x"); }
  });

  /* ======================= BOLARDOS (3) ======================= */
  def("bollards", ["u_iron", "u_hazY"], (add) => {
    for (const z of [-0.9, 0, 0.9]) {
      ring(add, "u_iron", 0, 0.02, z, 0.27, 0.04, 16);
      for (let k = 0; k < 4; k++) { const a = k * H + PI / 4; bolt(add, "u_alu", Math.cos(a) * 0.1, 0.05, z + Math.sin(a) * 0.1, 0.035); }
      add("cyl", "u_iron", { y: 0.14, z, sx: 0.23, sy: 0.2, sz: 0.23, dt: 0.72, t: 16 });                                           // base acampanada
      ring(add, "u_iron", 0, 0.255, z, 0.2, 0.05, 16);
      add("cyl", "u_iron", { y: 0.5, z, sx: 0.16, sy: 0.5, sz: 0.16, t: 18 });                                                      // fuste
      ring(add, "u_hazY", 0, 0.56, z, 0.166, 0.1, 18);                                                                              // banda reflectiva
      ring(add, "u_iron", 0, 0.65, z, 0.19, 0.04, 16);
      add("sph", "u_iron", { y: 0.74, z, sx: 0.17, sy: 0.17, sz: 0.17, seg: 10 });                                                  // cúpula
      ring(add, "u_alu", 0, 0.825, z, 0.06, 0.02, 10);
    }
  });

  /* ======================= BOLSAS DE BASURA ======================= */
  def("bags", ["u_bag"], (add) => {
    [[0, 0.24, 0, 0.72, 0.52], [0.45, 0.19, 0.3, 0.56, 0.4], [-0.35, 0.21, 0.45, 0.62, 0.44], [0.12, 0.52, 0.1, 0.5, 0.38]].forEach(([x, y, z, d, h], i) => {
      add("sph", "u_bag", { x, y, z, sx: d, sy: h, sz: d, seg: 12, wr: 0.1, ry: i });
      add("cyl", "u_bag", { x: x + 0.02, y: y + h * 0.52, z, sx: 0.1, sy: 0.12, sz: 0.1, dt: 0.3, t: 8, rz: (i - 1.5) * 0.2, ao: false });   // nudo de la bolsa
    });
    add("box", "u_card", { x: -0.15, y: 0.13, z: -0.7, sx: 0.62, sy: 0.26, sz: 0.5, ry: 0.35 });                                    // caja de cartón aplastada
    add("box", "u_card", { x: -0.05, y: 0.27, z: -0.7, sx: 0.5, sy: 0.02, sz: 0.4, ry: 0.35, rz: 0.14 });
    add("cyl", "u_alu", { x: 0.62, y: 0.05, z: -0.4, sx: 0.065, sy: 0.12, sz: 0.065, rz: 1.45, t: 10 });                            // lata tirada
  });

  /* ======================= GABINETE ELÉCTRICO ======================= */
  def("cabinet", ["u_cab", "u_conc"], (add) => {
    add("box", "u_conc", { y: 0.07, sx: 0.78, sy: 0.14, sz: 1.42 });                                                                // base de hormigón
    add("box", "u_cab", { y: 0.83, sx: 0.66, sy: 1.38, sz: 1.3 });                                                                  // cuerpo
    for (const z of [-0.31, 0.31]) {
      add("box", "u_cab", { x: -0.34, y: 0.8, z, sx: 0.025, sy: 1.18, sz: 0.58 });                                                  // hojas de las puertas (en relieve)
      add("box", "u_iron", { x: -0.335, y: 1.1, z, sx: 0.015, sy: 0.4, sz: 0.4 });                                                  // fondo oscuro de la rejilla
      for (let k = 0; k < 6; k++) add("box", "u_steel", { x: -0.352, y: 1.26 - k * 0.065, z, sx: 0.035, sy: 0.016, sz: 0.4, rz: 0.55 });     // celosías
      for (const y of [0.3, 0.8, 1.28]) add("cyl", "u_alu", { x: -0.34, y, z: z * 2.0, sx: 0.04, sy: 0.1, sz: 0.04, t: 8 });        // bisagras
    }
    add("box", "u_iron", { x: -0.338, y: 0.8, sx: 0.016, sy: 1.2, sz: 0.022 });                                                     // junta central
    add("box", "u_alu", { x: -0.37, y: 0.82, z: 0.1, sx: 0.03, sy: 0.22, sz: 0.035 });                                              // manija
    add("box", "u_iron", { x: -0.36, y: 0.62, z: 0.1, sx: 0.025, sy: 0.08, sz: 0.08 });                                             // cerradura
    add("box", "u_warn", { x: -0.355, y: 1.38, z: -0.32, sx: 0.012, sy: 0.22, sz: 0.22 });                                          // chapa de advertencia
    add("box", "u_iron", { y: 1.56, sx: 0.78, sy: 0.07, sz: 1.42, rz: 0.04 });                                                      // techo con leve pendiente
    add("box", "u_cab", { x: -0.395, y: 1.5, sx: 0.03, sy: 0.12, sz: 1.42 });                                                       // goterón
    add("cyl", "u_alu", { x: 0.37, y: 0.5, z: 0.5, sx: 0.07, sy: 0.72, sz: 0.07, t: 10 });                                          // caño de conexión por detrás
    add("cyl", "u_alu", { x: 0.37, y: 0.9, z: 0.5, sx: 0.09, sy: 0.05, sz: 0.09, t: 10 });
    bolt(add, "u_alu", -0.35, 0.18, -0.55, 0.04, "x");                                                                              // jabalina de tierra
  });

  /* ======================= CANTERO ======================= */
  def("planter", ["u_conc", "u_granite"], (add) => {
    add("box", "u_conc", { y: 0.05, sx: 1.58, sy: 0.1, sz: 1.98 });
    add("box", "u_conc", { y: 0.37, sx: 1.44, sy: 0.54, sz: 1.84 });
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) add("box", "u_conc", { x: s * 0.735, y: 0.37, z: -0.7 + k * 0.35, sx: 0.03, sy: 0.5, sz: 0.08 });     // pilastras de los laterales
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) add("box", "u_conc", { x: -0.4 + k * 0.4, y: 0.37, z: s * 0.935, sx: 0.08, sy: 0.5, sz: 0.03 });
    add("box", "u_granite", { y: 0.675, sx: 1.64, sy: 0.07, sz: 2.06 });                                                            // coronamiento de granito
    add("box", "u_granite", { y: 0.72, sx: 1.55, sy: 0.03, sz: 1.97 });
    for (const [x, z] of [[-0.72, -0.9], [0.72, -0.9], [-0.72, 0.9], [0.72, 0.9]]) add("box", "u_granite", { x, y: 0.1, z, sx: 0.14, sy: 0.2, sz: 0.14 });   // esquinas
  });

  /* ======================= ALCORQUE (base de los árboles) ======================= */
  function treePit(add, s) {
    const hw = s / 2;
    for (const sg of [-1, 1]) { add("box", "u_granite", { x: sg * (hw - 0.06), y: 0.035, sx: 0.12, sy: 0.07, sz: s }); add("box", "u_granite", { z: sg * (hw - 0.06), y: 0.035, sx: s - 0.24, sy: 0.07, sz: 0.12 }); }   // marco de granito
    add("box", "u_conc", { y: 0.02, sx: s - 0.24, sy: 0.04, sz: s - 0.24 });
    const n = 7, span = s - 0.34;
    for (let k = 0; k < n; k++) { const o = -span / 2 + k * span / (n - 1); add("box", "u_iron", { z: o, y: 0.062, sx: s - 0.3, sy: 0.03, sz: 0.026 }); add("box", "u_iron", { x: o, y: 0.088, sx: 0.026, sy: 0.03, sz: s - 0.3 }); }   // reja de fundición
    for (const sg of [-1, 1]) { add("box", "u_iron", { x: sg * (hw - 0.17), y: 0.078, sx: 0.05, sy: 0.05, sz: s - 0.3 }); add("box", "u_iron", { z: sg * (hw - 0.17), y: 0.078, sx: s - 0.3, sy: 0.05, sz: 0.05 }); }
    add("cyl", "u_iron", { y: 0.075, sx: 0.52, sy: 0.06, sz: 0.52, t: 18 });                                                        // aro alrededor del tronco
    add("cyl", "u_iron", { y: 0.082, sx: 0.4, sy: 0.07, sz: 0.4, t: 14 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bolt(add, "u_alu", x * (hw - 0.17), 0.108, z * (hw - 0.17), 0.045);
  }
  def("treePit", ["u_granite", "u_iron"], (add) => treePit(add, 1.8));
  def("treePit2", ["u_granite", "u_iron"], (add) => treePit(add, 1.4));

  /* ======================= FAROLA (poste y brazo; la luz y el foco los pone world.js) =======================
     Origen en el pie del poste; el brazo sale hacia -x (hacia la calle) y la cabeza queda en x = -1.25. */
  def("lamp", ["u_steel", "u_iron"], (add) => {
    add("box", "u_iron", { y: 0.025, sx: 0.5, sy: 0.05, sz: 0.5 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { bolt(add, "u_alu", x * 0.18, 0.075, z * 0.18, 0.055); add("cyl", "u_alu", { x: x * 0.18, y: 0.035, z: z * 0.18, sx: 0.08, sy: 0.015, sz: 0.08, t: 8, ao: false }); }
    add("cyl", "u_iron", { y: 0.46, sx: 0.36, sy: 0.82, sz: 0.36, dt: 0.72, t: 16 });                                               // pedestal acampanado
    add("cyl", "u_iron", { y: 0.875, sx: 0.28, sy: 0.05, sz: 0.28, t: 16 });
    add("box", "u_alu", { x: -0.15, y: 0.46, sx: 0.02, sy: 0.34, sz: 0.16 }); add("box", "u_iron", { x: -0.158, y: 0.46, sx: 0.012, sy: 0.3, sz: 0.12 });   // puertita de registro
    add("cyl", "u_steel", { y: 1.6, sx: 0.2, sy: 1.46, sz: 0.2, dt: 0.9, t: 14 });                                                  // fuste en tres tramos
    add("cyl", "u_steel", { y: 3.32, sx: 0.18, sy: 2.0, sz: 0.18, dt: 0.89, t: 14 });
    add("cyl", "u_steel", { y: 5.4, sx: 0.16, sy: 2.16, sz: 0.16, dt: 0.81, t: 14 });
    for (const [y, d] of [[1.22, 0.235], [2.34, 0.215], [4.32, 0.19], [5.9, 0.17]]) ring(add, "u_iron", 0, y, 0, d, 0.07, 14);      // collarines y uniones
    add("sph", "u_steel", { y: 6.47, sx: 0.2, sy: 0.2, sz: 0.2, seg: 8 });
    add("cyl", "u_steel", { x: -0.62, y: 6.46, sx: 0.09, sy: 1.25, sz: 0.09, dt: 0.78, rz: H, t: 10 });                              // brazo horizontal
    add("cyl", "u_steel", { x: -0.43, y: 6.05, sx: 0.05, sy: 1.1, sz: 0.05, rz: 0.884, t: 8 });                                     // tornapunta
    add("tor", "u_iron", { x: -0.5, y: 6.12, sx: 0.34, sy: 0.34, sz: 0.34, th: 0.09, t: 8, rx: H });                                // voluta decorativa
    add("box", "u_iron", { x: -1.0, y: 6.46, sx: 0.06, sy: 0.14, sz: 0.14 });                                                       // abrazadera
    // carcasa de la luminaria (el foco emisivo queda en world.js): casco, pestañas y ventilación
    add("box", "u_iron", { x: -1.25, y: 6.56, sx: 0.9, sy: 0.07, sz: 0.46 });
    for (const z of [-0.215, 0.215]) add("box", "u_steel", { x: -1.25, y: 6.45, z, sx: 0.88, sy: 0.12, sz: 0.03 });
    for (const x of [-1.69, -0.81]) add("box", "u_steel", { x, y: 6.45, sx: 0.03, sy: 0.12, sz: 0.46 });
    add("cyl", "u_alu", { x: -1.25, y: 6.62, sx: 0.14, sy: 0.05, sz: 0.14, t: 10 });
    for (let k = 0; k < 6; k++) bolt(add, "u_alu", -1.6 + k * 0.14, 6.6, 0.18, 0.03);
  });

  /* ======================= ESTRUCTURA DE CARTELES (poste, pasarela, marco, reflectores) =======================
     Mismas medidas y posiciones que antes (W 4,8 · H 2,4 · centro 4,7 m · poste 0,5 m detrás); el afiche y las luces siguen en world.js. */
  def("billboard", ["u_steel", "u_iron", "u_sign"], (add) => {
    const W = 4.8, Hh = 2.4, cy = 4.7, pz = 0.5;
    add("box", "u_iron", { y: 0.07, z: pz, sx: 0.95, sy: 0.14, sz: 0.95 });
    for (const bx of [-0.34, 0.34]) for (const bz of [-0.34, 0.34]) { bolt(add, "u_alu", bx, 0.17, pz + bz, 0.09); add("cyl", "u_alu", { x: bx, y: 0.145, z: pz + bz, sx: 0.14, sy: 0.015, sz: 0.14, t: 10, ao: false }); }
    for (const sg of [-1, 1]) add("box", "u_iron", { x: sg * 0.22, y: 0.34, z: pz, sx: 0.46, sy: 0.04, sz: 0.2, rz: sg * -0.98 });  // cartelas de refuerzo
    add("cyl", "u_steel", { y: 1.1, z: pz, sx: 0.46, sy: 2.0, sz: 0.46, dt: 0.9, t: 20 });
    add("cyl", "u_steel", { y: 3.55, z: pz, sx: 0.34, sy: 2.9, sz: 0.34, dt: 0.92, t: 18 });
    ring(add, "u_iron", 0, 2.15, pz, 0.52, 0.1, 18);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; bolt(add, "u_alu", Math.cos(a) * 0.24, 2.21, pz + Math.sin(a) * 0.24, 0.035); }
    add("box", "u_alu", { y: 0.9, z: pz - 0.231, sx: 0.2, sy: 0.3, sz: 0.02 });                                                     // tapa de registro
    add("box", "u_iron", { y: 0.9, z: pz - 0.24, sx: 0.15, sy: 0.25, sz: 0.012 });
    // ménsula en doble T entre el poste y el panel
    add("box", "u_steel", { y: cy - 0.2, z: pz / 2 + 0.1, sx: 0.05, sy: 0.26, sz: pz });
    for (const dy of [-0.15, 0.15]) add("box", "u_steel", { y: cy - 0.2 + dy, z: pz / 2 + 0.1, sx: 0.2, sy: 0.035, sz: pz });
    add("box", "u_iron", { y: cy, z: 0.32, sx: 0.55, sy: 0.55, sz: 0.14 });                                                         // abrazadera al poste
    for (const [bx, by] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) bolt(add, "u_alu", bx, cy + by, 0.245, 0.05, "z");
    // viga trasera en doble T + largueros en U
    add("box", "u_steel", { y: cy, z: 0.3, sx: W * 0.92, sy: 0.14, sz: 0.05 });
    for (const dy of [-0.09, 0.09]) add("box", "u_steel", { y: cy + dy, z: 0.3, sx: W * 0.92, sy: 0.04, sz: 0.2 });
    for (const x of [-W * 0.3, W * 0.3]) {
      add("box", "u_steel", { x, y: cy, z: 0.24, sx: 0.14, sy: Hh * 0.9, sz: 0.05 });
      for (const dx of [-0.065, 0.065]) add("box", "u_steel", { x: x + dx, y: cy, z: 0.2, sx: 0.025, sy: Hh * 0.9, sz: 0.12 });
    }
    // cuerpo del panel (reverso galvanizado) y marco de ángulo con labio
    add("box", "u_sign", { y: cy, z: 0.04, sx: W, sy: Hh, sz: 0.2 });
    for (const sg of [-1, 1]) {
      add("box", "u_steel", { y: cy + sg * (Hh / 2 + 0.05), z: -0.02, sx: W + 0.2, sy: 0.16, sz: 0.34 });
      add("box", "u_steel", { x: sg * (W / 2 + 0.05), y: cy, z: -0.02, sx: 0.16, sy: Hh + 0.32, sz: 0.34 });
      add("box", "u_iron", { y: cy + sg * (Hh / 2 - 0.02), z: -0.2, sx: W + 0.08, sy: 0.05, sz: 0.05 });                               // labio que sujeta el afiche
      add("box", "u_iron", { x: sg * (W / 2 - 0.02), y: cy, z: -0.2, sx: 0.05, sy: Hh + 0.08, sz: 0.05 });
    }
    for (let k = 0; k <= 8; k++) { const x = -W / 2 + k * W / 8; bolt(add, "u_alu", x, cy + Hh / 2 + 0.12, -0.205, 0.04, "z"); bolt(add, "u_alu", x, cy - Hh / 2 - 0.12, -0.205, 0.04, "z"); }
    // pasarela inferior con rejilla y baranda de dos caños
    add("box", "u_steel", { y: cy - Hh / 2 - 0.2, z: -0.22, sx: W * 0.8, sy: 0.04, sz: 0.36 });
    for (let k = 0; k < 15; k++) add("box", "u_iron", { x: -W * 0.38 + k * (W * 0.76 / 14), y: cy - Hh / 2 - 0.17, z: -0.22, sx: 0.025, sy: 0.03, sz: 0.34 });
    for (let k = 0; k <= 6; k++) add("box", "u_steel", { x: -W * 0.4 + k * (W * 0.8 / 6), y: cy - Hh / 2 + 0.06, z: -0.38, sx: 0.035, sy: 0.5, sz: 0.035 });
    add("box", "u_steel", { y: cy - Hh / 2 + 0.3, z: -0.38, sx: W * 0.8, sy: 0.04, sz: 0.04 }); add("box", "u_steel", { y: cy - Hh / 2 + 0.12, z: -0.38, sx: W * 0.8, sy: 0.03, sz: 0.03 });
    // reflectores: brazo, carcasa con visera (el cristal emisivo queda en world.js)
    for (const x of [-W * 0.32, 0, W * 0.32]) {
      add("box", "u_steel", { x, y: cy + Hh / 2 + 0.3, z: -0.32, sx: 0.07, sy: 0.07, sz: 0.62 });
      add("box", "u_steel", { x, y: cy + Hh / 2 + 0.18, z: -0.1, sx: 0.05, sy: 0.24, sz: 0.05 });
      add("box", "u_iron", { x, y: cy + Hh / 2 + 0.34, z: -0.64, sx: 0.34, sy: 0.15, sz: 0.28 });
      add("box", "u_iron", { x, y: cy + Hh / 2 + 0.4, z: -0.66, sx: 0.38, sy: 0.025, sz: 0.34, rx: -0.2 });
      for (const sx of [-1, 1]) add("box", "u_steel", { x: x + sx * 0.17, y: cy + Hh / 2 + 0.31, z: -0.66, sx: 0.025, sy: 0.18, sz: 0.3 });
    }
  });

  /* ======================= OBSTÁCULOS: detalle (las medidas de colisión no cambian) ======================= */
  def("barrier", ["u_white", "u_iron"], (add) => {                  // tablones y luces siguen en world.js
    for (const x of [-1.15, 1.15]) {
      add("box", "u_white", { x, y: 0.49, sx: 0.12, sy: 0.98, sz: 0.12 });                                                         // parante de caño cuadrado
      add("box", "u_alu", { x, y: 0.995, sx: 0.15, sy: 0.03, sz: 0.15 });                                                           // tapa
      add("box", "u_iron", { x, y: 0.03, z: 0, sx: 0.12, sy: 0.06, sz: 0.95 });                                                     // patín
      for (const z of [-0.45, 0.45]) add("box", "u_rubber", { x, y: 0.015, z, sx: 0.14, sy: 0.03, sz: 0.1 });                       // tacos de goma
      for (const sg of [-1, 1]) add("box", "u_iron", { x, y: 0.28, z: sg * 0.22, sx: 0.05, sy: 0.05, sz: 0.62, rx: sg * 0.58 });   // riostras diagonales
      for (const y of [0.75, 0.38]) {
        add("box", "u_alu", { x, y, z: -0.095, sx: 0.22, sy: 0.32, sz: 0.018 });                                                    // platina que sujeta el tablón
        for (const dx of [-0.075, 0.075]) for (const dy of [-0.11, 0.11]) bolt(add, "u_alu", x + dx, y + dy, -0.108, 0.03, "z");
        add("box", "u_alu", { x: x * 1.13, y, sx: 0.02, sy: 0.31, sz: 0.17 });                                                      // tapa de punta del tablón
      }
      add("cyl", "u_iron", { x, y: 1.0, sx: 0.2, sy: 0.05, sz: 0.2, t: 12 });                                                       // base de la luz
      add("cyl", "u_iron", { x, y: 1.195, sx: 0.2, sy: 0.03, sz: 0.2, t: 12 });
      for (let k = 0; k < 4; k++) { const a = k * H + PI / 4; add("box", "u_iron", { x: x + Math.cos(a) * 0.09, y: 1.1, z: Math.sin(a) * 0.09, sx: 0.015, sy: 0.19, sz: 0.015 }); }   // jaula
    }
  });
  def("fence", ["u_white", "u_iron"], (add) => {
    for (const x of [-1.2, 0, 1.2]) {
      add("box", "u_white", { x, y: 0.48, sx: 0.12, sy: 0.96, sz: 0.12 });
      add("box", "u_alu", { x, y: 0.97, sx: 0.15, sy: 0.03, sz: 0.15 });
      add("box", "u_iron", { x, y: 0.03, sx: 0.12, sy: 0.06, sz: 0.8 });
      for (const z of [-0.38, 0.38]) add("box", "u_rubber", { x, y: 0.015, z, sx: 0.14, sy: 0.03, sz: 0.1 });
      for (const y of [0.78, 0.4]) {
        add("box", "u_alu", { x, y, z: -0.115, sx: 0.2, sy: 0.3, sz: 0.018 });
        for (const dx of [-0.07, 0.07]) for (const dy of [-0.1, 0.1]) bolt(add, "u_alu", x + dx, y + dy, -0.128, 0.03, "z");
      }
    }
    for (const x of [-1.2, 1.2]) add("box", "u_alu", { x: x * 1.08, y: 0.78, sx: 0.02, sy: 0.29, sz: 0.2 }), add("box", "u_alu", { x: x * 1.08, y: 0.4, sx: 0.02, sy: 0.29, sz: 0.2 });
    for (const sg of [-1, 1]) add("box", "u_iron", { x: sg * 0.6, y: 0.59, z: 0.13, sx: 1.34, sy: 0.04, sz: 0.03, rz: sg * 0.08 });        // tensor trasero
    for (const x of [-1.2, 1.2]) { add("cyl", "u_iron", { x, y: 1.03, sx: 0.2, sy: 0.05, sz: 0.2, t: 12 }); add("cyl", "u_iron", { x, y: 1.215, sx: 0.2, sy: 0.03, sz: 0.2, t: 12 });
      for (let k = 0; k < 4; k++) { const a = k * H + PI / 4; add("box", "u_iron", { x: x + Math.cos(a) * 0.09, y: 1.12, z: Math.sin(a) * 0.09, sx: 0.015, sy: 0.19, sz: 0.015 }); } }
  });
  def("pallet", ["u_woodW"], (add) => {
    for (let k = 0; k < 5; k++) add("box", "u_woodW", { y: 0.109, z: -0.8 + k * 0.4, sx: 1.8, sy: 0.024, sz: 0.2 });                  // tablas de arriba
    for (const x of [-0.8, 0, 0.8]) add("box", "u_woodW", { x, y: 0.055, sx: 0.1, sy: 0.09, sz: 1.8 });                                // travesaños
    for (const z of [-0.85, 0, 0.85]) add("box", "u_woodW", { y: 0.012, z, sx: 1.8, sy: 0.024, sz: 0.12 });                            // tablas de abajo
    for (let k = 0; k < 5; k++) for (const x of [-0.8, 0, 0.8]) add("box", "u_iron", { x, y: 0.122, z: -0.8 + k * 0.4, sx: 0.025, sy: 0.006, sz: 0.025, ao: false });   // cabezas de clavo
  });
  def("crateHW", ["u_iron", "u_steel"], (add) => {                  // herrajes del cajón (1,7 × 1,5 × 1,7 en y = 0,13 a 1,63)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = sx * 0.85, cz = sz * 0.85;
      add("box", "u_iron", { x: cx - sx * 0.006, y: 0.88, z: cz - sz * 0.07, sx: 0.09, sy: 1.54, sz: 0.03 });                          // esquinero en L
      add("box", "u_iron", { x: cx - sx * 0.07, y: 0.88, z: cz - sz * 0.006, sx: 0.03, sy: 1.54, sz: 0.09 });
      for (const y of [0.3, 0.88, 1.46]) { bolt(add, "u_alu", cx + sx * 0.02, y, cz - sz * 0.1, 0.034, "z"); bolt(add, "u_alu", cx - sx * 0.1, y, cz + sz * 0.02, 0.034, "x"); }
    }
    for (const y of [0.5, 1.28]) for (const s of [-1, 1]) {                                                                           // flejes de acero con hebilla
      add("box", "u_steel", { y, z: s * 0.857, sx: 1.72, sy: 0.05, sz: 0.012 }); add("box", "u_steel", { x: s * 0.857, y, sx: 0.012, sy: 0.05, sz: 1.72 });
    }
    for (const y of [0.5, 1.28]) { add("box", "u_alu", { x: 0.3, y, z: -0.862, sx: 0.12, sy: 0.075, sz: 0.014 }); add("box", "u_iron", { x: 0.3, y, z: -0.868, sx: 0.07, sy: 0.03, sz: 0.01 }); }
    add("box", "u_steel", { y: 1.655, sx: 1.76, sy: 0.04, sz: 1.76 });                                                                // tapa de chapa
    for (const [x, z] of [[-0.78, -0.78], [0.78, -0.78], [-0.78, 0.78], [0.78, 0.78], [0, 0]]) bolt(add, "u_alu", x, 1.685, z, 0.05);
  });
  def("dumpHW", ["u_dump", "u_lid", "u_iron"], (add) => {           // cuerpo de chapa verde (textura de world.js: x ±1,05 · z ±1,6 · y 0,13 a 1,63)
    for (let k = 0; k < 10; k++) for (const s of [-1, 1]) add("box", "u_dump", { x: s * 1.065, y: 0.88, z: -1.35 + k * 0.3, sx: 0.04, sy: 1.18, sz: 0.1 });   // nervaduras laterales
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) add("box", "u_dump", { x: -0.84 + k * 0.42, y: 0.88, z: s * 1.62, sx: 0.1, sy: 1.18, sz: 0.04 });          // y de frente/fondo
    add("box", "u_iron", { y: 0.13, sx: 2.16, sy: 0.07, sz: 3.26 });                                                                   // faldón inferior
    for (const s of [-1, 1]) {
      add("box", "u_dump", { x: s * 1.07, y: 1.62, sx: 0.08, sy: 0.1, sz: 3.3 }); add("box", "u_dump", { z: s * 1.63, y: 1.62, sx: 2.2, sy: 0.1, sz: 0.08 });          // marco superior
      for (const z of [-0.7, 0.7]) { add("box", "u_iron", { x: s * 1.075, y: 0.32, z, sx: 0.04, sy: 0.17, sz: 0.52 }); add("box", "u_dump", { x: s * 1.085, y: 0.43, z, sx: 0.05, sy: 0.04, sz: 0.58 }); add("box", "u_dump", { x: s * 1.085, y: 0.21, z, sx: 0.05, sy: 0.04, sz: 0.58 }); }   // bolsillos de horquilla
      for (const z of [-1.0, 1.0]) for (const k of [0, 1, 2]) bolt(add, "u_alu", s * 1.075, 0.55 + k * 0.45, z, 0.04, "x");
    }
    // tapa plástica: dos hojas con borde y nervaduras, bisagras y manija
    add("box", "u_lid", { y: 1.7, z: 0.55, sx: 2.14, sy: 0.07, sz: 2.2 });
    for (const s of [-1, 1]) { add("box", "u_lid", { x: s * 1.04, y: 1.745, z: 0.55, sx: 0.07, sy: 0.05, sz: 2.2 }); add("box", "u_lid", { z: 0.55 + s * 1.07, y: 1.745, sx: 2.14, sy: 0.05, sz: 0.07 }); }
    for (let k = 0; k < 4; k++) add("box", "u_lid", { y: 1.745, z: -0.2 + k * 0.5, sx: 2.0, sy: 0.04, sz: 0.06 });
    add("box", "u_lid", { y: 1.67, z: -1.25, sx: 2.14, sy: 0.07, sz: 0.55 });
    for (const x of [-0.7, 0.7]) add("cyl", "u_alu", { x, y: 1.74, z: -0.56, sx: 0.06, sy: 0.4, sz: 0.06, rz: H, t: 8 });                // bisagras
    for (const x of [-0.45, 0.45]) add("box", "u_iron", { x, y: 1.79, z: 1.52, sx: 0.05, sy: 0.1, sz: 0.05 });
    add("cyl", "u_alu", { y: 1.85, z: 1.52, sx: 0.04, sy: 1.05, sz: 0.04, rz: H, t: 8 });                                                // manija de la tapa
    // barra de empuje trasera y ruedas con soporte
    for (const x of [-0.55, 0.55]) add("box", "u_iron", { x, y: 1.22, z: -1.7, sx: 0.05, sy: 0.05, sz: 0.2 });
    add("cyl", "u_alu", { y: 1.22, z: -1.8, sx: 0.045, sy: 1.25, sz: 0.045, rz: H, t: 8 });
    for (const x of [-1.0, 1.0]) for (const z of [-1.2, 1.2]) {
      add("box", "u_iron", { x, y: 0.28, z, sx: 0.13, sy: 0.1, sz: 0.24 });
      add("cyl", "u_rubber", { x, y: 0.14, z, sx: 0.28, sy: 0.12, sz: 0.28, rz: H, t: 14 });
      add("cyl", "u_alu", { x, y: 0.14, z, sx: 0.13, sy: 0.135, sz: 0.13, rz: H, t: 10 });
    }
  });
  def("overhead", ["u_steel", "u_sign", "u_iron"], (add) => {       // cartel bajo "AGÁCHATE": el cartel amarillo y la banda siguen en world.js
    for (const x of [-1.3, 1.3]) {
      add("box", "u_iron", { x, y: 0.02, sx: 0.42, sy: 0.04, sz: 0.42 });
      for (const [bx, bz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bolt(add, "u_alu", x + bx * 0.16, 0.06, bz * 0.16, 0.05);
      add("cyl", "u_steel", { x, y: 1.48, sx: 0.22, sy: 2.88, sz: 0.22, dt: 0.88, t: 16 });                                          // poste cónico
      ring(add, "u_iron", x, 0.12, 0, 0.3, 0.16, 16); ring(add, "u_iron", x, 1.0, 0, 0.245, 0.06, 16);
      for (const y of [1.6, 2.6]) { add("box", "u_iron", { x: x * 0.92, y, sx: 0.3, sy: 0.1, sz: 0.3 }); bolt(add, "u_alu", x * 0.92, y, -0.16, 0.04, "z"); }
      add("sph", "u_steel", { x, y: 2.9, sx: 0.22, sy: 0.14, sz: 0.22, seg: 8 });
      add("cyl", "u_iron", { x: x * 0.92, y: 2.93, z: -0.1, sx: 0.2, sy: 0.04, sz: 0.2, t: 12 });
    }
    add("box", "u_sign", { y: 2.1, sx: 2.7, sy: 1.6, sz: 0.26 });                                                                    // cuerpo del cartel
    for (const sg of [-1, 1]) { add("box", "u_steel", { y: 2.1 + sg * 0.84, z: -0.13, sx: 2.76, sy: 0.08, sz: 0.1 }); add("box", "u_steel", { x: sg * 1.36, y: 2.1, z: -0.13, sx: 0.08, sy: 1.6, sz: 0.1 }); }
    for (let k = 0; k <= 6; k++) { bolt(add, "u_alu", -1.3 + k * 0.433, 2.93, -0.19, 0.035, "z"); bolt(add, "u_alu", -1.3 + k * 0.433, 1.27, -0.19, 0.035, "z"); }
    for (const x of [-1.2, 1.2]) for (let k = 0; k < 4; k++) { const a = k * H + PI / 4; add("box", "u_iron", { x: x + Math.cos(a) * 0.085, y: 3.03, z: -0.1 + Math.sin(a) * 0.085, sx: 0.014, sy: 0.17, sz: 0.014 }); }   // jaulas de las balizas
  });

  return U;
})();
