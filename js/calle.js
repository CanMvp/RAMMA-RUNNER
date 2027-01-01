/* Infraestructura de calle: solo decorativa, sin colisiones. Usa su propio azar: no toca el del juego. */
RUN.Calle = (function () {
  const B = BABYLON;
  let ready = false, seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function materials(A) {
    ready = true;
    const tex = (name, base, draw) => { const t = new B.DynamicTexture(name, 128, A.scene, true), c = t.getContext(); c.fillStyle = base; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 1100; i++) { c.fillStyle = `rgba(${rnd() < 0.6 ? "0,0,0" : "255,255,255"},${rnd() * 0.2})`; c.fillRect(rnd() * 128, rnd() * 128, 2, 2); }
      if (draw) draw(c); t.update(); return t; };
    const pbr = (key, t, metallic, roughness) => { const m = new B.PBRMaterial(key, A.scene);
      m.albedoTexture = t; m.metallic = metallic; m.roughness = roughness; m.usePhysicalLightFalloff = false;
      m.reflectionTexture = A.envTex(0.9); m.environmentIntensity = 0.7; m.maxSimultaneousLights = 8; A.mats[key] = m; };
    pbr("stMetal", tex("stMetalT", "#6a6c72", (c) => { c.strokeStyle = "#25262b"; c.lineWidth = 4;
      for (const r of [56, 40, 22]) { c.beginPath(); c.arc(64, 64, r, 0, 7); c.stroke(); }
      for (let a = 0; a < 8; a++) { c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 56 * Math.cos(a * 0.785), 64 + 56 * Math.sin(a * 0.785)); c.stroke(); } }), 0.85, 0.34);
    const worn = (c) => { c.fillStyle = "rgba(30,32,45,.55)"; for (let i = 0; i < 160; i++) c.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 9, 1 + rnd() * 4); };
    pbr("stPaint", tex("stPaintT", "#b9bac0", worn), 0, 0.34);
    pbr("stPatch", tex("stPatchT", "#181a24"), 0, 0.26);
    pbr("stStone", tex("stStoneT", "#85828c"), 0, 0.52);
    pbr("stTactile", tex("stTactileT", "#b58a22", worn), 0, 0.45);
  }
  return {
    chunk(A, PART, root, len, index) {
      if (!ready) materials(A);
      seed = 7919 * (index + 3);
      const box = (m, x, y, z, sx, sy, sz, rz) => PART("box", m, root, { x, y, z, sx, sy, sz, rz: rz || 0 });
      const pick = (a) => a[rnd() * a.length | 0], side = () => (rnd() < 0.5 ? -1 : 1);
      // líneas de borde discontinuas y juntas de dilatación
      for (const s of [-1, 1]) for (let z = rnd() * 3; z < len - 2; z += 4.5) if (rnd() < 0.85) box("stPaint", s * 4.18, 0.008, z + 1, 0.11, 0.008, 1.6 + rnd());
      for (let z = 4 + rnd() * 8; z < len; z += 11 + rnd() * 7) box("black", 0, 0.004, z, 8.8, 0.006, 0.035);
      // senda peatonal con línea de detención (no en todos los segmentos)
      if (index % 3 !== 1) { const z = 10 + rnd() * (len - 22);
        for (let x = -3.6; x <= 3.7; x += 0.9) box("stPaint", x, 0.012, z, 0.45, 0.008, 2.6);
        box("stPaint", 0, 0.012, z - 2.2, 8.2, 0.008, 0.28); }
      // reparaciones rectangulares
      for (let i = 0; i < 2 + (rnd() * 3 | 0); i++) box("stPatch", pick([-3.6, -1.25, 1.25, 3.6]), 0.005, rnd() * len, 0.7 + rnd() * 0.6, 0.006, 0.9 + rnd() * 2.4);
      // tapas de alcantarilla: marco y tapa con relieve
      for (let i = 0; i < 2 + (rnd() * 2 | 0); i++) { const x = pick([-3.7, -1.25, 1.25, 3.7]), z = (i + rnd()) * len / 4, d = 0.62 + rnd() * 0.2;
        PART("cyl", "stStone", root, { x, y: 0.008, z, sx: d + 0.18, sy: 0.016, sz: d + 0.18 });
        PART("cyl", "stMetal", root, { x, y: 0.018, z, sx: d, sy: 0.028, sz: d, ry: rnd() * 6 }); }
      // rejillas de desagüe junto al cordón
      for (const s of [-1, 1]) for (let z = 6 + rnd() * 14; z < len - 2; z += 20 + rnd() * 12) {
        box("black", s * 4.22, 0.008, z, 0.46, 0.012, 1.1);
        for (let k = -4; k <= 4; k++) box("stMetal", s * 4.22, 0.024, z + k * 0.12, 0.46, 0.02, 0.055);
      }
      for (const s of [-1, 1]) {
        // cordón de piedra en bloques, apenas desparejos
        for (let z = 0.7; z < len; z += 1.4) box("stStone", s * 4.6, 0.17 + rnd() * 0.012, z, 0.24, 0.32, 1.35);
        // losas de distintos tamaños, algunas levantadas
        for (let i = 0; i < 9; i++) { const w = pick([0.6, 0.9, 1.3]); box("stStone", s * (5.2 + rnd() * 2.2), 0.304, rnd() * len, w, 0.012, pick([0.6, 0.9, 1.4]), rnd() < 0.3 ? (rnd() - 0.5) * 0.035 : 0); }
      }
      // rampa con baldosas táctiles
      for (let i = 0; i < 2; i++) { const s = side(), z = 10.5 + 14 * (rnd() * 3 | 0);   // entre dos piezas de mobiliario
        box("stStone", s * 4.86, 0.27, z, 0.62, 0.1, 2.1, s * 0.11);
        box("stTactile", s * 5.5, 0.313, z, 0.62, 0.02, 1.8);
        for (let a = -2; a <= 2; a++) for (let b = -7; b <= 7; b += 2) PART("cyl", "stTactile", root, { x: s * 5.5 + a * 0.12, y: 0.33, z: z + b * 0.12, sx: 0.07, sy: 0.022, sz: 0.07 });
      }
    }
  };
})();
