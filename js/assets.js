/* ==========================================================================
   assets.js — Materiales, texturas generadas por código, "piezas" instanciadas
   (boxes/cilindros) y pools de objetos reutilizables.
   ========================================================================== */
(function () {
  const B = BABYLON;
  const CFG = RUN.CONFIG;

  const A = (RUN.assets = {
    scene: null,
    shadow: null,        // ShadowGenerator (lo asigna script.js)
    mats: {},
    masters: {},
    billboardPlanes: [],
    shadowSeen: new Set()
  });

  /* ---------- utilidades ---------- */
  /* Aleatorio de la PISTA: en el modo 1v1 es una secuencia con semilla (mulberry32) para que los dos jugadores corran exactamente lo mismo.
     Fuera del 1v1 es Math.random() de siempre. (Solo lo usa la generación de la pista en world.js.) */
  RUN.seeded = null;
  RUN.seed = (n) => { let a = (n >>> 0) || 1; RUN.seeded = n == null ? null : () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  RUN.gr = () => (RUN.seeded ? RUN.seeded() : Math.random());
  RUN.rand = (a, b) => a + RUN.gr() * (b - a);
  RUN.randInt = (a, b) => Math.floor(RUN.rand(a, b + 1));
  RUN.pick = (arr) => arr[Math.floor(RUN.gr() * arr.length)];
  RUN.clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hex(c) { return B.Color3.FromHexString(c); }

  /* ---------- materiales ---------- */
  A.mat = function (key, color, o) {
    o = o || {};
    if (A.mats[key]) return A.mats[key];
    const m = new B.StandardMaterial("m_" + key, A.scene);
    m.diffuseColor = hex(color);
    m.specularColor = new B.Color3(o.spec === undefined ? 0.08 : o.spec, o.spec === undefined ? 0.08 : o.spec, o.spec === undefined ? 0.08 : o.spec);
    if (o.emissive) m.emissiveColor = hex(o.emissive === true ? color : o.emissive);
    if (o.alpha !== undefined) m.alpha = o.alpha;
    A.mats[key] = m;
    return m;
  };

  /* ---------- Acabado de texturas ----------
     Después de dibujar cada textura se le agrega suciedad, desgaste, brillo y grano fino para que no se vea "plana".
     Solo toca texturas de color (las emisivas, el cielo y las partículas quedan igual). */
  const SKIP_FINISH = /^(foliageTex|leafCard|lampGlowT|poolLightT|lampConeT|sky|flake|bbt|coin|honey|aura|trSE|trFE|facE|signAgE)/;
  function grain(c, w, h, amt) {
    const im = c.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amt;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    c.putImageData(im, 0, 0);
  }
  function streaks(c, w, h, n, a) {                      // chorreaduras verticales de lluvia/suciedad
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y0 = Math.random() * h * 0.7, len = h * (0.12 + Math.random() * 0.35), wd = 0.8 + Math.random() * 2.2;
      const g = c.createLinearGradient(0, y0, 0, y0 + len);
      const dark = Math.random() < 0.8;
      g.addColorStop(0, dark ? `rgba(12,10,8,${a * (0.5 + Math.random())})` : `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(x, y0, wd, len);
    }
  }
  function dirtBottom(c, w, h, frac, a) {                // suciedad acumulada abajo
    const g = c.createLinearGradient(0, h * (1 - frac), 0, h);
    g.addColorStop(0, "rgba(18,14,10,0)"); g.addColorStop(1, `rgba(18,14,10,${a})`);
    c.fillStyle = g; c.fillRect(0, h * (1 - frac), w, h * frac);
  }
  function edgeAO(c, w, h, frac, a) {                    // oscurece los bordes laterales (esquinas)
    for (const s of [0, 1]) {
      const g = c.createLinearGradient(s ? w : 0, 0, s ? w * (1 - frac) : w * frac, 0);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(s ? w * (1 - frac) : 0, 0, w * frac, h);
    }
  }
  function sheen(c, w, h, a) {                           // brillo diagonal de papel / pintura
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.35, "rgba(255,255,255,0)"); g.addColorStop(0.7, `rgba(0,0,0,${a * 0.5})`); g.addColorStop(1, "rgba(0,0,0,0)");
    c.save(); c.globalCompositeOperation = "overlay"; c.fillStyle = g; c.fillRect(0, 0, w, h); c.restore();
  }
  function needles(c, w, h, n) {                         // agujas de pino: trazos oscuros y claros
    c.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y = Math.random() * h, a = -1.2 - Math.random() * 0.8, l = 5 + Math.random() * 9;
      c.strokeStyle = Math.random() < 0.65 ? `rgba(0,30,16,${0.25 + Math.random() * 0.25})` : `rgba(150,230,170,${0.10 + Math.random() * 0.12})`;
      c.lineWidth = 1 + Math.random() * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
  }
  function finish(name, c, w, h) {
    if (SKIP_FINISH.test(name)) return;
    if (/^trS\d/.test(name)) { streaks(c, w, h, 90, 0.16); dirtBottom(c, w, h, 0.4, 0.5); sheen(c, w, h, 0.22); grain(c, w, h, 10); }
    else if (/^trF\d/.test(name)) { streaks(c, w, h, 40, 0.16); dirtBottom(c, w, h, 0.3, 0.45); edgeAO(c, w, h, 0.06, 0.3); sheen(c, w, h, 0.2); grain(c, w, h, 10); }
    else if (/^facB\d/.test(name)) { streaks(c, w, h, 160, 0.10); dirtBottom(c, w, h, 0.18, 0.35); edgeAO(c, w, h, 0.04, 0.3); grain(c, w, h, 9); }
    else if (/^fac/.test(name)) { streaks(c, w, h, 30, 0.12); dirtBottom(c, w, h, 0.25, 0.3); grain(c, w, h, 10); }
    else if (name === "track") grain(c, w, h, 16);
    else if (name === "pave") { grain(c, w, h, 12); }
    else if (/^leafTex/.test(name)) { needles(c, w, h, 500); grain(c, w, h, 10); }
    else if (name === "fenceMesh") { grain(c, w, h, 6); }
    else if (/^crateTex/.test(name)) { streaks(c, w, h, 12, 0.1); dirtBottom(c, w, h, 0.25, 0.3); grain(c, w, h, 9); }
    else if (name === "dumpGreen") { sheen(c, w, h, 0.25); streaks(c, w, h, 22, 0.16); dirtBottom(c, w, h, 0.3, 0.4); grain(c, w, h, 9); }
    else if (/^(hazard|jumpBoard)/.test(name)) { sheen(c, w, h, 0.25); grain(c, w, h, 6); }
    else if (/^(wood|woodDark)Tex$/.test(name)) { grain(c, w, h, 12); streaks(c, w, h, 10, 0.08); }
    else if (name === "trunkTex") { grain(c, w, h, 14); }
    else if (name === "backSnow") grain(c, w, h, 8);
    else if (name === "signAg") { sheen(c, w, h, 0.3); grain(c, w, h, 5); }
  }


  /* ---------- Materiales PBR generados por código ----------
     A cada textura de color se le deriva un mapa de relieve (normal) y un mapa de brillo (especular) a partir de su luminancia:
     juntas, grietas y ventanas quedan hundidas, y lo liso/limpio brilla más que lo sucio. Solo se usa en gráficos Alto y Medio
     (A.setPbr). En Bajo y Muy bajo los mapas ni se generan, así no cuestan memoria ni rendimiento. No usa RUN.gr(): no afecta la pista del 1 vs 1. */
  /* Modo liviano (celulares, tablets y equipos con poca memoria): texturas generadas y mapas de relieve a menor resolución.
     En un celular la memoria (RAM + GPU) se agota mucho antes que la potencia; con las texturas completas el navegador cierra la página. */
  A.lite = (() => { try { return matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) || (navigator.deviceMemory && navigator.deviceMemory <= 4); } catch (e) { return false; } })();
  A.pbrList = []; A.pbrOn = false;
  /* Caché compartida: muchos materiales usan la MISMA textura base (hormigón, metal, ladrillo de nocturna.js). El relieve se calcula una sola vez por
     textura y el mapa de brillo una vez por (textura, brillo base). Cada (textura, fuerza de relieve) comparte una textura normal, porque
     bumpTexture.level es propiedad de la textura. Resultado visual idéntico, con una fracción de memoria y de tiempo de generación. */
  const pbrCalc = {}, pbrNrm = {}, pbrSpc = {};
  function pbrMaps(e) {
    if (e.nrm) return;
    if (e.custom) { e.custom(e); return; }          // mapas dibujados a propósito (trenes): relieve y brillo coinciden con la textura
    const tex = e.tex, sz = tex.getSize(), W0 = sz.width, H0 = sz.height, id = tex.uniqueId;
    const half = A.lite && W0 * H0 > 300000, w = half ? W0 >> 1 : W0, h = half ? H0 >> 1 : H0;      // liviano: relieve y brillo a la mitad de resolución (son mapas suavizados)
    let c = pbrCalc[id];
    if (!c) {
      const src = tex.getContext().getImageData(0, 0, W0, H0).data;
      const hgt = new Float32Array(w * h);
      if (half) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let a = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const j = ((y * 2 + dy) * W0 + x * 2 + dx) * 4; a += src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11; }
          hgt[y * w + x] = a / 1020;
        }
      } else for (let i = 0, j = 0; i < hgt.length; i++, j += 4) hgt[i] = (src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11) / 255;
      const blur = new Float32Array(w * h);                           // desenfoque 3x3: quita el grano fino para que el relieve no "chispee"
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let a = 0;
        for (let dy = -1; dy <= 1; dy++) { const yy = (y + dy + h) % h; for (let dx = -1; dx <= 1; dx++) a += hgt[yy * w + ((x + dx + w) % w)]; }
        blur[y * w + x] = a / 9;
      }
      const nd = new Uint8ClampedArray(w * h * 4), lum = new Float32Array(w * h), cav = new Float32Array(w * h), g = 3.2;   // g: ganancia del relieve (la fuerza final se regula con bumpTexture.level)
      for (let y = 0; y < h; y++) {
        const ym = ((y - 1 + h) % h) * w, y0 = y * w, yp = ((y + 1) % h) * w;
        for (let x = 0; x < w; x++) {
          const xm = (x - 1 + w) % w, xp = (x + 1) % w;
          const dx = (blur[y0 + xp] - blur[y0 + xm]) * g, dy = (blur[yp + x] - blur[ym + x]) * g;
          let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
          const k = (y0 + x) * 4;
          nd[k] = (nx * 0.5 + 0.5) * 255; nd[k + 1] = (ny * 0.5 + 0.5) * 255; nd[k + 2] = (nz * 0.5 + 0.5) * 255; nd[k + 3] = 255;
          lum[y0 + x] = hgt[y0 + x]; cav[y0 + x] = Math.max(0, blur[y0 + x] - hgt[y0 + x] + 0.04) * 6;      // huecos y rayas oscuras: más rugosos
        }
      }
      c = pbrCalc[id] = { nd, lum, cav, w, h };
    }
    const mk = (n) => { const t = new B.DynamicTexture(n, { width: w, height: h }, A.scene, true); t.anisotropicFilteringLevel = 4; return t; };
    const nk = id + "|" + e.n, sk = id + "|" + e.s;
    if (!pbrNrm[nk]) {
      const nt = mk(tex.name + "_n"), nctx = nt.getContext(), nim = nctx.createImageData(w, h);
      nim.data.set(c.nd); nctx.putImageData(nim, 0, 0); nt.update(); pbrNrm[nk] = nt;
    }
    if (!pbrSpc[sk]) {
      const st = mk(tex.name + "_s"), sctx = st.getContext(), sim = sctx.createImageData(w, h), sd = sim.data;
      for (let i = 0, k = 0; i < c.lum.length; i++, k += 4) {
        const sp = Math.max(0, Math.min(1, e.s * (0.35 + 1.15 * c.lum[i]) * (1 - Math.min(0.6, c.cav[i])))) * 255;
        sd[k] = sd[k + 1] = sd[k + 2] = sp; sd[k + 3] = 255;
      }
      sctx.putImageData(sim, 0, 0); st.update(); pbrSpc[sk] = st;
    }
    e.nrm = pbrNrm[nk]; e.spc = pbrSpc[sk];
  }
  // quita del sistema PBR un material que fue reemplazado por otro (así no se generan mapas para materiales que ya no se dibujan)
  A.dropPbr = function (mat) { for (let i = A.pbrList.length - 1; i >= 0; i--) if (A.pbrList[i].mat === mat) A.pbrList.splice(i, 1); };
  // relieve ya adjunto de un material (genera solo los mapas de ese material, no los de todos)
  A.pbrBump = function (mat) {
    const e = A.pbrList.find((x) => x.mat === mat); if (!e) return null;
    pbrMaps(e); const t = e.nrm; t.uScale = e.tex.uScale; t.vScale = e.tex.vScale; t.wrapU = e.tex.wrapU; t.wrapV = e.tex.wrapV; t.level = e.n; return t;
  };

  /* ---------- Luz de entorno (IBL casero) ----------
     Cubo de cielo nocturno dibujado por código (azul oscuro arriba, resplandor cálido de la ciudad en el horizonte, suelo apagado).
     Se usa como reflejo suave en asfalto, vereda, fachadas, trenes y metales: da la luz de ambiente que viene "del cielo" y un brillo
     sutil en lo liso. Solo en Alto y Medio (A.setPbr). */
  let envUrls = null; const envTexCache = {};
  function envFaces() {
    if (envUrls) return envUrls;
    const S = 64, mk = (fn) => { const cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"); fn(c); return cv.toDataURL("image/png"); };
    const side = () => mk((c) => {
      const g = c.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#0b1538"); g.addColorStop(0.35, "#1a2557"); g.addColorStop(0.5, "#6b4a52"); g.addColorStop(0.56, "#3a3040"); g.addColorStop(1, "#14151f");
      c.fillStyle = g; c.fillRect(0, 0, S, S);
    });
    const top = mk((c) => { const g = c.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S * 0.75); g.addColorStop(0, "#050a1c"); g.addColorStop(1, "#16204a"); c.fillStyle = g; c.fillRect(0, 0, S, S); });
    const bot = mk((c) => { c.fillStyle = "#1a1a26"; c.fillRect(0, 0, S, S); });
    envUrls = [side(), top, side(), side(), bot, side()];     // +X, +Y, +Z, -X, -Y, -Z
    return envUrls;
  }
  function envTex(level) {
    const k = level.toFixed(2);
    if (!envTexCache[k]) { const t = B.CubeTexture.CreateFromImages(envFaces(), A.scene); t.level = level; t.coordinatesMode = B.Texture.CUBIC_MODE; envTexCache[k] = t; }
    return envTexCache[k];
  }
  A.envTex = envTex;
  function pbrAttach(e, on) {
    const m = e.mat;
    if (on) {
      pbrMaps(e);
      for (const t of [e.nrm, e.spc]) { t.uScale = e.tex.uScale; t.vScale = e.tex.vScale; t.wrapU = e.tex.wrapU; t.wrapV = e.tex.wrapV; }
      e.nrm.level = e.n;
      m.bumpTexture = e.nrm; m.specularTexture = e.spc; m.specularColor = new B.Color3(1, 1, 1); m.specularPower = e.p;
      if (e.r) { try { m.reflectionTexture = envTex(e.r); } catch (er) { console.warn("[Ramma Runner] Entorno", er); } }
    } else {
      m.bumpTexture = null; m.specularTexture = null; m.specularColor = e.sc; m.specularPower = e.sp0;
      if (e.r) m.reflectionTexture = null;
    }
  }
  // n = fuerza del relieve, s = brillo base (0 a 1), p = dureza del brillo (más alto = reflejo más chico y fuerte)
  A.pbr = function (mat, tex, o) {
    if (!mat || !tex || !tex.getContext) return;
    const e = { mat, tex, n: o.n, s: o.s, p: o.p, r: o.r || 0, sc: mat.specularColor.clone(), sp0: mat.specularPower, nrm: null, spc: null, custom: o.custom };
    A.pbrList.push(e);
    if (A.pbrOn) pbrAttach(e, true);
  };
  A.setPbr = function (on) {
    on = !!on; if (A.pbrOn === on) return; A.pbrOn = on;
    for (const e of A.pbrList) pbrAttach(e, on);
    for (const k in pbrCalc) delete pbrCalc[k];          // los cálculos intermedios (decenas de MB) no se conservan
  };

  function dyn(name, w, h, draw) {
    const t = new B.DynamicTexture(name, { width: w, height: h }, A.scene, true);
    t.anisotropicFilteringLevel = 8;          // texturas nítidas en ángulos rasantes (calle, fachadas)
    const ctx = t.getContext();
    draw(ctx, w, h);
    finish(name, ctx, w, h);
    t.update();
    return t;
  }

  /* ---------- copas de árbol: icoesfera desplazada con ruido (lóbulos grandes + bultos medianos + detalle fino),
     normales suaves y color por vértice (arriba más claro, abajo y huecos más oscuros). Se instancian y se escalan como cualquier pieza. ---------- */
  function buildBlob(id, seed) {
    const hash = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed + 1, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1; };
    const sm = (t) => t * t * (3 - 2 * t);
    const noise = (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
      const L = (a, b, t) => a + (b - a) * t;
      return L(L(L(hash(xi, yi, zi), hash(xi + 1, yi, zi), fx), L(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), fx), fy),
               L(L(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), fx), L(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), fx), fy), fz);
    };
    const m = B.MeshBuilder.CreateIcoSphere(id, { radius: 0.5, subdivisions: 3, flat: false }, A.scene);
    const pos = m.getVerticesData(B.VertexBuffer.PositionKind), idx = m.getIndices(), col = new Array((pos.length / 3) * 4);
    for (let i = 0; i < pos.length; i += 3) {
      const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]) || 1, dx = pos[i] / l, dy = pos[i + 1] / l, dz = pos[i + 2] / l;
      const n1 = noise(dx * 1.7 + seed * 5, dy * 1.7, dz * 1.7), n2 = noise(dx * 4.2, dy * 4.2 + seed * 3, dz * 4.2), n3 = noise(dx * 9, dy * 9, dz * 9 + seed);
      const r = 0.5 * (1 + n1 * 0.2 + n2 * 0.13 + n3 * 0.05);
      pos[i] = dx * r; pos[i + 1] = dy * r * 0.96; pos[i + 2] = dz * r;
      const lit = 0.62 + 0.3 * dy + 0.28 * n2 + 0.12 * n3 - (dy < -0.25 ? 0.22 * (-dy - 0.25) * 3 : 0) + 0.1 * (dx * 0.4 - dz * 0.2);   // luz de arriba + oclusión abajo
      const k = Math.max(0.3, Math.min(1.12, lit)), i4 = (i / 3) * 4;
      col[i4] = k * (0.86 + 0.1 * n1); col[i4 + 1] = k; col[i4 + 2] = k * (0.74 - 0.08 * n2); col[i4 + 3] = 1;
    }
    const nor = []; B.VertexData.ComputeNormals(pos, idx, nor);
    m.setVerticesData(B.VertexBuffer.PositionKind, pos); m.setVerticesData(B.VertexBuffer.NormalKind, nor); m.setVerticesData(B.VertexBuffer.ColorKind, col, false);
    m.hasVertexAlpha = false;
    return m;
  }

  /* ---------- piezas instanciadas ---------- */
  function master(kind, matKey) {
    const id = kind + ":" + matKey;
    if (A.masters[id]) return A.masters[id];
    let m;
    if (kind === "box") m = B.MeshBuilder.CreateBox(id, { size: 1 }, A.scene);
    else if (kind === "cyl") m = B.MeshBuilder.CreateCylinder(id, { height: 1, diameter: 1, tessellation: 14 }, A.scene);
    else if (kind === "cone") m = B.MeshBuilder.CreateCylinder(id, { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 14 }, A.scene);
    else if (kind === "plane") m = B.MeshBuilder.CreatePlane(id, { size: 1 }, A.scene);
    else if (kind === "pyr") m = B.MeshBuilder.CreateCylinder(id, { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 4 }, A.scene);   // pirámide (techo a cuatro aguas)
    else if (/^blob\d$/.test(kind)) m = buildBlob(id, +kind.slice(4));
    else if (kind === "coin") {
      // Moneda: las tapas usan la textura completa; el canto usa una esquina (plateada lisa)
      const side = new B.Vector4(0, 0, 0.03, 0.03), cap = new B.Vector4(0, 0, 1, 1);
      m = B.MeshBuilder.CreateCylinder(id, { height: 1, diameter: 1, tessellation: 36, faceUV: [cap, side, cap] }, A.scene);
    } else m = B.MeshBuilder.CreateSphere(id, { diameter: 1, segments: 10 }, A.scene);
    m.material = A.mats[matKey];
    {   // las piezas opacas con luz reciben sombras (obstáculos, trenes, decoración); monedas, brillos, transparencias y sombras de contacto no
      const mt = m.material, em = mt && mt.emissiveColor ? mt.emissiveColor.r + mt.emissiveColor.g + mt.emissiveColor.b : 0;
      m.receiveShadows = kind !== "coin" && !!mt && mt.alpha >= 1 && !mt.disableLighting && em < 0.9 && !/^(blob|lootRay)/.test(matKey);
    }
    { const mt = m.material; if ((kind === "box" || kind === "cyl") && mt && !mt.disableLighting && mt.alpha >= 1 && !(mt.emissiveColor && mt.emissiveColor.r + mt.emissiveColor.g + mt.emissiveColor.b >= 0.9)) RUN.Depth.ao(m); }
    m.position.y = -500;               // el "original" queda bajo el mundo, visible (necesario para sombras)
    m.freezeWorldMatrix();
    m.isPickable = false;
    A.masters[id] = m;
    return m;
  }

  /* part("box","matKey", parent, {x,y,z,sx,sy,sz,rx,ry,rz,shadow}) */
  A.part = function (kind, matKey, parent, o) {
    o = o || {};
    const src = master(kind, matKey);
    const inst = src.createInstance("i");
    inst.parent = parent;
    inst.position.set(o.x || 0, o.y || 0, o.z || 0);
    inst.scaling.set(o.sx === undefined ? 1 : o.sx, o.sy === undefined ? 1 : o.sy, o.sz === undefined ? 1 : o.sz);
    inst.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    inst.isPickable = false;
    if (o.shadow && A.shadow && !A.shadowSeen.has(src.name)) {
      A.shadow.addShadowCaster(src);
      A.shadowSeen.add(src.name);
    }
    return inst;
  };
  A.node = function (name, parent) {
    const n = new B.TransformNode(name, A.scene);
    if (parent) n.parent = parent;
    return n;
  };

  /* ---------- Pool genérico ---------- */
  A.pools = {};
  /* ---------- Prefabs horneados ----------
     Cada edificio, decoración, cartel o pórtico se arma primero con cientos de piezas instanciadas (A.part). Babylon evalúa CADA pieza,
     cada cuadro (matriz, caja, frustum), aunque esté lejos u oculta en el pool. Al crear el primer ejemplar de un tipo, sus piezas se
     fusionan en una malla por pieza maestra (misma geometría, material, color de vértice y sombras); los demás ejemplares son instancias
     de esas pocas mallas. Se ve exactamente igual, pero la escena pasa de ~10 000 a ~3 000 mallas. */
  const BAKE = /^(bld\d|mb|dec:|bb\d|gantry)/;
  A.tpl = {}; A.bakedAll = [];
  function hookShadow() {
    const sh = A.shadow; if (!sh || sh._rrHook) return;
    sh._rrHook = true; const orig = sh.addShadowCaster.bind(sh);
    sh.addShadowCaster = function (mesh, inc) { orig(mesh, inc); if (mesh && mesh._bakedTpls) mesh._bakedTpls.forEach((t) => orig(t, false)); return sh; };
  }
  const KINDS = [B.VertexBuffer.PositionKind, B.VertexBuffer.NormalKind, B.VertexBuffer.UVKind, B.VertexBuffer.UV2Kind, B.VertexBuffer.ColorKind];
  const isCaster = (m) => !!(A.shadow && A.shadow.getShadowMap().renderList.indexOf(m) >= 0);
  const sigOf = (m) => KINDS.map((k) => (m.isVerticesDataPresent(k) ? 1 : 0)).join("") + "|" + (m.material ? m.material.uniqueId : 0) + "|" + (m.receiveShadows ? 1 : 0) + "|" + (isCaster(m) ? 1 : 0) + "|" + (m.hasVertexAlpha ? 1 : 0) + "|" + m.renderingGroupId + "|" + m.alphaIndex + "|" + m.layerMask;
  /* fusiona varias piezas (maestro + matriz) que comparten material, sombras y atributos en una sola malla */
  function mergeEntries(entries, name, shared) {
    const first = entries[0].master, present = KINDS.map((k) => first.isVerticesDataPresent(k));
    let nvT = 0, niT = 0; entries.forEach((e) => { e.P = e.master.getVerticesData(KINDS[0]); e.idx = e.master.getIndices(); nvT += e.P.length / 3; niT += e.idx.length; });
    const out = KINDS.map((k, q) => (present[q] ? new Float32Array(nvT * (q === 2 || q === 3 ? 2 : q === 4 ? 4 : 3)) : null)), ni = new Uint32Array(niT);
    const v = new B.Vector3(), nrm = new B.Vector3(), inv = new B.Matrix(); let vo = 0, io = 0;
    for (const e of entries) {
      const m = e.rel, nv = e.P.length / 3, idx = e.idx, det = m.determinant(); m.invertToRef(inv); const t = inv.m;
      const N = present[1] ? e.master.getVerticesData(KINDS[1]) : null;
      for (let i = 0; i < nv; i++) {
        B.Vector3.TransformCoordinatesFromFloatsToRef(e.P[i * 3], e.P[i * 3 + 1], e.P[i * 3 + 2], m, v);
        const o = (vo + i) * 3; out[0][o] = v.x; out[0][o + 1] = v.y; out[0][o + 2] = v.z;
        if (N) {
          const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2];
          nrm.set(x * t[0] + y * t[1] + z * t[2], x * t[4] + y * t[5] + z * t[6], x * t[8] + y * t[9] + z * t[10]).normalize();
          out[1][o] = nrm.x; out[1][o + 1] = nrm.y; out[1][o + 2] = nrm.z;
        }
      }
      for (let q = 2; q < 5; q++) if (present[q]) { const d = e.master.getVerticesData(KINDS[q]), w = q === 4 ? 4 : 2; out[q].set(d, vo * w); }
      for (let i = 0; i < idx.length; i += 3) {
        const b = io + i, a0 = idx[i] + vo, a1 = idx[i + 1] + vo, a2 = idx[i + 2] + vo;
        if (det < 0) { ni[b] = a0; ni[b + 1] = a2; ni[b + 2] = a1; } else { ni[b] = a0; ni[b + 1] = a1; ni[b + 2] = a2; }
      }
      vo += nv; io += idx.length;
    }
    const vd = new B.VertexData(); vd.positions = out[0]; vd.indices = ni;
    if (out[1]) vd.normals = out[1]; if (out[2]) vd.uvs = out[2]; if (out[3]) vd.uvs2 = out[3]; if (out[4]) vd.colors = out[4];
    const mesh = new B.Mesh(name, A.scene); vd.applyToMesh(mesh, false);
    mesh.material = first.material; mesh.receiveShadows = first.receiveShadows; mesh.hasVertexAlpha = first.hasVertexAlpha;
    mesh.isPickable = false; mesh.renderingGroupId = first.renderingGroupId; mesh.alphaIndex = first.alphaIndex; mesh.layerMask = first.layerMask;
    if (shared) {                       // molde compartido: queda bajo el mundo y lo instancian los prefabs
      mesh.position.y = -500; mesh.freezeWorldMatrix(); mesh._src = first;
      const seen = new Set(); entries.forEach((e) => { if (!seen.has(e.master)) { seen.add(e.master); (e.master._bakedTpls = e.master._bakedTpls || []).push(mesh); } });
      A.bakedAll.push(mesh);
    } else { mesh._src = first; A.bakedAll.push(mesh); }
    if (isCaster(first)) {
      A.shadow.addShadowCaster(mesh, false);
      if (shared) {                      // gemelo que NO proyecta sombra (misma geometría): se usa en los tramos lejanos, fuera del alcance de las sombras
        const tw = mesh.clone("tw:" + name); tw.isPickable = false; tw.position.y = -500; tw.freezeWorldMatrix(); tw._src = first; A.bakedAll.push(tw); mesh._twin = tw;
      }
    }
    return mesh;
  }
  /* reúne las piezas instanciadas bajo `root` (matrices relativas a root) y devuelve las mallas fusionadas; false si hay algo que no se puede hornear */
  function collect(root, shared, strict) {
    root.computeWorldMatrix(true);
    const inv = root.getWorldMatrix().clone().invert(), nodes = root.getDescendants(false), bySig = new Map(), dead = [];
    for (const n of nodes) {
      if (!(n instanceof B.AbstractMesh)) continue;
      if (!(n instanceof B.InstancedMesh)) { if (strict) return false; continue; }
      const sm = n.sourceMesh;
      if (!sm || !sm.getIndices() || sm.hasThinInstances || sm.skeleton || sm.morphTargetManager || !n.isEnabled(false) || !n.isVisible || n.visibility !== 1 || n.billboardMode) { if (strict) return false; continue; }
    }
    hookShadow();
    for (const n of nodes) {
      if (!(n instanceof B.InstancedMesh)) continue;
      const sm = n.sourceMesh; if (!sm || !sm.getIndices() || sm.hasThinInstances || sm.skeleton || sm.morphTargetManager || !n.isEnabled(false) || !n.isVisible || n.visibility !== 1 || n.billboardMode) continue;
      if (!shared && isCaster(sm)) continue;                // en los tramos, lo que proyecta sombras queda como instancias (una malla gigante por tramo se dibujaría entera en cada cascada)
      n.computeWorldMatrix(true);
      const sig = sigOf(sm), g = bySig.get(sig) || []; g.push({ master: sm, rel: n.getWorldMatrix().multiply(inv), node: n }); bySig.set(sig, g);
    }
    if (!bySig.size) return false;
    // los grupos chicos no valen una malla propia (sumarían draw calls): quedan como instancias de su pieza maestra
    const thr = shared ? 4 : 16, list = [], loose = []; let k = 0;
    bySig.forEach((entries) => {
      if (entries.length < thr) { entries.forEach((e) => loose.push(e)); return; }
      list.push(mergeEntries(entries, "bk" + (k++) + ":" + entries[0].master.name, shared)); entries.forEach((e) => dead.push(e.node));
    });
    return { list, dead, loose };
  }
  function putLoose(root, e) {
    const i = e.master.createInstance("bl"), sc = new B.Vector3(), q = new B.Quaternion(), p = new B.Vector3();
    e.rel.decompose(sc, q, p); i.scaling.copyFrom(sc); i.rotationQuaternion = q; i.position.copyFrom(p); i.isPickable = false; i.parent = root; return i;
  }
  function extractTemplate(it) {
    if (Object.keys(it).some((k) => k !== "root")) return false;
    const r = collect(it.root, true, true); if (!r) return false;
    return { list: r.list, loose: r.loose.map((e) => ({ master: e.master, rel: e.rel })), rootName: it.root.name };
  }
  /* contenido fijo de un tramo (veredas, farolas, calle): se funde una sola vez al crear el tramo */
  A.bakeStatic = function (root) {
    if (window.RR_NOBAKE) return;
    const r = collect(root, false, false); if (!r) return;
    r.dead.forEach((n) => n.dispose());
    r.list.forEach((m) => { m.parent = root; });
  };
  function attach(root, t) {
    for (const e of t.loose) putLoose(root, e);
    for (const tm of t.list) {
      const i = tm.createInstance("bk"); i.position.setAll(0); i.rotation.setAll(0); i.scaling.setAll(1); i.isPickable = false; i.parent = root;
      if (tm._twin) {
        const j = tm._twin.createInstance("bkp"); j.position.setAll(0); j.rotation.setAll(0); j.scaling.setAll(1); j.isPickable = false; j.parent = root; j.setEnabled(false);
        (root._rrCast = root._rrCast || []).push(i); (root._rrPlain = root._rrPlain || []).push(j);
      }
    }
  }
  /* near = true: el prefab proyecta sombras; false: usa los gemelos sin sombra (tramos más allá del alcance de las sombras) */
  A.setShadowNear = function (it, near) {
    const r = it.root; if (!r._rrCast || r._rrNear === near) return; r._rrNear = near;
    for (const m of r._rrCast) m.setEnabled(near); for (const m of r._rrPlain) m.setEnabled(!near);
  };
  function build(key, factory) {
    let t = A.tpl[key];
    if (t === undefined) {
      const it = factory();
      try { t = A.tpl[key] = extractTemplate(it); } catch (e) { console.warn("[Ramma Runner] bake", key, e); t = A.tpl[key] = false; }
      if (!t) return it;
      it.root.getDescendants(false).forEach((n) => n.dispose()); attach(it.root, t);
      return it;
    }
    if (!t) return factory();
    const root = A.node(t.rootName); attach(root, t); return { root };
  }
  A.syncBaked = function () { A.bakedAll.forEach((m) => { const s = m._src; if (m.material !== s.material) m.material = s.material; if (m.receiveShadows !== s.receiveShadows) m.receiveShadows = s.receiveShadows; }); };

  A.acquire = function (key, factory) {
    const list = (A.pools[key] = A.pools[key] || []);
    const it = list.length ? list.pop() : (BAKE.test(key) && A.tpl[key] !== false && !window.RR_NOBAKE ? build(key, factory) : factory());
    it.key = key;
    it.root.setEnabled(true);
    return it;
  };
  A.release = function (it) {
    A.setShadowNear(it, true);
    it.root.setEnabled(false);
    it.root.parent = null;
    A.pools[it.key].push(it);
  };

  /* ---------- Texturas ---------- */
  function buildTextures() {
    const L = CFG.chunkLength, W = CFG.laneWidth * CFG.laneCount;

    // Vías de tren (periódica en Z: sleepers cada 1 unidad)
    A.texTrack = dyn("track", 512, 1024, (c, w, h) => {
      c.fillStyle = "#4a4f5c"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const g = 60 + Math.random() * 60 | 0;
        c.fillStyle = `rgb(${g},${g},${g + 8})`;
        c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
      }
      RUN.Tex.asphalt(c, w, h);
      const pxU = w / W, pxZ = h / L;
      for (let l = 0; l < CFG.laneCount; l++) {
        const cx = (l + 0.5) * CFG.laneWidth * pxU;
        c.fillStyle = "rgba(30,26,22,.55)"; c.fillRect(cx - 1.25 * pxU, 0, 2.5 * pxU, h);   // lecho
        for (let k = 0; k < 2200; k++) {                                                    // grava del balasto
          const gx = cx + (Math.random() - 0.5) * 2.5 * pxU, gy = Math.random() * h, g = 80 + Math.random() * 90 | 0;
          c.fillStyle = `rgba(${g},${g},${g + 8},.75)`; c.beginPath(); c.ellipse(gx, gy, 1.5 + Math.random() * 2.8, 1 + Math.random() * 2, Math.random() * 3, 0, 7); c.fill();
        }
        for (let k = 0; k < L; k++) {
          c.fillStyle = k % 2 ? "#6b4a2f" : "#755335";
          c.fillRect(cx - 1.15 * pxU, k * pxZ + pxZ * 0.25, 2.3 * pxU, pxZ * 0.45);
        }
        for (const s of [-0.72, 0.72]) {
          c.fillStyle = "#8d949e"; c.fillRect(cx + s * pxU - 0.07 * pxU, 0, 0.14 * pxU, h);
          c.fillStyle = "#d6dbe2"; c.fillRect(cx + s * pxU - 0.02 * pxU, 0, 0.04 * pxU, h);
        }
      }
      // manchas de aceite y hollín entre carriles, y charcos que reflejan un poco la luz
      for (let l = 1; l < CFG.laneCount; l++) { c.fillStyle = "rgba(10,12,18,.35)"; c.fillRect(l * CFG.laneWidth * pxU - 6, 0, 12, h); }
    });
    A.matTrack = new B.StandardMaterial("track", A.scene);
    A.matTrack.diffuseTexture = A.texTrack;
    A.matTrack.specularColor = B.Color3.Black();
    A.pbr(A.matTrack, A.texTrack, { n: 0.9, s: 0.3, p: 26, r: 0.3 });      // asfalto mojado: relieve de grano y brillo de las luces

    // Vereda
    const tp = dyn("pave", 256, 256, (c, w, h) => {
      c.fillStyle = "#1c2030"; c.fillRect(0, 0, w, h);                                   // juntas oscuras
      for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) {                            // baldosas de cemento
        const x = q * 128 + 3, y = r * 128 + 3, g = 92 + Math.random() * 22 | 0;
        c.fillStyle = `rgb(${g - 6},${g},${g + 16})`; c.fillRect(x, y, 122, 122);
        c.fillStyle = "rgba(255,255,255,.07)"; c.fillRect(x, y, 122, 3); c.fillRect(x, y, 3, 122);
        c.fillStyle = "rgba(0,0,20,.16)"; c.fillRect(x, y + 118, 122, 4); c.fillRect(x + 118, y, 4, 122);
        for (let k = 0; k < 4; k++) { c.fillStyle = `rgba(0,0,20,${0.04 + Math.random() * 0.06})`; c.beginPath(); c.ellipse(x + Math.random() * 122, y + Math.random() * 122, 10 + Math.random() * 24, 6 + Math.random() * 12, Math.random() * 3, 0, 7); c.fill(); }
      }
      for (let i = 0; i < 160; i++) { c.fillStyle = Math.random() < 0.08 ? "rgba(235,215,90,.7)" : `rgba(40,45,70,${Math.random() * 0.4})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }   // manchas y algún chicle
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "20,30,60"},${Math.random() * 0.07})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    });
    tp.uScale = 3.5 / 1.75; tp.vScale = L / 1.75;
    A.matPave = new B.StandardMaterial("pave", A.scene);
    A.matPave.diffuseTexture = tp; A.matPave.specularColor = B.Color3.Black();
    A.pbr(A.matPave, tp, { n: 1.1, s: 0.16, p: 22, r: 0.15 });

    // Suelo de fondo (entre veredas y edificios): asfalto gastado con parches y manchas
    const bk = dyn("backSnow", 256, 256, (c, w, h) => {
      c.fillStyle = "#2a2f44"; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 36; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "120,135,175" : "8,12,30"},${0.05 + Math.random() * 0.06})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 14 + Math.random() * 34, 7 + Math.random() * 16, Math.random() * 3, 0, 7); c.fill(); }   // parches
      for (let k = 0; k < 3200; k++) { c.fillStyle = `rgba(${Math.random() < 0.55 ? "170,185,220" : "10,14,34"},${0.03 + Math.random() * 0.09})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5); }   // grano de asfalto
      for (let k = 0; k < 5; k++) { c.strokeStyle = "rgba(8,10,24,.55)"; c.lineWidth = 1.4; c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (Math.random() - 0.4) * 22; y += (Math.random() - 0.5) * 22; c.lineTo(x, y); } c.stroke(); }   // grietas
    });
    bk.uScale = 120 / 7; bk.vScale = L / 7;
    A.matBack = new B.StandardMaterial("backGround", A.scene);
    A.matBack.diffuseTexture = bk; A.matBack.specularColor = B.Color3.Black(); A.matBack.emissiveColor = new B.Color3(0.05, 0.06, 0.1);
    A.pbr(A.matBack, bk, { n: 0.8, s: 0.1, p: 18, r: 0.1 });

    // Cielo: degradé nocturno que termina EXACTAMENTE en el color de la niebla (#2a1e50), resplandor cálido de la ciudad,
    // nubes finas y siluetas lejanas con ventanitas. Así los edificios del fondo se funden con el horizonte sin costura.
    const sky = dyn("sky", 1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#040818"); g.addColorStop(0.28, "#0a1438"); g.addColorStop(0.42, "#16215a"); g.addColorStop(0.5, "#1f2b62"); g.addColorStop(0.56, "#2a1e50"); g.addColorStop(1, "#2a1e50");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 520; i++) {          // estrellas (más chicas y tenues cerca del horizonte)
        const y = Math.random() * h * 0.46, a = (0.35 + Math.random() * 0.65) * (1 - y / (h * 0.55));
        c.fillStyle = `rgba(255,255,${220 + Math.random() * 35 | 0},${a})`;
        const r = Math.random() < 0.08 ? 2.2 : 1.1; c.fillRect(Math.random() * w, y, r, r);
      }
      for (let i = 0; i < 26; i++) {           // nubes finas alargadas, iluminadas por abajo con la luz de la ciudad
        const x = Math.random() * w, y = h * (0.2 + Math.random() * 0.26), rw = 80 + Math.random() * 190, rh = 5 + Math.random() * 12;
        const cg = c.createRadialGradient(x, y, 1, x, y, rw);
        cg.addColorStop(0, "rgba(150,165,215,.16)"); cg.addColorStop(1, "rgba(150,165,215,0)");
        c.save(); c.translate(x, y); c.scale(1, rh / rw); c.translate(-x, -y); c.fillStyle = cg; c.beginPath(); c.arc(x, y, rw, 0, 7); c.fill(); c.restore();
      }
      const hz = h * 0.52;
      const gl = c.createLinearGradient(0, h * 0.36, 0, hz + 14);
      gl.addColorStop(0, "rgba(255,150,80,0)"); gl.addColorStop(0.75, "rgba(255,150,85,.17)"); gl.addColorStop(1, "rgba(255,135,70,.26)");
      c.fillStyle = gl; c.fillRect(0, h * 0.36, w, hz + 14 - h * 0.36);
      for (const L of [{ col: "#1a2350", mx: 44, lit: 0.16 }, { col: "#121a40", mx: 28, lit: 0.22 }]) {   // 2 capas de siluetas
        let x = -10;
        while (x < w) {
          const bw = 12 + Math.random() * 32, bh = 7 + Math.random() * L.mx;
          c.fillStyle = L.col; c.fillRect(x, hz - bh, bw, bh + 40);
          for (let wy = hz - bh + 4; wy < hz - 3; wy += 5) for (let wx = x + 3; wx < x + bw - 3; wx += 5) if (Math.random() < L.lit) { c.fillStyle = `rgba(255,${200 + Math.random() * 30 | 0},130,${0.35 + Math.random() * 0.35})`; c.fillRect(wx, wy, 2, 2.5); }
          x += bw + Math.random() * 5;
        }
      }
      c.fillStyle = "#2a1e50"; c.fillRect(0, hz + 6, w, h - hz - 6);     // por debajo del horizonte: color de niebla
    });
    A.texSky = sky;

    // Carteles publicitarios: afiche impreso (tiras de papel, grano, viñeta) iluminado por reflectores desde arriba
    A.billboardMats = CFG.billboards.map((b, i) => {
      const m = new B.StandardMaterial("bb" + i, A.scene);
      m.specularColor = new B.Color3(0.05, 0.05, 0.06);
      if (b.image) {
        const t = new B.Texture(b.image, A.scene);
        m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveTexture.level = 0.55;
      } else {
        const bw = A.lite ? 512 : 1024, bh = A.lite ? 256 : 512;
        const t = dyn("bbt" + i, bw, bh, (c) => { c.scale(bw / 1024, bh / 512); drawPoster(c, 1024, 512, b); });
        m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveTexture.level = 0.6;
      }
      return m;
    });
  }

  function shade(hexc, f) {       // aclara (f>0) u oscurece (f<0) un color #rrggbb
    const n = parseInt(hexc.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)));
    return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
  }
  function drawPoster(c, w, h, b) {
    // base con degradé (más claro arriba, donde pegan los reflectores)
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, shade(b.bg, 0.12)); g.addColorStop(1, shade(b.bg, -0.22));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // tiras de papel pegadas: cada una con un tono apenas distinto y una junta marcada
    const strips = 5, sw = w / strips;
    for (let k = 0; k < strips; k++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + Math.random() * 0.05})`; c.fillRect(k * sw, 0, sw, h);
      if (k) { c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(k * sw - 1, 0, 2, h); c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(k * sw + 1, 0, 1.5, h); }
    }
    // marco impreso + filete interior
    c.strokeStyle = b.fg; c.globalAlpha = 0.9; c.lineWidth = 12; c.strokeRect(34, 34, w - 68, h - 68);
    c.globalAlpha = 0.45; c.lineWidth = 3; c.strokeRect(58, 58, w - 116, h - 116); c.globalAlpha = 1;
    // adornos en las esquinas
    c.fillStyle = b.fg; c.globalAlpha = 0.5; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "34px Arial";
    [[96, 96], [w - 96, 96], [96, h - 96], [w - 96, h - 96]].forEach((p) => c.fillText("◆", p[0], p[1]));
    c.globalAlpha = 1;
    // texto con sombra impresa
    let size = 190; c.font = `900 ${size}px "Arial Black","Trebuchet MS",Impact,Arial,sans-serif`;
    while (c.measureText(b.text).width > w - 230 && size > 20) { size -= 6; c.font = `900 ${size}px "Arial Black","Trebuchet MS",Impact,Arial,sans-serif`; }
    c.fillStyle = "rgba(0,0,0,.38)"; c.fillText(b.text, w / 2 + 6, h / 2 + 12);
    c.fillStyle = b.fg; c.fillText(b.text, w / 2, h / 2 + 6);
    c.globalAlpha = 0.5; c.fillRect(w * 0.3, h / 2 + size * 0.62, w * 0.4, 4); c.globalAlpha = 1;   // subrayado fino
    // reflectores: luz que cae desde arriba al centro
    const L = c.createRadialGradient(w / 2, -h * 0.15, 20, w / 2, -h * 0.15, h * 1.25);
    L.addColorStop(0, "rgba(255,236,190,.34)"); L.addColorStop(1, "rgba(255,236,190,0)");
    c.fillStyle = L; c.fillRect(0, 0, w, h);
    // viñeta
    const V = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.72);
    V.addColorStop(0, "rgba(0,0,0,0)"); V.addColorStop(1, "rgba(0,0,20,.42)");
    c.fillStyle = V; c.fillRect(0, 0, w, h);
    // grano de impresión, desgaste y nieve pegada arriba
    for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * 0.07})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`; c.fillRect(Math.random() * w, 0, 2 + Math.random() * 3, h * (0.3 + Math.random() * 0.7)); }   // chorreado de lluvia
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(245,250,255,${0.4 + Math.random() * 0.5})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * 28, 1.5 + Math.random() * 3, 0, 7); c.fill(); }
  }

  /* ======================= Fachadas de los edificios (texturas por código) =======================
     Cada variante genera UNA textura de fachada completa (no se repite): ladrillo o revoque,
     cornisas, ventanas con marco, alféizar con nieve, ventanas encendidas con cortinas,
     coronas navideñas, luces, vidriera con cartel y puerta. Más una textura emisiva con
     lo que "brilla" de noche. */
  A.makeFacade = function (v, i) {
    const PX = 32, W = Math.round(v.d * PX), H = Math.round(v.h * PX);
    const cols = v.cols, floors = v.floors;
    const pitch = (v.d - 2.4) / cols, ww = Math.min(1.5, pitch * 0.58), wh = 1.9;
    const Y = (m) => H - m * PX;                         // metros desde el suelo → píxel (y)
    const colX = (c) => (1.2 + pitch * (c + 0.5)) * PX;  // centro de columna en píxeles
    const lay = { lit: [], deco: [], shop: [], tone: [], kind: [], ac: [] };
    for (let f = 0; f < floors; f++) {
      lay.lit[f] = []; lay.deco[f] = []; lay.tone[f] = []; lay.kind[f] = []; lay.ac[f] = [];
      for (let c = 0; c < cols; c++) {
        lay.lit[f][c] = Math.random() < v.lit;
        const r = Math.random(); lay.deco[f][c] = "";
        const tr = Math.random(); lay.tone[f][c] = tr < 0.68 ? 0 : tr < 0.86 ? 1 : tr < 0.95 ? 2 : 3;      // cálida / blanca / TV azul / verdosa
        lay.kind[f][c] = Math.floor(Math.random() * 8);                                                      // cortinas, persiana, planta, persona...
        lay.ac[f][c] = Math.random() < 0.22;
      }
    }
    const trim = v.trim, FB = (v.floorBase || 4.2), FH = 3.2;
    const storeyBottom = (f) => FB + f * FH;
    const TONES = [["255,226,150", "255,150,70"], ["236,246,255", "160,205,255"], ["150,196,255", "60,110,230"], ["214,255,196", "110,215,120"]];
    const warm = (c, x, y, w, h, a, tone) => {
      const t = TONES[tone || 0], g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `rgba(${t[0]},${a})`); g.addColorStop(1, `rgba(${t[1]},${a})`);
      c.fillStyle = g; c.fillRect(x, y, w, h);
    };
    // mobiliario visto desde la calle: cortinas, persiana, planta, lámpara, persona (se dibuja igual en la base y en la emisiva)
    const furnish = (c, px, y, w, h, kind) => {
      c.save(); winPath(c, px, y, w, h); c.clip();
      const cur = "rgba(96,36,22,.62)", dk = "rgba(40,16,8,.78)";
      if (kind === 1) { c.fillStyle = cur; c.fillRect(px, y, w * 0.24, h); c.fillRect(px + w * 0.76, y, w * 0.24, h); c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(px + w * 0.1, y, 2, h); c.fillRect(px + w * 0.86, y, 2, h); }
      else if (kind === 2) { c.fillStyle = "rgba(70,40,90,.6)"; c.beginPath(); c.moveTo(px, y); c.lineTo(px + w * 0.62, y); c.quadraticCurveTo(px + w * 0.3, y + h * 0.5, px + w * 0.4, y + h); c.lineTo(px, y + h); c.fill(); }
      else if (kind === 3) { c.fillStyle = "rgba(60,36,18,.55)"; for (let k = 0; k < 9; k++) c.fillRect(px, y + k * h / 9, w, h / 9 * 0.55); c.fillStyle = "rgba(60,36,18,.55)"; c.fillRect(px, y, w, h * 0.12); }
      else if (kind === 4) { c.fillStyle = dk; c.fillRect(px + w * 0.15, y + h * 0.82, w * 0.22, h * 0.18); for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(px + w * (0.1 + 0.07 * k), y + h * (0.66 - 0.04 * (k % 3)), w * 0.09, h * 0.13, -0.5 + k * 0.4, 0, 7); c.fill(); } }
      else if (kind === 5) { c.fillStyle = dk; c.beginPath(); c.arc(px + w * 0.55, y + h * 0.44, w * 0.11, 0, 7); c.fill(); c.beginPath(); c.moveTo(px + w * 0.3, y + h); c.quadraticCurveTo(px + w * 0.32, y + h * 0.58, px + w * 0.55, y + h * 0.58); c.quadraticCurveTo(px + w * 0.78, y + h * 0.58, px + w * 0.8, y + h); c.fill(); }
      else if (kind === 6) { c.fillStyle = dk; c.fillRect(px + w * 0.7, y + h * 0.5, 2, h * 0.5); c.beginPath(); c.moveTo(px + w * 0.6, y + h * 0.5); c.lineTo(px + w * 0.9, y + h * 0.5); c.lineTo(px + w * 0.84, y + h * 0.36); c.lineTo(px + w * 0.66, y + h * 0.36); c.fill(); }
      c.restore();
    };
    const winPath = (c, x, y, w, h) => {
      c.beginPath();
      if (v.arch) { const r = w / 2; c.moveTo(x, y + h); c.lineTo(x, y + r); c.arc(x + r, y + r, r, Math.PI, 0); c.lineTo(x + w, y + h); }
      else c.rect(x, y, w, h);
      c.closePath();
    };

    function drawWall(c) {
      c.fillStyle = v.wall; c.fillRect(0, 0, W, H);
      if (v.brick) {
        const base = hex(v.wall);
        for (let y = 0; y < H; y += 5) for (let x = -((y / 5) % 2) * 7; x < W; x += 14) {
          const d = (Math.random() - 0.5) * 34;
          c.fillStyle = `rgb(${Math.max(0, Math.min(255, base.r * 255 + d)) | 0},${Math.max(0, Math.min(255, base.g * 255 + d * 0.8)) | 0},${Math.max(0, Math.min(255, base.b * 255 + d * 0.8)) | 0})`;
          c.fillRect(x + 1, y + 1, 12, 3);
        }
      } else {
        for (let k = 0; k < 9000; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 4, 2 + Math.random() * 4); }
      }
      RUN.Tex.wall(c, W, H, v.brick ? 0 : v.arch ? 1 : 2);
      // manchas de humedad / suciedad que bajan desde las cornisas
      for (let k = 0; k < 26; k++) { const x = Math.random() * W; const g = c.createLinearGradient(0, 0, 0, 1); c.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.05})`; c.fillRect(x, Math.random() * H * 0.9, 3 + Math.random() * 8, 40 + Math.random() * 140); }
      // zócalo de piedra
      c.fillStyle = "rgba(20,20,26,.45)"; c.fillRect(0, Y(0.7), W, 0.7 * PX);
      c.fillStyle = trim; c.fillRect(0, Y(0.72), W, 4);
      // bandas entre pisos (sombra + moldura)
      for (let f = 0; f <= floors; f++) {
        const y = Y(storeyBottom(f) - 0.05);
        c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, y + 4, W, 5);
        c.fillStyle = trim; c.fillRect(0, y - 3, W, 7);
        c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(0, y - 3, W, 2);
      }
      // caños de bajada y cables que cruzan la fachada
      for (const x of [20, W - 24]) {
        c.fillStyle = "rgba(30,34,44,.9)"; c.fillRect(x, 0, 5, H - 0.7 * PX); c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(x, 0, 1.5, H - 0.7 * PX);
        c.fillStyle = "rgba(10,12,18,.9)"; for (let y = 10; y < H - 30; y += 46) c.fillRect(x - 2, y, 9, 3);
      }
      c.strokeStyle = "rgba(10,12,20,.8)"; c.lineWidth = 1.6;
      for (const [f, dy] of [[Math.max(1, floors - 2), 16], [Math.max(1, floors - 4), 22]]) {
        const y = Y(storeyBottom(f) - 0.3); c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(W * 0.5, y + dy * 2, W, y + 3); c.stroke();
      }
      // pintadas en el zócalo
      for (let k = 0; k < 4; k++) {
        c.strokeStyle = ["rgba(255,90,150,.55)", "rgba(90,220,255,.5)", "rgba(255,225,90,.5)"][k % 3]; c.lineWidth = 2.2 + Math.random() * 1.6; c.lineCap = "round"; c.beginPath();
        let gx = 30 + Math.random() * (W - 60), gy = Y(0.45 + Math.random() * 0.15); c.moveTo(gx, gy);
        for (let q = 0; q < 6; q++) { gx += 6 + Math.random() * 12; gy += (Math.random() - 0.5) * 14; c.lineTo(gx, gy); } c.stroke();
      }
      // pilastras laterales
      for (const x of [0, W - 14]) { c.fillStyle = trim; c.fillRect(x, 0, 14, H); c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(x === 0 ? 14 : W - 18, 0, 4, H); }
    }

    function drawWindow(c, x, y, w, h, lit, deco, emi, tone, kind, ac) {
      const px = x - w / 2;
      if (!emi) {
        winPath(c, px - 6, y - 6, w + 12, h + 12); c.fillStyle = trim; c.fill();                    // marco
        winPath(c, px, y, w, h);
        if (lit) { warm(c, px, y, w, h, 1, tone); furnish(c, px, y, w, h, kind); } else {
          const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#2c3d63"); g.addColorStop(1, "#0d1428"); c.fillStyle = g; c.fill();
          c.save(); winPath(c, px, y, w, h); c.clip(); c.fillStyle = "rgba(170,200,255,.12)"; c.beginPath(); c.moveTo(px, y + h * 0.7); c.lineTo(px + w, y + h * 0.1); c.lineTo(px + w, y + h * 0.35); c.lineTo(px, y + h); c.fill(); c.restore();
        }
        c.strokeStyle = trim; c.lineWidth = 3; c.beginPath(); c.moveTo(px + w / 2, y); c.lineTo(px + w / 2, y + h); c.moveTo(px, y + h * 0.42); c.lineTo(px + w, y + h * 0.42); c.stroke();
        c.fillStyle = trim; c.fillRect(px - 9, y + h + 5, w + 18, 6);                                 // alféizar
        c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(px - 9, y + h + 11, w + 18, 4);
        // profundidad: el vano proyecta sombra adentro y el marco tiene bisel
        c.save(); winPath(c, px, y, w, h); c.clip();
        let sg = c.createLinearGradient(0, y, 0, y + h * 0.28); sg.addColorStop(0, "rgba(0,0,0,.5)"); sg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = sg; c.fillRect(px, y, w, h * 0.28);
        sg = c.createLinearGradient(px, 0, px + w * 0.2, 0); sg.addColorStop(0, "rgba(0,0,0,.4)"); sg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = sg; c.fillRect(px, y, w * 0.2, h);
        c.restore();
        c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(px - 6, y - 6, w + 12, 2); c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(px - 6, y + h + 4, w + 12, 2);
        if (v.arch) { c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(px + w / 2 - 5, y - 13, 10, 7); c.fillStyle = trim; c.fillRect(px + w / 2 - 4, y - 14, 8, 6); }   // clave del arco
        if (ac) {      // equipo de aire acondicionado bajo el alféizar, con su mancha de goteo
          const ax = px + w * 0.16, ay = y + h + 13, aw = w * 0.68;
          c.fillStyle = "#b9c0c9"; c.fillRect(ax, ay, aw, 11); c.fillStyle = "rgba(0,0,0,.4)"; for (let k = 1; k < 6; k++) c.fillRect(ax + 3, ay + k * 1.7, aw - 6, 0.8);
          c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(ax, ay, aw, 2); c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(ax, ay + 9, aw, 2);
          const dg = c.createLinearGradient(0, ay + 11, 0, ay + 44); dg.addColorStop(0, "rgba(20,24,40,.35)"); dg.addColorStop(1, "rgba(20,24,40,0)"); c.fillStyle = dg; c.fillRect(ax + aw * 0.4, ay + 11, 5, 33);
        }
      } else if (lit) {
        winPath(c, px, y, w, h); c.save(); c.clip(); warm(c, px, y, w, h, 1, tone); c.restore();
        furnish(c, px, y, w, h, kind);
        c.strokeStyle = "#000"; c.lineWidth = 3; c.beginPath(); c.moveTo(px + w / 2, y); c.lineTo(px + w / 2, y + h); c.moveTo(px, y + h * 0.42); c.lineTo(px + w, y + h * 0.42); c.stroke();
      }
      const cx = px + w / 2;
      if (deco === "wreath") {
        c.lineWidth = 7; c.strokeStyle = emi ? "#0a3" : "#1a7a3c"; c.beginPath(); c.arc(cx, y + h * 0.55, 13, 0, 7); c.stroke();
        c.fillStyle = "#e0243a"; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(cx + Math.cos(k * 1.26) * 13, y + h * 0.55 + Math.sin(k * 1.26) * 13, 3, 0, 7); c.fill(); }
        c.fillStyle = "#e0243a"; c.fillRect(cx - 5, y + h * 0.55 + 12, 10, 8);
      } else if (deco === "lights") {
        const cs = ["#ff3b3b", "#37ff7a", "#ffd34d", "#4fb3ff"];
        for (let k = 0; k <= 8; k++) { c.fillStyle = cs[k % 4]; c.beginPath(); c.arc(px - 4 + (w + 8) * k / 8, y - 12 + Math.sin(k / 8 * Math.PI) * 5, 3.4, 0, 7); c.fill(); }
      }
    }

    function drawGround(c, emi) {
      const doorW = 1.5 * PX, cx = W / 2;
      // vidrieras a cada lado de la puerta
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? 1.3 * PX : cx + doorW / 2 + 0.55 * PX, x1 = side < 0 ? cx - doorW / 2 - 0.55 * PX : W - 1.3 * PX;
        const y = Y(2.95), h = 2.35 * PX, w = x1 - x0;
        if (!emi) {
          c.fillStyle = trim; c.fillRect(x0 - 6, y - 6, w + 12, h + 12);
          warm(c, x0, y, w, h, 1);
          c.fillStyle = "rgba(0,0,0,.28)"; for (let k = 0; k < 4; k++) c.fillRect(x0 + 8 + k * w / 4, y + h * 0.55, w / 4 - 16, h * 0.45);   // estantes
          c.strokeStyle = trim; c.lineWidth = 4; c.beginPath(); c.moveTo(x0 + w / 2, y); c.lineTo(x0 + w / 2, y + h); c.stroke();
          c.fillStyle = "rgba(245,250,255,.95)"; c.fillRect(x0 - 6, y + h + 2, w + 12, 6);
        } else {
          const gl = c.createLinearGradient(0, y, 0, y + h); gl.addColorStop(0, "#ffe9b0"); gl.addColorStop(1, "#ff9f55"); c.fillStyle = gl; c.fillRect(x0, y, w, h);
          c.fillStyle = "rgba(0,0,0,.45)"; for (let k = 0; k < 4; k++) c.fillRect(x0 + 8 + k * w / 4, y + h * 0.55, w / 4 - 16, h * 0.45);
          c.fillStyle = "#000"; c.fillRect(x0 + w / 2 - 2, y, 4, h);
        }
      }
      // puerta
      const dx = cx - doorW / 2, dy = Y(2.6), dh = 2.6 * PX;
      if (!emi) {
        c.fillStyle = trim; c.fillRect(dx - 7, dy - 7, doorW + 14, dh + 7);
        c.fillStyle = "#3a2418"; c.fillRect(dx, dy, doorW, dh);
        c.fillStyle = "rgba(255,255,255,.07)"; c.fillRect(dx + 4, dy + dh * 0.45, doorW - 8, dh * 0.5 - 4);
        warm(c, dx + 6, dy + 8, doorW - 12, dh * 0.38, 1);
        c.fillStyle = "#d9b25a"; c.fillRect(dx + doorW - 12, dy + dh * 0.58, 4, 14);
      } else { warm(c, dx + 6, dy + 8, doorW - 12, dh * 0.38, 1); c.fillStyle = "#d9b25a"; c.fillRect(dx + doorW - 12, dy + dh * 0.58, 4, 14); }
      // cartel del comercio
      const sy = Y(3.95), sh = 0.8 * PX, sx = 1.2 * PX, sw = W - 2.4 * PX;
      c.fillStyle = emi ? v.signBg : "#1b1b22"; c.fillRect(sx, sy, sw, sh);
      if (!emi) { c.strokeStyle = trim; c.lineWidth = 4; c.strokeRect(sx, sy, sw, sh); }
      if (emi) {
        c.strokeStyle = "#fff6d8"; c.lineWidth = 3; c.strokeRect(sx + 4, sy + 4, sw - 8, sh - 8);
        c.fillStyle = "#fff6d8"; c.textAlign = "center"; c.textBaseline = "middle";
        let size = 30; c.font = `900 ${size}px "Trebuchet MS",Arial`;
        while (c.measureText(v.sign).width > sw - 28 && size > 10) { size -= 2; c.font = `900 ${size}px "Trebuchet MS",Arial`; }
        c.fillText(v.sign, W / 2, sy + sh / 2 + 2);
      }
    }

    v.win = { xs: Array.from({ length: cols }, (_, k) => colX(k) / PX), w: ww, h: wh };
    const K = A.lite ? 0.75 : 1.5;                       // resolución real de la textura (se dibuja en coordenadas de 32 px/m y se escala)
    const base = dyn("facB" + i, Math.round(W * K), Math.round(H * K), (c) => {
      c.scale(K, K);
      drawWall(c);
      for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) drawWindow(c, colX(k), Y(storeyBottom(f) + 0.7 + wh), ww * PX, wh * PX, lay.lit[f][k], lay.deco[f][k], false, lay.tone[f][k], lay.kind[f][k], lay.ac[f][k]);
      drawGround(c, false);
      // luz de la calle: cálida abajo, fría y oscura arriba (da profundidad y evita el look plano)
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(6,12,34,.55)"); g.addColorStop(0.55, "rgba(8,14,40,.12)"); g.addColorStop(1, "rgba(255,160,90,.20)");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    });
    const emi = dyn("facE" + i, Math.round(W * K), Math.round(H * K), (c) => {
      c.scale(K, K);
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) drawWindow(c, colX(k), Y(storeyBottom(f) + 0.7 + wh), ww * PX, wh * PX, lay.lit[f][k], lay.deco[f][k], true, lay.tone[f][k], lay.kind[f][k], false);
      drawGround(c, true);
    });
    const m = new B.StandardMaterial("face" + i, A.scene);
    m.diffuseTexture = base; m.emissiveTexture = emi; m.specularColor = B.Color3.Black();
    A.pbr(m, base, { n: 1.0, s: 0.2, p: 24, r: 0.15 });                                  // fachada: ladrillo y ventanas con relieve
    A.mats["face" + i] = m;
    return m;
  };


  /* ======================= Texturas de detalle (obstáculos, decoración, nieve) =======================
     Todo dibujado por código, con la misma estética nocturna/navideña de las fachadas. */
  function shade(col, f) {
    const k = B.Color3.FromHexString(col), cl = (v) => Math.max(0, Math.min(255, v * 255 * f)) | 0;
    return `rgb(${cl(k.r)},${cl(k.g)},${cl(k.b)})`;
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function lin(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }
  function warmGrad(c, y, h, a) { return lin(c, y, y + h, [[0, `rgba(255,232,160,${a})`], [1, `rgba(255,150,70,${a})`]]); }
  function texMat(key, tex, o) {
    o = o || {};
    const m = new B.StandardMaterial("tm_" + key, A.scene);
    m.diffuseTexture = tex; const sp = o.spec === undefined ? 0.05 : o.spec; m.specularColor = new B.Color3(sp, sp, sp);
    if (o.emi) m.emissiveTexture = o.emi;
    if (o.emissive) m.emissiveColor = o.emissive;
    if (o.noCull) m.backFaceCulling = false;
    if (o.uv) { tex.uScale = o.uv[0]; tex.vScale = o.uv[1]; }
    if (o.pbr) A.pbr(m, tex, o.pbr);
    A.mats[key] = m; return m;
  }
  function stripes(c, W, H, period, colA, colB) {
    c.fillStyle = colB; c.fillRect(0, 0, W, H); c.fillStyle = colA;
    for (let x = -H; x < W + H; x += period) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + period / 2, H); c.lineTo(x + period / 2 + H, 0); c.lineTo(x + H, 0); c.closePath(); c.fill(); }
  }

  A.makeTrainMats = function () { RUN.Trains.aux(); };

  A.makeDetailTextures = function () {
    // ---------- Trenes: laterales y frente (uno por color), ver js/trenes.js ----------
    RUN.Trains.textures();

    // ---------- Cajones de madera (obstáculo "crate"): tablones con travesaños en X, tres tonos ----------
    [["#8a6a45", 0], ["#6d7a58", 1], ["#5d6f86", 2]].forEach(([col, i]) => {
      const t = dyn("crateTex" + i, 256, 256, (c) => {
        c.fillStyle = shade(col, 0.9); c.fillRect(0, 0, 256, 256);
        for (let p = 0; p < 5; p++) {
          c.fillStyle = shade(col, 0.82 + Math.random() * 0.3); c.fillRect(0, p * 51 + 1, 256, 49);
          c.fillStyle = "rgba(0,0,0,.4)"; c.fillRect(0, p * 51, 256, 3);
        }
        for (let k = 0; k < 160; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "20,10,4" : "220,190,140"},${Math.random() * 0.14})`; c.fillRect(Math.random() * 256, Math.random() * 256, 24 + Math.random() * 60, 1.4); }
        c.fillStyle = shade(col, 0.62); c.fillRect(0, 0, 256, 22); c.fillRect(0, 234, 256, 22); c.fillRect(0, 0, 22, 256); c.fillRect(234, 0, 22, 256);   // marco
        c.strokeStyle = shade(col, 0.66); c.lineWidth = 20; c.beginPath(); c.moveTo(14, 14); c.lineTo(242, 242); c.moveTo(242, 14); c.lineTo(14, 242); c.stroke();      // cruz
        c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; c.strokeRect(11, 11, 234, 234);
        c.fillStyle = "rgba(15,8,3,.7)"; for (const [x, y] of [[11, 11], [245, 11], [11, 245], [245, 245], [128, 128]]) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); }
        c.fillStyle = "rgba(235,235,225,.82)"; c.fillRect(60, 96, 136, 66); c.fillStyle = "#1b1e24"; c.font = "bold 22px Arial"; c.textAlign = "center"; c.textBaseline = "middle";   // etiqueta
        c.fillText("FRÁGIL", 128, 118); c.font = "bold 13px Arial"; c.fillText("▲▲  ↑  ▲▲", 128, 146);
      });
      texMat("crateTex" + i, t, { spec: 0.06, emissive: new B.Color3(0.05, 0.05, 0.06), pbr: { n: 1.2, s: 0.12, p: 16 } });
    });

    // ---------- Bandas de obra naranja y negra (barreras, postes, cartel) ----------
    const cb = dyn("hazardBoard", 1024, 112, (c, W, H) => {
      stripes(c, W, H, 70, "#16181e", "#f08a1c");
      c.fillStyle = lin(c, 0, H, [[0, "rgba(255,255,255,.32)"], [0.4, "rgba(255,255,255,0)"], [1, "rgba(0,0,0,.3)"]]); c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(0, 0, W, 4); c.fillRect(0, H - 4, W, 4);
    });
    texMat("hazardBoard", cb, { spec: 0.35, emissive: new B.Color3(0.2, 0.15, 0.08), pbr: { n: 0.6, s: 0.45, p: 40, r: 0.2 } });
    // Rojo y blanco para lo que se SALTA: contrasta con la luz cálida de las farolas y con el naranja de lo que se esquiva agachado
    const jb = dyn("jumpBoard", 1024, 112, (c, W, H) => {
      c.fillStyle = "#f6f7fb"; c.fillRect(0, 0, W, H);                                    // tablón blanco con franja roja ancha (como una barrera vial)
      c.fillStyle = "#d4141f"; c.fillRect(0, H * 0.26, W, H * 0.48);
      c.fillStyle = "rgba(255,255,255,.55)"; for (let x = 0; x < W; x += 128) c.fillRect(x + 4, H * 0.26, 14, H * 0.48);   // refuerzos reflectivos
      c.fillStyle = lin(c, 0, H, [[0, "rgba(255,255,255,.3)"], [0.4, "rgba(255,255,255,0)"], [1, "rgba(0,0,0,.26)"]]); c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, 0, W, 4); c.fillRect(0, H - 4, W, 4);
    });
    texMat("jumpBoard", jb, { spec: 0.35, emissive: new B.Color3(0.42, 0.4, 0.42), pbr: { n: 0.6, s: 0.45, p: 40, r: 0.2 } });
    const cp = dyn("hazardPost", 128, 128, (c, W, H) => { stripes(c, W, H, 64, "#16181e", "#f08a1c"); });
    texMat("hazardPost", cp, { spec: 0.35, uv: [1, 5], emissive: new B.Color3(0.18, 0.14, 0.08) });

    // ---------- Reja de obra (valla): malla de alambre con cintas ----------
    const gar = dyn("fenceMesh", 1024, 224, (c, W, H) => {
      c.fillStyle = "#1a1e29"; c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(170,182,205,.85)"; c.lineWidth = 2.4;
      for (let x = -H; x < W + H; x += 30) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + H, H); c.moveTo(x + H, 0); c.lineTo(x, H); c.stroke(); }
      c.fillStyle = "#8c96a8"; c.fillRect(0, 0, W, 12); c.fillRect(0, H - 12, W, 12);
      c.fillStyle = "#f08a1c"; c.fillRect(0, 98, W, 26); c.fillStyle = "#16181e"; for (let x = 0; x < W; x += 60) c.fillRect(x, 98, 30, 26);
    });
    texMat("fenceTex", gar, { spec: 0.15, emissive: new B.Color3(0.06, 0.07, 0.09), pbr: { n: 0.9, s: 0.35, p: 40, r: 0.2 } });

    // ---------- Cartel "AGÁCHATE": señal vial amarilla con borde negro ----------
    const sg = (emi) => (c, W, H) => {
      c.fillStyle = emi ? "#000" : lin(c, 0, H, [[0, "#ffd33a"], [1, "#e0a800"]]); c.fillRect(0, 0, W, H);
      c.strokeStyle = emi ? "#ffe9a0" : "#15171c"; c.lineWidth = 14; c.strokeRect(20, 20, W - 40, H - 40);
      c.fillStyle = emi ? "#fff0b0" : "#15171c"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "900 118px \"Trebuchet MS\",Arial"; c.fillText("AGÁCHATE", W / 2, H / 2 + 6);
      c.strokeStyle = emi ? "#fff0b0" : "#15171c"; c.lineWidth = 22; c.lineCap = "round"; c.lineJoin = "round";   // flechas grandes hacia abajo, arriba y abajo del texto
      for (const cy of [H * 0.2, H * 0.78]) for (const x of [W * 0.3, W * 0.5, W * 0.7]) { c.beginPath(); c.moveTo(x - 46, cy - 18); c.lineTo(x, cy + 22); c.lineTo(x + 46, cy - 18); c.stroke(); }
      for (const x of [84, W - 84]) { c.fillStyle = emi ? "#fff0b0" : "#15171c"; c.beginPath(); c.moveTo(x - 36, H / 2 - 40); c.lineTo(x + 36, H / 2 - 40); c.lineTo(x, H / 2 + 50); c.closePath(); c.fill(); }
    };
    const sgB = dyn("signAg", 1024, 580, sg(false)), sgE = dyn("signAgE", 1024, 580, sg(true));
    texMat("signAg", sgB, { emi: sgE, noCull: true, spec: 0.1 });

    // ---------- Contenedor de basura: chapa verde con nervaduras ----------
    const dg = dyn("dumpGreen", 256, 256, (c) => {
      c.fillStyle = lin(c, 0, 256, [[0, "#3b8a60"], [1, "#245c40"]]); c.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 32) { c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(x, 0, 4, 256); c.fillStyle = "rgba(255,255,255,.12)"; c.fillRect(x + 4, 0, 2, 256); }
      c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, 0, 256, 10); c.fillRect(0, 246, 256, 10);
      for (let k = 0; k < 30; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "120,70,30" : "10,20,15"},${0.08 + Math.random() * 0.14})`; c.beginPath(); c.ellipse(Math.random() * 256, 140 + Math.random() * 116, 3 + Math.random() * 10, 2 + Math.random() * 6, 0, 0, 7); c.fill(); }   // óxido
      c.fillStyle = "rgba(240,240,230,.75)"; c.fillRect(96, 60, 64, 34); c.fillStyle = "#16301f"; c.font = "bold 20px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("♻", 128, 78);
    });
    texMat("dumpGreen", dg, { spec: 0.25, emissive: new B.Color3(0.03, 0.05, 0.04), pbr: { n: 0.7, s: 0.4, p: 36, r: 0.2 } });

    // ---------- Follaje de árboles (leafTex, leafCard, foliage): ningún objeto del mundo actual los usa, así que ya no se generan (CFG.legacyTrees: true los vuelve) ----------
    if (CFG.legacyTrees) {
    [["#27623a", "#123a22", 0], ["#356f3f", "#173f25", 1]].forEach(([a, b, i]) => {
      const t = dyn("leafTex" + i, 256, 256, (c) => {
        c.fillStyle = lin(c, 0, 256, [[0, a], [1, b]]); c.fillRect(0, 0, 256, 256);
        for (let k = 0; k < 900; k++) { const x = Math.random() * 256, y = Math.random() * 256, g = 70 + Math.random() * 90 | 0; c.fillStyle = `rgba(${20 + Math.random() * 40 | 0},${g},${35 + Math.random() * 25 | 0},${0.35 + Math.random() * 0.4})`; c.beginPath(); c.ellipse(x, y, 4 + Math.random() * 6, 2 + Math.random() * 3.5, Math.random() * 3, 0, 7); c.fill(); }
        for (let k = 0; k < 260; k++) { c.fillStyle = `rgba(4,18,10,${0.25 + Math.random() * 0.3})`; c.beginPath(); c.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 6, 2 + Math.random() * 3, Math.random() * 3, 0, 7); c.fill(); }
      });
      texMat("leafTex" + i, t, { spec: 0.03, emissive: new B.Color3(0.04, 0.07, 0.05) });
    });
    // ---------- Follaje en "tarjetas" recortadas: cada racimo es un plano con hojas sueltas (silueta irregular, no una esfera) ----------
    [["#2f7a43", "#1b4f2c", "#7fcf6a", 0], ["#3d8a45", "#215a2e", "#a6dc6e", 1]].forEach(([mid, dark, light, i]) => {
      const t = dyn("leafCard" + i, 256, 256, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const leaf = (x, y, r, col, a) => { c.save(); c.translate(x, y); c.rotate(Math.random() * 6.28); c.fillStyle = col; c.globalAlpha = a; c.beginPath(); c.ellipse(0, 0, r, r * 0.5, 0, 0, 7); c.fill(); c.restore(); };
        const inDisc = (rad) => { for (;;) { const x = (Math.random() * 2 - 1), y = (Math.random() * 2 - 1); if (x * x + y * y < 1) return [128 + x * rad, 128 + y * rad * 0.92]; } };
        for (let k = 0; k < 150; k++) { const [x, y] = inDisc(108); leaf(x, y, 17 + Math.random() * 8, dark, 1); }                  // fondo oscuro (volumen)
        for (let k = 0; k < 190; k++) { const [x, y] = inDisc(112); leaf(x, y, 13 + Math.random() * 8, mid, 1); }                  // hojas medias
        for (let k = 0; k < 120; k++) { const [x, y] = inDisc(100); const up = 1 - (y / 256); leaf(x - 6 + Math.random() * 4, y - 8 * up, 9 + Math.random() * 6, light, 0.25 + up * 0.5); }   // luz de arriba
        for (let k = 0; k < 40; k++) { const [x, y] = inDisc(104); leaf(x, y + 6, 10, "#0d2616", 0.5); }                         // huecos de sombra
        c.globalAlpha = 1;
        c.globalCompositeOperation = "source-atop";                                           // sombreado solo sobre lo pintado: volumen de esfera dentro de cada tarjeta
        let g = c.createLinearGradient(0, 20, 0, 240); g.addColorStop(0, "rgba(190,240,140,.30)"); g.addColorStop(0.45, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(2,14,8,.72)");
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        g = c.createRadialGradient(100, 90, 10, 128, 128, 130); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.7, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,10,5,.5)");
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = "source-over";
      });
      t.hasAlpha = true;
      const m = new B.StandardMaterial("tm_leafCard" + i, A.scene);
      m.diffuseTexture = t; m.diffuseTexture.hasAlpha = true; m.useAlphaFromDiffuseTexture = true; m.transparencyMode = 1; m.alphaCutOff = 0.5;
      m.specularColor = B.Color3.Black(); m.backFaceCulling = false; m.twoSidedLighting = true; m.emissiveColor = new B.Color3(0.04, 0.07, 0.05);
      A.mats["leafCard" + i] = m;
    });
    // ---------- Follaje: textura de hojas chicas (se repite) que se multiplica por el color de vértice de la copa ----------
    const fol = dyn("foliageTex", 512, 512, (c, w, h) => {
      // fondo oscuro y profundo (los huecos entre hojas), después capas de hojas de atrás hacia adelante: cada una con sombra, dos tonos y nervadura
      c.fillStyle = "#12351f"; c.fillRect(0, 0, w, h);
      const shape = (r) => { c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(-r * 0.2, -r * 0.62, r, 0); c.quadraticCurveTo(-r * 0.2, r * 0.62, -r, 0); c.closePath(); };   // hoja con punta
      const leaf = (x, y, r, a, hue, light, sh) => {
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {          // repite en los bordes para que la textura encaje al repetirse
          c.save(); c.translate(x + ox, y + oy); c.rotate(a);
          if (sh) { c.translate(1.5, 2.2); c.fillStyle = "rgba(3,14,8,.55)"; shape(r); c.fill(); c.translate(-1.5, -2.2); }
          c.fillStyle = `hsl(${hue},${52 + light * 8}%,${14 + light * 38}%)`; shape(r); c.fill();
          c.save(); shape(r); c.clip(); c.fillStyle = `hsla(${hue + 14},60%,${28 + light * 34}%,.55)`; c.fillRect(-r, -r, r * 2, r * 0.62);     // mitad de arriba más iluminada
          c.restore();
          c.strokeStyle = `hsla(${hue - 6},45%,${10 + light * 18}%,.75)`; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-r * 0.9, 0); c.lineTo(r * 0.85, 0); c.stroke();                          // nervadura central
          c.lineWidth = 0.7; for (let k = -2; k <= 2; k++) { if (!k) continue; c.beginPath(); c.moveTo(k * r * 0.22, 0); c.lineTo(k * r * 0.22 + r * 0.18, -Math.sign(k) * r * 0.3); c.moveTo(k * r * 0.22, 0); c.lineTo(k * r * 0.22 + r * 0.18, Math.sign(k) * r * 0.3); c.stroke(); }
          c.restore();
        }
      };
      for (let k = 0; k < 380; k++) leaf(Math.random() * w, Math.random() * h, 20 + Math.random() * 12, Math.random() * 6.28, 128 + Math.random() * 24, 0.05 + Math.random() * 0.25, false);        // capa trasera, oscura
      for (let k = 0; k < 360; k++) leaf(Math.random() * w, Math.random() * h, 18 + Math.random() * 11, Math.random() * 6.28, 108 + Math.random() * 40, 0.25 + Math.random() * 0.4, true);             // capa media
      for (let k = 0; k < 230; k++) leaf(Math.random() * w, Math.random() * h, 15 + Math.random() * 10, Math.random() * 6.28, 84 + Math.random() * 46, 0.5 + Math.random() * 0.5, true);               // capa delantera, clara y amarillenta
    });
    texMat("foliage", fol, { spec: 0.04, emissive: new B.Color3(0.04, 0.07, 0.045), uv: [2.5, 2.5] });
    }
    const tk = dyn("trunkTex", 64, 256, (c) => {
      c.fillStyle = "#3e2a1a"; c.fillRect(0, 0, 64, 256);
      for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "20,10,4" : "110,75,40"},${0.15 + Math.random() * 0.25})`; c.fillRect(Math.random() * 64, 0, 2 + Math.random() * 3, 256); }
    });
    texMat("trunkTex", tk, { spec: 0, pbr: { n: 1.2, s: 0.05, p: 12 } });

    // ---------- Madera con vetas (tablones) ----------
    [["woodTex", "#9b6b3c"], ["woodDarkTex", "#6a4322"]].forEach(([key, col]) => {
      const t = dyn(key, 256, 256, (c) => {
        for (let p = 0; p < 4; p++) { c.fillStyle = shade(col, 0.88 + Math.random() * 0.25); c.fillRect(0, p * 64, 256, 64); c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(0, p * 64, 256, 3); }
        for (let k = 0; k < 220; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "30,15,5" : "190,140,80"},${Math.random() * 0.18})`; c.fillRect(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 80, 1.4); }
        c.fillStyle = "rgba(20,10,4,.6)"; for (let p = 0; p < 4; p++) for (const x of [10, 246]) { c.beginPath(); c.arc(x, p * 64 + 32, 2.2, 0, 7); c.fill(); }
      });
      texMat(key, t, { spec: 0.05, pbr: { n: 1.2, s: 0.08, p: 14 } });
    });
    A.mats.wood = A.mats.woodTex; A.mats.woodDark = A.mats.woodDarkTex; A.mats.trunk = A.mats.trunkTex;

  };

  /* Material de fachada con ventanas (laterales y fondo de cada edificio).
     De noche: ventanas apagadas en el difuso + ventanas encendidas como textura emisiva. */
  A.facadeMat = function (key, wall, w, h) {
    if (A.mats[key]) return A.mats[key];
    const lit = [[], []];
    for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) lit[r][q] = Math.random() < 0.62;
    const cols = ["#ffd98a", "#ffcf70", "#ffe9b8"];
    const winCol = cols[Math.floor(Math.random() * cols.length)];
    const base = dyn("fac" + key, 256, 256, (c, W, H) => {
      c.fillStyle = wall; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(0,0,0,.16)";                                                  // juntas de ladrillo (en filas desfasadas)
      for (let y = 0; y < H; y += 8) { c.fillRect(0, y, W, 1.2); for (let x = (y / 8 % 2) * 16; x < W; x += 32) c.fillRect(x, y, 1.2, 8); }
      for (let i = 0; i < 160; i++) { c.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.07)"; c.fillRect(Math.random() * W, Math.floor(Math.random() * 32) * 8 + 1, 30, 7); }
      for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) {
        const x = q * 128 + 24, y = r * 128 + 24;
        c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(x - 4, y - 4, 88, 88);
        c.fillStyle = lit[r][q] ? winCol : "#16213a"; c.fillRect(x, y, 80, 80);
        c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(x + 38, y, 4, 80);
      }
    });
    const emi = dyn("facE" + key, 256, 256, (c, W, H) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) if (lit[r][q]) {
        const x = q * 128 + 24, y = r * 128 + 24;
        c.fillStyle = winCol; c.fillRect(x, y, 80, 80);
        c.fillStyle = "#000"; c.fillRect(x + 38, y, 4, 80);
      }
    });
    for (const t of [base, emi]) { t.uScale = w / 5; t.vScale = h / 6; }
    const m = new B.StandardMaterial("fm" + key, A.scene);
    m.diffuseTexture = base; m.emissiveTexture = emi; m.specularColor = B.Color3.Black();
    A.pbr(m, base, { n: 1.0, s: 0.2, p: 24, r: 0.15 });
    A.mats[key] = m;
    return m;
  };

  /* Miel negra: tarro rayado (marrón/crema) + miel negra brillante + aura */
  A.buildHoneyMaterials = function () {
    const tex = new B.DynamicTexture("honeyPotTex", { width: 256, height: 256 }, A.scene, true);
    const c = tex.getContext(), S = 256, bands = 7;
    for (let i = 0; i < bands; i++) { c.fillStyle = i % 2 ? "#e8cfa0" : "#8a5a32"; c.fillRect(0, i * S / bands, S, S / bands + 1); }
    const sh = c.createLinearGradient(0, 0, S, 0);                          // sombreado suave para dar volumen
    sh.addColorStop(0, "rgba(0,0,0,.18)"); sh.addColorStop(0.35, "rgba(255,255,255,.12)"); sh.addColorStop(1, "rgba(0,0,0,.2)");
    c.fillStyle = sh; c.fillRect(0, 0, S, S);
    tex.update();
    const pot = new B.StandardMaterial("m_honeyPot", A.scene);
    pot.diffuseTexture = tex; pot.specularColor = new B.Color3(0.25, 0.22, 0.18); pot.emissiveColor = new B.Color3(0.1, 0.07, 0.05);
    A.mats.honeyPot = pot;
    A.mat("honeyRim", "#5b3a1e", { spec: 0.3, emissive: "#1f1308" });
    const hb = new B.StandardMaterial("m_honeyBlack", A.scene);
    hb.diffuseColor = new B.Color3(0.015, 0.012, 0.025); hb.specularColor = new B.Color3(1, 1, 1); hb.specularPower = 50;
    hb.emissiveColor = new B.Color3(0.03, 0.03, 0.03);
    A.mats.honeyBlack = hb;
  };

  /* Piano de cola (poder: puntos dobles): madera negra brillante, teclas, interior rojizo */
  A.buildPianoMaterials = function () {
    A.mat("pianoBlack", "#17110f", { spec: 0.75, emissive: "#080505" });
    A.mat("pianoWood", "#2e1b13", { spec: 0.5, emissive: "#120a06" });
    A.mat("pianoInner", "#5a2b2e", { spec: 0.3, emissive: "#2a1012" });
    A.mat("keyWhite", "#f3eddc", { spec: 0.3, emissive: "#6a6558" });
    A.mat("keyBlack", "#0b0b0d", { spec: 0.5 });
    A.mat("pianoGold", "#b88c46", { spec: 0.7, emissive: "#3a2a10" });
    A.mat("pianoCaster", "#ecc7b3", { spec: 0.4, emissive: "#4a3a30" });
  };

  /* Anteojos (poder: monedas dobles): armazón negro brillante con filo blanco y cristales translúcidos */
  A.buildGlassesMaterials = function () {
    A.mat("glFrame", "#0b0b0e", { spec: 0.8, emissive: "#060608" });
    A.mat("glWhite", "#f2f2f2", { spec: 0.4, emissive: "#9a9a9a" });
    const l = A.mat("glLens", "#cfe8ff", { spec: 1, emissive: "#58708a", alpha: 0.3 }); l.backFaceCulling = false;
  };

  /* Micrófono (poder: atrae monedas): micrófono de estudio antiguo, cromado, con rejilla oscura */
  A.buildMagnetMaterials = function () {
    A.mat("micChrome", "#d9dde4", { spec: 1, emissive: "#5c626c" });
    A.mat("micSteel", "#9aa1ac", { spec: 0.9, emissive: "#3c4048" });
    A.mat("micGrill", "#23262d", { spec: 0.4, emissive: "#0a0b0e" });
    A.mat("micBase", "#b4bac4", { spec: 1, emissive: "#454a53" });
  };

  /* Moneda plateada con el logo grabado (bajorrelieve pintado) */
  A.buildCoinMaterial = function () {
    const S = 512;
    const tex = new B.DynamicTexture("coinTex", { width: S, height: S }, A.scene, true);
    const ctx = tex.getContext();
    function base() {
      ctx.fillStyle = "#c9ced8"; ctx.fillRect(0, 0, S, S);                       // esquinas = canto liso
      const g = ctx.createRadialGradient(S * 0.36, S * 0.32, S * 0.05, S / 2, S / 2, S * 0.5);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#d4d9e2"); g.addColorStop(1, "#8e95a3");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 16; ctx.strokeStyle = "#f3f5f9"; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 22, 0, Math.PI * 2); ctx.stroke();   // borde elevado
      ctx.lineWidth = 5; ctx.strokeStyle = "#7d8494"; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 34, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 12, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 1400; i++) {                                              // grano metálico
        ctx.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "70,76,92"},${Math.random() * 0.07})`;
        ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
      }
    }
    base(); tex.update();
    document.documentElement.style.setProperty("--coinLogo", "url(" + CFG.coinLogo + ")");
    const img = new Image();
    img.onload = function () {
      const L = S * 0.62, o = (S - L) / 2;
      const tint = (color) => {
        const cv = document.createElement("canvas"); cv.width = cv.height = S;
        const c2 = cv.getContext("2d"); c2.drawImage(img, o, o, L, L);
        c2.globalCompositeOperation = "source-in"; c2.fillStyle = color; c2.fillRect(0, 0, S, S); return cv;
      };
      base();
      ctx.drawImage(tint("#ffffff"), 3, 3);          // reflejo en el borde inferior-derecho del surco
      ctx.drawImage(tint("#4a5163"), -3, -3);        // sombra en el borde superior-izquierdo
      ctx.drawImage(tint("#8a91a1"), 0, 0);          // fondo del grabado (más oscuro que la plata)
      ctx.globalAlpha = 0.35; ctx.drawImage(tint("#2c3140"), 1.5, 1.5); ctx.globalAlpha = 1;
      tex.update();
      // misma cara de la moneda para el ícono del contador (HUD / menú)
      try {
        const cv = document.createElement("canvas"); cv.width = cv.height = 128;
        cv.getContext("2d").drawImage(ctx.canvas, 0, 0, 128, 128);
        document.documentElement.style.setProperty("--coinImg", "url(" + cv.toDataURL("image/png") + ")");
        document.documentElement.classList.add("coinTex");
      } catch (e) { /* canvas "tainted" (file://): queda el ícono con el logo por CSS */ }
    };
    img.onerror = function () { console.warn("[Ramma Runner] No se pudo cargar el logo de la moneda:", CFG.coinLogo); };
    img.src = CFG.coinLogo;
    const m = new B.StandardMaterial("coinMat", A.scene);
    m.diffuseTexture = tex; m.emissiveTexture = tex; m.emissiveColor = new B.Color3(0.38, 0.4, 0.45);
    m.specularColor = new B.Color3(0.9, 0.9, 1); m.specularPower = 40;
    A.mats.coin = m; return m;
  };

  /* Copo de nieve suave (partículas) */
  A.snowTexture = function () {
    return dyn("flake", 64, 64, (c, w, h) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
  };

  /* ---------- Inicialización ---------- */
  A.init = function (scene) {
    A.scene = scene;
    buildTextures();

    const M = A.mat;
    // básicos
    M("curb", "#aab4c6"); M("dark", "#232733"); M("steel", "#8b94a3", { spec: 0.4 }); M("black", "#12141a");
    M("white", "#f4f6fb"); M("red", "#e53950"); M("orange", "#ff8a1f"); M("yellow", "#ffc928"); M("blue", "#2e5fa8");
    M("green", "#1e8a4c"); M("wood", "#a8743f"); M("woodDark", "#7a4f27"); M("glass", "#6fb5e8", { spec: 0.6 });
    M("glassEm", "#bfe7ff", { emissive: "#4c7ab0" }); M("lampLight", "#ffe2a0", { emissive: true });
    M("redLight", "#ff3b3b", { emissive: true }); M("greenLight", "#37ff7a", { emissive: true });
    M("headlight", "#fff7c2", { emissive: true });
    A.buildCoinMaterial();
    A.buildHoneyMaterials();
    A.buildPianoMaterials();
    A.buildGlassesMaterials();
    A.buildMagnetMaterials();
    M("chestWood", "#4b2f1c", { spec: 0.25 }); M("chestGold", "#f0b92a", { spec: 0.9, emissive: "#3a2800" });
    M("chestFloor", "#1b2140", { spec: 0.3, emissive: "#0d1226" });
    A.mat("lootRay", "#000000", { emissive: "#ffd870", alpha: 0.2, spec: 0 }); A.mats.lootRay.disableLighting = true; A.mats.lootRay.backFaceCulling = false;
    M("xRed", "#b02a37"); M("gold", "#e8b923", { spec: 0.7, emissive: "#4a3600" });
    M("lampPost", "#2b303c", { spec: 0.45 }); M("amberLight", "#ffb02e", { emissive: true });
    M("signFrame", "#2d323e", { spec: 0.35 }); M("signPole", "#59616f", { spec: 0.5 }); M("signBack", "#3a404d");
    M("hydrant", "#c8352f", { spec: 0.35 }); M("bin", "#3d6b5a");
    M("concrete", "#8f97a8"); M("binMetal", "#343a47", { spec: 0.5 }); M("mailBlue", "#2a5fb0", { spec: 0.4 }); M("bagBlack", "#14161c", { spec: 0.45 });
    M("flowerA", "#ff5c8a", { emissive: "#40101c" }); M("flowerB", "#ffd34d", { emissive: "#403000" }); M("soil", "#2b1d14"); M("cabinet", "#5d6b7d", { spec: 0.35 });
    M("roofAC", "#b6bcc7"); M("roof", "#2a2f3d");
    A.makeTrainMats();
    M("stripeW", "#f4f6fb");
    // sombra de contacto suave (apoya cada obstáculo en el suelo) y halo cálido de las farolas
    const bt = dyn("blobTex", 128, 128, (c, w, h) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, "rgba(0,0,10,.66)"); g.addColorStop(0.55, "rgba(0,0,10,.36)"); g.addColorStop(1, "rgba(0,0,10,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    bt.hasAlpha = true;
    const bm = new B.StandardMaterial("m_blob", A.scene);
    bm.diffuseTexture = bt; bm.useAlphaFromDiffuseTexture = true; bm.disableLighting = true; bm.emissiveColor = B.Color3.Black();
    bm.specularColor = B.Color3.Black(); bm.backFaceCulling = false; bm.zOffset = -2;
    A.mats.blob = bm;
    // Luz de farola realista: todo aditivo (suma luz cálida, nunca tapa con un disco de color), con núcleo casi blanco-amarillo que baja a naranja
    const addMat = (key, tex) => {
      const m = new B.StandardMaterial("m_" + key, A.scene);
      m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.emissiveTexture = tex;
      m.disableLighting = true; m.backFaceCulling = false; m.alphaMode = 1; m.alpha = 0.999; m.disableDepthWrite = true;   // ALPHA_ADD: el alpha < 1 es lo que activa la mezcla en Babylon m.zOffset = -1;
      A.mats[key] = m; return m;
    };
    const radial = (name, stops) => dyn(name, 128, 128, (c, w, h) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => g.addColorStop(o, col));
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    addMat("lampGlow", radial("lampGlowT", [[0, "rgb(255,250,225)"], [0.05, "rgb(255,232,170)"], [0.14, "rgb(220,130,50)"], [0.4, "rgb(80,40,12)"], [1, "rgb(0,0,0)"]]));
    addMat("poolLight", radial("poolLightT", [[0, "rgb(205,116,42)"], [0.3, "rgb(150,82,28)"], [0.6, "rgb(62,32,10)"], [1, "rgb(0,0,0)"]]));
    // haz de luz: plano vertical que se ensancha hacia abajo, sin bordes duros (cae suave hacia los costados y hacia el piso)
    addMat("lampCone", dyn("lampConeT", 128, 256, (c, w, h) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        const t = y / h, half = 5 + t * 58, k = 0.2 * Math.pow(1 - t, 1.3);
        const g = c.createLinearGradient(64 - half, 0, 64 + half, 0);
        g.addColorStop(0, "rgb(0,0,0)"); g.addColorStop(0.5, `rgb(${255 * k | 0},${150 * k | 0},${55 * k | 0})`); g.addColorStop(1, "rgb(0,0,0)");
        c.fillStyle = g; c.fillRect(64 - half, y, half * 2, 1);
      }
    }));

    CFG.trainColors.forEach((c, i) => M("train" + i, c, { spec: 0.25 }));
    RUN.Trains.paint();
    ["#ff4f81", "#2bb6ff", "#ffc928", "#7a3cff", "#1fc77a", "#ff8a1f"].forEach((c, i) => M("neon" + i, c, { emissive: true }));
    ["#c62839", "#1e8a4c", "#e8b923", "#2f5fb8", "#c62839", "#1e8a4c"].forEach((c, i) => M("awn" + i, c));
    A.makeDetailTextures();
    // fachadas (cada una con su propia textura única, ver A.makeFacade)
    M("slate", "#3a4152"); M("tileRed", "#6e2d27"); M("chimney", "#5b3b33"); M("brickDark", "#4d2a25");
    A.buildingVariants = [
      { floors: 5, brick: true,  wall: "#86443a", trim: "#d3c2a4", cols: 4, roof: "flat", balcony: true,  arch: false, lit: 0.62, sign: "CAFÉ",      signBg: "#1f6b46", awn: 0 },
      { floors: 4, brick: false, wall: "#5b7ea4", trim: "#ece4d2", cols: 3, roof: "gable", balcony: false, arch: true,  lit: 0.6,  sign: "LIBRERÍA",  signBg: "#6b2a2a", awn: 1 },
      { floors: 8, brick: true,  wall: "#6b3a46", trim: "#c6b6a2", cols: 5, roof: "hip",  balcony: false, arch: false, lit: 0.55, sign: "RAMEN",     signBg: "#a82332", awn: 2 },
      { floors: 6, brick: false, wall: "#b39657", trim: "#efe6cf", cols: 4, roof: "flat", balcony: false, arch: true,  lit: 0.7,  sign: "FLORES",    signBg: "#2f6f4a", awn: 3, tank: true },
      { floors: 4, brick: false, wall: "#5e9a7a", trim: "#efe9dc", cols: 3, roof: "hip",  balcony: true,  arch: false, lit: 0.6,  sign: "PANADERÍA", signBg: "#8a4a1d", awn: 4 },
      { floors: 7, brick: true,  wall: "#7b3028", trim: "#cdbda3", cols: 4, roof: "flat", balcony: true,  arch: false, lit: 0.58, sign: "JUGUETES",  signBg: "#27508f", awn: 5 },
      { floors: 5, brick: false, wall: "#a09484", trim: "#f1ece0", cols: 5, roof: "gable", balcony: false, arch: true,  lit: 0.65, sign: "FARMACIA",   signBg: "#8c1f33", awn: 0 },
      { floors: 9, brick: false, wall: "#6d5a8c", trim: "#e3dcec", cols: 4, roof: "flat", balcony: true,  arch: false, lit: 0.5,  sign: "RADIO 99.9", signBg: "#14305e", awn: 3, antenna: true }
    ];
    A.buildingVariants.forEach((v, i) => {
      v.w = 10; v.d = 12; v.h = 4.2 + v.floors * 3.2 + 0.6;
      M("trim" + i, v.trim);
      A.makeFacade(v, i);
      A.facadeMat("side" + i, v.wall, v.d, v.h);       // laterales y fondo (patrón repetido)
    });
    // materiales con textura se registran en mats para usarlos con part()
    A.mats.track = A.matTrack; A.mats.pave = A.matPave;
    A.billboardMats.forEach((m, i) => (A.mats["bb" + i] = m));
  };
})();
