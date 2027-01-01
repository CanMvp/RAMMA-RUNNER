/* ==========================================================================
   models.js — Carga de los modelos 3D de la ciudad (edificios y banco).
   Cada GLB se carga UNA vez; luego se crean instancias (casi gratis para la GPU).
   Cada modelo se escala y se centra solo: el origen queda en el centro de su base.
   Si un modelo no carga, se avisa en consola y se usa el de código.

   Look nocturno: los edificios reciben luz cálida de calle (una luz direccional por lado
   que SOLO afecta a los edificios), tinte frío, aclarado de sombras y materiales mates.
   Ver CFG.buildingLook en config.js.
   ========================================================================== */
(function () {
  const B = BABYLON, CFG = RUN.CONFIG, A = RUN.assets;

  const M = (RUN.Models = {
    buildings: [],       // { id, baked, w, d, h, weight, max, yaw }
    bench: null,         // { baked, bx }   bx = hacia dónde queda el respaldo (en X)
    frontZ: -1,          // hacia dónde (en Z) mira el "frente" glTF (+Z) una vez cargado en Babylon
    masters: [],         // mallas originales de los edificios (para las luces de calle)
    ready: false
  });

  /* Carga un GLB y devuelve sus mallas con geometría + matrices + caja envolvente (mundo) */
  async function loadRaw(file, isBuilding) {
    const res = await B.SceneLoader.ImportMeshAsync("", CFG.cityFolder, file, A.scene);
    res.meshes.forEach((m) => m.computeWorldMatrix(true));
    // Orientación: dónde queda el +Z del glTF (el "frente") después de la conversión de Babylon
    const f = B.Vector3.TransformNormal(new B.Vector3(0, 0, 1), res.meshes[0].getWorldMatrix());
    if (Math.abs(f.z) > 0.5) M.frontZ = f.z > 0 ? 1 : -1;

    const geo = res.meshes.filter((m) => m.getTotalVertices && m.getTotalVertices() > 0);
    if (!geo.length) throw new Error("sin geometría: " + file);
    const mn = new B.Vector3(Infinity, Infinity, Infinity), mx = new B.Vector3(-Infinity, -Infinity, -Infinity);
    const parts = geo.map((m) => {
      m.refreshBoundingInfo();
      const bb = m.getBoundingInfo().boundingBox;
      mn.minimizeInPlace(bb.minimumWorld); mx.maximizeInPlace(bb.maximumWorld);
      return { mesh: m, world: m.getWorldMatrix().clone() };
    });
    // Las mallas originales quedan como "maestras" bajo el mundo (las instancias llevan su propia transformación)
    parts.forEach(({ mesh }) => {
      mesh.parent = null; mesh.rotationQuaternion = null; mesh.rotation.set(0, 0, 0); mesh.scaling.set(1, 1, 1);
      mesh.position.set(0, -5000, 0); mesh.isPickable = false;
      tuneMaterial(mesh.material, isBuilding);
      if (isBuilding) M.masters.push(mesh);
    });
    res.meshes.forEach((m) => { if (!geo.includes(m)) m.setEnabled(false); });
    return { parts, mn, mx };
  }

  /* Look nocturno: materiales mates (sin negros por falta de reflejos), tinte frío y sombras aclaradas
     con la propia textura (así conserva el detalle, no queda plano). */
  function tuneMaterial(mat, isBuilding) {
    if (!mat) return;
    if (mat.subMaterials) { mat.subMaterials.forEach((m) => tuneMaterial(m, isBuilding)); return; }
    const look = CFG.buildingLook || {}, t = look.tint || [1, 1, 1], L = isBuilding ? (look.lift === undefined ? 0.2 : look.lift) : 0.12;
    mat.maxSimultaneousLights = 8;
    const cls = mat.getClassName ? mat.getClassName() : "";
    if (cls === "PBRMaterial") {
      if (typeof mat.metallic === "number") mat.metallic = Math.min(mat.metallic, 0.1);
      if (typeof mat.roughness === "number") mat.roughness = Math.max(mat.roughness, 0.75);
      if (mat.albedoColor) mat.albedoColor = new B.Color3(mat.albedoColor.r * t[0], mat.albedoColor.g * t[1], mat.albedoColor.b * t[2]);
      if (mat.albedoTexture && !mat.emissiveTexture) { mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = new B.Color3(L, L * 0.96, L * 1.04); }
      else if (!mat.emissiveTexture && mat.albedoColor) mat.emissiveColor = mat.albedoColor.scale(L);
    } else if (cls === "StandardMaterial") {
      if (mat.diffuseColor) mat.diffuseColor = new B.Color3(mat.diffuseColor.r * t[0], mat.diffuseColor.g * t[1], mat.diffuseColor.b * t[2]);
      if (mat.diffuseTexture && !mat.emissiveTexture) { mat.emissiveTexture = mat.diffuseTexture; mat.emissiveColor = new B.Color3(L, L * 0.96, L * 1.04); }
      mat.specularColor = new B.Color3(0.05, 0.05, 0.05);
    }
  }

  /* Calcula, para cada malla, su transformación final (posición/rotación/escala) ya escalada y
     centrada: origen en el centro de la base del modelo */
  function bake(raw, s) {
    const cx = (raw.mn.x + raw.mx.x) / 2, cz = (raw.mn.z + raw.mx.z) / 2, y0 = raw.mn.y;
    const T = B.Matrix.Translation(-cx, -y0, -cz), S = B.Matrix.Scaling(s, s, s);
    return raw.parts.map((p) => {
      const m = p.world.multiply(T).multiply(S);
      const sc = new B.Vector3(), q = new B.Quaternion(), tr = new B.Vector3();
      m.decompose(sc, q, tr);
      return { mesh: p.mesh, sc, q, tr };
    });
  }

  /* Crea instancias de un modelo "baked" como hijas de `parent` */
  M.fill = function (parent, baked) {
    baked.forEach((p) => {
      const inst = p.mesh.createInstance("i");
      inst.parent = parent; inst.position.copyFrom(p.tr); inst.rotationQuaternion = p.q.clone(); inst.scaling.copyFrom(p.sc); inst.isPickable = false;
    });
  };

  const excludeFromGlow = (baked) => { if (A.glow) baked.forEach((p) => A.glow.addExcludedMesh(p.mesh)); };

  /* Luz cálida de calle: una luz direccional por lado, limitada a los edificios */
  function setupStreetLights() {
    const look = CFG.buildingLook || {};
    if (!look.streetLight || !M.masters.length) return;
    [-1, 1].forEach((side) => {
      const l = new B.DirectionalLight("streetLight" + side, new B.Vector3(side, -0.3, 0.2).normalize(), A.scene);
      l.diffuse = B.Color3.FromHexString(look.streetColor || "#ffb36b");
      l.specular = B.Color3.Black();
      l.intensity = look.streetLight;
      l.includedOnlyMeshes = M.masters.slice();
    });
  }

  M.load = async function (onProgress) {
    // 1) Banco (el respaldo está en +X del glTF)
    try {
      const raw = await loadRaw(CFG.bench.file, false);
      const s = CFG.bench.length / (raw.mx.z - raw.mn.z);
      const bx = M.frontZ === 1 ? -1 : 1;
      M.bench = { baked: bake(raw, s), bx };
      excludeFromGlow(M.bench.baked);
    } catch (e) { console.warn("[Ramma Runner] No se pudo cargar el banco (se usa el de código):", e); }

    // 2) Edificios (en paralelo)
    let done = 0;
    const list = await Promise.all(CFG.buildings.map(async (c, id) => {
      try {
        const raw = await loadRaw(c.file, true);
        const sx = raw.mx.x - raw.mn.x, sy = raw.mx.y - raw.mn.y, sz = raw.mx.z - raw.mn.z;
        const s = Math.min(c.fitWidth / sx, c.maxDepth / sz);
        const baked = bake(raw, s);
        excludeFromGlow(baked);
        console.info("[Ramma Runner] " + c.file + " OK  → " + (sx * s).toFixed(1) + " × " + (sy * s).toFixed(1) + " × " + (sz * s).toFixed(1) + " (ancho × alto × fondo)");
        return { id, baked, w: sx * s, d: sz * s, h: sy * s, weight: c.weight || 1, max: c.maxPerChunk || 99, yaw: c.yaw || 0 };
      } catch (e) { console.warn("[Ramma Runner] No se pudo cargar " + c.file + " (se omite):", e); return null; }
      finally { done++; if (onProgress) onProgress(done, CFG.buildings.length); }
    }));
    M.buildings = list.filter(Boolean);
    setupStreetLights();
    console.info("[Ramma Runner] Orientación glTF→Babylon: frente en", M.frontZ > 0 ? "+Z" : "-Z");
    M.ready = true;
  };
})();
