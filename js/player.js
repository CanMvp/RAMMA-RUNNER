/* ==========================================================================
   player.js — Carga del GLB del personaje y control de sus animaciones.
   models/ramma_anim.glb = tu modelo + las animaciones del FBX:
   Sprint, JumpStart, JumpAir, JumpLand, Roll, Idle.
   ========================================================================== */
(function () {
  const B = BABYLON, CFG = RUN.CONFIG, A = RUN.assets;

  const P = (RUN.Player = {
    root: null,      // posición en el mundo (x, y)
    tilt: null,      // giro / balanceo del cuerpo completo
    facing: null,    // corrige orientación + escala del modelo
    loaded: false, usingFallback: false, hasAnims: false,
    groups: {}, current: null, phaseT: 0,
    active: [], cur: null      // clips en reproducción: { g, w, from, to, loop, fade }
  });

  function descendants(node) { return node.getDescendants(false).filter((n) => n instanceof B.TransformNode); }

  /* ---------- Carga ---------- */
  P.load = async function (scene) {
    P.root = new B.TransformNode("playerRoot", scene);
    P.tilt = new B.TransformNode("playerTilt", scene); P.tilt.parent = P.root;
    P.facing = new B.TransformNode("playerFacing", scene); P.facing.parent = P.tilt;

    const files = [CFG.modelFile].concat(CFG.modelFallbackFiles || []);
    let result = null, lastErr = null;
    for (const f of files) {
      try {
        result = await B.SceneLoader.ImportMeshAsync("", CFG.modelFolder, f, scene);
        console.info("[Ramma Runner] Modelo cargado:", CFG.modelFolder + f);
        break;
      } catch (e) { lastErr = e; console.warn("[Ramma Runner] Falló " + CFG.modelFolder + f, e); }
    }
    if (!result) {
      console.warn("[Ramma Runner] No se pudo cargar ningún GLB (" + files.join(", ") + "). Se usa un personaje provisorio.", lastErr);
      buildFallback(scene);
      P.usingFallback = true;
      return false;
    }

    const root = result.meshes[0];
    root.parent = P.facing;
    const nodes = [P.root, P.tilt, P.facing].concat(descendants(P.facing));
    nodes.forEach((n) => n.computeWorldMatrix(true));
    const byName = {};
    descendants(P.facing).forEach((n) => { if (!byName[n.name]) byName[n.name] = n; });

    // --- Orientación: el "frente" va de Head a headfront; se alinea con +Z ---
    let yaw = Math.PI;
    const head = byName["Head"], hf = byName["headfront"];
    if (head && hf) {
      const d = hf.getAbsolutePosition().subtract(head.getAbsolutePosition());
      if (Math.hypot(d.x, d.z) > 1e-6) yaw = -Math.atan2(d.x, d.z);
    }
    P.facing.rotation.y = yaw;

    // --- Escala: cabeza − suelo medidos con los huesos (en pose de reposo) ---
    let rawH = 1.7;
    const top = byName["head_end"] || head;
    if (top) {
      const h = top.getAbsolutePosition().y - P.facing.getAbsolutePosition().y;
      if (h > 1e-4 && isFinite(h)) rawH = h * (byName["head_end"] ? 1.015 : 1.2);
    }
    P.rawH = rawH;
    P.setHeight(CFG.menuHeight);

    result.meshes.forEach((m) => {
      m.isPickable = false;
      if (m.skeleton) m.alwaysSelectAsActiveMesh = true;
      if (m.getTotalVertices && m.getTotalVertices() > 0) { if (A.shadow) A.shadow.addShadowCaster(m); m.receiveShadows = false; }
    });

    // --- Animaciones ---
    (result.animationGroups || []).forEach((g) => {
      g.stop();
      g.targetedAnimations.forEach((ta) => { ta.animation.enableBlending = false; });   // la mezcla entre clips se hace con pesos (ver P.play / P.update)
      P.groups[g.name.toLowerCase().replace(/[^a-z]/g, "")] = g;
    });
    P.hasAnims = !!(P.groups.sprint || P.groups.idle);
    console.info("[Ramma Runner] Animaciones:", Object.keys(P.groups).join(", ") || "(ninguna)");
    P.byName = byName;
    scene.onAfterAnimationsObservable.add(sitPose);
    P.meshes = result.meshes.filter((m) => m.material && m.getTotalVertices && m.getTotalVertices() > 0);
    P.origMats = P.meshes.map((m) => m.material);
    P.honeyMat = new B.StandardMaterial("honeyBody", scene);
    P.honeyMat.diffuseColor = new B.Color3(0.02, 0.015, 0.03); P.honeyMat.specularColor = new B.Color3(1, 1, 1); P.honeyMat.specularPower = 40;
    P.honeyMat.emissiveColor = new B.Color3(0.015, 0.015, 0.015);
    P.loaded = true;
    return true;
  };

  function buildFallback(scene) {
    const cap = B.MeshBuilder.CreateCapsule("fallbackPlayer", { height: CFG.characterHeight, radius: 0.3 }, scene);
    cap.parent = P.facing; cap.position.y = CFG.characterHeight / 2;
    const m = new B.StandardMaterial("fb", scene); m.diffuseColor = new B.Color3(0.8, 0.2, 0.3); cap.material = m;
    if (A.shadow) A.shadow.addShadowCaster(cap);
  }

  /* ---------- Reproducción ----------
     play(nombre, {loop, speed, from, to, at, fade}) cambia de clip con un fundido cruzado (crossfade) de `fade`
     segundos. La mezcla usa pesos y avanza por tiempo real (P.update), así se ve igual a cualquier FPS.
       from / to : fotogramas (60 por segundo) que se usan del clip → permite recortar partes que no sirven.
       at        : fotograma desde el que empieza.
     Si se vuelve a pedir el mismo clip (con el mismo rango) solo se actualiza su velocidad. */
  P.play = function (name, opt) {
    if (!P.hasAnims) return;
    opt = opt || {};
    const g = P.groups[name];
    if (!g) return;
    const from = opt.from !== undefined ? opt.from : g.from, to = opt.to !== undefined ? opt.to : g.to;
    const loop = !!opt.loop, speed = opt.speed || 1;
    const c = P.cur;
    if (!opt.force && c && c.g === g && c.from === from && c.to === to && c.loop === loop) { g.speedRatio = speed; return; }       // force: reiniciar el clip aunque ya esté sonando (ej. rodar dos veces seguidas)
    for (let i = P.active.length - 1; i >= 0; i--) if (P.active[i].g === g) { g.stop(); P.active.splice(i, 1); }
    const fade = opt.fade === undefined ? 0.15 : opt.fade;
    const e = { g, w: (fade > 0 && P.active.length) ? 0 : 1, from, to, loop, fade };
    g.start(loop, speed, from, to, false);
    if (opt.at !== undefined) g.goToFrame(opt.at);
    P.active.push(e);
    P.cur = e; P.current = g;
    applyWeights();
  };
  function applyWeights() { P.active.forEach((e) => e.g.setWeightForAllAnimatables(e.w)); }
  /* Avanza el fundido: el clip actual sube a 1 y los anteriores se reparten lo que queda hasta apagarse */
  P.update = function (dt) {
    const c = P.cur;
    if (!c) return;
    if (P.active.length < 2) { if (c.w !== 1) { c.w = 1; applyWeights(); } return; }
    c.w = c.fade > 0 ? Math.min(1, c.w + dt / c.fade) : 1;
    const others = P.active.filter((e) => e !== c);
    const sum = others.reduce((a, e) => a + e.w, 0), left = 1 - c.w;
    others.forEach((e) => { e.w = sum > 1e-6 ? e.w * left / sum : 0; });
    if (c.w >= 1) { others.forEach((e) => e.g.stop()); P.active = [c]; }
    applyWeights();
  };
  /* ---- Pose sentada (trineo): se aplica sobre la animación, justo después de que se evalúa ----
     P.sit (0–1) dobla las piernas hacia adelante: muslo casi horizontal, rodilla doblada, pie apoyado.
     Los ángulos se miden en el mundo alrededor del eje "derecha" del personaje; el sentido se calibra solo
     (el modelo glTF llega espejado a Babylon) comprobando que la rodilla quede delante de la cadera. */
  P.sit = 0;
  const SIT = [["LeftUpLeg", -100], ["RightUpLeg", -100], ["LeftLeg", 50], ["RightLeg", 50], ["LeftFoot", 50], ["RightFoot", 50]];
  let sitSign = 1, sitCal = 0, fLocal = null;
  function chain(n) {                      // actualiza las matrices del nodo y sus padres (de arriba hacia abajo)
    const c = []; for (let x = n; x; x = x.parent) c.push(x);
    for (let i = c.length - 1; i >= 0; i--) c[i].computeWorldMatrix(true);
  }
  function fwdWorld() {                    // hacia dónde mira el personaje (horizontal)
    if (!fLocal) {
      const hd = P.byName["Head"], hf = P.byName["headfront"];
      if (!hd || !hf) return null;
      P.facing.computeWorldMatrix(true);
      const d = hf.getAbsolutePosition().subtract(hd.getAbsolutePosition());
      const inv = P.facing.getWorldMatrix().clone().invert();
      fLocal = B.Vector3.TransformNormal(d, inv); fLocal.y = 0; fLocal.normalize();
    }
    P.facing.computeWorldMatrix(true);
    const f = B.Vector3.TransformNormal(fLocal, P.facing.getWorldMatrix()); f.y = 0;
    return f.lengthSquared() > 1e-8 ? f.normalize() : null;
  }
  function sitPose() {
    if (!P.byName) return;
    const on = P.sit > 0.001;
    let axisW = null;
    if (on) { const f = fwdWorld(); if (f) axisW = B.Vector3.Cross(f, B.Vector3.Up()).normalize(); }   // eje "derecha" (sentido por calibrar)
    for (const [name, deg] of SIT) {
      const bone = P.byName[name];
      if (!bone || !bone.rotationQuaternion) continue;
      const cur = bone.rotationQuaternion;
      if (bone._sitOut && cur.equals(bone._sitOut)) cur.copyFrom(bone._sitBase);           // la animación no la tocó este cuadro: volver a la base
      else bone._sitBase = cur.clone();
      if (!on || !axisW) { bone._sitOut = null; continue; }
      chain(bone.parent);
      const pm = bone.parent.getWorldMatrix();
      const ax = B.Vector3.TransformNormal(axisW, pm.clone().invert()).normalize();          // eje en el espacio del padre
      const ang = deg * Math.PI / 180 * P.sit * sitSign * (pm.determinant() < 0 ? -1 : 1);   // el espejo invierte el sentido
      cur.copyFrom(B.Quaternion.RotationAxis(ax, ang).multiply(bone._sitBase));
      bone._sitOut = cur.clone();
    }
    if (on && axisW && P.sit > 0.6 && sitCal < 2) {                                         // calibración: la rodilla debe quedar adelante de la cadera
      const hip = P.byName["LeftUpLeg"], knee = P.byName["LeftLeg"], f = fwdWorld();
      if (hip && knee && f) {
        chain(knee);
        const d = knee.getAbsolutePosition().subtract(hip.getAbsolutePosition());
        if (d.x * f.x + d.z * f.z < 0) sitSign = -sitSign;
        sitCal++;
      }
    }
  }
  /* Cubre al personaje de miel negra (on = true) o le devuelve sus colores */
  P.setHoney = function (on) {
    if (!P.meshes || P.honey === on) return;
    P.honey = on;
    P.meshes.forEach((m, i) => { m.material = on ? P.honeyMat : P.origMats[i]; });
  };
  P.setHeight = function (h) { if (P.rawH) P.facing.scaling.setAll(h / P.rawH); };
  P.setSpeed = function (s) { if (P.current) P.current.speedRatio = s; };
  P.pause = function () { P.active.forEach((e) => e.g.pause()); };
  P.reset = function () { P.active.forEach((e) => e.g.stop()); P.active = []; P.cur = null; P.current = null; };
  P.setVisible = function (v) { P.root.setEnabled(v); };
})();
