/* Superficies procedurales: funciones puras de Canvas + ajuste de materiales. */
(function () {
  const R = Math.random;
  const blot = (c, w, h, n, r, col) => { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, s = r * (0.3 + R()); const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); } };
  const grain = (c, w, h, n, a, s) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "235,235,245"},${R() * a})`; c.fillRect(R() * w, R() * h, s, s); } };
  const cracks = (c, w, h, n, len) => { c.lineWidth = 1.3; for (let i = 0; i < n; i++) { let x = R() * w, y = R() * h; c.strokeStyle = "rgba(4,5,10,.7)"; c.beginPath(); c.moveTo(x, y); for (let q = 0; q < 9; q++) { x += (R() - 0.5) * len; y += R() * len * 0.7; c.lineTo(x, y); } c.stroke(); } };
  const T = RUN.Tex = {
    wall(c, w, h, style) {            // 0 ladrillo, 1 revoque, 2 paneles de hormigón
      if (style === 0) for (let y = 0, r = 0; y < h; y += 8, r++) for (let x = -(r % 2) * 10; x < w; x += 20) {
        c.fillStyle = "rgba(215,205,190,.8)"; c.fillRect(x, y, 20, 1.5); c.fillRect(x, y, 1.5, 8);
        c.fillStyle = `rgba(${R() < 0.6 ? "0,0,0" : "255,190,150"},${R() * 0.3})`; c.fillRect(x + 2, y + 2, 17, 5);
      }
      if (style === 2) for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 96) {
        c.fillStyle = `rgba(0,0,0,${R() * 0.14})`; c.fillRect(x, y, 96, 64);
        c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(x, y, 96, 2); c.fillRect(x, y, 2, 64);
        c.fillStyle = "rgba(255,255,255,.2)"; c.fillRect(x, y + 2, 96, 1);
        for (const [a, b] of [[8, 8], [86, 8], [8, 54], [86, 54]]) { c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(x + a, y + b, 3, 3); }
      }
      blot(c, w, h, style === 1 ? 140 : 50, 30, "rgba(0,0,0,.16)"); blot(c, w, h, 30, 24, "rgba(255,255,255,.07)");
      grain(c, w, h, w * h / 24, 0.28, 1.6);
      for (let i = 0; i < 28; i++) { const x = R() * w, y = R() * h, l = 30 + R() * 130, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, "rgba(12,10,8,.18)"); g.addColorStop(1, "rgba(12,10,8,0)"); c.fillStyle = g; c.fillRect(x, y, 2 + R() * 5, l); }
      const g = c.createLinearGradient(0, h * 0.82, 0, h); g.addColorStop(0, "rgba(15,10,8,0)"); g.addColorStop(1, "rgba(15,10,8,.5)"); c.fillStyle = g; c.fillRect(0, h * 0.82, w, h * 0.18);
    },
    asphalt(c, w, h) {
      blot(c, w, h, 70, 55, "rgba(0,0,0,.4)"); blot(c, w, h, 45, 45, "rgba(120,130,160,.18)");
      for (let i = 0; i < 9; i++) { const x = R() * w, y = R() * h, a = 30 + R() * 80, b = 25 + R() * 90; c.fillStyle = "rgba(8,9,14,.28)"; c.fillRect(x, y, a, b); c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = 2; c.strokeRect(x, y, a, b); }
      grain(c, w, h, w * h / 24, 0.18, 1.5); cracks(c, w, h, 28, 26);
    },
    pave(c, w, h) {
      for (let y = 0; y < h; y += h / 4) for (let x = 0; x < w; x += w / 4) {
        c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "190,150,130"},${R() * 0.22})`; c.fillRect(x, y, w / 4, h / 4);
        c.fillStyle = "rgba(5,6,12,.8)"; c.fillRect(x, y, w / 4, 2); c.fillRect(x, y, 2, h / 4);
        c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(x + 2, y + 2, w / 4 - 2, 1);
      }
      grain(c, w, h, 2500, 0.3, 1.5); cracks(c, w, h, 5, 10);
    },
    apply(scene) {
      const A = RUN.assets, was = A.pbrOn; A.setPbr(false);
      const entry = (m) => A.pbrList.find((e) => e.mat === m);
      A.buildingVariants.forEach((v, i) => {
        const m = A.mats["side" + i]; if (!m) return;
        const t = new BABYLON.DynamicTexture("wall" + i, 512, scene, true), c = t.getContext();
        c.fillStyle = v.wall; c.fillRect(0, 0, 512, 512); T.wall(c, 512, 512, v.brick ? 0 : i % 2 ? 1 : 2); t.update();
        t.uScale = 2; t.vScale = v.h / 8; t.anisotropicFilteringLevel = 8;
        m.diffuseTexture = t; m.diffuseColor = BABYLON.Color3.White();
        const o = { tex: t, n: 1.2, s: 0.16, p: 20, r: 0.1, nrm: null }, e = entry(m);
        if (e) Object.assign(e, o); else A.pbr(m, t, o);
      });
      const p = A.matPave.diffuseTexture, s = p.getSize(); T.pave(p.getContext(), s.width, s.height); p.update();
      p.anisotropicFilteringLevel = A.texTrack.anisotropicFilteringLevel = 8;
      A.pbrList.forEach((e) => {
        if (e.mat === A.matPave) { e.n = 1.2; e.nrm = null; }
        if (e.mat === A.matTrack) { e.n = 0.35; e.nrm = null; }
        if (/train(Side|Front)/.test(e.mat.name)) Object.assign(e, { s: 0.75, p: 128, r: 0.55, nrm: null });   // pintura y vidrio brillantes
      });
      A.setPbr(was);
      A.matTrack.diffuseColor = new BABYLON.Color3(0.68, 0.68, 0.76);
      A.matPave.emissiveColor = new BABYLON.Color3(0.07, 0.065, 0.09);   // vereda menos negra
    }
  };
})();

/* Profundidad sin coste de luces: oclusión horneada en vértices, sombra de contacto y marcos de ventana. */
(function () {
  const B = BABYLON;
  RUN.Depth = {
    ao(m) {                               // oscurece la base de cada caja y cilindro
      const p = m.getVerticesData(B.VertexBuffer.PositionKind), col = [];
      for (let i = 0; i < p.length; i += 3) { const k = p[i + 1] < 0 ? 0.5 : 1; col.push(k, k, k, 1); }
      m.setVerticesData(B.VertexBuffer.ColorKind, col); m.hasVertexAlpha = false;
    },
    contact(PART, root) {
      const A = RUN.assets;
      if (!A.mats.aoShadow) {
        const t = new B.DynamicTexture("aoT", 64, A.scene, true), c = t.getContext(), g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
        g.addColorStop(0, "rgba(0,0,0,.7)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); t.update(); t.hasAlpha = true;
        const m = new B.StandardMaterial("aoShadow", A.scene);
        m.diffuseTexture = t; m.useAlphaFromDiffuseTexture = true; m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black();
        m.disableLighting = true; m.disableDepthWrite = true; m.zOffset = -2; A.mats.aoShadow = m;
      }
      PART("plane", "aoShadow", root, { y: 0.02, rx: Math.PI / 2, sx: 1.7, sy: 1.7 });
    },
    windows(PART, root, v, i) {           // antepecho, dintel y jambas con volumen
      const g = v.win; if (!g) return;
      const x = -v.w / 2 - 0.2, T = "trim" + i;
      for (let f = 0; f < v.floors; f++) for (const z0 of g.xs) {
        const y = (v.floorBase || 4.2) + f * 3.2 + 0.7, z = z0 - v.d / 2;   // xs = centro de cada columna
        PART("box", T, root, { x: x - 0.02, y: y - 0.07, z, sx: 0.32, sy: 0.14, sz: g.w + 0.3 });
        PART("box", T, root, { x, y: y + g.h + 0.08, z, sx: 0.24, sy: 0.16, sz: g.w + 0.2 });
        for (const s of [-1, 1]) PART("box", T, root, { x: x + 0.06, y: y + g.h / 2, z: z + s * (g.w / 2 + 0.04), sx: 0.14, sy: g.h, sz: 0.09 });
      }
    }
  };
})();
