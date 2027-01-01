/* ==========================================================================
   world.js — Ciudad infinita por segmentos (chunks) reciclables, obstáculos,
   monedas, detección de colisiones.
   El mundo se desplaza hacia el jugador (el jugador queda en z = 0).
   ========================================================================== */
(function () {
  const B = BABYLON, CFG = RUN.CONFIG, A = RUN.assets;
  const L = () => CFG.chunkLength;
  const laneX = (i) => (i - 1) * CFG.laneWidth;
  const PART = (k, m, p, o) => A.part(k, m, p, o);
  // Mobiliario urbano detallado (js/mobiliario.js): si no está disponible, queda el modelo simple de siempre
  const UB = (n, r) => !!(RUN.Mobiliario && RUN.Mobiliario.spawn(n, r));

  const W = (RUN.World = {
    chunks: [], dist: 0, spin: 0,
    gen: { nextRow: 0, safe: 1, nextPower: 0, nextBox: 0, hist: [] }
  });

  /* ======================= Prefabs de obstáculos ======================= */
  /* Detalle de los trenes: geometría real (no texturas). Cada variante se construye UNA vez, se funde por material en pocas mallas
     y cada tren solo instancia esas mallas (barato aunque haya varios a la vez). Es solo visual: no cambia colisiones, luces ni el
     tamaño del tren (todo cabe en 2.6 x 9 x 3.4 con una holgura de 0.1 m). Sin RUN.gr(): idéntico en los dos clientes del 1 vs 1.
     La carrocería queda hundida 0.1 m: ventanas y puertas están en un nicho, con marcos, pilares y zócalo que sobresalen. */
  /* UV en metros (mapeo por cara según la normal): la pintura no se estira ni se repite igual en cada pieza (cada una arranca en otro
     punto del mosaico, así los paneles tienen tonos distintos). Color de vértice: oclusión suave (abajo y hacia el suelo más oscuro). */
  function trainUV(m, mk, v, n) {
    const P = m.getVerticesData(B.VertexBuffer.PositionKind), N = m.getVerticesData(B.VertexBuffer.NormalKind);
    if (!P || !N) return;
    const dom = (i) => { const ax = Math.abs(N[i]), ay = Math.abs(N[i + 1]), az = Math.abs(N[i + 2]); return ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2; };   // eje de la cara (no depende de que la normal esté normalizada)
    if (/^train(Skin|Glass|Front)/.test(mk)) {   // superficies con textura propia: UV exactos 1:1 (u = ancho visto desde afuera, v = altura), sin estirar ni espejar
      const uv = [], col = [], front = /^trainFront/.test(mk);
      for (let i = 0; i < P.length; i += 3) {
        const d = dom(i);
        if (!front && d === 0) { const u = P[i + 2] / 8.98 + 0.5; uv.push(P[i] > 0 ? u : 1 - u, (P[i + 1] - 0.5) / 2.5); }       // lateral: +x mira hacia +x, -x espejado
        else if (front && d === 2) { const u = P[i] / 2.58 + 0.5; uv.push(P[i + 2] < 0 ? u : 1 - u, (P[i + 1] - 0.51) / 2.48); }  // extremos: -z es el frente (mira al jugador), +z la trasera
        else uv.push(0.5, 0.5);
        col.push(1, 1, 1, 1);
      }
      m.setVerticesData(B.VertexBuffer.UVKind, uv); m.setVerticesData(B.VertexBuffer.ColorKind, col); return;
    }
    const uv = [], col = [], emis = /Light|Signal|Tail|headlight/.test(mk), S = 1 / 1.6, h1 = Math.sin((m.position.x + 7) * 12.9 + n * 78.2 + v * 3.1) * 43758.5, h2 = Math.sin((m.position.z + 5) * 39.3 + n * 11.1 + v * 7.7) * 24634.6;
    const ou = h1 - Math.floor(h1), ov = h2 - Math.floor(h2);
    for (let i = 0; i < P.length; i += 3) {
      const d = dom(i);
      if (d === 0) uv.push(P[i + 2] * S + ou, P[i + 1] * S + ov);
      else if (d === 1) uv.push(P[i] * S + ou, P[i + 2] * S + ov);
      else uv.push(P[i] * S + ou, P[i + 1] * S + ov);
      const k = emis ? 1 : (d === 1 ? (N[i + 1] < 0 ? 0.55 : 1) : 0.86) * (0.74 + 0.26 * Math.min(1, Math.max(0, P[i + 1] / 1.4)));
      col.push(k, k, k, 1);
    }
    m.setVerticesData(B.VertexBuffer.UVKind, uv); m.setVerticesData(B.VertexBuffer.ColorKind, col);
  }
  const trainBake = {};
  function bakeTrain(v) {
    const L = [], add = (k, m, o) => L.push([k, m, o]), paint = "train" + v;
    const T = RUN.Trains, S = T.spec[v], dyc = (S.skirt + S.cornice) / 2, dh = S.cornice - S.skirt, PI = Math.PI;
    add("box", paint, { y: 1.75, sx: 2.4, sy: 2.5, sz: 9 });                                     // carrocería (núcleo), UV en metros
    for (const e of [-1, 1]) add("box", "trainFront" + v, { y: 1.75, z: e * 4.51, sx: 2.58, sy: 2.48, sz: 0.04 });   // frente (-z) y trasera (+z): UV propios
    for (const sx of [-1, 1]) {
      add("box", "trainSkin" + v, { x: sx * 1.29, y: 1.75, sx: 0.02, sy: 2.5, sz: 8.98 });     // chapa inoxidable con huecos (textura 1:1, ver trenes.js)
      add("box", "trainGlass" + v, { x: sx * 1.21, y: 1.75, sx: 0.01, sy: 2.5, sz: 8.98 });    // cristales hundidos 8 cm detrás de la chapa
      for (const o of S.holes) {                                                                // burletes de goma dentro de cada hueco + alféizar
        const yc = (o.ya + o.yb) / 2, hh = o.yb - o.ya, x = sx * 1.265;
        add("box", "trRubber", { x, y: o.yb - 0.013, z: o.z, sx: 0.05, sy: 0.026, sz: o.w });
        add("box", "trRubber", { x, y: o.ya + 0.013, z: o.z, sx: 0.05, sy: 0.026, sz: o.w });
        for (const d of [-1, 1]) add("box", "trRubber", { x, y: yc, z: o.z + d * (o.w / 2 - 0.013), sx: 0.05, sy: hh, sz: 0.026 });
        add("box", "trChrome", { x: sx * 1.3, y: o.ya - 0.012, z: o.z, sx: 0.035, sy: 0.022, sz: o.w + 0.06 });
      }
      for (const e of S.layout) if (e.t === "P") {                                              // puertas: juntas de goma, hoja separada de la carrocería
        for (const d of [-1, 1]) add("box", "trRubber", { x: sx * 1.298, y: dyc, z: e.z + d * e.w / 2, sx: 0.016, sy: dh, sz: 0.022 });
        add("box", "trDark", { x: sx * 1.3, y: dyc, z: e.z, sx: 0.02, sy: dh, sz: 0.026 });
        add("box", "trChrome", { x: sx * 1.3, y: S.cornice, z: e.z, sx: 0.03, sy: 0.03, sz: e.w + 0.04 });   // riel superior de la puerta
      }
      add("box", "trDark", { x: sx * 1.285, y: 0.52, sx: 0.035, sy: 0.04, sz: 8.98 });         // borde inferior del faldón
      add("box", "trChrome", { x: sx * 1.24, y: 3.03, sx: 0.12, sy: 0.06, sz: 8.9 });          // canaleta del techo
      for (const z of [-3.1, 3.1]) for (const d of [-0.6, 0.6]) {                              // ruedas con cubo y tuercas
        add("cyl", "trWheel", { x: sx * 1.27, y: 0.36, z: z + d, rz: Math.PI / 2, sx: 0.72, sy: 0.12, sz: 0.72 });
        add("cyl", "trChrome", { x: sx * 1.29, y: 0.36, z: z + d, rz: Math.PI / 2, sx: 0.26, sy: 0.12, sz: 0.26 });
      }
      add("box", "trDark", { x: sx * 1.18, y: 0.2, sx: 0.1, sy: 0.12, sz: 8.2 });               // viga inferior
    }
    for (const e of [-1, 1]) {                                                                              // extremos (-1 frente con faros, +1 trasera)
      const z = e * 4.58, zf = e * 4.64;
      add("box", "trRubber", { y: 2.62, z, sx: 2.02, sy: 0.1, sz: 0.12 });                                  // marco del parabrisas
      add("box", "trRubber", { y: 1.7, z, sx: 2.02, sy: 0.1, sz: 0.12 });
      for (const d of [-1, 1]) add("box", "trRubber", { x: d * 0.99, y: 2.16, z, sx: 0.08, sy: 0.92, sz: 0.12 });
      add("box", "trRubber", { y: 2.16, z, sx: 0.05, sy: 0.92, sz: 0.1 });
      add("box", "trDark", { y: 2.7, z: e * 4.61, sx: 2.3, sy: 0.08, sz: 0.2 });                           // visera
      add("box", "trDark", { y: 0.62, z: zf, sx: 2.5, sy: 0.26, sz: 0.22 });                                // paragolpes macizo
      add("box", "trChrome", { y: 0.47, z: zf, sx: 2.5, sy: 0.05, sz: 0.24 });
      for (const d of [-1, 1]) add("box", paint, { x: d * 1.22, y: 1.78, z, sx: 0.16, sy: 1.64, sz: 0.14 });   // esquinas
      for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) add("box", "trDark", { x: k, y: 0.9, z: e * 4.57, sx: 0.07, sy: 0.12, sz: 0.1 });   // rejilla
      if (e < 0) {
        if (v < 2) for (const d of [-0.85, 0.85]) add("cyl", "trChrome", { x: d, y: 0.95, z: -4.545, rx: Math.PI / 2, sx: 0.54, sy: 0.08, sz: 0.54 });   // aro de los faros
        for (const d of [-1, 1]) add("box", "trRubber", { x: d * 0.45, y: 1.88, z: -4.66, rz: d * -0.3, sx: 0.8, sy: 0.03, sz: 0.03 });      // limpiaparabrisas
        for (const d of [-1, 1]) add("box", "amberLight", { x: d * 1.1, y: 1.1, z: -4.6, sx: 0.12, sy: 0.16, sz: 0.06 });                       // intermitentes
        if (v < 2) add("box", "headlight", { y: 0.77, z: -4.75, sx: 1.5, sy: 0.03, sz: 0.02 });                                                             // franja LED
        add("box", "trPlate", { y: 0.62, z: -4.755, sx: 0.5, sy: 0.14, sz: 0.02 });
      } else {
        for (const d of [-0.85, 0.85]) { add("cyl", "trChrome", { x: d, y: 0.95, z: 4.545, rx: Math.PI / 2, sx: 0.5, sy: 0.08, sz: 0.5 }); add("box", "trTail", { x: d, y: 0.95, z: 4.61, sx: 0.36, sy: 0.24, sz: 0.06 }); }
        add("box", "trTail", { y: 2.9, z: 4.62, sx: 1.2, sy: 0.05, sz: 0.04 });
        add("box", "trPlate", { y: 0.62, z: 4.755, sx: 0.5, sy: 0.14, sz: 0.02 });
      }
    }
    for (const z of [-2.6, 2.6]) {                                                                          // techo: aires con rejillas y ventilador
      for (const e of [-1, 1]) for (let k = 0; k < 4; k++) add("box", "trDark", { y: 3.22 + k * 0.05, z: z + e * 0.77, sx: 1.2, sy: 0.025, sz: 0.04 });
      add("cyl", "trDark", { y: 3.43, z, sx: 0.62, sy: 0.04, sz: 0.62 }); add("cyl", "trChrome", { y: 3.45, z, sx: 0.4, sy: 0.02, sz: 0.4 });
    }
    for (const d of [-0.95, 0.95]) add("box", "trDark", { x: d, y: 3.25, sx: 0.1, sy: 0.1, sz: 8.2 });       // conductos del techo
    for (let z = -3.2; z <= 3.3; z += 1.6) add("box", "trDark", { y: 3.23, z, sx: 2.0, sy: 0.05, sz: 0.08 });
    /* siluetas propias de cada modelo (todo dentro de 2.6 x 9 x 3.4: la colisión no cambia) */
    if (v === 1) {                                                                                          // R179: hombros del techo biselados, faros LED verticales, cartel LED de destino
      for (const sx of [-1, 1]) add("box", paint, { x: sx * 1.13, y: 3.06, sx: 0.34, sy: 0.1, sz: 8.9, rz: -sx * 0.7 });
      for (const d of [-1, 1]) { add("box", "headlight", { x: d * 1.06, y: 1.05, z: -4.665, sx: 0.07, sy: 0.55, sz: 0.04 }); add("box", "trDark", { x: d * 1.06, y: 1.05, z: -4.655, sx: 0.13, sy: 0.62, sz: 0.04 }); }
      add("box", "amberLight", { y: 2.83, z: -4.67, sx: 1.3, sy: 0.1, sz: 0.03 });
      add("box", "trChrome", { x: 0, y: 0.78, z: -4.75, sx: 1.2, sy: 0.03, sz: 0.02 });
      for (const sx of [-1, 1]) add("box", "amberLight", { x: sx * 1.3, y: 0.58, sx: 0.02, sy: 0.03, sz: 8.9 });                  // línea ámbar bajo la carrocería
    } else if (v === 2) {                                                                                   // R211: techo curvo, frente en cuña de cristal, barra de luz y línea LED azul
      add("cyl", paint, { y: 3.0, rx: PI / 2, sx: 2.3, sy: 8.8, sz: 0.72 });
      add("box", "trDark", { y: 2.2, z: -4.665, sx: 2.18, sy: 0.9, sz: 0.06, rx: -0.1 });
      add("box", "headlight", { y: 0.92, z: -4.73, sx: 1.9, sy: 0.05, sz: 0.03 });
      for (const d of [-1, 1]) { add("box", "headlight", { x: d * 1.05, y: 1.2, z: -4.7, sx: 0.12, sy: 0.12, sz: 0.05 }); add("box", "amberLight", { x: d * 1.2, y: 1.05, z: -4.66, sx: 0.06, sy: 0.14, sz: 0.04 }); }
      add("box", "amberLight", { y: 2.86, z: -4.7, sx: 1.5, sy: 0.08, sz: 0.03 });
      for (const sx of [-1, 1]) { add("box", "trLedB", { x: sx * 1.3, y: 1.14, sx: 0.012, sy: 0.03, sz: 8.9 }); add("box", "trLedB", { x: sx * 1.3, y: 2.7, sx: 0.012, sy: 0.02, sz: 8.9 }); }
      add("box", "trLedB", { y: 0.75, z: 4.75, sx: 1.9, sy: 0.03, sz: 0.02 });
    } else if (v === 3) {                                                                                   // Redbird: techo abovedado con ventiladores, faro central redondo, marcadores
      add("cyl", paint, { y: 2.95, rx: PI / 2, sx: 2.3, sy: 8.8, sz: 0.62 });
      add("box", "trDark", { y: 3.27, sx: 0.16, sy: 0.04, sz: 8.4 });
      for (const z of [-3.2, -1.1, 1.1, 3.2]) { add("cyl", "trDark", { y: 3.26, z, sx: 0.46, sy: 0.12, sz: 0.46 }); add("cyl", "trChrome", { y: 3.33, z, sx: 0.3, sy: 0.02, sz: 0.3 }); }
      add("cyl", "trChrome", { y: 2.86, z: -4.69, rx: PI / 2, sx: 0.36, sy: 0.07, sz: 0.36 });
      add("cyl", "headlight", { y: 2.86, z: -4.73, rx: PI / 2, sx: 0.26, sy: 0.05, sz: 0.26 });
      for (const d of [-1, 1]) { add("cyl", "trChrome", { x: d * 0.55, y: 2.86, z: -4.68, rx: PI / 2, sx: 0.14, sy: 0.05, sz: 0.14 }); add("cyl", "amberLight", { x: d * 0.55, y: 2.86, z: -4.71, rx: PI / 2, sx: 0.1, sy: 0.03, sz: 0.1 }); }
      for (const sx of [-1, 1]) for (const z of [-4.1, 4.1]) add("box", "trChrome", { x: sx * 1.3, y: 1.7, z, sx: 0.03, sy: 1.5, sz: 0.04 });   // pasamanos de las esquinas
    }
    const groups = {};
    for (const [k, mk, o] of L) {
      const m = k === "cyl" ? B.MeshBuilder.CreateCylinder("td", { height: 1, diameter: 1, tessellation: 12 }, A.scene) : B.MeshBuilder.CreateBox("td", { size: 1 }, A.scene);
      m.position.set(o.x || 0, o.y || 0, o.z || 0); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
      m.scaling.set(o.sx === undefined ? 1 : o.sx, o.sy === undefined ? 1 : o.sy, o.sz === undefined ? 1 : o.sz);
      m.bakeCurrentTransformIntoVertices();
      trainUV(m, mk, v, L.length);
      (groups[mk] = groups[mk] || []).push(m);
    }
    return Object.keys(groups).map((mk) => {
      const mesh = B.Mesh.MergeMeshes(groups[mk], true, true);
      mesh.name = "trainDetail:" + v + ":" + mk; mesh.hasVertexAlpha = false; mesh.material = A.mats[mk]; mesh.isPickable = false;
      mesh.receiveShadows = !/Light|Signal|Tail|headlight/.test(mk);
      mesh.position.y = -500; mesh.freezeWorldMatrix();
      if (/^(train\d|trRubber|trDark)$/.test(mk) && A.shadow) A.shadow.addShadowCaster(mesh);
      return mesh;
    });
  }
  function trainDetail(root, v) {
    const parts = trainBake[v] || (trainBake[v] = bakeTrain(v));
    for (const src of parts) { const i = src.createInstance("i"); i.parent = root; i.isPickable = false; i.position.setAll(0); i.rotation.setAll(0); i.scaling.setAll(1); }
  }

  // Cada def: dimensiones de colisión (w,d,y0,y1) y fábrica visual.
  const OB = {
    train: { w: 2.6, d: 9, y0: 0, y1: 3.4, kind: "block", variants: CFG.trainColors.length,
      build(root, v) {
        const m = "train" + v;
        PART("box", "dark", root, { y: 0.25, sx: 2.4, sy: 0.5, sz: 8.8 });
        if (v < 3) for (const x of [-0.8, 0.8]) PART("sph", "lampLight", root, { x, y: 0.82, z: -4.55, sx: 0.28, sy: 0.24, sz: 0.14 });
        if (v < 2) PART("box", "roofAC", root, { y: 3.1, sx: v ? 2.0 : 2.2, sy: 0.2, sz: 8.6, shadow: true });
        if (v < 2) for (const x of [-0.85, 0.85]) PART("box", "headlight", root, { x, y: 0.95, z: -4.55, sx: 0.4, sy: 0.3, sz: 0.1 });
        if (v === 0) PART("box", "headlight", root, { y: 3.0, z: -4.55, sx: 0.5, sy: 0.15, sz: 0.1 });
        for (const z of [-4.55, 4.55]) { PART("box", "black", root, { y: 0.55, z, sx: 2.5, sy: 0.14, sz: 0.1 }); PART("cyl", "steel", root, { y: 0.55, z: z * 1.03, rx: Math.PI / 2, sx: 0.26, sy: 0.3, sz: 0.26 }); }   // paragolpes y acoplador
        for (const z of [-3.1, 3.1]) for (const x of [-0.9, 0.9]) PART("box", "black", root, { x, y: 0.22, z, sx: 0.28, sy: 0.4, sz: 1.5 });   // bogies
        if (v === 0) { PART("box", "steel", root, { y: 3.32, z: 0.6, sx: 1.4, sy: 0.07, sz: 0.07 }); PART("box", "steel", root, { y: 3.4, z: 0.6, sx: 0.05, sy: 0.05, sz: 1.5 }); }   // pantógrafo
        if (v < 2) for (const z of [-2.6, 2.6]) PART("box", "roofAC", root, { y: v ? 3.27 : 3.3, z, sx: v ? 1.1 : 1.3, sy: v ? 0.16 : 0.22, sz: 1.5 });   // equipos del techo
        trainDetail(root, v);
      } },
    barrier: { w: 2.6, d: 0.5, y0: 0, y1: 1.0, kind: "jump", variants: 1,
      build(root) {      // se SALTA: tablones rojo y blanco, postes blancos y luces rojas
        if (UB("barrier", root)) {
          PART("box", "jumpBoard", root, { y: 0.75, sx: 2.6, sy: 0.3, sz: 0.16, shadow: true });
          PART("box", "jumpBoard", root, { y: 0.38, sx: 2.6, sy: 0.3, sz: 0.16, shadow: true });
          for (const x of [-1.15, 1.15]) PART("sph", "redLight", root, { x, y: 1.1, sx: 0.22, sy: 0.22, sz: 0.22 });
          return;
        }
        for (const x of [-1.15, 1.15]) PART("box", "white", root, { x, y: 0.5, sx: 0.16, sy: 1.0, sz: 0.16, shadow: true });
        PART("box", "jumpBoard", root, { y: 0.75, sx: 2.6, sy: 0.3, sz: 0.16, shadow: true });
        PART("box", "jumpBoard", root, { y: 0.38, sx: 2.6, sy: 0.3, sz: 0.16, shadow: true });
        for (const x of [-1.15, 1.15]) PART("sph", "redLight", root, { x, y: 1.08, sx: 0.22, sy: 0.22, sz: 0.22 });
        for (const x of [-1.15, 1.15]) { PART("box", "black", root, { x, y: 0.04, sx: 0.36, sy: 0.08, sz: 0.9 }); PART("box", "redLight", root, { x, y: 0.55, z: -0.1, sx: 0.1, sy: 0.12, sz: 0.02 }); }   // patas de apoyo y reflectores
        PART("box", "steel", root, { y: 0.57, sx: 2.5, sy: 0.05, sz: 0.1 });                                                              // travesaño de refuerzo
      } },
    fence: { w: 2.6, d: 0.4, y0: 0, y1: 0.95, kind: "jump", variants: 1,
      build(root) {      // se SALTA: tablones rojo y blanco con tres postes blancos y luces rojas
        if (UB("fence", root)) {
          PART("box", "jumpBoard", root, { y: 0.78, sx: 2.6, sy: 0.3, sz: 0.2, shadow: true });
          PART("box", "jumpBoard", root, { y: 0.4, sx: 2.6, sy: 0.3, sz: 0.2, shadow: true });
          for (const x of [-1.2, 1.2]) PART("sph", "redLight", root, { x, y: 1.12, sx: 0.22, sy: 0.22, sz: 0.22 });
          return;
        }
        for (const x of [-1.2, 0, 1.2]) PART("box", "white", root, { x, y: 0.48, sx: 0.15, sy: 0.96, sz: 0.15, shadow: true });
        PART("box", "jumpBoard", root, { y: 0.78, sx: 2.6, sy: 0.3, sz: 0.2, shadow: true });
        PART("box", "jumpBoard", root, { y: 0.4, sx: 2.6, sy: 0.3, sz: 0.2, shadow: true });
        for (const x of [-1.2, 1.2]) PART("sph", "redLight", root, { x, y: 1.05, sx: 0.22, sy: 0.22, sz: 0.22 });
        for (const x of [-1.2, 0, 1.2]) PART("box", "black", root, { x, y: 0.04, sx: 0.2, sy: 0.08, sz: 0.8 });                              // patas de apoyo
        PART("box", "steel", root, { y: 0.59, sx: 2.5, sy: 0.05, sz: 0.06 });
      } },
    crate: { w: 1.8, d: 1.8, y0: 0, y1: 1.7, kind: "jump", variants: 3,
      build(root, v) {
        if (UB("pallet", root)) {
          PART("box", "crateTex" + v, root, { y: 0.88, sx: 1.7, sy: 1.5, sz: 1.7, shadow: true });         // cajón de madera con travesaños (textura)
          UB("crateHW", root);                                                                              // herrajes: esquineros, flejes con hebilla, tornillos y tapa
          return;
        }
        PART("box", "wood", root, { y: 0.06, sx: 1.8, sy: 0.12, sz: 1.8 });                                  // pallet
        PART("box", "crateTex" + v, root, { y: 0.88, sx: 1.7, sy: 1.5, sz: 1.7, shadow: true });         // cajón de madera con travesaños (textura)
        for (const x of [-0.87, 0.87]) for (const z of [-0.87, 0.87]) PART("box", "steel", root, { x, y: 0.88, z, sx: 0.07, sy: 1.54, sz: 0.07 });   // esquineros metálicos
        PART("box", "steel", root, { y: 1.65, sx: 1.76, sy: 0.05, sz: 1.76 });
      } },
    dumpster: { w: 2.3, d: 3.4, y0: 0, y1: 1.65, kind: "jump", variants: 1,
      build(root) {      // contenedor de basura de chapa verde, con tapa y ruedas
        PART("box", "dumpGreen", root, { y: 0.88, sx: 2.1, sy: 1.5, sz: 3.2, shadow: true });
        if (UB("dumpHW", root)) {
          PART("sph", "bagBlack", root, { x: 0.4, y: 1.7, z: -1.15, sx: 0.8, sy: 0.55, sz: 0.8 });          // bolsas asomando por el hueco de la tapa
          PART("sph", "bagBlack", root, { x: -0.45, y: 1.68, z: -1.0, sx: 0.65, sy: 0.5, sz: 0.65 });
          return;
        }
        PART("box", "dark", root, { y: 1.66, z: 0.45, sx: 2.2, sy: 0.12, sz: 2.4, rx: -0.04 });          // tapa
        PART("box", "dark", root, { y: 1.62, z: -1.3, sx: 2.2, sy: 0.1, sz: 0.55 });
        for (const x of [-1.0, 1.0]) for (const z of [-1.2, 1.2]) PART("cyl", "black", root, { x, y: 0.14, z, rz: Math.PI / 2, sx: 0.28, sy: 0.16, sz: 0.28 });
        PART("box", "steel", root, { y: 1.45, z: -1.62, sx: 1.2, sy: 0.08, sz: 0.08 });                  // manija
        for (const z of [-1.0, 0, 1.0]) PART("box", "steel", root, { y: 0.9, z, sx: 2.14, sy: 0.07, sz: 0.1 });   // nervaduras horizontales
        for (const x of [-1.07, 1.07]) PART("box", "dark", root, { x, y: 1.0, sx: 0.06, sy: 1.1, sz: 3.0 });      // refuerzos laterales
        PART("box", "steel", root, { y: 1.6, z: 1.65, sx: 1.8, sy: 0.08, sz: 0.1 });                              // bisagra
      } },
    overhead: { w: 2.6, d: 0.5, y0: 1.3, y1: 2.9, kind: "slide", variants: 1,
      build(root) {      // cartel alto (de 1,3 a 2,9 m): no se salta, se pasa agachado por debajo con más aire que antes
        if (UB("overhead", root)) {
          PART("plane", "signAg", root, { y: 2.1, z: -0.16, sx: 2.6, sy: 1.5 });                  // cartel "AGÁCHATE"
          PART("box", "hazardBoard", root, { y: 1.35, sx: 2.64, sy: 0.12, sz: 0.34 });             // banda de obra naranja y negra
          for (const x of [-1.2, 1.2]) PART("sph", "amberLight", root, { x, y: 2.98, z: -0.1, sx: 0.2, sy: 0.2, sz: 0.2 });
          return;
        }
        for (const x of [-1.3, 1.3]) PART("cyl", "steel", root, { x, y: 1.45, sx: 0.22, sy: 2.9, sz: 0.22, shadow: true });   // los postes terminan justo donde termina el cartel
        PART("box", "black", root, { y: 2.1, sx: 2.7, sy: 1.6, sz: 0.3, shadow: true });
        PART("plane", "signAg", root, { y: 2.1, z: -0.16, sx: 2.6, sy: 1.5 });                    // cartel "AGÁCHATE"
        for (let i = 0; i < 6; i++) PART("box", i % 2 ? "black" : "yellow", root, { x: -1.1 + i * 0.44, y: 1.35, sx: 0.44, sy: 0.12, sz: 0.34 });
        for (const x of [-1.2, 1.2]) PART("sph", "amberLight", root, { x, y: 2.98, z: -0.1, sx: 0.2, sy: 0.2, sz: 0.2 });
      } }
  };
  const SAFE_TYPES = ["barrier", "fence", "crate", "dumpster", "overhead"];
  const WEIGHTED = [["train", 0.34], ["barrier", 0.16], ["fence", 0.1], ["crate", 0.12], ["dumpster", 0.1], ["overhead", 0.18]];
  function weightedPick() {
    let r = RUN.gr(), acc = 0;
    for (const [k, w] of WEIGHTED) { acc += w; if (r < acc) return k; }
    return "barrier";
  }

  // frecuencia de cada modelo de tren (una sola tirada de RUN: igual en ambos clientes del 1 vs 1): R160 40 %, R179 27 %, R211 15 %, Redbird 18 %
  const TRAIN_W = [40, 67, 82, 100];
  function trainPick() { const r = RUN.randInt(0, 99); for (let i = 0; i < TRAIN_W.length; i++) if (r < TRAIN_W[i]) return i; return 0; }

  function placeObstacle(chunk, type, lane, z, forceV) {
    const def = OB[type];
    const v = forceV != null ? forceV : type === "train" ? trainPick() : def.variants > 1 ? RUN.randInt(0, def.variants - 1) : 0;
    const key = "ob:" + type + v;
    const it = A.acquire(key, () => {
      const root = A.node(key); def.build(root, v);
      if (def.kind !== "slide") PART("plane", "blob", root, { y: 0.035, rx: Math.PI / 2, sx: def.w * 1.3 + 0.6, sy: def.d * 1.25 + 0.6 });   // sombra de contacto
      return { root };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0, z);
    it.root.rotation.set(0, 0, 0); it.root.scaling.set(1, 1, 1);      // por si venía de ser destruido
    chunk.items.push(it);
    chunk.obstacles.push({ x: laneX(lane), z, hw: def.w / 2, hd: def.d / 2, y0: def.y0, y1: def.y1, kind: def.kind, it, alive: true });
    return def;
  }

  /* ======================= Monedas ======================= */
  W.newCoin = function () {
    const root = A.node("coin");
    PART("coin", "coin", root, { rx: Math.PI / 2, sx: 0.85, sy: 0.12, sz: 0.85, shadow: true });
    return { root };
  };
  W.spinCoin = function (it, spin) { it.root.rotation.y = spin; };
  function placeCoin(chunk, lane, z, y) {
    const it = A.acquire("coinT", W.newCoin);
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), y, z);
    chunk.items.push(it);
    chunk.coins.push({ it, x: laneX(lane), z, y, alive: true });
  }
  const COIN_GAP = 3;   // metros entre monedas (antes 1,5). Más alto = más separadas y menos cantidad
  function coinLine(chunk, lane, z0, n, step, y) {
    const span = (n - 1) * step, m = Math.max(2, Math.round(span / COIN_GAP) + 1);      // la hilera ocupa el mismo tramo que antes
    for (let i = 0; i < m; i++) placeCoin(chunk, lane, z0 + i * span / (m - 1), y || 1.0);
    W.gen.owe = (W.gen.owe || 0) + n - m;              // lo que falta se repone en carriles libres
  }
  /* Arco de monedas sobre un obstáculo que se salta. La recolección toma monedas entre los pies (−0,2) y la cabeza (+2,7) del personaje,
     así que cualquier moneda con y ≥ 2,3 se agarra en cualquier punto del salto (0 a 2,5 de altura). Por eso el arco va alto (2,3 a 2,8)
     y se extiende más allá del obstáculo (según su profundidad), sin cortar las últimas monedas pegadas al borde. */
  function coinArc(chunk, lane, zc, depth) {
    const half = (depth || 1) / 2 + 2.6, n = 2 * Math.max(1, Math.round(half / COIN_GAP)) + 1, step = (2 * half) / (n - 1);
    W.gen.owe = (W.gen.owe || 0) + 2 * Math.max(2, Math.round(half / 1.4)) + 1 - n;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * 2 - 1;
      placeCoin(chunk, lane, zc - half + i * step, 2.3 + 0.5 * Math.cos(t * Math.PI / 2));
    }
  }

  /* ======================= Cofre (lootbox) =======================
     Cofre del tesoro de madera oscura con herrajes dorados. La tapa cuelga de una bisagra (lid) para poder abrirla. */
  W.buildChest = function (root) {
    const wd = "chestWood", gd = "chestGold";
    PART("box", wd, root, { y: 0.08, sx: 2.3, sy: 0.16, sz: 1.5 });
    PART("box", wd, root, { y: 0.55, sx: 2.2, sy: 0.95, sz: 1.4 });
    for (const x of [-0.75, 0.75]) PART("box", gd, root, { x, y: 0.55, sx: 0.16, sy: 1.0, sz: 1.44 });
    for (const x of [-1.1, 1.1]) for (const z of [-0.7, 0.7]) PART("box", gd, root, { x, y: 0.1, z, sx: 0.2, sy: 0.22, sz: 0.2 });
    PART("box", gd, root, { y: 0.92, z: -0.73, sx: 0.36, sy: 0.4, sz: 0.1 });                          // cerradura
    PART("box", "black", root, { y: 0.9, z: -0.79, sx: 0.08, sy: 0.16, sz: 0.04 });
    const lid = A.node("lid", root); lid.position.set(0, 1.03, 0.7);
    PART("box", wd, lid, { y: 0.2, z: -0.7, sx: 2.2, sy: 0.38, sz: 1.4 });
    PART("box", wd, lid, { y: 0.43, z: -0.7, sx: 2.0, sy: 0.1, sz: 1.2 });
    for (const x of [-0.75, 0.75]) {
      PART("box", gd, lid, { x, y: 0.2, z: -0.7, sx: 0.16, sy: 0.4, sz: 1.44 });
      PART("box", gd, lid, { x, y: 0.43, z: -0.7, sx: 0.16, sy: 0.14, sz: 1.24 });
    }
    PART("box", gd, lid, { y: 0.12, z: -1.42, sx: 0.34, sy: 0.3, sz: 0.08 });                           // pestillo
    const inner = [PART("box", "lampLight", root, { y: 1.03, sx: 1.9, sy: 0.05, sz: 1.2 }), PART("sph", gd, root, { y: 1.05, sx: 1.7, sy: 0.32, sz: 1.0 })];
    inner.forEach((m) => m.setEnabled(false));
    return { lid, inner };
  };
  function placeBox(chunk, lane, z) {
    const it = A.acquire("lootbox", () => {
      const root = A.node("lootbox"), spin = A.node("lootboxSpin", root);
      const ch = W.buildChest(spin); spin.scaling.setAll(0.5);
      return { root, spin };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.9, z);
    chunk.items.push(it);
    chunk.boxes.push({ it, x: laneX(lane), z, y: 0.9, alive: true });
  }

  /* ======================= Miel negra (poder: inmortal) ======================= */
  function placeHoney(chunk, lane, z) {
    const it = A.acquire("honey", () => {
      const root = A.node("honey"), body = A.node("honeyBody", root);
      PART("sph", "honeyPot", body, { y: 0.42, sx: 0.95, sy: 0.82, sz: 0.95, shadow: true });          // tarro rayado
      PART("cyl", "honeyRim", body, { y: 0.86, sx: 0.66, sy: 0.14, sz: 0.66 });                         // cuello
      PART("cyl", "honeyRim", body, { y: 0.95, sx: 0.78, sy: 0.07, sz: 0.78 });                         // borde
      PART("sph", "honeyBlack", body, { y: 1.0, sx: 0.84, sy: 0.34, sz: 0.84 });                        // tapa de miel negra
      PART("sph", "honeyBlack", body, { x: 0.36, y: 0.72, z: -0.1, sx: 0.24, sy: 0.55, sz: 0.24 });     // chorro que cae
      PART("sph", "honeyBlack", body, { x: 0.34, y: 0.42, z: -0.08, sx: 0.2, sy: 0.24, sz: 0.2 });      // gota
      PART("sph", "honeyBlack", body, { x: -0.28, y: 0.9, z: 0.22, sx: 0.2, sy: 0.3, sz: 0.2 });
      return { root, body };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.9, z);
    it.root.scaling.setAll(1.05);
    chunk.items.push(it);
    chunk.honeys.push({ it, x: laneX(lane), z, y: 0.9, alive: true });
  }

  /* ======================= Piano de cola (poder: puntos dobles) ======================= */
  function buildPiano(root) {
    const body = A.node("pianoBody", root);
    // patas con ruedita
    for (const [x, z] of [[-0.4, -0.55], [0.4, -0.55], [0.3, 0.5]]) {
      PART("cyl", "pianoBlack", body, { x, y: 0.3, z, sx: 0.1, sy: 0.6, sz: 0.1, shadow: true });
      PART("sph", "pianoCaster", body, { x, y: 0.05, z, sx: 0.13, sy: 0.1, sz: 0.13 });
    }
    // caja: tramo recto + cola redondeada
    PART("box", "pianoBlack", body, { y: 0.7, z: -0.25, sx: 1.0, sy: 0.26, sz: 0.8, shadow: true });
    PART("cyl", "pianoBlack", body, { y: 0.7, z: 0.15, sx: 1.0, sy: 0.26, sz: 1.0 });
    PART("box", "pianoInner", body, { y: 0.835, z: -0.25, sx: 0.88, sy: 0.02, sz: 0.68 });          // interior (tabla armónica)
    PART("cyl", "pianoInner", body, { y: 0.835, z: 0.15, sx: 0.88, sy: 0.02, sz: 0.88 });
    PART("box", "pianoWood", body, { y: 0.84, z: -0.25, sx: 0.04, sy: 0.03, sz: 0.62 });            // travesaño
    // teclado
    PART("box", "pianoBlack", body, { y: 0.72, z: -0.8, sx: 0.98, sy: 0.12, sz: 0.2 });
    PART("box", "keyWhite", body, { y: 0.795, z: -0.82, sx: 0.86, sy: 0.03, sz: 0.17 });
    for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) PART("box", "keyBlack", body, { x: -0.4 + i * 0.0715, y: 0.82, z: -0.78, sx: 0.04, sy: 0.03, sz: 0.1 });
    PART("box", "pianoBlack", body, { y: 0.88, z: -0.9, sx: 0.98, sy: 0.1, sz: 0.04 });             // tapa delantera
    // atril
    PART("box", "pianoBlack", body, { y: 1.0, z: -0.58, sx: 0.5, sy: 0.3, sz: 0.025, rx: -0.4 });
    // pedales
    PART("box", "pianoBlack", body, { y: 0.4, z: -0.55, sx: 0.06, sy: 0.5, sz: 0.06 });
    for (const x of [-0.08, 0, 0.08]) PART("box", "pianoGold", body, { x, y: 0.1, z: -0.62, sx: 0.06, sy: 0.02, sz: 0.14 });
    // tapa abierta (apoyada en una varilla)
    const hinge = A.node("pianoLid", body); hinge.position.set(-0.5, 0.84, 0); hinge.rotation.z = 1.1;
    PART("box", "pianoBlack", hinge, { x: 0.5, y: 0.015, z: -0.25, sx: 1.0, sy: 0.035, sz: 0.8, shadow: true });
    PART("cyl", "pianoBlack", hinge, { x: 0.5, y: 0.015, z: 0.15, sx: 1.0, sy: 0.035, sz: 1.0 });
    PART("box", "pianoWood", body, { x: 0.18, y: 1.12, z: -0.02, sx: 0.03, sy: 0.62, sz: 0.03, rz: -0.55 });   // varilla
    return body;
  }
  function placePiano(chunk, lane, z) {
    const it = A.acquire("piano", () => {
      const root = A.node("piano"), body = buildPiano(root);
      body.position.y = 0; body.scaling.setAll(0.95);
      return { root, body };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.55, z);
    chunk.items.push(it);
    chunk.pianos.push({ it, x: laneX(lane), z, y: 0.55, alive: true });
  }

  /* ======================= Anteojos (poder: monedas dobles) ======================= */
  function buildGlasses(root) {
    const body = A.node("glassesBody", root), y = 0.55;
    for (const s of [-1, 1]) {
      const cx = s * 0.46;
      PART("box", "glFrame", body, { x: cx, y: y + 0.29, sx: 0.88, sy: 0.1, sz: 0.1, shadow: true });          // marco superior (grueso)
      PART("box", "glFrame", body, { x: cx, y: y - 0.27, sx: 0.8, sy: 0.05, sz: 0.09 });                       // marco inferior
      PART("box", "glFrame", body, { x: cx + s * 0.39, y, sx: 0.06, sy: 0.52, sz: 0.09 });
      PART("box", "glFrame", body, { x: cx - s * 0.37, y, sx: 0.05, sy: 0.5, sz: 0.09 });
      PART("box", "glWhite", body, { x: cx, y: y + 0.235, sx: 0.78, sy: 0.022, sz: 0.108 });                   // filo blanco bajo el marco
      PART("plane", "glLens", body, { x: cx, y, sx: 0.76, sy: 0.5 });                                          // cristal
      PART("box", "glFrame", body, { x: s * 0.9, y: y + 0.07, z: 0.42, sx: 0.05, sy: 0.07, sz: 0.84, ry: -s * 0.05 });   // patilla
      PART("box", "glFrame", body, { x: s * 0.91, y: y - 0.02, z: 0.9, sx: 0.05, sy: 0.07, sz: 0.24, rx: -0.5 });          // punta curva
    }
    PART("box", "glFrame", body, { y: y + 0.24, sx: 0.12, sy: 0.05, sz: 0.09 });                               // puente
    return body;
  }
  function placeGlasses(chunk, lane, z) {
    const it = A.acquire("glasses", () => {
      const root = A.node("glasses"), body = buildGlasses(root);
      body.position.y = -0.3; body.scaling.setAll(1.2);
      return { root, body };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.55, z);
    chunk.items.push(it);
    chunk.glasses.push({ it, x: laneX(lane), z, y: 0.55, alive: true });
  }

  /* ======================= Imán (poder: atrae monedas) ======================= */
  function buildMagnet(root) {      // micrófono antiguo de estudio
    const body = A.node("magnetBody", root), y = 0.5;
    // base redonda + columna
    PART("cyl", "micBase", body, { y: y + 0.04, sx: 0.95, sy: 0.08, sz: 0.95, shadow: true });
    PART("cyl", "micSteel", body, { y: y + 0.1, sx: 0.8, sy: 0.05, sz: 0.8 });
    PART("cyl", "micSteel", body, { y: y + 0.42, sx: 0.12, sy: 0.7, sz: 0.12 });
    PART("cyl", "micChrome", body, { y: y + 0.8, sx: 0.2, sy: 0.12, sz: 0.2 });
    // cabeza (inclinada hacia atrás) con yugo lateral
    const head = A.node("micHead", body); head.position.set(0, y + 1.12, 0); head.rotation.x = -0.28;
    PART("sph", "micChrome", head, { sx: 0.62, sy: 0.86, sz: 0.62, shadow: true });
    // rejilla: anillos oscuros alternados con el cromo
    const ry = 0.43, rx = 0.31;
    for (let i = -3; i <= 3; i++) {
      const h = i * 0.115, r = rx * Math.sqrt(Math.max(0.05, 1 - (h / ry) * (h / ry)));
      PART("cyl", "micGrill", head, { y: h, sx: r * 2 + 0.025, sy: 0.04, sz: r * 2 + 0.025 });
    }
    PART("box", "micGrill", head, { z: -0.31, y: 0.0, sx: 0.04, sy: 0.7, sz: 0.04 });          // barra central
    for (const s of [-1, 1]) {
      PART("box", "micSteel", head, { x: s * 0.37, y: -0.05, sx: 0.05, sy: 0.7, sz: 0.1 });       // yugo
      PART("sph", "micChrome", head, { x: s * 0.4, y: -0.3, sx: 0.12, sy: 0.12, sz: 0.12 });     // perilla
    }
    PART("box", "micSteel", head, { y: -0.42, sx: 0.8, sy: 0.07, sz: 0.1 });                     // travesaño del yugo
    return body;
  }
  function placeMagnet(chunk, lane, z) {
    const it = A.acquire("magnet", () => {
      const root = A.node("magnet"), body = buildMagnet(root);
      body.position.y = -0.35; body.scaling.setAll(1.1);
      return { root, body };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.55, z);
    chunk.items.push(it);
    chunk.magnets.push({ it, x: laneX(lane), z, y: 0.55, alive: true });
  }

  /* ======================= Trineo (poder: volar) ======================= */
  function placeSleigh(chunk, lane, z) {
    const it = A.acquire("sleigh", () => {
      const root = A.node("sleighItem"), body = RUN.Sleigh.buildIcon(root);
      return { root, body };
    });
    it.root.parent = chunk.root;
    it.root.position.set(laneX(lane), 0.9, z);
    chunk.items.push(it);
    chunk.sleighs.push({ it, x: laneX(lane), z, y: 0.9, alive: true });
  }

  /* ======================= Generación de filas ======================= */
  /* Velocidad que tendrá el jugador al llegar a esa distancia (v² = v0² + 2·a·d) y separación
     entre filas resultante: a más velocidad, más espacio entre obstáculos. */
  W.speedAt = (d) => Math.min(CFG.maxSpeed, Math.sqrt(CFG.startSpeed * CFG.startSpeed + 2 * CFG.acceleration * Math.max(0, d)));
  W.spacingAt = (d) => Math.max(CFG.rowSpacing, W.speedAt(d) * CFG.minRowTime);

  /* Distancia mínima entre dos poderes: lo que se recorre a velocidad máxima durante la duración
     más larga posible (con todas las mejoras) + 15 % de margen. Así nunca se pisan. */
  function powerGap() { return (CFG.honeyDuration + CFG.honeyStep * CFG.honeyCosts.length) * CFG.maxSpeed * 1.15; }

  function genRow(chunk, rowDist, spacing) {
    const g = W.gen, z = rowDist - chunk.startDist;
    const nCoins = RUN.clamp(Math.floor((spacing - 8) / 1.5) + 1, 5, 14);
    const diff = RUN.clamp(rowDist / 3500, 0, 1);
    const early = rowDist < CFG.safeStartDistance;
    if (!early) {
      const r = RUN.gr();
      g.safe = RUN.clamp(g.safe + (r < 0.4 ? 0 : r < 0.7 ? -1 : 1), 0, 2);
    }
    const blocked = [false, false, false];
    chunk.rows.push({ z, safe: g.safe });
    let safeDef = null;
    // tren "que se mueve": solo en un carril que en los ~95 m anteriores estuvo limpio (sin obstáculos ni monedas ni ser el carril libre),
    // que es justo el tramo que va a recorrer hacia el jugador. Así nunca atraviesa nada ni cierra el único camino.
    const hist = g.hist; while (hist.length && hist[0].d < rowDist - 130) hist.shift();
    let moverLane = -1;
    if (!early && rowDist > (CFG.movingTrainFrom || 600) && RUN.gr() < (CFG.movingTrainChance || 0)) {
      const cands = [0, 1, 2].filter((l) => l !== g.safe && hist.every((h) => rowDist - h.d > (CFG.movingTrainRange || 55) + 5 || (!h.occ[l] && !h.coin[l] && h.safe !== l)));
      if (cands.length) moverLane = RUN.pick(cands);
    }
    const coinLn = [false, false, false];
    if (!early) {
      for (let lane = 0; lane < 3; lane++) {
        if (lane === g.safe) continue;
        if (lane === moverLane || RUN.gr() < 0.5 + 0.3 * diff) {
          const ty = lane === moverLane ? "train" : weightedPick();
          placeObstacle(chunk, ty, lane, z); blocked[lane] = true;
          // algunos trenes son "de los que se mueven": cuando el jugador se acerca (y es justo) arrancan hacia él
          if (lane === moverLane) {
            const o = chunk.obstacles[chunk.obstacles.length - 1];
            o.mover = true; o.vz = RUN.rand(CFG.movingTrainSpeed[0], CFG.movingTrainSpeed[1]); o.active = false;
          }
        }
      }
      if (RUN.gr() < 0.12 + 0.28 * diff) safeDef = placeObstacle(chunk, RUN.pick(SAFE_TYPES), g.safe, z);
    }
    if (RUN.gr() < 0.7 || early) {
      coinLn[g.safe] = true;
      if (!safeDef) coinLine(chunk, g.safe, z + 1.5, nCoins, 1.5);
      else if (safeDef.kind === "jump") coinArc(chunk, g.safe, z, safeDef.d);
      else coinLine(chunk, g.safe, z - 3, 5, 1.5, 1.0);
    }
    for (let lane = 0; lane < 3; lane++)
      if (lane !== g.safe && !blocked[lane] && !early && RUN.gr() < 0.15) { coinLn[lane] = true; coinLine(chunk, lane, z + 1, 5, 1.5); }
    // repone las monedas que no entraron, a 3 m y sin meterlas dentro de ningún obstáculo (no usa el azar de la pista)
    g.owe = Math.min(g.owe || 0, 40);
    for (let k = 0; k < 3 && g.owe > 0; k++) {
      const lane = (g.safe + k) % 3;
      if (lane === moverLane || coinLn[lane]) continue;
      for (let cz = z + 1.5; cz <= z + 1.5 + (nCoins - 1) * 1.5 && g.owe > 0; cz += COIN_GAP) {
        if (chunk.obstacles.some((o) => Math.abs(o.x - laneX(lane)) < 0.1 && Math.abs(cz - o.z) < (o.hd || 5) + 1.5)) continue;
        placeCoin(chunk, lane, cz, 1.0); g.owe--; coinLn[lane] = true;
      }
    }
    hist.push({ d: rowDist, safe: g.safe, occ: [blocked[0] || (safeDef && g.safe === 0), blocked[1] || (safeDef && g.safe === 1), blocked[2] || (safeDef && g.safe === 2)], coin: coinLn });
    // poderes (miel, piano, anteojos): uno solo a la vez. Cuándo sale y cuál sale es al azar (puede repetirse el mismo).
    // La única condición: entre dos poderes hay al menos powerGap() metros, así nunca se pisan. Van en el carril libre.
    let powerPlaced = false;
    if (!early && !safeDef && rowDist >= g.nextPower) {
      const kind = RUN.pick(["honey", "piano", "glasses", "magnet", "sleigh"]);
      if (kind === "honey") placeHoney(chunk, g.safe, z - 2);
      else if (kind === "piano") placePiano(chunk, g.safe, z - 2);
      else if (kind === "glasses") placeGlasses(chunk, g.safe, z - 2);
      else if (kind === "sleigh") placeSleigh(chunk, g.safe, z - 2);
      else placeMagnet(chunk, g.safe, z - 2);
      powerPlaced = true;
      g.nextPower = rowDist + Math.max(powerGap(), RUN.rand(CFG.powerEvery[0], CFG.powerEvery[1]));      // cada ~40-50 s (y nunca antes de que termine el anterior)
    }
    // cofre (lootbox): aleatorio, también en el carril libre y sin tapar nada
    if (!early && !safeDef && !powerPlaced && rowDist >= g.nextBox) {
      placeBox(chunk, g.safe, z - 2);
      g.nextBox = rowDist + RUN.rand(CFG.boxEvery[0], CFG.boxEvery[1]);
    }
  }

  /* ======================= Decoración (prefabs) ======================= */
  const DECOR = {
    hydrant(root) {
      if (UB("hydrant", root)) return;
      PART("cyl", "steel", root, { y: 0.05, sx: 0.5, sy: 0.1, sz: 0.5 });
      PART("cyl", "hydrant", root, { y: 0.42, sx: 0.32, sy: 0.74, sz: 0.32, shadow: true });
      PART("cyl", "hydrant", root, { y: 0.8, sx: 0.4, sy: 0.08, sz: 0.4 });
      PART("sph", "hydrant", root, { y: 0.86, sx: 0.32, sy: 0.24, sz: 0.32 });
      PART("cyl", "steel", root, { y: 0.98, sx: 0.1, sy: 0.08, sz: 0.1 });
      for (const sg of [-1, 1]) { PART("cyl", "hydrant", root, { x: sg * 0.2, y: 0.52, rz: Math.PI / 2, sx: 0.17, sy: 0.16, sz: 0.17 }); PART("cyl", "steel", root, { x: sg * 0.3, y: 0.52, rz: Math.PI / 2, sx: 0.12, sy: 0.05, sz: 0.12 }); }
      PART("cyl", "steel", root, { z: 0.2, y: 0.5, rx: Math.PI / 2, sx: 0.2, sy: 0.12, sz: 0.2 });
      PART("cyl", "yellow", root, { y: 0.64, sx: 0.335, sy: 0.05, sz: 0.335 });                    // banda reflectiva
    },
    bin(root) {       // cesto metálico con aros, tapa y boca
      if (UB("bin", root)) return;
      PART("cyl", "binMetal", root, { y: 0.55, sx: 0.62, sy: 1.1, sz: 0.62, shadow: true });
      for (const y of [0.12, 0.55, 1.0]) PART("cyl", "black", root, { y, sx: 0.66, sy: 0.07, sz: 0.66 });
      PART("sph", "binMetal", root, { y: 1.1, sx: 0.66, sy: 0.24, sz: 0.66 });
      PART("box", "black", root, { x: -0.3, y: 0.9, sx: 0.06, sy: 0.26, sz: 0.34 });                  // boca de tirar basura
      PART("cyl", "white", root, { y: 0.8, sx: 0.625, sy: 0.04, sz: 0.625 });
    },
    cones(root) { if (UB("cones", root)) return; for (const [x, z] of [[-0.4, 0], [0.4, 0.3], [0, -0.5]]) { PART("box", "black", root, { x, y: 0.03, z, sx: 0.5, sy: 0.06, sz: 0.5 }); PART("cyl", "orange", root, { x, y: 0.36, z, sx: 0.34, sy: 0.64, sz: 0.34 }); PART("cyl", "white", root, { x, y: 0.4, z, sx: 0.31, sy: 0.12, sz: 0.31 }); } },
    bench(root) {
      if (RUN.Models && RUN.Models.bench) {      // tu modelo "banco.glb" (respaldo del lado contrario a la calle)
        const g = A.node("bn", root); g.rotation.y = RUN.Models.bench.bx > 0 ? 0 : Math.PI;
        RUN.Models.fill(g, RUN.Models.bench.baked); return;
      }
      if (UB("bench", root)) return;
      for (let k = 0; k < 4; k++) PART("box", "wood", root, { x: -0.22 + k * 0.15, y: 0.5, sx: 0.12, sy: 0.05, sz: 1.8, shadow: k === 0 });   // tablones del asiento
      for (let k = 0; k < 3; k++) PART("box", "wood", root, { x: 0.32, y: 0.75 + k * 0.17, sx: 0.05, sy: 0.12, sz: 1.8, rz: 0.12 });         // respaldo
      for (const z of [-0.8, 0.8]) {
        PART("box", "steel", root, { x: 0.02, y: 0.24, z, sx: 0.5, sy: 0.04, sz: 0.06 });
        PART("box", "steel", root, { x: -0.2, y: 0.24, z, sx: 0.05, sy: 0.48, sz: 0.06 });
        PART("box", "steel", root, { x: 0.25, y: 0.6, z, sx: 0.05, sy: 0.8, sz: 0.06, rz: 0.12 });
        PART("box", "steel", root, { x: 0.0, y: 0.7, z: z + Math.sign(z) * 0.1, sx: 0.5, sy: 0.05, sz: 0.06 });                             // apoyabrazos
      }
    },
    mailbox(root) {
      if (UB("mailbox", root)) return;
      for (const z of [-0.2, 0.2]) PART("box", "steel", root, { y: 0.3, z, sx: 0.08, sy: 0.6, sz: 0.08 });
      PART("box", "mailBlue", root, { y: 1.0, sx: 0.55, sy: 0.7, sz: 0.9, shadow: true });
      PART("cyl", "mailBlue", root, { y: 1.35, rx: Math.PI / 2, sx: 0.55, sy: 0.9, sz: 0.55 });
      PART("box", "black", root, { x: -0.28, y: 1.2, sx: 0.03, sy: 0.05, sz: 0.5 });
      PART("box", "white", root, { x: -0.28, y: 0.95, sx: 0.03, sy: 0.22, sz: 0.4 });
    },
    bollards(root) {
      if (UB("bollards", root)) return;  // pilotes bajos con banda reflectiva
      for (const z of [-0.9, 0, 0.9]) {
        PART("cyl", "lampPost", root, { z, y: 0.4, sx: 0.2, sy: 0.8, sz: 0.2, shadow: true });
        PART("sph", "lampPost", root, { z, y: 0.82, sx: 0.2, sy: 0.14, sz: 0.2 });
        PART("cyl", "white", root, { z, y: 0.62, sx: 0.205, sy: 0.09, sz: 0.205 });
      }
    },
    bags(root) {      // bolsas de basura apiladas
      if (UB("bags", root)) return;
      [[0, 0.22, 0, 0.7, 0.5], [0.45, 0.18, 0.3, 0.55, 0.4], [-0.35, 0.2, 0.45, 0.6, 0.42], [0.1, 0.5, 0.1, 0.5, 0.36]].forEach(([x, y, z, d, h]) => PART("sph", "bagBlack", root, { x, y, z, sx: d, sy: h, sz: d, shadow: y < 0.3 && x === 0 }));
      PART("cone", "bagBlack", root, { x: 0.1, y: 0.75, z: 0.1, sx: 0.12, sy: 0.14, sz: 0.12 });
    },
    cabinet(root) {   // gabinete eléctrico de calle
      if (UB("cabinet", root)) return;
      PART("box", "cabinet", root, { y: 0.8, sx: 0.65, sy: 1.5, sz: 1.3, shadow: true });
      PART("box", "dark", root, { y: 1.58, sx: 0.72, sy: 0.1, sz: 1.38 });
      PART("box", "black", root, { x: -0.33, y: 0.8, sx: 0.02, sy: 1.4, sz: 0.03 });
      PART("box", "yellow", root, { x: -0.335, y: 1.25, sx: 0.02, sy: 0.22, sz: 0.22 });
      for (const z of [-0.25, 0.25]) PART("box", "black", root, { x: -0.335, y: 0.6, z, sx: 0.02, sy: 0.35, sz: 0.2 });
    }
  };
  const URB = RUN.Urbano.items(PART);
  for (const k in URB) DECOR[k] = (root) => { RUN.Urbano.ensure(); URB[k](root); };
  const DECOR_KEYS = ["gabinete", "telecom", "posteTecnico", "reciclaje", "barrera", "bench", "bench", "bin", "hydrant", "cones", "bicicletero", "bancoModerno", "mailbox", "bollards", "bags", "cabinet"];

  function buildBuilding(i) {
    const v = A.buildingVariants[i], root = A.node("bld" + i);
    const Dx = v.w, Wz = v.d, h = v.h, fx = -Dx / 2, T = "trim" + i;
    // cuerpo (laterales/fondo) + fachada con su textura propia
    PART("box", "side" + i, root, { y: h / 2, sx: Dx, sy: h, sz: Wz });
    PART("box", "face" + i, root, { x: fx - 0.06, y: h / 2, sx: 0.12, sy: h, sz: Wz });
    // molduras: se proyectan y proyectan sombra → relieve
    for (let f = 0; f <= v.floors; f++) PART("box", T, root, { x: fx - 0.13, y: 4.15 + f * 3.2, sx: 0.26, sy: 0.14, sz: Wz + 0.1 });
    PART("box", T, root, { x: fx - 0.35, y: h - 0.25, sx: 0.7, sy: 0.34, sz: Wz + 0.5 });            // cornisa
    PART("box", T, root, { x: fx - 0.22, y: h - 0.62, sx: 0.42, sy: 0.22, sz: Wz + 0.3 });
    // marquesina con rayas
    const awnMat = "awn" + v.awn;
    for (let k = 0; k < 8; k++) PART("box", k % 2 ? "stripeW" : awnMat, root, { x: fx - 0.62, y: 3.1, z: -Wz / 2 + 1.2 + (k + 0.5) * ((Wz - 2.4) / 8), sx: 1.25, sy: 0.12, sz: (Wz - 2.4) / 8, rz: 0.32 });
    PART("box", "lampLight", root, { x: fx - 0.18, y: 2.95, sx: 0.16, sy: 0.16, sz: 0.4 });          // farol sobre la puerta
    // escalón al pie
    PART("box", "curb", root, { x: fx - 0.45, y: 0.1, sx: 0.9, sy: 0.2, sz: 1.9 });
    // balcones de hierro (pisos 2 y 3)
    if (v.balcony) for (const f of [1, 2]) for (const z of [-Wz * 0.2, Wz * 0.2]) {
      const y = 4.2 + f * 3.2;
      PART("box", T, root, { x: fx - 0.5, y: y - 0.05, z, sx: 1.0, sy: 0.14, sz: 2.4 });
      PART("box", "black", root, { x: fx - 0.98, y: y + 0.55, z, sx: 0.05, sy: 0.07, sz: 2.4 });
      for (const dz of [-1.1, 0, 1.1]) PART("box", "black", root, { x: fx - 0.98, y: y + 0.3, z: z + dz, sx: 0.04, sy: 0.55, sz: 0.04 });
      for (const dz of [-1.18, 1.18]) PART("box", "black", root, { x: fx - 0.5, y: y + 0.55, z: z + dz, sx: 1.0, sy: 0.06, sz: 0.05 });
    }
    // cartel perpendicular con neón
    PART("box", "black", root, { x: fx - 0.6, y: 4.6, z: -Wz / 2 + 0.7, sx: 1.2, sy: 0.08, sz: 0.1 });
    PART("box", "neon" + ((i + 2) % 6), root, { x: fx - 1.15, y: 4.6, z: -Wz / 2 + 0.7, sx: 0.12, sy: 1.0, sz: 0.55 });
    // relieve: pilastras en las esquinas y dentículos bajo la cornisa
    for (const z of [-Wz / 2 + 0.1, Wz / 2 - 0.1]) PART("box", T, root, { x: fx - 0.14, y: (h - 0.7) / 2 + 0.35, z, sx: 0.28, sy: h - 0.7, sz: 0.42 });
    for (let k = 0; k < 14; k++) PART("box", T, root, { x: fx - 0.13, y: h - 0.84, z: -Wz / 2 + 0.55 + k * ((Wz - 1.1) / 13), sx: 0.26, sy: 0.18, sz: 0.28 });
    // escalera de incendios (algunos edificios): plataformas con baranda y una escalera vertical
    if (i % 3 === 0 || i === 5) {
      const fz = Wz / 2 - 0.85;
      for (let f = 1; f < v.floors; f++) {
        const y = 4.2 + f * 3.2 + 0.5;
        PART("box", "black", root, { x: fx - 0.5, y, z: fz, sx: 0.95, sy: 0.07, sz: 1.5 });
        PART("box", "black", root, { x: fx - 0.98, y: y + 0.5, z: fz, sx: 0.05, sy: 0.06, sz: 1.5 });
        for (const dz of [-0.72, 0, 0.72]) PART("box", "black", root, { x: fx - 0.98, y: y + 0.27, z: fz + dz, sx: 0.04, sy: 0.5, sz: 0.04 });
        if (f > 1) { PART("box", "black", root, { x: fx - 0.2, y: y - 1.6, z: fz - 0.35, sx: 0.05, sy: 3.2, sz: 0.04 }); PART("box", "black", root, { x: fx - 0.2, y: y - 1.6, z: fz + 0.35, sx: 0.05, sy: 3.2, sz: 0.04 }); }
      }
    }

    // ---------------- techo ----------------
    if (v.roof === "flat") {
      for (const [x, z, sx, sz] of [[fx, 0, 0.4, Wz + 0.2], [-fx, 0, 0.4, Wz + 0.2], [0, -Wz / 2, Dx, 0.4], [0, Wz / 2, Dx, 0.4]]) {
        PART("box", T, root, { x, y: h + 0.3, z, sx, sy: 0.7, sz });
      }
      for (const [x, z] of [[2, -3.5], [-2.2, 3.8]]) {
        PART("box", "chimney", root, { x, y: h + 1.1, z, sx: 1.0, sy: 2.0, sz: 1.0 });
      }
      PART("box", "roofAC", root, { x: -1.5, y: h + 0.85, z: 0.5, sx: 1.6, sy: 0.9, sz: 1.3 });
      for (const [x, z] of [[3.2, 2.6], [3.6, -1.2]]) { PART("cyl", "steel", root, { x, y: h + 1.0, z, sx: 0.22, sy: 1.3, sz: 0.22 }); PART("cyl", "steel", root, { x, y: h + 1.7, z, sx: 0.4, sy: 0.12, sz: 0.4 }); }   // caños de ventilación
      if (i % 2 === 1) { PART("cyl", "steel", root, { x: -3.6, y: h + 0.9, z: 1.0, sx: 0.12, sy: 1.0, sz: 0.12 }); PART("sph", "concrete", root, { x: -3.6, y: h + 1.55, z: 1.0, rx: 0.5, sx: 1.1, sy: 0.3, sz: 1.1 }); }     // antena parabólica
      if (v.floors >= 6) { PART("box", "concrete", root, { x: -3.0, y: h + 1.2, z: -2.6, sx: 2.6, sy: 2.2, sz: 2.4, shadow: true }); PART("box", "black", root, { x: -1.69, y: h + 0.95, z: -2.6, sx: 0.06, sy: 1.5, sz: 0.9 }); }   // caja de escalera
      if (v.tank) {
        for (const [x, z] of [[-1, 1.8], [1, 1.8], [-1, 3.4], [1, 3.4]]) PART("box", "woodDark", root, { x, y: h + 1.3, z, sx: 0.15, sy: 2.2, sz: 0.15 });
        PART("cyl", "wood", root, { x: 0, y: h + 3.4, z: 2.6, sx: 2.6, sy: 2.0, sz: 2.6 });
        PART("cone", "slate", root, { x: 0, y: h + 4.9, z: 2.6, sx: 2.9, sy: 1.0, sz: 2.9 });
      }
      if (v.antenna) {
        PART("box", "steel", root, { x: 1.5, y: h + 4, z: 0, sx: 0.12, sy: 7, sz: 0.12 });
        for (const y of [h + 2.5, h + 4, h + 5.2]) PART("box", "steel", root, { x: 1.5, y, z: 0, sx: 0.1, sy: 0.1, sz: 1.8 - (y - h - 2.5) * 0.25 });
        PART("sph", "redLight", root, { x: 1.5, y: h + 7.6, z: 0, sx: 0.28, sy: 0.28, sz: 0.28 });
      }
    } else if (v.roof === "gable") {
      const a = 0.62, half = Dx / 2 + 0.55, len = half / Math.cos(a), rise = (half / 2) * Math.tan(a);
      for (const sgn of [-1, 1]) {
        PART("box", "tileRed", root, { x: sgn * half / 2 - sgn * 0.0, y: h + rise, sx: len, sy: 0.3, sz: Wz + 0.8, rz: sgn < 0 ? a : -a });
      }
      PART("box", "chimney", root, { x: -1.4, y: h + rise * 2 - 0.2, z: 2.8, sx: 0.9, sy: 2.2, sz: 0.9 });
      for (const z of [-2.8, 2.8]) {                    // buhardillas
        PART("box", T, root, { x: fx + 1.7, y: h + 1.0, z, sx: 1.3, sy: 1.5, sz: 1.5 });
        PART("box", "glassEm", root, { x: fx + 1.04, y: h + 1.05, z, sx: 0.05, sy: 0.9, sz: 0.9 });
        PART("box", "tileRed", root, { x: fx + 1.7, y: h + 1.95, z, sx: 1.7, sy: 0.18, sz: 1.9 });
      }
    } else if (v.roof === "hip") {
      const ph = 4.2;
      PART("pyr", "tileRed", root, { y: h + ph / 2 + 0.1, sx: (Dx + 1.0) / 0.707, sy: ph, sz: (Wz + 1.0) / 0.707, ry: Math.PI / 4 });
      PART("box", T, root, { y: h + 0.1, sx: Dx + 1.1, sy: 0.3, sz: Wz + 1.1 });
      PART("box", "chimney", root, { x: 1.4, y: h + 1.7, z: -3, sx: 0.9, sy: 2.2, sz: 0.9 });
    }
    if (RUN.Neon) RUN.Neon.building(A, PART, root, v, i);
    return { root };
  }

  /* Edificio hecho con uno de tus modelos 3D, con detalles que lo integran al entorno nocturno:
     un charco de luz cálida sobre la vereda. */
  function buildModelBuilding(def) {
    const root = A.node("mb" + def.id), look = CFG.buildingLook || {}, fz = RUN.Models.frontZ;
    RUN.Models.fill(root, def.baked);
    const zf = fz * (def.d / 2);                       // plano frontal de la fachada (en coordenadas locales)
    if (look.lightPool !== false) PART("plane", "poolLight", root, { y: 0.31, z: zf + fz * 2.0, rx: Math.PI / 2, sx: def.w * 0.95, sy: 5 });
    return { root };
  }

  /* Cartel de calle: afiche enmarcado sobre un poste de acero clavado en la vereda.
     Se construye mirando hacia -Z (de frente a quien lo mira); al ubicarlo se lo gira hacia la calzada. */
  function buildBillboard(i) {
    const root = A.node("bb" + i);
    const W = 4.8, H = 2.4, cy = 4.7;                                     // tamaño del panel y altura de su centro
    const ub = UB("billboard", root);                                   // estructura detallada (poste, pasarela, marco, reflectores)
    if (!ub) {
      // base empotrada, bulones (el poste queda DETRÁS del afiche, desplazado en z)
      const pz = 0.5;
      PART("box", "signPole", root, { y: 0.07, z: pz, sx: 0.95, sy: 0.14, sz: 0.95, shadow: true });
      for (const bx of [-0.34, 0.34]) for (const bz of [-0.34, 0.34]) PART("cyl", "black", root, { x: bx, z: pz + bz, y: 0.17, sx: 0.09, sy: 0.07, sz: 0.09 });
      // poste (más grueso abajo) con anillo de refuerzo
      PART("cyl", "signPole", root, { y: 1.1, z: pz, sx: 0.46, sy: 2.0, sz: 0.46, shadow: true });
      PART("cyl", "signPole", root, { y: 3.55, z: pz, sx: 0.34, sy: 2.9, sz: 0.34, shadow: true });
      PART("cyl", "black", root, { y: 2.15, z: pz, sx: 0.52, sy: 0.1, sz: 0.52 });
      PART("box", "signPole", root, { y: cy - 0.2, z: pz / 2 + 0.1, sx: 0.3, sy: 0.3, sz: pz });             // ménsula que une poste y panel
      // estructura trasera: viga horizontal + dos largueros verticales
      PART("box", "signFrame", root, { y: cy, z: 0.3, sx: W * 0.92, sy: 0.18, sz: 0.2, shadow: true });
      for (const x of [-W * 0.3, W * 0.3]) PART("box", "signFrame", root, { x, y: cy, z: 0.24, sx: 0.14, sy: H * 0.9, sz: 0.16 });
      PART("box", "signPole", root, { y: cy, z: 0.32, sx: 0.55, sy: 0.55, sz: 0.14 });                       // abrazadera al poste
      // cuerpo del panel (con espesor) y marco que sobresale
      PART("box", "signBack", root, { y: cy, z: 0.04, sx: W, sy: H, sz: 0.2, shadow: true });
      PART("box", "signFrame", root, { y: cy + H / 2 + 0.05, z: -0.02, sx: W + 0.2, sy: 0.16, sz: 0.34 });
      PART("box", "signFrame", root, { y: cy - H / 2 - 0.05, z: -0.02, sx: W + 0.2, sy: 0.16, sz: 0.34 });
      for (const x of [-W / 2 - 0.05, W / 2 + 0.05]) PART("box", "signFrame", root, { x, y: cy, z: -0.02, sx: 0.16, sy: H + 0.32, sz: 0.34 });
      // pasarela inferior con baranda baja
      PART("box", "signFrame", root, { y: cy - H / 2 - 0.2, z: -0.22, sx: W * 0.8, sy: 0.05, sz: 0.36 });
      PART("box", "signFrame", root, { y: cy - H / 2 - 0.02, z: -0.38, sx: W * 0.8, sy: 0.04, sz: 0.04 });
    }
    // afiche
    const plane = B.MeshBuilder.CreatePlane("bbp", { width: W - 0.1, height: H - 0.1 }, A.scene);
    plane.material = A.billboardMats[i]; plane.parent = root; plane.isPickable = false;
    plane.position.set(0, cy, -0.075);
    // tres reflectores sobre brazos que apuntan al afiche
    for (const x of [-W * 0.32, 0, W * 0.32]) {
      if (!ub) {
        PART("box", "signFrame", root, { x, y: cy + H / 2 + 0.3, z: -0.32, sx: 0.07, sy: 0.07, sz: 0.62, rx: 0 });
        PART("box", "black", root, { x, y: cy + H / 2 + 0.34, z: -0.64, sx: 0.34, sy: 0.15, sz: 0.28 });
      }
      PART("box", "lampLight", root, { x, y: cy + H / 2 + 0.265, z: -0.66, sx: 0.28, sy: 0.03, sz: 0.22 });
    }
    root.scaling.setAll(0.72);                                         // cartel más chico
    return { root, plane };
  }

  function buildGantry() {
    const root = A.node("gantry");
    PART("box", "steel", root, { y: 7.6, sx: 12.4, sy: 0.35, sz: 0.5, shadow: false });
    for (const x of [-5.9, 5.9]) PART("box", "steel", root, { x, y: 3.8, sx: 0.4, sy: 7.6, sz: 0.4 });
    for (let l = 0; l < 3; l++) {
      PART("box", "black", root, { x: laneX(l), y: 6.9, sx: 0.5, sy: 1.1, sz: 0.4 });
      PART("sph", l === 1 ? "greenLight" : "redLight", root, { x: laneX(l), y: 7.2, z: -0.22, sx: 0.28, sy: 0.28, sz: 0.1 });
      PART("sph", "black", root, { x: laneX(l), y: 6.7, z: -0.22, sx: 0.28, sy: 0.28, sz: 0.1 });
    }
    return { root };
  }

  /* ======================= Chunks ======================= */
  function createChunk() {
    const len = L();
    const root = A.node("chunk");
    const chunk = { root, startDist: 0, obstacles: [], coins: [], honeys: [], pianos: [], glasses: [], magnets: [], sleighs: [], boxes: [], rows: [], items: [] };
    const gr = B.MeshBuilder.CreateGround("g", { width: CFG.laneWidth * CFG.laneCount, height: len }, A.scene);
    gr.material = A.matTrack; gr.parent = root; gr.position.z = len / 2; gr.receiveShadows = true; gr.isPickable = false;
    const back = B.MeshBuilder.CreateGround("back", { width: 120, height: len }, A.scene);
    back.material = A.matBack; back.parent = root; back.position.set(0, -0.03, len / 2); back.isPickable = false;
    for (const s of [-1, 1]) {
      const sw = B.MeshBuilder.CreateGround("sw", { width: 3.5, height: len }, A.scene);
      sw.material = A.matPave; sw.parent = root; sw.position.set(s * 6.25, 0.301, len / 2); sw.receiveShadows = true; sw.isPickable = false;
      PART("box", "curb", root, { x: s * 6.25, y: 0.15, z: len / 2, sx: 3.5, sy: 0.3, sz: len });
      PART("box", "yellow", root, { x: s * 4.57, y: 0.31, z: len / 2, sx: 0.12, sy: 0.02, sz: len });
      // farolas fijas
      for (let k = 0; k < len / 14; k++) {
        const z = (s > 0 ? 7 : 0.5) + k * 14;
        const ln = A.node("lamp", root); ln.position.set(s * 4.95, 0, z); ln.rotation.y = s > 0 ? 0 : Math.PI;      // poste y brazo detallados (js/mobiliario.js)
        const ubl = UB("lamp", ln);
        if (!ubl) {
          ln.dispose();
          PART("cyl", "lampPost", root, { x: s * 4.95, y: 3.25, z, sx: 0.2, sy: 6.5, sz: 0.2, shadow: true });
          PART("cyl", "lampPost", root, { x: s * 4.95, y: 0.35, z, sx: 0.38, sy: 0.7, sz: 0.38 });
          PART("box", "steel", root, { x: s * 4.3, y: 6.45, z, sx: 1.4, sy: 0.12, sz: 0.12 });
        }
        PART("box", "lampLight", root, { x: s * 3.7, y: 6.35, z, sx: 0.7, sy: 0.12, sz: 0.35 });
        PART("sph", "lampLight", root, { x: s * 3.7, y: 6.24, z, sx: 0.4, sy: 0.22, sz: 0.26 });   // foco
        if (!ubl) PART("box", "black", root, { x: s * 3.7, y: 6.5, z, sx: 0.85, sy: 0.14, sz: 0.42 });             // carcasa
      }
    }
    RUN.Calle.chunk(A, PART, root, len, (RUN.Calle.n = (RUN.Calle.n || 0) + 1));
    RUN.Densidad.chunk(A, PART, root, len, RUN.Calle.n);
    RUN.NYC.chunk(A, PART, root, len, RUN.Calle.n);
    if (A.bakeStatic) A.bakeStatic(root);                                                        // veredas, farolas y calle: una malla por material (una sola vez)
    if (RUN.hooks.onChunkBuilt) RUN.hooks.onChunkBuilt(chunk, { A, PART, laneX });
    return chunk;
  }

  function acquireDecor(dk) {
    return A.acquire("dec:" + dk + (dk === "bench" && RUN.Models && RUN.Models.bench ? "M" : ""), () => { const root = A.node("dec"); DECOR[dk](root); RUN.Depth.contact(PART, root); RUN.Sombras.cast(root); return { root }; });
  }

  /* Precalentamiento: antes de jugar se arma y se dibuja (detrás de la pared del menú) UNA de cada pieza de la ciudad.
     Así los materiales/sombreadores se compilan y los modelos se crean ahora, durante la carga, y no como tirones
     cuando aparecen por primera vez en plena partida. No toca el generador aleatorio (el 1v1 sigue idéntico). */
  W.prewarm = function (done) {
    let fin = false, tmp = null, c = null, obs = null;
    const finish = () => {
      if (fin) return; fin = true;
      try { if (obs) A.scene.onAfterRenderObservable.remove(obs); if (c) c.items.forEach((it) => A.release(it)); RUN.Sleigh.unwarm(); if (tmp) tmp.dispose(); } catch (e) { console.warn("prewarm:", e); }
      done();
    };
    try {
      tmp = A.node("prewarm"); tmp.position.set(0, 0, 9);
      c = { root: tmp, items: [], obstacles: [], coins: [], honeys: [], pianos: [], glasses: [], magnets: [], sleighs: [], boxes: [], rows: [] };
      for (const type of Object.keys(OB)) for (let v = 0; v < Math.max(1, OB[type].variants || 1); v++) placeObstacle(c, type, 1, 0, v);
      placeCoin(c, 1, 0, 1); placeBox(c, 1, 0); placeHoney(c, 1, 0); placePiano(c, 1, 0); placeGlasses(c, 1, 0); placeMagnet(c, 1, 0); placeSleigh(c, 1, 0);
      const rigW = RUN.Sleigh.warm(tmp);
      const models = RUN.Models && RUN.Models.buildings.length ? RUN.Models.buildings : null;
      const add = (it) => { it.root.parent = tmp; it.root.position.set(0, 0, 0); c.items.push(it); };
      if (models) models.forEach((def) => add(A.acquire("mb" + def.id, () => buildModelBuilding(def))));
      else A.buildingVariants.forEach((_, i) => add(A.acquire("bld" + i, () => buildBuilding(i))));
      new Set(DECOR_KEYS).forEach((dk) => add(acquireDecor(dk)));
      A.billboardMats.forEach((_, i) => add(A.acquire("bb" + i, () => buildBillboard(i))));
      add(A.acquire("gantry", buildGantry));
      let n = 0;
      obs = A.scene.onAfterRenderObservable.add(() => { if (++n >= 3) finish(); });
      setTimeout(finish, 12000);       // por las dudas
    } catch (e) { console.warn("prewarm:", e); finish(); }
  };

  function populateChunk(chunk) {
    const len = L();
    chunk.items.forEach((it) => A.release(it));
    chunk._sn = undefined;
    chunk.items.length = 0; chunk.obstacles.length = 0; chunk.coins.length = 0; chunk.honeys.length = 0; chunk.pianos.length = 0; chunk.glasses.length = 0; chunk.magnets.length = 0; chunk.sleighs.length = 0; chunk.boxes.length = 0; chunk.rows.length = 0;

    // Edificios: tus modelos 3D (si cargaron) o los de código
    const models = RUN.Models && RUN.Models.buildings.length ? RUN.Models.buildings : null;
    const used = {};
    for (const s of [-1, 1]) for (let k = 0; k < len / 14; k++) {
      let it;
      if (models) {
        const ok = models.filter((m) => (used[m.id] || 0) < m.max);
        let r = RUN.gr() * ok.reduce((a, m) => a + m.weight, 0), def = ok[ok.length - 1];
        for (const m of ok) { r -= m.weight; if (r <= 0) { def = m; break; } }
        used[def.id] = (used[def.id] || 0) + 1;
        it = A.acquire("mb" + def.id, () => buildModelBuilding(def));
        it.root.parent = chunk.root;
        // la fachada (frente del modelo) mira hacia la calle
        it.root.rotation.y = -s * RUN.Models.frontZ * Math.PI / 2 + def.yaw;
        it.root.position.set(s * (8.3 + (def.yaw % Math.PI === 0 ? def.d : def.w) / 2), 0, 7 + k * 14);
      } else {
        const i = RUN.randInt(0, A.buildingVariants.length - 1);
        it = A.acquire("bld" + i, () => buildBuilding(i));
        it.root.parent = chunk.root;
        it.root.position.set(s * 13, 0, 7 + k * 14);
        it.root.rotation.y = s > 0 ? 0 : Math.PI;
      }
      chunk.items.push(it);
      // decoración de vereda
      if (RUN.gr() < 0.8) {
        RUN.pick(DECOR_KEYS);
        const dz = 3.5 + k * 14 + RUN.rand(-0.5, 0.5);
        const dk = RUN.Orden.plan[W.chunks.indexOf(chunk)][s + ":" + k];
        if (dk) {
        const d = acquireDecor(dk);
        d.root.parent = chunk.root;
        d.root.position.set(s * (dk === "kiosk" ? 7.0 : 5.9), 0.3, dz);
        d.root.rotation.y = s > 0 ? 0 : Math.PI;
        chunk.items.push(d);
        }
      }
    }
    // Carteles de calle sobre poste. Cada lado tiene huecos fijos entre farolas, decoración y carteles de los
    // negocios (zOff) para que nada se pise; se los gira ~30° hacia quien se acerca para que se lean mejor.
    const rr = RUN.gr(), nb = CFG.streetSigns === false ? 0 : (rr < 0.08 ? 2 : rr < 0.5 ? 1 : 0), signSlots = new Set();
    for (let n = 0; n < nb; n++) {
      const i = RUN.randInt(0, A.billboardMats.length - 1), s = RUN.gr() < 0.5 ? -1 : 1, k = RUN.randInt(0, len / 14 - 1);
      if (signSlots.has(s + ":" + k)) continue;
      signSlots.add(s + ":" + k);
      const it = A.acquire("bb" + i, () => buildBillboard(i));
      const a = RUN.rand(0.45, 0.6);                                   // ángulo hacia el jugador (rad)
      it.root.parent = chunk.root;
      it.root.position.set(s * 5.6, 0.3, (s > 0 ? 12 : 8) + k * 14);
      it.root.rotation.y = s > 0 ? Math.PI / 2 - a : -(Math.PI / 2 - a);
      chunk.items.push(it);
    }
    // Pórtico
    if (RUN.gr() < 0.45) {
      const g = A.acquire("gantry", buildGantry);
      g.root.parent = chunk.root; g.root.position.set(0, 0, RUN.rand(8, len - 8)); chunk.items.push(g);
    }
    // Filas de obstáculos / monedas
    const end = chunk.startDist + len;
    while (W.gen.nextRow < end) {
      const sp = W.spacingAt(W.gen.nextRow);
      if (W.gen.nextRow >= chunk.startDist) genRow(chunk, W.gen.nextRow, sp);
      W.gen.nextRow += sp;
    }
    if (RUN.hooks.onChunkRecycled) RUN.hooks.onChunkRecycled(chunk, { A, PART, laneX });
  }

  /* ======================= API ======================= */
  W.init = function () {
    for (let i = 0; i < CFG.chunkCount; i++) W.chunks.push(createChunk());
    W.reset();
  };

  W.setVisible = function (v) { W.chunks.forEach((c) => c.root.setEnabled(v)); };

  W.reset = function () {
    for (const d of W.debris) { d.inst.setEnabled(false); shardFree[d.key].push(d.inst); }
    W.debris.length = 0;
    W.dist = 0;
    W.gen.safe = 1; W.gen.hist = [];
    W.gen.nextPower = RUN.rand(CFG.powerFirst[0], CFG.powerFirst[1]); W.gen.nextBox = CFG.boxFirstDist;
    W.gen.nextRow = CFG.rowSpacing;
    W.chunks.forEach((c, i) => {
      c.startDist = (i - 1) * L();
      populateChunk(c);
      c.root.position.z = c.startDist;
    });
  };

  /* Un tren solo se mueve si en el tramo que va a recorrer (entre él y el jugador) su carril está limpio:
     sin otros obstáculos ni monedas y sin ser el carril "libre" de ninguna fila. Así nunca hay una muerte injusta. */
  function canTrainMove(o, wz) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > wz + 30 || cz + L() < -30) continue;
      for (const o2 of c.obstacles) {
        if (o2 === o || o2.alive === false || Math.abs(o2.x - o.x) > 0.6) continue;
        const z2 = cz + o2.z;
        if (z2 < wz && z2 > -6) return false;
      }
      for (const k of c.coins) if (k.alive && Math.abs(k.x - o.x) < 0.6 && cz + k.z < wz && cz + k.z > -2) return false;
      for (const r of c.rows) if (Math.abs(laneX(1) + (r.safe - 1) * CFG.laneWidth - o.x) < 0.6 && cz + r.z < wz + 6 && cz + r.z > -6) return false;
    }
    return true;
  }

  W.update = function (dt, speed) {
    updateDebris(dt, speed);
    W.dist += speed * dt;
    W.spin += dt * 4;
    const len = L();
    for (const c of W.chunks) {
      c.root.position.z = c.startDist - W.dist;
      { const sn = c.root.position.z < (A.shadow ? A.shadow.shadowMaxZ : 110) + 4;      // más allá del alcance de las sombras los prefabs usan sus gemelos sin sombra (no se dibujan 3 veces en las cascadas)
        if (c._sn !== sn) { c._sn = sn; for (const it of c.items) A.setShadowNear(it, sn); } }
      if (c.startDist + len < W.dist - 15) {      // quedó detrás: reciclar al final
        let max = -Infinity; for (const o of W.chunks) max = Math.max(max, o.startDist);
        c.startDist = max + len;
        populateChunk(c);
        c.root.position.z = c.startDist - W.dist;
      }
      for (const o of c.obstacles) {
        if (o.mdz) o.mdz = 0;
        if (!o.mover || o.alive === false) continue;
        const wz = c.root.position.z + o.z;
        if (!o.active) {
          if (wz > (CFG.movingTrainRange || 55)) continue;
          if (wz < 30 || !canTrainMove(o, wz)) { o.mover = false; continue; }     // no es seguro/limpio: queda como tren quieto
          o.active = true;
          if (W.onTrainStart) W.onTrainStart(o);
        }
        o.mdz = o.vz * dt; o.z -= o.mdz; o.it.root.position.z = o.z;
      }
      for (const k of c.coins) if (k.alive) W.spinCoin(k.it, W.spin);
      for (const b of c.boxes) if (b.alive) { b.it.spin.rotation.y = W.spin * 0.4; b.it.root.position.y = b.y + Math.sin(W.spin * 0.8 + b.z) * 0.1; }
      for (const h of c.glasses) if (h.alive) { h.it.root.rotation.y = W.spin * 0.45; h.it.root.position.y = h.y + Math.sin(W.spin * 0.8 + h.z) * 0.12; }
      for (const h of c.sleighs) if (h.alive) { h.it.root.rotation.y = W.spin * 0.5; h.it.root.position.y = h.y + Math.sin(W.spin * 0.8 + h.z) * 0.15; }
      for (const h of c.magnets) if (h.alive) { h.it.root.rotation.y = W.spin * 0.5; h.it.root.position.y = h.y + Math.sin(W.spin * 0.8 + h.z) * 0.12; }
      for (const h of c.pianos) if (h.alive) { h.it.root.rotation.y = W.spin * 0.45; h.it.root.position.y = h.y + Math.sin(W.spin * 0.8 + h.z) * 0.12; }
      for (const h of c.honeys) if (h.alive) { h.it.root.rotation.y = W.spin * 0.5; h.it.root.position.y = h.y + Math.sin(W.spin * 0.8 + h.z) * 0.12; }
    }
  };

  /* Devuelve true si el jugador choca. px = x del jugador, py = y de los pies, ph = alto */
  W.hitsObstacle = function (px, py, ph, dz) {
    dz = dz || 0;                                   // cuánto avanzó el mundo en este cuadro (evita atravesar obstáculos finos a alta velocidad)
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const o of c.obstacles) {
        if (o.alive === false) continue;
        const wz = cz + o.z, d2 = dz + (o.mdz || 0);        // d2: lo que avanzó el mundo + lo que avanzó el propio tren
        if (Math.abs(wz + d2 / 2) > o.hd + 0.3 + d2 / 2) continue;
        if (Math.abs(px - o.x) > o.hw + 0.28) continue;
        if (py < o.y1 - 0.08 && py + ph > o.y0 + 0.08) return true;
      }
    }
    return false;
  };

  /* Poder de la miel: el obstáculo que toca el jugador SE HACE AÑICOS (esquirlas tipo vidrio roto).
     Devuelve cuántos rompió y deja en W.lastSmash los puntos de impacto (para el "+200"). */
  W.debris = [];            // esquirlas activas
  W.lastSmash = [];
  const shardSrc = {}, shardFree = {};
  function colorsOf(root) {
    const out = [];
    for (const m of root.getChildMeshes()) {
      const mt = m.material; if (!mt) continue;
      if (mt.name === "m_blob") continue;                 // la sombra de contacto no se rompe en pedazos
      let c = mt.diffuseColor || mt.albedoColor; if (!c) continue;
      if (mt.emissiveColor && mt.emissiveColor.r + mt.emissiveColor.g + mt.emissiveColor.b > 0.9) c = mt.emissiveColor;
      const bb = m.getBoundingInfo().boundingBox.extendSizeWorld; const w = Math.max(0.05, bb.x * bb.y * bb.z);
      out.push({ c, w });
    }
    return out;
  }
  function pickColor(list) {
    let tot = 0; for (const e of list) tot += e.w;
    let r = RUN.gr() * tot; for (const e of list) { r -= e.w; if (r <= 0) return e.c; }
    return list.length ? list[0].c : new B.Color3(0.7, 0.8, 0.9);
  }
  function shardMesh(col, glow) {
    const key = col.r.toFixed(2) + col.g.toFixed(2) + col.b.toFixed(2) + (glow ? "g" : "");
    if (!shardSrc[key]) {
      const m = B.MeshBuilder.CreateCylinder("shard_" + key, { height: 0.05, diameter: 1, tessellation: 3 }, A.scene);
      const mt = new B.StandardMaterial("shardM_" + key, A.scene);
      mt.diffuseColor = glow ? new B.Color3(0.85, 0.95, 1) : col.scale(0.85); mt.specularColor = new B.Color3(0.6, 0.6, 0.6);
      mt.emissiveColor = glow ? new B.Color3(0.7, 0.9, 1) : col.scale(0.28); mt.backFaceCulling = false;
      m.material = mt; m.isPickable = false; m.setEnabled(false); shardSrc[key] = m; shardFree[key] = [];
    }
    return key;
  }
  function spawnShard(key, pos, vel, size, life) {
    let inst = shardFree[key].pop();
    if (!inst) { inst = shardSrc[key].createInstance("sh"); inst.isPickable = false; }
    inst.setEnabled(true); inst.position.copyFrom(pos);
    inst.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    inst.scaling.set(size, 1, size * (0.6 + Math.random() * 0.7));
    W.debris.push({ inst, key, vx: vel.x, vy: vel.y, vz: vel.z, rx: (Math.random() - 0.5) * 16, ry: (Math.random() - 0.5) * 16, rz: (Math.random() - 0.5) * 16, t: 0, life, size });
  }
  W.smashObstacles = function (px, py, ph, dz) {
    dz = dz || 0; let n = 0; W.lastSmash.length = 0;
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const o of c.obstacles) {
        if (o.alive === false) continue;
        const wz = cz + o.z, d2 = dz + (o.mdz || 0);
        if (Math.abs(wz + d2 / 2) > o.hd + 0.3 + d2 / 2) continue;      // incluye todo lo que el mundo avanzó en este cuadro
        if (Math.abs(px - o.x) > o.hw + 0.28 + 0.15) continue;
        if (py < o.y1 - 0.08 && py + ph > o.y0 + 0.08) {
          o.alive = false; n++;
          const cols = colorsOf(o.it.root);
          o.it.root.setEnabled(false);                                  // el obstáculo desaparece y en su lugar quedan las esquirlas
          const impact = new B.Vector3(px, Math.min(o.y1, py + ph * 0.6), Math.max(-o.hd, Math.min(o.hd, -wz)) + wz + 0.4);
          W.lastSmash.push({ x: impact.x, y: impact.y, z: impact.z });
          const count = 34 + Math.min(40, Math.floor(o.hw * o.hd * 4));
          for (let i = 0; i < count; i++) {
            const glow = i % 6 === 0;
            const key = shardMesh(glow ? new B.Color3(1, 1, 1) : pickColor(cols), glow);
            const zr = Math.min(o.hd, 3);
            const pos = new B.Vector3(o.x + (Math.random() - 0.5) * 2 * o.hw, o.y0 + Math.random() * (o.y1 - o.y0), wz + (Math.random() * 2 - 1) * zr);
            const dir = pos.subtract(impact); dir.y += 0.6; const l = dir.length() || 1; dir.scaleInPlace(1 / l);
            const sp = 4 + Math.random() * 8;
            const vel = new B.Vector3(dir.x * sp, dir.y * sp * 0.8 + 3 + Math.random() * 4, 6 + Math.random() * 10 + dir.z * sp * 0.5);
            spawnShard(key, pos, vel, (glow ? 0.12 : 0.22) + Math.random() * 0.42, 0.9 + Math.random() * 0.5);
          }
        }
      }
    }
    return n;
  };
  function updateDebris(dt, speed) {
    for (let i = W.debris.length - 1; i >= 0; i--) {
      const d = W.debris[i], r = d.inst;
      d.t += dt; d.vy -= 24 * dt;
      r.position.x += d.vx * dt; r.position.y += d.vy * dt; r.position.z += (d.vz - speed) * dt;   // -speed: el suelo avanza hacia el jugador
      if (r.position.y < 0.04) { r.position.y = 0.04; d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6; }
      r.rotation.x += d.rx * dt; r.rotation.y += d.ry * dt; r.rotation.z += d.rz * dt;
      const k = Math.min(1, (d.life - d.t) / 0.35);
      if (k < 1) r.scaling.set(d.size * Math.max(k, 0.01), 1, d.size * Math.max(k, 0.01));
      if (d.t >= d.life) { r.setEnabled(false); shardFree[d.key].push(r); W.debris.splice(i, 1); }
    }
  }

  /* Recoge un cofre si el jugador lo toca (devuelve true una vez) */
  W.collectBox = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const b of c.boxes) {
        if (!b.alive) continue;
        if (Math.abs(cz + b.z) < 1.2 && Math.abs(px - b.x) < 1.2 && b.y + 0.9 > py && b.y < py + ph + 0.3) {
          b.alive = false; b.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  /* Recoge la miel si el jugador la toca (devuelve true una vez) */
  W.collectHoney = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const h of c.honeys) {
        if (!h.alive) continue;
        if (Math.abs(cz + h.z) < 1.1 && Math.abs(px - h.x) < 1.1 && h.y + 0.9 > py && h.y < py + ph + 0.3) {
          h.alive = false; h.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  /* Recoge el piano si el jugador lo toca (devuelve true una vez) */
  W.collectPiano = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const h of c.pianos) {
        if (!h.alive) continue;
        if (Math.abs(cz + h.z) < 1.3 && Math.abs(px - h.x) < 1.2 && h.y + 0.9 > py && h.y < py + ph + 0.3) {
          h.alive = false; h.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  /* Recoge los anteojos si el jugador los toca (devuelve true una vez) */
  W.collectGlasses = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const h of c.glasses) {
        if (!h.alive) continue;
        if (Math.abs(cz + h.z) < 1.3 && Math.abs(px - h.x) < 1.2 && h.y + 0.9 > py && h.y < py + ph + 0.3) {
          h.alive = false; h.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  W.collectSleigh = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const h of c.sleighs) {
        if (!h.alive) continue;
        if (Math.abs(cz + h.z) < 1.5 && Math.abs(px - h.x) < 1.5 && h.y + 0.9 > py && h.y - 0.6 < py + ph + 0.3) {
          h.alive = false; h.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  W.collectMagnet = function (px, py, ph) {
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const h of c.magnets) {
        if (!h.alive) continue;
        if (Math.abs(cz + h.z) < 1.3 && Math.abs(px - h.x) < 1.2 && h.y + 0.9 > py && h.y < py + ph + 0.3) {
          h.alive = false; h.it.root.setEnabled(false); return true;
        }
      }
    }
    return false;
  };

  /* Imán activo: las monedas cercanas vuelan hacia el jugador (luego las recoge collectCoins) */
  W.attractCoins = function (px, py, ph, dt, range) {
    const f = 1 - Math.exp(-dt * 14), ty = py + ph * 0.5;
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > range + 10 || cz + L() < -10) continue;
      for (const k of c.coins) {
        if (!k.alive) continue;
        const wz = cz + k.z;
        if (!k.mag) {                                              // una moneda que entra en el rango queda "enganchada" hasta que se la lleva
          if (wz < -1.5 || wz > range || Math.abs(k.x - px) > CFG.laneWidth * 2 + 1.5) continue;
          k.mag = true;
        }
        const dx = px - k.x, dy = ty - k.y;
        if (wz <= 2.2 || dx * dx + dy * dy + wz * wz < 7.8) {      // ya está encima: va directo al jugador (así nunca se pasa de largo, ni con cambios de carril ni con FPS bajos)
          k.x = px; k.y = ty; k.z = -cz;
        } else {
          k.x += dx * f; k.y += dy * f; k.z += (-cz - k.z) * Math.max(f, 0.35);
        }
        k.it.root.position.set(k.x, k.y, k.z);
      }
    }
  };

  /* Recolecta monedas cercanas y devuelve cuántas */
  W.collectCoins = function (px, py, ph) {
    let n = 0;
    for (const c of W.chunks) {
      const cz = c.root.position.z;
      if (cz > 30 || cz + L() < -30) continue;
      for (const k of c.coins) {
        if (!k.alive) continue;
        if (Math.abs(cz + k.z) < 0.9 && Math.abs(px - k.x) < 0.95 && k.y > py - 0.2 && k.y < py + ph + 0.2) {
          k.alive = false; k.it.root.setEnabled(false); n++;
        }
      }
    }
    return n;
  };
})();
