/* Ambiente nocturno: pantallas de neón y reflejos mojados. Solo visual. */
(function () {
  "use strict";
  const B = BABYLON;
  const ADS = [["RAMMA","EN VIVO","#ff2d95","#3a0a5e"],["NEON","CLUB 24H","#22d3ee","#101a5c"],
    ["LUNA","RADIO 98.7","#a855f7","#14082e"],["GALAXIA","CINE","#ffb020","#5c0f3c"]];
  let done = false;
  function mat(A, key, w, h, draw, add) {
    const t = new B.DynamicTexture(key, { width: w, height: h }, A.scene, true);
    draw(t.getContext(), w, h); t.update();
    const m = new B.StandardMaterial(key, A.scene);
    m.disableLighting = true; m.emissiveTexture = t; m.diffuseColor = B.Color3.Black();
    m.backFaceCulling = false;
    if (add) { m.alphaMode = B.Engine.ALPHA_ADD; m.alpha = 0.55; m.disableDepthWrite = true; }
    A.mats[key] = m;
  }
  function ensure(A) {
    if (done) return; done = true;
    ADS.forEach(([big, small, c1, c2], i) => mat(A, "screen" + i, 256, 384, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, c1); g.addColorStop(1, c2); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(255,255,255,.18)";
      for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(w * (0.2 + k * 0.22), h * (0.25 + (k % 2) * 0.18), 34 + k * 9, 0, 7); c.fill(); }
      c.textAlign = "center"; c.fillStyle = "#fff"; c.shadowColor = c1; c.shadowBlur = 18;
      c.font = "bold 58px sans-serif"; c.fillText(big, w / 2, h * 0.72, w - 20);
      c.font = "bold 30px sans-serif"; c.fillText(small, w / 2, h * 0.84, w - 20);
      c.shadowBlur = 0; c.fillStyle = "rgba(0,0,0,.18)";
      for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    }));
    ["255,45,149", "34,211,238", "168,85,247"].forEach((rgb, i) => mat(A, "wet" + i, 64, 256, (c, w, h) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
      for (let y = 8; y < h - 8; y += 5) {
        const a = Math.sin(y / h * Math.PI) * (0.25 + ((y * 7) % 11) / 30), l = 12 + ((y * 13) % 34);
        c.fillStyle = `rgba(${rgb},${a})`; c.fillRect((w - l) / 2, y, l, 2);
      }
    }, true));
  }
  RUN.Neon = {
    building(A, PART, root, v, i) {
      // Se quitaron las pantallas grandes colgadas de los edificios (3,2 x 4,7 m). Para volver a ponerlas: bigScreens: true en js/config.js
      if (!(RUN.CONFIG && RUN.CONFIG.bigScreens)) return;
      ensure(A);
      const x = -v.w / 2 - 0.5, y = Math.min(v.h - 3.2, 9);
      PART("box", "black", root, { x: x + 0.12, y, z: 0, sx: 0.16, sy: 4.9, sz: 3.4 });
      PART("plane", "screen" + (i % 4), root, { x, y, z: 0, ry: Math.PI / 2, sx: 3.2, sy: 4.7 });
    },
    street(A, PART, root, len) {
      ensure(A);
      for (let k = 0; k < 6; k++) {
        const s = k % 2 ? 1 : -1;
        PART("plane", "wet" + (k % 3), root, { x: s * (3.2 - (k % 3) * 0.7), y: 0.025, z: (k + 0.5) * len / 6, rx: Math.PI / 2, sx: 1.5, sy: 7 });
      }
    }
  };
})();

/* Materiales con relieve, asfalto mojado y luz de color. No toca personaje, monedas ni obstáculos. */
RUN.Neon.look = function (scene) {
  const B = BABYLON, A = RUN.assets, N = 256, R = Math.random;
  const tex = (name, kind, u, v) => {
    const t = new B.DynamicTexture("nx_" + name, N, scene, true), c = t.getContext();
    const dot = (n, s, a) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * a})`; c.fillRect(R() * N, R() * N, s, s); } };
    c.fillStyle = "#d0d0d0"; c.fillRect(0, 0, N, N);
    if (kind === "brick") for (let y = 0, r = 0; y < N; y += 16, r++) for (let x = -(r % 2) * 16; x < N; x += 32) {
      const g = 150 + R() * 90 | 0; c.fillStyle = "#666"; c.fillRect(x, y, 32, 16); c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(x + 1, y + 1, 29, 13);
    }
    if (kind === "metal") for (let x = 0; x < N; x += 2) { c.fillStyle = `rgba(0,0,0,${R() * 0.18})`; c.fillRect(x, 0, 1, N); }
    dot(5000, 2, kind === "metal" ? 0.12 : 0.28);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(20,14,10,${R() * 0.16})`; c.fillRect(R() * N, R() * N, 2 + R() * 6, 20 + R() * 90); }   // chorreaduras
    t.update(); t.uScale = u; t.vScale = v; return t;
  };
  const T = { brick: tex("brick", "brick", 3, 6), conc: tex("conc", "conc", 2, 4), metal: tex("metal", "metal", 1, 1) };
  Object.keys(A.mats).forEach((key) => {
    const m = A.mats[key];
    if (!m || m.diffuseTexture || m.disableLighting || m.alpha < 1 || /^tr[A-Z]/.test(key)) return;
    let kind = null, o = { n: 0.9, s: 0.18, p: 24, r: 0.12 };
    if (/^(side|chimney|brick)/.test(key)) kind = "brick";
    else if (/^(trim|concrete|curb|slate|tileRed|wood)/.test(key)) kind = "conc";
    else if (/^(steel|black|lampPost|sign|roofAC|train\d)/.test(key)) { kind = "metal"; o = { n: 0.35, s: 0.7, p: 80, r: 0.55 }; }
    if (!kind && m.diffuseColor && !/coin|honey|glass|Light|neon|aoShadow/.test(key) && !(m.emissiveColor && m.emissiveColor.r + m.emissiveColor.g + m.emissiveColor.b > 0.3)) kind = "conc";
    if (!kind) return;
    m.diffuseTexture = T[kind]; A.pbr(m, T[kind], o);
  });
  // asfalto: charcos oscuros y reflejo fuerte
  const c = A.texTrack.getContext(), s = A.texTrack.getSize();
  A.texTrack.update();
  const was = A.pbrOn; A.setPbr(false);
  A.pbrList.forEach((e) => {
    if (e.mat === A.matTrack) Object.assign(e, { s: 0.28, p: 64, r: 0.22, n: 0.35, nrm: null });
    if (e.mat === A.matPave) Object.assign(e, { s: 0.45, p: 64, r: 0.4 });
  });
  A.setPbr(was);
  // ventanas y vidrieras más encendidas
  scene.materials.forEach((m) => { if (/fac/i.test(m.name) && m.emissiveTexture) m.emissiveTexture.level = 1.45; });
  // baños de color a los costados (ya no se usa: era del nivel Alto anterior, ver script.js)
  const lights = [[-6, "#ff2d95"], [6, "#22d3ee"]].map(([x, col], i) => {
    const l = new B.PointLight("neonL" + i, new B.Vector3(x, 4, 6 + i * 9), scene);
    l.diffuse = l.specular = B.Color3.FromHexString(col); l.intensity = 0.8; l.range = 24; return l;
  });
  scene.materials.forEach((m) => { if ("maxSimultaneousLights" in m && /track|pave|back|side|trim|fac/i.test(m.name)) m.maxSimultaneousLights = 6; });
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.vignetteEnabled = true; ip.vignetteWeight = 1.1;
  RUN.Tex.apply(scene);
  return { setHigh: (on) => lights.forEach((l) => l.setEnabled(on)) };
};
