/* Luces reales reutilizadas: faroles (PointLight) y trenes (SpotLight). Los focos son emisivos + Glow Layer. */
RUN.Faros = (function () {
  const B = BABYLON;
  const CONF = { high: [4, 2], med: [2, 1], low: [0, 1], vlow: [0, 0] };    // [faroles, trenes]
  let scene, level = "high", heroDirty = true;
  const lamps = [], spots = [], clamp = (v) => Math.max(0, Math.min(1, v));
  const WET = /^wet(Track|Pave|Back)$/;
  // cuántos de cada uno se usan en la pasada: se eligen los más cercanos sin crear listas ni objetos nuevos por cuadro
  const NP = 4, NT = 2, pz = new Float32Array(NP), px = new Float32Array(NP), tz = new Float32Array(NT), tx = new Float32Array(NT);
  let np = 0, nt = 0;
  const isTrain = (root) => root._rrTrain === undefined ? (root._rrTrain = root.name.startsWith("ob:train")) : root._rrTrain;   // el nombre del nodo no cambia: se evalúa una sola vez
  function tune(m) {                                   // máximo de luces simultáneas por material (se llama una vez por material, no cada 60 cuadros)
    if (m.getClassName() === "StandardMaterial" && !m.disableLighting || WET.test(m.name)) m.maxSimultaneousLights = 8;
  }
  function hero() {                                    // las luces de relleno quedan solo para el personaje
    const root = RUN.Player.root; if (!root) return;
    const meshes = root.getChildMeshes();
    ["lantern", "bounce"].forEach((n) => { const l = scene.getLightByName(n); if (l && meshes.length) l.includedOnlyMeshes = meshes; });
    heroDirty = false;
  }
  function apply() {                                   // solo al iniciar o al cambiar la calidad gráfica
    const [nl, ns] = CONF[level] || CONF.high;
    lamps.forEach((l, i) => l.setEnabled(i < nl)); spots.forEach((l, i) => l.setEnabled(i < ns));
    scene.materials.forEach(tune);
    ["neonL0", "neonL1"].forEach((n) => { const l = scene.getLightByName(n); if (l) l.setEnabled(false); });
    heroDirty = true;
  }
  function ins(zs, xs, n, z, x, cap) {                 // inserta (z, x) en una lista corta ordenada por z; devuelve el nuevo largo
    let i = n < cap ? n : cap - 1;
    if (n >= cap && z >= zs[i]) return n;
    while (i > 0 && zs[i - 1] > z) { zs[i] = zs[i - 1]; xs[i] = xs[i - 1]; i--; }
    zs[i] = z; xs[i] = x; return n < cap ? n + 1 : n;
  }
  function update() {
    if (heroDirty) hero();
    np = 0; nt = 0;
    const chunks = RUN.World.chunks, len = RUN.Faros.len;
    for (let ci = 0; ci < chunks.length; ci++) {
      const c = chunks[ci];
      if (!c.root.isEnabled()) continue;
      const z0 = c.root.position.z;
      for (let s = -1; s <= 1; s += 2) for (let z = s > 0 ? 7 : 0.5; z < len; z += 14) if (z0 + z > -6 && z0 + z < 34) np = ins(pz, px, np, z0 + z, s * 3.7, NP);
      const obs = c.obstacles;
      for (let k = 0; k < obs.length; k++) { const o = obs[k]; if (o.alive !== false && isTrain(o.it.root)) { const z = z0 + o.z - 4.6; if (z > -2 && z < 75) nt = ins(tz, tx, nt, z, o.x, NT); } }
    }
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i], has = i < np;
      if (has) l.position.set(px[i], 5.9, pz[i]);
      l.intensity = has ? 1.7 * clamp((pz[i] + 6) / 5) * clamp((27 - pz[i]) / 8) : 0;    // entra y sale de forma gradual
    }
    for (let i = 0; i < spots.length; i++) {
      const l = spots[i], has = i < nt;
      if (has) l.position.set(tx[i], 1.1, tz[i] - 0.15);
      l.intensity = has ? 4 * clamp((75 - tz[i]) / 15) : 0;
    }
  }
  return {
    len: 0,
    init(sc, len) {
      scene = sc; this.len = len;
      for (let i = 0; i < 4; i++) {
        const l = new B.PointLight("farol" + i, new B.Vector3(0, 5.9, -50), scene);
        l.diffuse = B.Color3.FromHexString("#ffc079"); l.specular = l.diffuse.clone(); l.range = 19; l.intensity = 0; lamps.push(l);
      }
      for (let i = 0; i < 2; i++) {
        const l = new B.SpotLight("faro" + i, new B.Vector3(0, 1.1, -50), new B.Vector3(0, -0.14, -1).normalize(), 1.1, 5, scene);
        l.diffuse = B.Color3.FromHexString("#fff0d2"); l.specular = l.diffuse.scale(0.6); l.range = 34; l.intensity = 0; spots.push(l);
      }
      scene.onNewMaterialAddedObservable.add(tune);                       // los materiales que se crean después reciben la misma configuración
      scene.onNewMeshAddedObservable.add(() => { heroDirty = true; });   // si aparece una malla nueva, se vuelve a armar la lista del personaje (una vez)
      apply();
      scene.onBeforeRenderObservable.add(update);
    },
    level(l) { level = l; if (scene) apply(); }
  };
})();
