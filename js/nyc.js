/* Señalización estilo NYC sobre el cordón (|x| 5,15). Solo decorativa. */
RUN.NYC = {
  NAMES: ["W 42 ST", "W 34 ST", "5 AV", "BROADWAY", "WALL ST", "TIMES SQ"],
  // [clave, ancho px, alto px, dibujo]
  faces() {
    const F = "'Arial Narrow','Roboto Condensed',Arial,sans-serif";
    const text = (c, s, x, y, size, col, max) => { c.fillStyle = col; c.font = `bold ${size}px ${F}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, x, y, max); };
    const bg = (c, w, h, fill, line) => { c.fillStyle = fill; c.fillRect(0, 0, w, h); c.strokeStyle = line; c.lineWidth = 8; c.strokeRect(9, 9, w - 18, h - 18); };
    const arrow = (c, x1, x2, y, t, head, col) => { const d = Math.sign(x2 - x1); c.fillStyle = col; c.beginPath();
      [[x1, y - t], [x2 - d * head, y - t], [x2 - d * head, y - t * 1.8], [x2, y], [x2 - d * head, y + t * 1.8], [x2 - d * head, y + t], [x1, y + t]].forEach(([x, yy], i) => (i ? c.lineTo(x, yy) : c.moveTo(x, yy))); c.fill(); };
    const list = this.NAMES.map((n, i) => ["nycSt" + i, 512, 128, (c, w, h) => { bg(c, w, h, "#00664b", "#f4f6f2"); text(c, n, w / 2, h / 2 + 4, 82, "#fff", w - 46); }]);
    [["nycOwR", 40, 480], ["nycOwL", 472, 32]].forEach(([k, a, b]) => list.push([k, 512, 170, (c, w, h) => { bg(c, w, h, "#0b0b0c", "#f4f4f4"); arrow(c, a, b, h / 2, 40, 100, "#fff"); text(c, "ONE WAY", w / 2 + (a < b ? -26 : 26), h / 2 + 3, 62, "#0b0b0c", 270); }]));
    [["nycStand", ["NO", "STANDING", "ANYTIME"]], ["nycPark", ["NO PARKING", "8AM - 6PM", "MON THRU FRI"]], ["nycStop", ["NO", "STOPPING", "7AM - 7PM"]]].forEach(([k, l]) => list.push([k, 256, 320, (c, w, h) => {
      bg(c, w, h, "#f3f3ee", "#b8141d"); text(c, l[0], w / 2, 62, 62, "#b8141d", 220); text(c, l[1], w / 2, 130, 58, "#b8141d", 220); text(c, l[2], w / 2, 196, 40, "#b8141d", 215); arrow(c, 40, 216, 260, 13, 46, "#b8141d"); }]));
    list.push(["nycDont", 128, 128, (c) => { c.fillStyle = "#08080a"; c.fillRect(0, 0, 128, 128); c.strokeStyle = c.fillStyle = "#ff4a24"; c.lineCap = "round"; c.lineWidth = 14;
      [[42, 68, 38, 34], [57, 62, 56, 20], [73, 62, 74, 24], [88, 68, 92, 38], [48, 80, 24, 62]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }); c.beginPath(); c.ellipse(65, 84, 27, 28, 0, 0, 7); c.fill(); }]);
    list.push(["nycWalk", 128, 128, (c) => { c.fillStyle = "#08080a"; c.fillRect(0, 0, 128, 128); c.strokeStyle = c.fillStyle = "#f2f8ff"; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.arc(72, 22, 12, 0, 7); c.fill();
      [[18, [[66, 42], [58, 74]]], [12, [[58, 74], [76, 92], [78, 116]]], [12, [[58, 74], [48, 96], [34, 114]]], [9, [[66, 45], [44, 56], [40, 72]]], [9, [[66, 45], [82, 64], [96, 68]]]].forEach(([w, p]) => { c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }); }]);
    return list;
  },
  init(A) {
    const B = BABYLON; this.ready = true; RUN.Urbano.ensure();
    for (const [key, w, h, draw] of this.faces()) {
      const t = new B.DynamicTexture(key + "T", { width: w, height: h }, A.scene, true); draw(t.getContext(), w, h); t.update(); t.anisotropicFilteringLevel = 8;
      const m = new B.PBRMaterial(key, A.scene), lamp = /Walk|Dont/.test(key);
      m.albedoTexture = t; m.emissiveTexture = t; m.emissiveColor = B.Color3.White(); m.emissiveIntensity = lamp ? 0.95 : 0.3;   // los carteles reflejan: se leen de noche
      m.metallic = 0.1; m.roughness = 0.45; m.usePhysicalLightFalloff = false; m.reflectionTexture = A.envTex(1); m.environmentIntensity = 0.4; m.maxSimultaneousLights = 8; A.mats[key] = m;
    }
  },
  chunk(A, PART, root, len, index) {
    if (!this.ready) this.init(A);
    let seed = 7717 * (index + 17); const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let n = index * 3, m = index * 5;
    for (const s of [-1, 1]) for (let b = 0; b < len - 1; b += 14) {
      if ((b / 14 + (s > 0 ? 1 : 0)) % 2) continue;       // un poste cada 14 m, alternando veredas
      const x = s * 5.15, z = b + (rnd() < 0.5 ? (s > 0 ? 1.0 : 1.7) : (s > 0 ? 5.6 : 5.7)), type = n++ % 4;
      const box = (m, dx, y, dz, sx, sy, sz, o) => PART("box", "urb" + m, root, Object.assign({ x: x + dx, y, z: z + dz, sx, sy, sz }, o));
      const cyl = (m, dx, y, dz, d, h, o) => PART("cyl", "urb" + m, root, Object.assign({ x: x + dx, y, z: z + dz, sx: d, sy: h, sz: d }, o));
      const pole = (m, h) => { cyl("Stone", 0, 0.34, 0, 0.26, 0.08); cyl(m, 0, 0.3 + h / 2, 0, 0.085, h, { shadow: true }); cyl("Steel", 0, 0.32 + h, 0, 0.11, 0.05); };
      // cartel con grosor, dos caras, abrazaderas y tornillos. across: false = de frente al jugador; true = perpendicular
      const sign = (key, y, w, h, across) => {
        const face = across ? -s * -Math.PI / 2 : 0, off = across ? 0.07 : 0, front = -0.07;
        const px = across ? -s * off : 0, pz = across ? 0 : front;
        box("Grey", px, y, pz, across ? 0.035 : w + 0.035, h + 0.035, across ? w + 0.035 : 0.035);
        for (const [ry, k] of [[face, 1], [face + Math.PI, -1]]) PART("plane", key, root, { x: x + px - Math.sin(ry) * 0.02, y, z: z + pz - Math.cos(ry) * 0.02, ry, sx: w, sy: h });
        for (const dy of [-h * 0.3, h * 0.3]) { box("Steel", px / 2, y + dy, pz / 2, across ? 0.09 : 0.11, 0.035, across ? 0.11 : 0.09); cyl("Dark", px, y + dy, pz, 0.028, 0.07, across ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 }); }
      };
      const street = () => "nycSt" + (m++ % 6), oneway = rnd() < 0.5 ? "nycOwR" : "nycOwL", lift = rnd() * 0.25;
      const parking = () => ["nycStand", "nycPark", "nycStop"][rnd() * 3 | 0];
      if (type === 0) { pole("Grey", 3.7 + lift); sign(street(), 3.62 + lift, 1.05, 0.27, false); sign(street(), 3.93 + lift, 1.05, 0.27, true); sign(oneway, 3.2 + lift, 0.9, 0.3, false); }
      else if (type === 1) { pole("Steel", 2.8 + lift); ["nycStand", "nycPark", "nycStop"].forEach((k, i) => sign(k, 2.8 + lift - i * 0.54, 0.4, 0.5, false)); }
      else if (type === 2) {
        pole("Yellow", 3.3 + lift); sign(street(), 3.63 + lift, 1.05, 0.27, false);
        box("Yellow", 0, 2.65, -0.17, 0.48, 0.48, 0.2, { shadow: true }); box("Yellow", 0, 2.65, -0.05, 0.12, 0.1, 0.1);
        PART("plane", rnd() < 0.5 ? "nycWalk" : "nycDont", root, { x, y: 2.65, z: z - 0.276, sx: 0.37, sy: 0.37 });
        box("Dark", 0, 2.88, -0.34, 0.46, 0.03, 0.16); for (const d of [-0.22, 0.22]) box("Dark", d, 2.73, -0.32, 0.025, 0.28, 0.11);
        box("Yellow", 0, 1.35, -0.06, 0.13, 0.19, 0.07); cyl("Steel", 0, 1.34, -0.1, 0.05, 0.02, { rx: Math.PI / 2 });
      } else { pole("Grey", 3.2 + lift); sign(oneway, 3.3 + lift, 0.9, 0.3, true); sign(parking(), 2.45 + lift, 0.42, 0.52, false); sign(street(), 2.95 + lift, 0.95, 0.25, false); }
    }
  }
};
