/* Mobiliario e infraestructura de vereda. El frente mira a la calle (-x). Huella máxima: 1,2 x 2,2. */
RUN.Urbano = (function () {
  const B = BABYLON; let ready = false;
  function materials() {
    ready = true; const A = RUN.assets;
    const make = (key, hex, metallic, rough, grain) => {
      const N = 256, col = new B.DynamicTexture(key + "C", N, A.scene, true), nor = new B.DynamicTexture(key + "N", N, A.scene, true);
      const c = col.getContext(), n = nor.getContext(); c.fillStyle = hex; c.fillRect(0, 0, N, N); n.fillStyle = "rgb(128,128,255)"; n.fillRect(0, 0, N, N);
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * N, y = Math.random() * N, w = grain === "wood" ? 20 + Math.random() * 50 : 2, h = grain === "brush" ? 8 + Math.random() * 20 : 2, d = Math.random() < 0.55;
        c.fillStyle = d ? "rgba(0,0,0,.17)" : "rgba(255,255,255,.1)"; c.fillRect(x, y, w, h); n.fillStyle = d ? "rgba(100,128,245,.5)" : "rgba(156,128,245,.5)"; n.fillRect(x, y, w, h);
      }
      col.update(); nor.update();
      const m = new B.PBRMaterial(key, A.scene); m.albedoTexture = col; m.bumpTexture = nor; m.metallic = metallic; m.roughness = rough;
      m.usePhysicalLightFalloff = false; m.reflectionTexture = A.envTex(1); m.environmentIntensity = 0.7; m.directIntensity = 1.2; m.maxSimultaneousLights = 8; A.mats[key] = m;
    };
    make("urbPaint", "#66766f", 0.35, 0.45); make("urbGrey", "#9a9da3", 0.3, 0.4); make("urbSteel", "#b4b8bf", 0.9, 0.32, "brush");
    make("urbDark", "#2b2e34", 0.6, 0.5); make("urbWood", "#8a5c36", 0, 0.6, "wood"); make("urbStone", "#8d8a86", 0, 0.9);
    make("urbBlue", "#2c567f", 0.1, 0.35); make("urbYellow", "#c99a24", 0.1, 0.4);
  }
  return {
    items(PART) {
      const box = (r, m, x, y, z, sx, sy, sz, o) => PART("box", "urb" + m, r, Object.assign({ x, y, z, sx, sy, sz }, o));
      const cyl = (r, m, x, y, z, d, h, o) => PART("cyl", "urb" + m, r, Object.assign({ x, y, z, sx: d, sy: h, sz: d }, o));
      const sh = { shadow: true };
      // gabinete: puertas, bisagras, manijas, rejillas, techo y tornillos sobre zócalo
      const cabinet = (r, z, w, h, mat) => {
        box(r, "Stone", 0, 0.08, z, 0.66, 0.16, w + 0.12);
        box(r, mat, 0, 0.16 + h / 2, z, 0.52, h, w, sh);
        box(r, "Dark", 0, 0.19 + h, z, 0.62, 0.07, w + 0.1); box(r, mat, 0, 0.24 + h, z, 0.5, 0.05, w - 0.04);
        for (const s of [-1, 1]) {
          const dz = z + s * w / 4;
          box(r, mat, -0.275, 0.16 + h / 2, dz, 0.03, h - 0.14, w / 2 - 0.05);
          for (const k of [0.22, 0.75]) cyl(r, "Steel", -0.3, 0.16 + h * k, z + s * (w / 2 - 0.035), 0.035, 0.14);
          box(r, "Steel", -0.31, 0.16 + h * 0.52, z + s * 0.07, 0.04, 0.17, 0.035);
          for (let k = 0; k < 5; k++) box(r, "Dark", -0.295, 0.3 + k * 0.055, dz, 0.025, 0.022, w / 2 - 0.2, { rz: 0.4 });
          for (const y of [0.24, h + 0.04]) cyl(r, "Steel", -0.295, y, z + s * (w / 2 - 0.1), 0.03, 0.02, { rz: Math.PI / 2 });
        }
        box(r, "Yellow", -0.296, 0.16 + h * 0.72, z - w / 4, 0.008, 0.11, 0.11);
      };
      return {
        gabinete(r) { cabinet(r, 0, 1.15, 1.15, "Paint"); for (const z of [-0.7, 0.7]) { cyl(r, "Steel", 0.05, 0.35, z, 0.07, 0.7); PART("sph", "urbSteel", r, { x: 0.05, y: 0.7, z, sx: 0.09, sy: 0.07, sz: 0.09 }); } },
        telecom(r) { cabinet(r, -0.35, 0.8, 1.55, "Grey"); cabinet(r, 0.62, 0.62, 0.8, "Grey"); box(r, "Dark", 0.15, 0.22, 0.16, 0.12, 0.09, 0.45); },
        posteTecnico(r) {      // poste con cajas de conexión, caños, abrazaderas y crucetas
          cyl(r, "Stone", 0.1, 0.09, 0, 0.5, 0.18); cyl(r, "Dark", 0.1, 2.1, 0, 0.17, 4.1, sh);
          for (const [y, w, h] of [[1.25, 0.44, 0.55], [2.35, 0.34, 0.4]]) {
            box(r, "Grey", -0.1, y, 0, 0.22, h, w, sh); box(r, "Grey", -0.22, y, 0, 0.025, h - 0.08, w - 0.08); box(r, "Steel", -0.24, y, w / 2 - 0.09, 0.025, 0.09, 0.03);
            for (const k of [-1, 1]) cyl(r, "Steel", 0.1, y + k * h * 0.38, 0, 0.2, 0.05);
          }
          for (const z of [-0.13, 0.13]) { cyl(r, "Steel", -0.02, 0.6, z, 0.045, 0.85); cyl(r, "Dark", 0.0, 3.0, z * 0.7, 0.035, 0.9); }
          for (const y of [3.65, 3.98]) { box(r, "Dark", 0.1, y, 0, 0.09, 0.06, 0.95); for (const z of [-0.4, -0.15, 0.15, 0.4]) cyl(r, "Blue", 0.1, y + 0.08, z, 0.07, 0.1); }
        },
        reciclaje(r) {         // dos cestos con bocas, aros y estructura
          [["Blue", -0.4], ["Yellow", 0.4]].forEach(([m, z]) => {
            cyl(r, "Dark", 0, 0.06, z, 0.56, 0.12); cyl(r, m, 0, 0.57, z, 0.54, 0.9, sh);
            for (let a = 0; a < 14; a++) box(r, m, Math.cos(a * 0.449) * 0.28, 0.57, z + Math.sin(a * 0.449) * 0.28, 0.035, 0.82, 0.055, { ry: -a * 0.449 });
            cyl(r, "Steel", 0, 1.04, z, 0.62, 0.07); PART("sph", "urbDark", r, { x: 0, y: 1.08, z, sx: 0.58, sy: 0.26, sz: 0.58 });
            box(r, "Dark", -0.27, 0.91, z, 0.05, 0.11, 0.26); box(r, "Grey", -0.31, 0.68, z, 0.012, 0.16, 0.16);
          });
        },
        barrera(r) {           // baranda metálica con pies y remates
          for (const z of [-1, 0, 1]) { box(r, "Stone", 0, 0.04, z, 0.42, 0.08, 0.14); cyl(r, "Dark", 0, 0.55, z, 0.08, 1.0, sh); PART("sph", "urbSteel", r, { x: 0, y: 1.07, z, sx: 0.11, sy: 0.08, sz: 0.11 }); }
          for (const y of [0.25, 0.95]) cyl(r, "Steel", 0, y, 0, 0.055, 2.0, { rx: Math.PI / 2 });
          for (let z = -0.85; z <= 0.86; z += 0.17) cyl(r, "Dark", 0, 0.6, z, 0.028, 0.7);
        },
        bicicletero(r) {       // aros de acero sobre placas, y bolardo de cemento en cada punta
          for (const z of [-0.5, 0, 0.5]) {
            for (const x of [-0.3, 0.3]) { cyl(r, "Steel", x, 0.4, z, 0.06, 0.8, sh); cyl(r, "Dark", x, 0.02, z, 0.17, 0.035); PART("sph", "urbSteel", r, { x, y: 0.8, z, sx: 0.062, sy: 0.062, sz: 0.062 }); }
            cyl(r, "Steel", 0, 0.8, z, 0.06, 0.6, { rz: Math.PI / 2 });
          }
          for (const z of [-0.95, 0.95]) { cyl(r, "Stone", 0, 0.35, z, 0.24, 0.7, sh); cyl(r, "Dark", 0, 0.6, z, 0.255, 0.06); PART("sph", "urbStone", r, { x: 0, y: 0.7, z, sx: 0.24, sy: 0.15, sz: 0.24 }); }
        },
        bancoModerno(r) {      // listones de madera sobre bases de cemento y brazos metálicos
          for (const z of [-0.75, 0.75]) { box(r, "Stone", 0.02, 0.22, z, 0.58, 0.44, 0.2, sh); box(r, "Dark", 0.3, 0.68, z, 0.06, 0.55, 0.07, { rz: -0.18 }); box(r, "Steel", -0.02, 0.66, z, 0.5, 0.045, 0.07); cyl(r, "Steel", -0.24, 0.55, z, 0.04, 0.22); }
          for (let k = 0; k < 4; k++) box(r, "Wood", -0.21 + k * 0.14, 0.48, 0, 0.12, 0.055, 1.9, sh);
          for (let k = 0; k < 3; k++) box(r, "Wood", 0.29 + k * 0.027, 0.64 + k * 0.14, 0, 0.045, 0.11, 1.9, { rz: -0.18 });
        }
      };
    },
    ensure() { if (!ready) materials(); }
  };
})();
