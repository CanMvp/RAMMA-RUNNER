/* Grupos urbanos junto a fachadas (|x| 6,9-7,8) y cordón (|x| 5,15). Cada tipo se fusiona por material. */
RUN.Densidad = (function () {
  const B = BABYLON; let types = null;
  const H = Math.PI / 2, DECOR_LIST = ["gabinete", "telecom", "posteTecnico", "reciclaje", "barrera", "bench", "bin", "hydrant", "cones", "bicicletero", "bancoModerno", "mailbox", "bollards", "bags", "cabinet"];
  function defs(P) {
    const box = (r, m, x, y, z, sx, sy, sz, o) => P("box", "urb" + m, r, Object.assign({ x, y, z, sx, sy, sz }, o));
    const cyl = (r, m, x, y, z, d, h, o) => P("cyl", "urb" + m, r, Object.assign({ x, y, z, sx: d, sy: h, sz: d }, o));
    const tube = (r, m, x, y1, z1, y2, z2, d) => cyl(r, m, x, (y1 + y2) / 2, (z1 + z2) / 2, d, Math.hypot(y2 - y1, z2 - z1), { rx: Math.atan2(z2 - z1, y2 - y1) });
    const bike = (r, x, z, col) => {
      for (const w of [z - 0.53, z + 0.53]) { P("tor", "urbDark", r, { x, y: 0.34, z: w, rz: H }); cyl(r, "Steel", x, 0.34, w, 0.07, 0.1, { rz: H });
        for (let a = 0; a < 4; a++) cyl(r, "Steel", x, 0.34, w, 0.012, 0.6, { rx: a * 0.785 }); }
      for (const [y1, a, y2, b] of [[0.34, -0.53, 0.8, -0.2], [0.34, -0.53, 0.32, 0], [0.32, 0, 0.8, -0.2], [0.32, 0, 0.82, 0.36], [0.8, -0.2, 0.82, 0.36], [0.34, 0.53, 0.98, 0.34], [0.8, -0.2, 0.93, -0.24]]) tube(r, col, x, y1, z + a, y2, z + b, 0.045);
      box(r, "Dark", x, 0.95, z - 0.25, 0.09, 0.05, 0.24); cyl(r, "Dark", x, 1.0, z + 0.34, 0.03, 0.46, { rz: H }); cyl(r, "Steel", x, 0.32, z, 0.17, 0.035, { rz: H });
    };
    const post = (r, z, h) => { cyl(r, "Stone", 0, 0.05, z, 0.26, 0.1); cyl(r, "Grey", 0, h / 2, z, 0.075, h); };
    const facade = {
      bicis(r) { bike(r, -0.22, -0.6, "Blue"); bike(r, 0.2, 0.6, "Yellow"); for (const z of [-1.55, 0, 1.55]) { for (const x of [-0.3, 0.3]) cyl(r, "Steel", x, 0.37, z, 0.055, 0.74); cyl(r, "Steel", 0, 0.74, z, 0.055, 0.65, { rz: H }); } },
      parada(r) {
        for (const z of [-1.4, 1.4]) for (const x of [-0.3, 0.3]) cyl(r, "Dark", x, 1.22, z, 0.07, 2.44);
        box(r, "Grey", 0, 2.48, 0, 0.88, 0.09, 3.1); box(r, "Dark", 0, 2.55, 0, 0.7, 0.05, 2.9);
        box(r, "Glass", 0.3, 1.35, 0, 0.025, 1.6, 2.7); for (const y of [0.52, 2.18]) box(r, "Steel", 0.3, y, 0, 0.05, 0.05, 2.75); for (const z of [-0.45, 0.45]) box(r, "Steel", 0.3, 1.35, z, 0.05, 1.6, 0.035);
        for (const x of [-0.04, 0.13]) box(r, "Wood", x, 0.5, -0.3, 0.14, 0.06, 1.7); for (const z of [-1, 0.4]) box(r, "Dark", 0.05, 0.25, z, 0.34, 0.45, 0.07);
        box(r, "Blue", 0, 2.3, 1.55, 0.09, 0.4, 0.34); box(r, "Grey", -0.05, 2.3, 1.55, 0.02, 0.07, 0.24); box(r, "Grey", 0.27, 1.4, 0.95, 0.03, 0.75, 0.55);
      },
      contenedor(r) {
        for (const z of [-0.75, 0.75]) { box(r, "Paint", 0, 0.66, z, 0.78, 0.95, 1.3); box(r, "Dark", -0.02, 1.19, z, 0.86, 0.1, 1.36, { rz: 0.06 });
          for (let k = -2; k <= 2; k++) box(r, "Paint", -0.405, 0.66, z + k * 0.25, 0.035, 0.85, 0.06);
          cyl(r, "Steel", -0.43, 1.05, z, 0.04, 1.0, { rx: H }); for (const x of [-0.3, 0.3]) for (const d of [-0.5, 0.5]) cyl(r, "Dark", x, 0.09, z + d, 0.18, 0.08, { rz: H }); }
      },
      tablero(r) {       // tableros y medidores con cañerías
        for (const [z, h, w] of [[-1.1, 0.9, 0.75], [-0.15, 0.6, 0.55], [0.85, 1.15, 0.8]]) {
          box(r, "Stone", 0.2, 0.06, z, 0.4, 0.12, w + 0.1); box(r, "Grey", 0.22, 0.45 + h / 2, z, 0.3, h, w); box(r, "Grey", 0.06, 0.45 + h / 2, z, 0.03, h - 0.1, w - 0.1);
          box(r, "Steel", 0.035, 0.45 + h / 2, z + w / 2 - 0.12, 0.03, 0.14, 0.03); box(r, "Yellow", 0.04, 0.45 + h * 0.75, z, 0.008, 0.1, 0.1);
          for (let k = 0; k < 3; k++) box(r, "Dark", 0.04, 0.55 + k * 0.05, z, 0.012, 0.02, w - 0.24);
          for (const d of [-0.18, 0.18]) cyl(r, "Steel", 0.3, 0.45 + h + 0.55, z + d, 0.04, 1.1);
          cyl(r, "Dark", 0.22, 0.28, z, 0.06, 0.4); }
        cyl(r, "Steel", 0.3, 2.55, -0.1, 0.05, 2.4, { rx: H });
      },
      cabina(r) {
        box(r, "Stone", 0, 0.06, 0, 0.88, 0.12, 0.98); box(r, "Blue", 0, 2.3, 0, 0.88, 0.2, 0.98); box(r, "Dark", 0, 2.43, 0, 0.7, 0.07, 0.8);
        for (const x of [-0.38, 0.38]) for (const z of [-0.43, 0.43]) box(r, "Blue", x, 1.18, z, 0.07, 2.12, 0.07);
        for (const z of [-0.43, 0.43]) box(r, "Glass", 0, 1.3, z, 0.7, 1.7, 0.02); box(r, "Glass", -0.38, 1.3, 0, 0.02, 1.7, 0.8); box(r, "Grey", 0.37, 1.18, 0, 0.05, 2.1, 0.8);
        box(r, "Dark", 0.28, 1.35, 0, 0.14, 0.5, 0.34); box(r, "Steel", 0.2, 1.42, 0, 0.02, 0.14, 0.2); cyl(r, "Dark", 0.19, 1.28, 0.1, 0.05, 0.22);
        for (const y of [0.6, 1.5]) box(r, "Steel", -0.4, y, 0.25, 0.03, 0.05, 0.14);
      }
    };
    const U = RUN.Urbano.items(P);
    for (const [k, fn] of [["gabinete", U.gabinete], ["telecom", U.telecom], ["banco", U.bancoModerno], ["reciclaje", U.reciclaje]]) facade[k] = fn;
    const curb = {
      bolardos(r) { for (let z = -1.2; z <= 1.21; z += 0.6) { cyl(r, "Dark", 0, 0.4, z, 0.15, 0.8); cyl(r, "Steel", 0, 0.68, z, 0.165, 0.07); P("sph", "urbDark", r, { x: 0, y: 0.8, z, sx: 0.16, sy: 0.1, sz: 0.16 }); } },
      semaforo(r) { post(r, 0, 3.1); box(r, "Dark", 0, 3.25, 0, 0.26, 0.82, 0.24);
        [["Red", 3.5], ["Yellow", 3.25], ["Green", 3.0]].forEach(([m, y]) => { cyl(r, m, 0, y, -0.13, 0.15, 0.04, { rx: H }); box(r, "Dark", 0, y + 0.1, -0.18, 0.19, 0.025, 0.12); });
        box(r, "Grey", -0.07, 1.2, 0, 0.09, 0.2, 0.12); cyl(r, "Red", -0.12, 1.2, 0, 0.05, 0.02, { rz: H }); },
      senal(r) { post(r, -0.5, 2.3); cyl(r, "Red", 0, 2.4, -0.55, 0.56, 0.035, { rx: H }); cyl(r, "Grey", 0, 2.4, -0.573, 0.42, 0.015, { rx: H }); box(r, "Dark", 0, 2.4, -0.586, 0.3, 0.07, 0.008, { rz: 0.785 });
        post(r, 0.5, 2.0); box(r, "Blue", 0, 2.0, 0.46, 0.46, 0.46, 0.03); box(r, "Grey", 0, 2.0, 0.44, 0.09, 0.3, 0.008); },
      valla(r) { for (const z of [-0.65, 0.65]) { box(r, "Dark", 0, 0.04, z, 0.34, 0.08, 0.1); cyl(r, "Yellow", 0, 0.5, z, 0.06, 0.95); }
        for (const y of [0.45, 0.88]) { box(r, "Yellow", 0, y, 0, 0.05, 0.17, 1.4); for (let z = -0.5; z <= 0.51; z += 0.34) box(r, "Dark", -0.027, y, z, 0.006, 0.16, 0.11, { rx: 0.6 }); } },
      hidrante(r) { cyl(r, "Red", 0, 0.34, 0, 0.26, 0.64); cyl(r, "Red", 0, 0.05, 0, 0.36, 0.1); cyl(r, "Red", 0, 0.68, 0, 0.32, 0.07); P("sph", "urbRed", r, { x: 0, y: 0.74, z: 0, sx: 0.26, sy: 0.2, sz: 0.26 }); cyl(r, "Steel", 0, 0.45, 0, 0.11, 0.38, { rz: H }); cyl(r, "Steel", 0, 0.45, -0.14, 0.14, 0.09, { rx: H }); }
    };
    return { facade, curb };
  }
  function bake(A) {      // cada tipo queda como una malla por material, dibujada con instancias
    RUN.Urbano.ensure();
    const extra = (key, hex, alpha, glow) => { const m = new B.PBRMaterial(key, A.scene); m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace(); m.metallic = 0.1; m.roughness = alpha < 1 ? 0.08 : 0.4;
      m.alpha = alpha; m.emissiveColor = m.albedoColor.scale(glow); m.usePhysicalLightFalloff = false; m.reflectionTexture = A.envTex(1); m.maxSimultaneousLights = 8; A.mats[key] = m; };
    extra("urbGlass", "#8fb8cc", 0.3, 0); extra("urbRed", "#b8322c", 1, 0.25); extra("urbGreen", "#2f9a5c", 1, 0.25);
    const torus = B.MeshBuilder.CreateTorus("tor:urbDark", { diameter: 0.62, thickness: 0.06, tessellation: 20 }, A.scene);
    torus.material = A.mats.urbDark; torus.position.y = -500; A.masters["tor:urbDark"] = torus;
    const tmp = new B.TransformNode("tmpU", A.scene); let list;
    const d = defs((k, key, r, o) => list.push([k, key, o])); types = { facade: [], curb: [] };
    for (const group of ["facade", "curb"]) for (const name in d[group]) {
      list = []; d[group][name](null);
      const byMat = {};
      for (const [k, key, o] of list) {
        const inst = A.part(k, key, tmp, Object.assign({}, o, { shadow: false })), m = inst.sourceMesh.clone("c");
        m.makeGeometryUnique(); m.position.set(0, 0, 0); m.bakeTransformIntoVertices(inst.computeWorldMatrix(true)); inst.dispose();
        if (!m.isVerticesDataPresent(B.VertexBuffer.ColorKind)) m.setVerticesData(B.VertexBuffer.ColorKind, new Array(m.getTotalVertices() * 4).fill(1));
        m.hasVertexAlpha = false; (byMat[key] = byMat[key] || []).push(m);
      }
      const parts = Object.keys(byMat).map((key) => {
        const id = "u_" + name, m = B.Mesh.MergeMeshes(byMat[key], true, true);
        m.name = id + ":" + key; m.material = A.mats[key]; m.position.y = -500; m.isPickable = false; m.receiveShadows = key !== "urbGlass";
        A.masters[m.name] = m; if (A.shadow && key !== "urbGlass") A.shadow.addShadowCaster(m);
        return [id, key];
      });
      types[group].push(parts);
    }
    tmp.dispose();
  }
  return {
    defs,
    chunk(A, PART, root, len, index) {
      if (!types) bake(A);
      const O = RUN.Orden; O.ring = len * RUN.CONFIG.chunkCount;
      const names = { facade: Object.keys(defs(() => {}).facade), curb: Object.keys(defs(() => {}).curb) };
      const put = (group, name, s, x, z) => types[group][names[group].indexOf(name)].forEach(([kind, key]) => PART(kind, key, root, { x: s * x, y: 0.3, z, ry: s > 0 ? 0 : Math.PI }));
      const base = (index - 1) * len, plan = (O.plan[index - 1] = {});
      for (let k = 0; k < len / 14; k++) for (const s of [-1, 1]) {
        const b = k * 14, shift = s > 0 ? 0 : 0.7;       // las dos veredas no quedan en espejo
        // objeto suelto de vereda (antes, sin controlar repeticiones)
        if (O.chance(0.85)) plan[s + ":" + k] = O.take(base + b + 3.5 + shift, DECOR_LIST);
        // contra la fachada: hasta dos grupos, si no repiten
        const side = O.chance(0.5) ? -3.55 : 3.55;
        [[side, 1], [-side, 0.75]].forEach(([d, p]) => {
          if (!O.chance(p)) return;
          const z = b + 7 + d, n = O.take(base + z + shift, names.facade);
          if (n) put("facade", n, s, 7.25, z);
        });
        // cordón: como máximo una pieza
        if (O.chance(0.95)) { const z = b + (s > 0 ? 3.4 : 3.8), n = O.take(base + z + 1, names.curb); if (n) put("curb", n, s, 5.15, z); }
      }
    }
  };
})();
