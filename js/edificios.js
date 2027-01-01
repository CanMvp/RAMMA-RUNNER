/* PBR de edificios y veredas. ORM: R = oclusión, G = rugosidad, B = metal. No toca el asfalto. */
RUN.Edif = {
  // dibuja altura (h) y ORM (o) de una superficie, en las mismas coordenadas que su albedo
  surface(h, o, w, ht, style) {
    const R = Math.random, orm = (ao, r, m) => `rgb(${ao * 255 | 0},${r * 255 | 0},${m * 255 | 0})`;
    const box = (x, y, bw, bh, level, ao, r, m) => { h.fillStyle = `rgb(${level},${level},${level})`; h.fillRect(x, y, bw, bh); o.fillStyle = orm(ao, r, m); o.fillRect(x, y, bw, bh); };
    box(0, 0, w, ht, 128, 1, style === 1 ? 0.68 : 0.92, 0);
    if (style === 0) { box(0, 0, w, ht, 60, 0.55, 0.97, 0);
      for (let y = 0, r = 0; y < ht; y += 8, r++) for (let x = -(r % 2) * 10; x < w; x += 20) box(x + 1.5, y + 1.5, 18.5, 6.5, 150 + R() * 45 | 0, 1, 0.75 + R() * 0.18, 0); }
    if (style === 2) for (let y = 0; y < ht; y += 64) for (let x = 0; x < w; x += 96) { box(x, y, 96, 2, 55, 0.5, 0.95, 0); box(x, y, 2, 64, 55, 0.5, 0.95, 0); }
    for (let i = 0; i < w * ht / 14; i++) { h.fillStyle = `rgba(${R() < 0.6 ? "0,0,0" : "255,255,255"},${R() * 0.22})`; h.fillRect(R() * w, R() * ht, 1.5, 1.5); }   // poros
  },
  apply(scene) {
    const B = BABYLON, A = RUN.assets, env = A.envTex(1);
    const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d"); };
    const tex = (name, ctx, like) => {
      const t = new B.DynamicTexture(name, { width: ctx.canvas.width, height: ctx.canvas.height }, scene, true);
      t.getContext().drawImage(ctx.canvas, 0, 0); t.update(); t.anisotropicFilteringLevel = 8;
      if (like) { t.uScale = like.uScale; t.vScale = like.vScale; }
      return t;
    };
    const normal = (hc, gain) => {
      const w = hc.canvas.width, h = hc.canvas.height, s = hc.getImageData(0, 0, w, h).data, n = cv(w, h), im = n.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, dx = (s[4 * (y * w + (x + 1) % w)] - s[4 * i]) / 255 * gain, dy = (s[4 * (((y + 1) % h) * w + x)] - s[4 * i]) / 255 * gain, l = Math.hypot(dx, dy, 1);
        im.data.set([128 - dx / l * 127, 128 + dy / l * 127, 128 + 127 / l, 255], 4 * i);
      }
      n.putImageData(im, 0, 0); return n;
    };
    const mat = (name, albedo, nrm, orm) => {
      const m = new B.PBRMaterial(name, scene);
      m.albedoTexture = albedo; m.bumpTexture = nrm; m.metallicTexture = orm; m.metallic = 1; m.roughness = 1;
      m.useRoughnessFromMetallicTextureAlpha = false; m.useRoughnessFromMetallicTextureGreen = true;
      m.useMetallnessFromMetallicTextureBlue = true; m.useAmbientOcclusionFromMetallicTextureRed = true;
      m.usePhysicalLightFalloff = false; m.reflectionTexture = env; m.environmentIntensity = 0.9; m.directIntensity = 1.25;
      m.albedoColor = new B.Color3(1.15, 1.15, 1.15); m.maxSimultaneousLights = 8;
      return m;
    };
    const swap = (key, m) => { const old = A.mats[key]; A.mats[key] = m; A.dropPbr(old); Object.values(A.masters).forEach((x) => { if (x.material === old) x.material = m; }); };
    const S = A.lite ? 0.5 : 1;          // liviano: mapas de relieve a la mitad (se dibuja en coordenadas lógicas y se escala)
    const set = (w, h, style, extra) => { const hc = cv(Math.round(w * S), Math.round(h * S)), oc = cv(Math.round(w * S), Math.round(h * S)); if (S !== 1) { hc.scale(S, S); oc.scale(S, S); } this.surface(hc, oc, w, h, style); if (extra) extra(hc, oc); return { hc, oc }; };
    // conjuntos compartidos por estilo (laterales y molduras)
    const shared = [0, 1, 2].map((s) => { const c = set(512, 512, s); return [normal(c.hc, 2.4), c.oc]; });
    let trimN, trimO;
    A.buildingVariants.forEach((v, i) => {
      const style = v.brick ? 0 : v.arch ? 1 : 2;
      const side = A.mats["side" + i], face = A.mats["face" + i], trim = A.mats["trim" + i];
      if (side && side.diffuseTexture) {
        const a = side.diffuseTexture, m = mat("pbrSide" + i, a, tex("sn" + i, shared[style][0], a), tex("so" + i, shared[style][1], a));
        swap("side" + i, m);
      }
      if (face && v.win) {
        const W = Math.round(v.d * 32), H = Math.round(v.h * 32);
        const c = set(W, H, style, (hc, oc) => {
          for (let f = 0; f < v.floors; f++) for (const cx of v.win.xs) {
            const w = v.win.w * 32, h = v.win.h * 32, x = cx * 32 - w / 2, y = H - ((v.floorBase || 4.2) + f * 3.2 + 0.7) * 32 - h;
            const fill = (g, col, p) => { g.fillStyle = col; g.fillRect(x - p, y - p, w + 2 * p, h + 2 * p); };
            fill(hc, "#e8e8e8", 5); fill(oc, "rgb(255,100,150)", 5);        // marco saliente, metálico
            fill(hc, "#303030", 0); fill(oc, "rgb(215,14,90)", 0);          // cristal hundido y liso
            hc.fillStyle = "#c0c0c0"; hc.fillRect(x + w / 2 - 1.5, y, 3, h); hc.fillRect(x, y + h * 0.4, w, 3);   // parteluces
          }
        });
        const m = mat("pbrFace" + i, face.diffuseTexture, tex("fn" + i, normal(c.hc, 3)), tex("fo" + i, c.oc));
        m.emissiveTexture = face.emissiveTexture; m.emissiveColor = B.Color3.White();
        swap("face" + i, m);
      }
      if (trim) {
        if (!trimN) { trimN = tex("tn", shared[1][0]); trimO = tex("to", shared[1][1]); }
        const m = mat("pbrTrim" + i, trim.diffuseTexture, trimN, trimO);
        m.albedoColor = trim.diffuseColor.scale(1.15);
        swap("trim" + i, m);
      }
    });
    // intensidad de los edificios (no cambia luces, veredas ni asfalto)
    Object.keys(A.mats).forEach((key) => {
      const m = A.mats[key];
      if (/^(side|face|trim)\d/.test(key) && m.getClassName() === "PBRMaterial") {
        m.directIntensity = 0.75;          // cuánto reciben de faroles, luna y ambiente
        m.environmentIntensity = 0.55;     // reflejos
        m.albedoColor = m.albedoColor.scale(0.9);
        if (m.emissiveTexture) m.emissiveIntensity = 0.55;    // ventanas y vidrieras
      }
      if (/^screen\d/.test(key) && m.emissiveTexture) m.emissiveTexture.level = 0.65;   // pantallas
    });
    // veredas: baldosas de piedra y cemento, húmedas en las juntas
    const a = cv(512, 512), h = cv(512, 512), o = cv(512, 512), R = Math.random;
    const box = (g, col, x, y, w, ht) => { g.fillStyle = col; g.fillRect(x, y, w, ht); };
    box(a, "#23252e", 0, 0, 512, 512); box(h, "#202020", 0, 0, 512, 512); box(o, "rgb(130,40,0)", 0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) for (let x = 0; x < 512; x += 128) {
      const g = 95 + R() * 55 | 0, warm = R() < 0.4 ? 10 : -4;
      box(a, `rgb(${g + warm},${g},${g + 8})`, x + 3, y + 3, 122, 122);
      box(h, "#909090", x + 3, y + 3, 122, 122); box(h, "#b4b4b4", x + 6, y + 6, 116, 116);
      box(o, `rgb(255,${105 + R() * 55 | 0},0)`, x + 3, y + 3, 122, 122);
    }
    for (let i = 0; i < 9000; i++) { const x = R() * 512, y = R() * 512, d = R() < 0.55; box(a, d ? "rgba(10,10,16,.28)" : "rgba(235,230,225,.16)", x, y, 2, 2); box(h, d ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.2)", x, y, 2, 2); }
    a.strokeStyle = h.strokeStyle = "rgba(0,0,0,.6)";
    for (let i = 0; i < 9; i++) { let x = R() * 512, y = R() * 512; a.beginPath(); h.beginPath(); a.moveTo(x, y); h.moveTo(x, y); for (let q = 0; q < 5; q++) { x += (R() - 0.5) * 28; y += R() * 16; a.lineTo(x, y); h.lineTo(x, y); } a.stroke(); h.stroke(); }
    const uv = { uScale: 1, vScale: RUN.CONFIG.chunkLength / 3.5 };
    const pm = mat("pbrPave", tex("pa", a, uv), tex("pn", normal(h, 2.5), uv), tex("po", o, uv));
    pm.environmentIntensity = 0.7; pm.emissiveColor = new B.Color3(0.02, 0.02, 0.03);
    scene.meshes.forEach((x) => { if (x.material === A.matPave) x.material = pm; });
    A.matPave = pm;
  }
};
