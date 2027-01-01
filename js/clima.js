/* Clima y hora del día. Cada partida arranca con una combinación al azar (noche despejada, nevada fuerte, niebla, lluvia, amanecer,
   atardecer...) y cada ~50 s jugados pasa suavemente a otra. Solo cambia luces, niebla, cielo y partículas: no toca la jugabilidad.
   El menú siempre usa la noche de siempre. Para desactivarlo: weather: false en js/config.js. */
RUN.Clima = (function () {
  const B = BABYLON, C3 = (h) => B.Color3.FromHexString(h);
  const NUM = ["fs", "fe", "hemi", "moon", "sv", "mv", "moonY", "moonS", "haloA", "haze", "glow", "snow", "rain"];
  const COL = ["fog", "zen", "hc", "gc", "ml", "moonC", "haloC"];
  const mk = (o) => { const p = Object.assign({}, BASE, o); COL.forEach((k) => { p[k] = typeof p[k] === "string" ? C3(p[k]) : p[k]; }); return p; };
  const BASE = { fog: "#2a1e50", zen: "#05030f", fs: 42, fe: 215, hemi: 0.62, hc: "#c2b8ff", gc: "#594a68", ml: "#a9bfff", moon: 0.8, sv: 1, mv: 1,
    moonC: "#fff6dc", moonY: 70, moonS: 1, haloC: "#8fa8e8", haloA: 0.12, haze: 0.35, glow: 0.65, snow: 0, rain: 0 };
  const P = {
    noche:     mk({}),
    nevada:    mk({ fog: "#3a3560", fs: 18, fe: 135, hemi: 0.72, hc: "#cfc8ff", moon: 0.5, sv: 0.35, mv: 0.3, haze: 0.18, snow: 1500 }),
    niebla:    mk({ fog: "#454872", fs: 6, fe: 92, hemi: 0.74, hc: "#c8c8f0", gc: "#555a78", moon: 0.45, sv: 0.15, mv: 0.22, haze: 0.08, haloA: 0.05, glow: 0.8 }),
    lluvia:    mk({ fog: "#1f2a44", fs: 22, fe: 150, hemi: 0.5, hc: "#9fb0d8", gc: "#3a4560", ml: "#8fa6d8", moon: 0.3, sv: 0.12, mv: 0.12, haze: 0.14, glow: 0.8, rain: 2400 }),
    amanecer:  mk({ fog: "#c98a78", zen: "#3b4a86", fs: 50, fe: 235, hemi: 0.98, hc: "#ffd9c4", gc: "#6b5a6e", ml: "#ffc08f", moon: 0.7, sv: 0, mv: 1, moonC: "#ffdca0", moonY: 16, moonS: 1.8, haloC: "#ffa56a", haloA: 0.32, haze: 0.2, glow: 0.5 }),
    nieblaAm:  mk({ fog: "#cdb0a4", zen: "#6d78a8", fs: 8, fe: 105, hemi: 1.02, hc: "#ffe3d2", gc: "#756a78", ml: "#ffd9b8", moon: 0.5, sv: 0, mv: 0.55, moonC: "#ffe6c0", moonY: 22, moonS: 1.6, haloC: "#ffc9a0", haloA: 0.2, haze: 0.06, glow: 0.45 }),
    nevadaAm:  mk({ fog: "#b88e92", zen: "#4a5590", fs: 22, fe: 160, hemi: 0.95, hc: "#ffdcd0", gc: "#665a72", ml: "#ffc9a0", moon: 0.6, sv: 0, mv: 0.7, moonC: "#ffdca0", moonY: 18, moonS: 1.6, haloC: "#ffa56a", haloA: 0.25, haze: 0.12, glow: 0.5, snow: 900 }),
    atardecer: mk({ fog: "#8c4a78", zen: "#1d1f5a", fs: 45, fe: 225, hemi: 0.82, hc: "#ffc4d6", gc: "#5a4466", ml: "#ff9a78", moon: 0.65, sv: 0.15, mv: 1, moonC: "#ffb070", moonY: 24, moonS: 1.5, haloC: "#ff7a9a", haloA: 0.3, haze: 0.25, glow: 0.55 })
  };
  const W = [["noche", 3], ["nevada", 2], ["niebla", 2], ["lluvia", 2], ["amanecer", 2], ["nieblaAm", 1], ["nevadaAm", 1], ["atardecer", 2]];
  const cur = mk({}), from = mk({}), to = mk({});
  let name = "noche", t = 1, dur = 1, hold = 0, env = null, rain = null, snow = null, lastSpd = -1, on = true;

  function pick(not) {
    const L = W.filter((w) => w[0] !== not); let r = Math.random() * L.reduce((a, w) => a + w[1], 0);
    for (const w of L) { r -= w[1]; if (r <= 0) return w[0]; }
    return L[0][0];
  }
  function copy(d, s) { NUM.forEach((k) => (d[k] = s[k])); COL.forEach((k) => d[k].copyFrom(s[k])); }
  function lerp(a, b, k) {
    NUM.forEach((n) => (cur[n] = a[n] + (b[n] - a[n]) * k));
    COL.forEach((n) => B.Color3.LerpToRef(a[n], b[n], k, cur[n]));
  }

  function makeParticles(scene, A) {
    const lite = A.lite;
    const emit = (nm, cap) => {
      const e = new B.TransformNode(nm + "Em", scene), s = new B.ParticleSystem(nm, cap, scene);
      s.particleTexture = A.snowTexture(); s.emitter = e;
      s.createBoxEmitter(new B.Vector3(-0.3, -1, -1), new B.Vector3(0.3, -1, -1), new B.Vector3(-22, 0, -14), new B.Vector3(22, 0, 100));
      s.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; s.updateSpeed = 0.016; s.emitRate = 0;
      e.position.set(0, 14, 0);
      return { e, s };
    };
    const R = emit("rainFx", lite ? 1400 : 3200), r = R.s;
    r.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
    r.minSize = r.maxSize = 1; r.minScaleX = 0.035; r.maxScaleX = 0.06; r.minScaleY = 1.0; r.maxScaleY = 1.7;
    r.minLifeTime = 0.5; r.maxLifeTime = 0.6; r.minEmitPower = 26; r.maxEmitPower = 32;
    r.color1 = new B.Color4(0.75, 0.85, 1, 0.42); r.color2 = new B.Color4(0.6, 0.72, 0.95, 0.28); r.colorDead = new B.Color4(0.6, 0.7, 0.9, 0);
    r.start();
    const S = emit("snowFx", lite ? 3000 : 9000), s = S.s;
    s.minSize = 0.07; s.maxSize = 0.2; s.minLifeTime = 4.4; s.maxLifeTime = 5; s.minEmitPower = 1; s.maxEmitPower = 1;
    s.minAngularSpeed = 0; s.maxAngularSpeed = 1;
    s.color1 = new B.Color4(1, 1, 1, 0.95); s.color2 = new B.Color4(0.8, 0.9, 1, 0.7); s.colorDead = new B.Color4(1, 1, 1, 0);
    s.preWarmCycles = 0; s.start();
    rain = R; snow = S;
  }

  function apply() {
    if (!env) return;
    const c = cur, e = env;
    e.scene.fogColor.copyFrom(c.fog); e.scene.clearColor.set(c.fog.r, c.fog.g, c.fog.b, 1);
    e.scene.fogStart = c.fs; e.scene.fogEnd = c.fe;
    e.hemi.intensity = c.hemi; e.hemi.diffuse.copyFrom(c.hc); e.hemi.groundColor.copyFrom(c.gc);
    e.moonLight.intensity = c.moon; e.moonLight.diffuse.copyFrom(c.ml);
    e.sky.visibility = c.sv; e.moon.visibility = c.mv; e.halo.visibility = c.mv;
    e.moon.material.emissiveColor.copyFrom(c.moonC); e.halo.material.emissiveColor.copyFrom(c.haloC); e.halo.material.alpha = c.haloA;
    e.moon.position.y = e.halo.position.y = c.moonY; e.moon.scaling.setAll(c.moonS); e.halo.scaling.setAll(c.moonS);
    if (e.glow) e.glow.intensity = c.glow;
    if (e.haze) e.haze.alpha = c.haze;
    if (e.ring) e.ring.material.emissiveColor.set(c.fog.r - BASE_FOG.r, c.fog.g - BASE_FOG.g, c.fog.b - BASE_FOG.b);   // el horizonte lejano toma el color de la niebla
    // degradado del cielo (solo cuando las estrellas no lo tapan del todo)
    const g = e.grad;
    if (c.sv < 0.995) {
      g.mesh.setEnabled(true);
      const ctx = g.tex.getContext(), gr = ctx.createLinearGradient(0, 0, 0, 128);
      const hex = (k) => `rgb(${k.r * 255 | 0},${k.g * 255 | 0},${k.b * 255 | 0})`;
      gr.addColorStop(0, hex(c.zen)); gr.addColorStop(0.27, hex(c.zen)); gr.addColorStop(0.5, hex(c.fog)); gr.addColorStop(1, hex(c.fog));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 4, 128); g.tex.update();
    } else g.mesh.setEnabled(false);
    rain.s.emitRate = c.rain * (env.lite ? 0.55 : 1); snow.s.emitRate = c.snow * (env.lite ? 0.4 : 1);
  }
  const BASE_FOG = BASE.fog = C3(BASE.fog);

  function speed(sp) {
    sp = Math.round(sp);
    if (sp === lastSpd) return; lastSpd = sp;
    const z = -sp;
    rain.s.particleEmitterType.direction1.set(-0.03, -1, z / 29); rain.s.particleEmitterType.direction2.set(0.03, -1, z / 29);
    snow.s.particleEmitterType.direction1.set(-0.5, -3.4, z); snow.s.particleEmitterType.direction2.set(0.5, -2.6, z);
  }

  return {
    names: () => Object.keys(P),
    current: () => name,
    init(o) {
      env = o; env.lite = o.A.lite;
      makePatch(o);
      makeParticles(o.scene, o.A);
      copy(cur, P.noche); copy(from, P.noche); copy(to, P.noche); apply(); speed(0);
    },
    /* menu=true: noche de siempre; si no, clima al azar para la partida */
    reset(menu) {
      if (!env) return;
      name = menu || RUN.CONFIG.weather === false ? "noche" : pick(null);
      copy(cur, P[name]); copy(from, P[name]); copy(to, P[name]); t = dur = 1; hold = 38 + Math.random() * 30;
      apply();
    },
    force(n) { if (!P[n]) return; name = n; copy(from, cur); copy(to, P[n]); t = 0; dur = 0.01; hold = 1e9; },
    update(dt, spd) {
      if (!env) return;
      speed(spd);
      if (t >= 1) {
        if (RUN.CONFIG.weather === false) return;
        if ((hold -= dt) > 0) return;
        const nx = pick(name); name = nx; copy(from, cur); copy(to, P[nx]); t = 0; dur = 9 + Math.random() * 4; hold = 40 + Math.random() * 35;
      }
      t = Math.min(1, t + dt / dur);
      const k = t * t * (3 - 2 * t);
      lerp(from, to, k); apply();
    }
  };

  /* Piezas del cielo que no existían: degradado detrás de las estrellas */
  function makePatch(o) {
    const scene = o.scene, tex = new B.DynamicTexture("skyGradT", { width: 4, height: 128 }, scene, false);
    const m = new B.StandardMaterial("skyGradM", scene);
    m.disableLighting = true; m.fogEnabled = false; m.backFaceCulling = false; m.disableDepthWrite = true; m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black();
    m.emissiveTexture = tex; tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    const mesh = B.MeshBuilder.CreateSphere("skyGrad", { diameter: 590, segments: 10 }, scene);
    mesh.material = m; mesh.infiniteDistance = true; mesh.isPickable = false; mesh.setEnabled(false);
    if (o.glow) o.glow.addExcludedMesh(mesh);
    o.grad = { mesh, tex };
    o.ring = scene.getMeshByName("skyline");
    const hz = scene.getMaterialByName("hazeM");
    o.haze = hz;
    o.halo = o.moonHalo;
  }
})();
