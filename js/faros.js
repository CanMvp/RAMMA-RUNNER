/* Luces reales reutilizadas: faroles (PointLight) y trenes (SpotLight). Los focos son emisivos + Glow Layer. */
RUN.Faros = (function () {
  const B = BABYLON;
  const CONF = { high: [4, 2], med: [2, 1], low: [0, 1], vlow: [0, 0] };    // [faroles, trenes]
  let scene, level = "high", tick = 0;
  const lamps = [], spots = [], clamp = (v) => Math.max(0, Math.min(1, v));
  function apply() {
    const [nl, ns] = CONF[level] || CONF.high;
    lamps.forEach((l, i) => l.setEnabled(i < nl)); spots.forEach((l, i) => l.setEnabled(i < ns));
    scene.materials.forEach((m) => { if (m.getClassName() === "StandardMaterial" && !m.disableLighting || /^wet(Track|Pave|Back)$/.test(m.name)) m.maxSimultaneousLights = 8; });
    ["neonL0", "neonL1"].forEach((n) => { const l = scene.getLightByName(n); if (l) l.setEnabled(false); });
    const hero = RUN.Player.root ? RUN.Player.root.getChildMeshes() : [];     // las luces de relleno quedan solo para el personaje
    ["lantern", "bounce"].forEach((n) => { const l = scene.getLightByName(n); if (l && hero.length) l.includedOnlyMeshes = hero; });
  }
  function update() {
    if (tick++ % 60 === 0) apply();
    const posts = [], trains = [];
    for (const c of RUN.World.chunks) {
      if (!c.root.isEnabled()) continue;
      const z0 = c.root.position.z;
      for (const s of [-1, 1]) for (let z = s > 0 ? 7 : 0.5; z < RUN.Faros.len; z += 14) if (z0 + z > -6 && z0 + z < 34) posts.push({ x: s * 3.7, z: z0 + z });
      for (const o of c.obstacles) if (o.alive !== false && /^ob:train/.test(o.it.root.name)) { const z = z0 + o.z - 4.6; if (z > -2 && z < 75) trains.push({ x: o.x, z }); }
    }
    posts.sort((a, b) => a.z - b.z); trains.sort((a, b) => a.z - b.z);
    lamps.forEach((l, i) => {
      const p = posts[i];
      if (p) l.position.set(p.x, 5.9, p.z);
      l.intensity = p ? 1.7 * clamp((p.z + 6) / 5) * clamp((27 - p.z) / 8) : 0;    // entra y sale de forma gradual
    });
    spots.forEach((l, i) => {
      const t = trains[i];
      if (t) l.position.set(t.x, 1.1, t.z - 0.15);
      l.intensity = t ? 4 * clamp((75 - t.z) / 15) : 0;
    });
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
      scene.onBeforeRenderObservable.add(update);
    },
    level(l) { level = l; if (scene) apply(); }
  };
})();
