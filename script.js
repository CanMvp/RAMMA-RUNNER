/* ==========================================================================
   script.js — Punto de entrada: escena de ciudad de noche, luces, cámara,
   menú inicial, entrada, bucle de juego, puntuación e interfaz.
   Orden de carga (ver index.html): config.js → assets.js → world.js →
   player.js → script.js
   ========================================================================== */
(function () {
  "use strict";
  if (typeof BABYLON === "undefined") { window.RUN_fail && window.RUN_fail("No se pudo cargar Babylon.js (¿sin conexión a internet?)."); return; }
  const B = BABYLON, CFG = RUN.CONFIG;

  /* ------------------------------ DOM ------------------------------ */
  const $ = (id) => document.getElementById(id);
  const ui = {
    hud: $("hud"), score: $("scoreValue"), coins: $("coinValue"), mute: $("settingsBtn"),
    start: $("startScreen"), totalCoins: $("totalCoins"), rankBtn: $("rankBtn"), rankScreen: $("rankScreen"), rankList: $("rankList"), rankClose: $("rankClose"), submitBox: $("submitBox"), sendBtn: $("sendBtn"), submitMsg: $("submitMsg"), finalTotal: $("finalTotal"), over: $("gameOverScreen"), play: $("playBtn"), retry: $("retryBtn"),
    flyUI: $("flyUI"), flyFill: $("flyFill"), flyTime: $("flyTime"), flyBar: $("flyBar"), flyBanner: $("flyBanner"), upBarsS: $("upBarsS"), upTimeS: $("upTimeS"), upBuyS: $("upBuyS"), powerUI: $("powerUI"), powerFill: $("powerFill"), powerTime: $("powerTime"), powerBar: $("powerBar"), banner: $("immortalBanner"), dblUI: $("doubleUI"), dblBanner: $("doubleBanner"), dblBar: $("doubleBar"), dblFill: $("doubleFill"), dblTime: $("doubleTime"), glassUI: $("glassUI"), glassBanner: $("glassBanner"), glassBar: $("glassBar"), glassFill: $("glassFill"), glassTime: $("glassTime"), magUI: $("magnetUI"), magBanner: $("magnetBanner"), magBar: $("magnetBar"), magFill: $("magnetFill"), magTime: $("magnetTime"), upBarsM: $("upBarsM"), upTimeM: $("upTimeM"), upBuyM: $("upBuyM"), misBtn: $("misBtn"), streakBox: $("streakBox"), again: $("againBtn"), newBest: $("newBest"), misScreen: $("misScreen"), misList: $("misList"), misClose: $("misClose"), tutScreen: $("tutScreen"), tutGo: $("tutGo"), hitFlash: $("hitFlash"), upBarsG: $("upBarsG"), upTimeG: $("upTimeG"), upBuyG: $("upBuyG"), upBarsP: $("upBarsP"), upTimeP: $("upTimeP"), upBuyP: $("upBuyP"),
    lootScreen: $("lootScreen"), lootN: $("lootN"), lootReward: $("lootReward"), lootAmt: $("lootAmt"), lootHint: $("lootHint"), lootFlash: $("lootFlash"), boxPill: $("boxPill"), boxValue: $("boxValue"),
    upBtn: $("upBtn"), upScreen: $("upgradeScreen"), upBars: $("upBars"), upTime: $("upTime"), upBuy: $("upBuy"), upCoins: $("upCoins"), upClose: $("upClose"), helpBtn: $("helpBtn"), helpScreen: $("helpScreen"), helpClose: $("helpClose"),
    pause: $("pauseScreen"), pauseBtn: $("pauseBtn"), resumeBtn: $("resumeBtn"),
    fScore: $("finalScore"), fCoins: $("finalCoins"), best: $("bestScore"), warn: $("loadWarning"), fade: $("fade")
  };

  /* ------------------------------ Motor y escena ------------------------------ */
  const canvas = $("renderCanvas");
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, antialias: true, powerPreference: "high-performance" });
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, CFG.maxPixelRatio || 1));   // imagen nítida en pantallas de alta densidad
  const scene = new B.Scene(engine);
  const NIGHT = B.Color3.FromHexString("#261a48");
  scene.clearColor = NIGHT.toColor4(1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR;
  scene.fogColor = NIGHT; scene.fogStart = 55; scene.fogEnd = 230;
  // Descarte de lo que está fuera de pantalla solo con esfera envolvente (más barato que esfera + caja, mismo resultado visible)
  scene.onNewMeshAddedObservable.add((m) => { m.cullingStrategy = B.AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY; });
  scene.skipPointerMovePicking = true; scene.skipPointerDownPicking = true; scene.skipPointerUpPicking = true;   // no se usa el picking de Babylon: ahorra rayos contra todos los meshes

  /* Luces nocturnas: ambiente azul tenue + luna (con sombras) + farol cálido que sigue al jugador */
  const hemi = new B.HemisphericLight("hemi", new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.62; hemi.diffuse = B.Color3.FromHexString("#9db3ff"); hemi.groundColor = B.Color3.FromHexString("#2a3150");
  const moonLight = new B.DirectionalLight("moonLight", new B.Vector3(0.35, -1, 0.45).normalize(), scene);
  moonLight.intensity = 0.8; moonLight.diffuse = B.Color3.FromHexString("#a9bfff");
  moonLight.autoUpdateExtends = false; moonLight.autoCalcShadowZBounds = false;
  moonLight.position = new B.Vector3(0, 0, 15).subtract(moonLight.direction.scale(45));
  moonLight.shadowFrustumSize = 70; moonLight.shadowMinZ = 1; moonLight.shadowMaxZ = 110;
  const lantern = new B.PointLight("lantern", new B.Vector3(0, 3.2, -2.5), scene);
  lantern.diffuse = B.Color3.FromHexString("#ffc27a"); lantern.specular = new B.Color3(0.3, 0.25, 0.2); lantern.intensity = 0.7; lantern.range = 22;

  const camera = new B.FreeCamera("cam", new B.Vector3(0, 4.6, -8.5), scene);
  /* Sombras: mapa de sombras en cascadas (CSM, necesita WebGL2): 3 cascadas que dan sombras nítidas cerca del jugador y se estiran hacia lejos.
     Si el dispositivo no lo soporta se usa el mapa de sombras simple de siempre. */
  let shadow = null, csm = false;
  if (B.CascadedShadowGenerator && engine.webGLVersion > 1) {
    try {
      shadow = new B.CascadedShadowGenerator(2048, moonLight, undefined, camera);
      shadow.numCascades = 3; shadow.lambda = 0.78; shadow.shadowMaxZ = 110; shadow.stabilizeCascades = true;
      shadow.cascadeBlendPercentage = 0.12; shadow.autoCalcDepthBounds = false; shadow.depthClamp = true;
      shadow.usePercentageCloserFiltering = true; shadow.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
      shadow.bias = 0.004; shadow.normalBias = 0.03; shadow.setDarkness(0.3);
      csm = true;
    } catch (e) { console.warn("[Ramma Runner] CSM no disponible, uso sombras simples", e); shadow = null; csm = false; }
  }
  if (!shadow) {
    shadow = new B.ShadowGenerator(2048, moonLight);
    shadow.usePercentageCloserFiltering = true;
    shadow.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;   // sombras de bordes más suaves
    shadow.bias = 0.002; shadow.normalBias = 0.02; shadow.setDarkness(0.3);
  }

  /* Luz de rebote (GI falso): luz cálida muy suave que viaja hacia adelante y arriba. Ilumina las caras que miran a la cámara
     (frentes de obstáculos y trenes, la espalda de Ramma) como si rebotara en el asfalto iluminado por los faroles. Sin sombras ni brillo. */
  const bounce = new B.DirectionalLight("bounce", new B.Vector3(0, 0.42, 1).normalize(), scene);
  bounce.diffuse = B.Color3.FromHexString("#ff9a5a"); bounce.specular = B.Color3.Black(); bounce.intensity = 0.2;

  /* Assets + mundo */
  RUN.assets.shadow = shadow;
  RUN.assets.init(scene);
  const A = RUN.assets;

  /* Cielo con estrellas + luna */
  const skyMat = new B.StandardMaterial("skyMat", scene);
  skyMat.emissiveTexture = A.texSky; skyMat.diffuseColor = B.Color3.Black(); skyMat.specularColor = B.Color3.Black();
  skyMat.disableLighting = true; skyMat.backFaceCulling = false; skyMat.fogEnabled = false;
  const sky = B.MeshBuilder.CreateSphere("sky", { diameter: 600, segments: 12 }, scene);
  sky.material = skyMat; sky.infiniteDistance = true; sky.isPickable = false;
  function moonDisc(name, radius, color, alpha) {
    const d = B.MeshBuilder.CreateDisc(name, { radius, tessellation: 48 }, scene);
    const m = new B.StandardMaterial(name + "Mat", scene);
    m.emissiveColor = B.Color3.FromHexString(color); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black();
    m.disableLighting = true; m.fogEnabled = false; m.alpha = alpha; m.backFaceCulling = false;
    d.material = m; d.infiniteDistance = true; d.isPickable = false; d.position.set(-10, 70, 220); d.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
    return d;
  }
  const moonHalo = moonDisc("moonHalo", 34, "#8fa8e8", 0.12);
  const moon = moonDisc("moon", 12, "#fff6dc", 1);

  const glow = new B.GlowLayer("glow", scene, { mainTextureFixedSize: 512, blurKernelSize: 32 });
  glow.intensity = 0.65;
  RUN.assets.glow = glow;   // models.js excluye los edificios pesados del efecto de brillo

  RUN.World.init();
  RUN.World.onTrainStart = () => { if (G.state === "playing") Sfx.horn(); };
  RUN.World.setVisible(false);
  const look = RUN.Neon.look(scene);
  RUN.Agua.apply(scene);
  RUN.Edif.apply(scene);
  RUN.Atmos.init(scene);
  RUN.Faros.init(scene, CFG.chunkLength);

  /* Cámara (tercera persona, sin controles del usuario) */
  camera.minZ = 0.2; camera.maxZ = 450; camera.fov = 0.95;
  const camLook = new B.Vector3(0, 1.5, 12);

  /* Efectos de imagen: suavizado de bordes (MSAA), contraste y gradación de color "cine" (sombras azules, luces cálidas).
     Calidad gráfica (menú de opciones): Alto / Medio / Bajo, o Auto (arranca en Alto y baja sola si el juego va lento). */
  let fxPipe = null;
  function buildFx() {
    if (fxPipe || CFG.postFx === false) return;
    try {
      fxPipe = new B.DefaultRenderingPipeline("fx", false, scene, [camera]);
      const ip = fxPipe.imageProcessing;
      ip.contrast = 1.1; ip.exposure = 1.38;
      ip.colorCurvesEnabled = true;
      const cc = new B.ColorCurves();
      cc.globalSaturation = 10; cc.shadowsHue = 226; cc.shadowsDensity = 36; cc.shadowsSaturation = 12; cc.highlightsHue = 36; cc.highlightsDensity = 28; cc.midtonesHue = 215; cc.midtonesDensity = 8;
      ip.colorCurves = cc;
    } catch (e) { console.warn("Efectos de imagen no disponibles:", e); fxPipe = null; }
  }
  function killFx() { if (fxPipe) { try { fxPipe.dispose(); } catch (e) {} fxPipe = null; } }
  /* Tres niveles de calidad (antes había cuatro; se quitó el más pesado, que daba muchos problemas):
       Alto  = el que antes se llamaba "Medio"     | Medio = el que antes se llamaba "Bajo" | Bajo = el que antes se llamaba "Muy bajo" */
  const GFX = {
    high: { ratio: 1.25, fx: true, msaa: false, grain: false, glow: true, shadow: true, far: 450, pbr: true, gi: true, map: 1024, cascades: 2, shadowZ: 90 },     // 2 cascadas: una pasada de sombras menos; el rango más corto mantiene nítido lo cercano
    med: { ratio: 1, fx: false, msaa: false, grain: false, glow: false, shadow: false, far: 450 },
    low: { ratio: 0.6, fx: false, msaa: false, grain: false, glow: false, shadow: false, far: 210 }      // resolución al 60 % y menos distancia de dibujo
  };
  const GFX_HINT = {
    auto: "Arranca en Alto y baja solo si el juego se traba.",
    high: "Brillos, sombras y relieve en las texturas, con bordes suavizados y resolución equilibrada.",
    med: "Liviano: sin efectos de imagen, brillos ni sombras. Ideal para celulares lentos.",
    low: "Lo más liviano posible: además, baja la resolución y se ve menos lejos. Para celulares muy lentos."
  };
  // celulares y tablets (puntero táctil): resolución limitada a 1.25 y otros ajustes propios (ver applyGfx)
  const MOBILE = (() => { try { return matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); } catch (e) { return false; } })();
  const autoStart = () => "high";
  let gfxPref = "auto", gfxLevel = "high";
  try { let g = localStorage.getItem("rr_gfx"); const OLD = { high: "high", med: "high", low: "med", vlow: "low" };      // preferencias guardadas con los 4 niveles anteriores (se convierten una sola vez)
    if (localStorage.getItem("rr_gfx_v") !== "2") { if (OLD[g]) { g = OLD[g]; localStorage.setItem("rr_gfx", g); } localStorage.setItem("rr_gfx_v", "2"); }
    if (g === "auto" || GFX[g]) gfxPref = g; } catch (e) {}
  function applyGfx(level) {
    gfxLevel = level; try { thawMats(); fzT = 2; } catch (e) {}
    look.setHigh(false);
    RUN.Faros.level(level);
    const q = GFX[level];
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, MOBILE ? Math.min(q.ratio, 1.25) : q.ratio));      // celular: nunca más de 1.25x (el buffer de 4 MSAA a 3x revienta la memoria)
    RUN.Sombras.level(level, scene, camera, shadow, killFx);
    if (q.fx) buildFx(); else killFx();
    RUN.Sombras.receivers();
    if (fxPipe) { fxPipe.bloomEnabled = false; fxPipe.bloomThreshold = 0.82; fxPipe.bloomWeight = 0.15; fxPipe.bloomScale = 0.4; fxPipe.bloomKernel = MOBILE ? 16 : 32; }
    if (fxPipe) {
      const ms = q.msaa && !MOBILE;                  // en celulares el suavizado es FXAA (MSAA x4 multiplica la memoria del buffer)
      fxPipe.samples = ms && engine.webGLVersion > 1 ? 4 : 1;
      fxPipe.fxaaEnabled = !ms || engine.webGLVersion <= 1;
      try { fxPipe.grainEnabled = q.grain && !MOBILE; if (q.grain) { fxPipe.grain.intensity = 5; fxPipe.grain.animated = true; } } catch (e) {}
    }
    camera.maxZ = MOBILE ? Math.min(q.far, 300) : q.far;   // la niebla ya tapa todo pasado ~230 m
    document.documentElement.classList.toggle("gfx-low", level === "low");      // en Bajo también se simplifica la interfaz (ver style.css)
    glow.isEnabled = q.glow;
    moonLight.shadowEnabled = q.shadow;
    try { const mp = MOBILE && q.map ? Math.min(q.map, 1024) : q.map, nc = MOBILE && q.cascades ? Math.min(q.cascades, 2) : q.cascades; if (csm && mp && shadow.mapSize !== mp) shadow.mapSize = mp; if (csm && nc && shadow.numCascades !== nc) shadow.numCascades = nc; shadow.shadowMaxZ = Math.min(MOBILE ? Math.min(q.shadowZ || 110, 70) : (q.shadowZ || 110), q.far); } catch (e) {}
    bounce.setEnabled(!!q.gi);
    try { RUN.assets.setPbr(!!q.pbr); } catch (e) { console.warn("[Ramma Runner] PBR", e); }      // relieve y brillo en las texturas: solo en Alto
  }
  function setGfxPref(p) {
    gfxPref = p; fxClock = 0; fxLow = 0;
    try { localStorage.setItem("rr_gfx", p); } catch (e) {}
    applyGfx(p === "auto" ? autoStart() : p);
  }
  let fxClock = 0, fxLow = 0;
  function fxWatch(dt) {           // se llama mientras se juega: en modo Auto baja la calidad si los cuadros por segundo son pocos
    if (gfxPref !== "auto" || gfxLevel === "low") return;
    fxClock += dt;
    if (fxClock < 2.5) return;
    fxClock = 0;
    fxLow = engine.getFps() < 34 ? fxLow + 1 : 0;
    if (fxLow < 2) return;
    fxLow = 0; applyGfx(gfxLevel === "high" ? "med" : "low");
  }
  applyGfx(gfxPref === "auto" ? autoStart() : gfxPref);

  /* Materiales congelados: una vez estables, Babylon deja de recalcular shaders/defines de cada material en cada cuadro (ahorra CPU, sobre todo en celulares).
     Se descongelan al cambiar la calidad gráfica, al cambiar el conjunto de luces encendidas y al volver al menú; se vuelven a congelar ~1.5 s después. */
  let fzT = 2, fzSig = "", fzOn = false;
  function thawMats() { if (!fzOn) return; fzOn = false; scene.materials.forEach((m) => { if (m._rrFz) { m._rrFz = false; try { m.unfreeze(); } catch (e) {} } }); }
  function freezeMats() {
    if (window.RR_NOFREEZE) return;
    const skip = new Set();
    scene.meshes.forEach((m) => { if (m.material && (m.visibility < 1 || m.hasInstances && m.visibility < 1)) skip.add(m.material); });
    fzOn = true;
    scene.materials.forEach((m) => {
      if (m.isFrozen || skip.has(m) || m.alpha < 1 || m.opacityTexture || !m.freeze || m.subMaterials || (m.needAlphaBlending && m.needAlphaBlending())) return;
      m._rrFz = true; try { m.freeze(); } catch (e) { m._rrFz = false; }
    });
  }
  function matWatch(dt) {
    let sg = scene.lights.length + ":"; for (const l of scene.lights) sg += l.isEnabled() ? 1 : 0;
    if (sg !== fzSig) { fzSig = sg; thawMats(); fzT = 1.5; return; }
    if (fzT > 0 && (fzT -= dt) <= 0) freezeMats();
  }

  /* ------------------------------ Escenario del menú (pared de ladrillos) ------------------------------ */
  const stage = new B.TransformNode("menuStage", scene);
  (function buildStage() {
    const tex = new B.Texture(CFG.menuBackground, scene);
    const mat = new B.StandardMaterial("brickMat", scene);
    mat.diffuseTexture = tex; mat.specularColor = new B.Color3(0.05, 0.05, 0.05); mat.emissiveColor = new B.Color3(0.16, 0.12, 0.12);
    const wall = B.MeshBuilder.CreatePlane("brickWall", { width: 13, height: 17 }, scene);      // más alto que antes (cubre pantallas verticales); la textura se repite para que los ladrillos queden del mismo tamaño
    tex.vScale = 17 / 7.3; tex.vOffset = -(17 / 7.3 - 1) / 2;
    wall.material = mat; wall.parent = stage; wall.position.set(0, 1.5, 1.8); wall.isPickable = false;
  })();
  stage.setEnabled(true);

  /* ------------------------------ Nieve ------------------------------ */
  const snowEmitter = new B.TransformNode("snowEmitter", scene);
  const snow = new B.ParticleSystem("snow", CFG.snowDensity > 0 ? 9000 : 1, scene);      // con densidad 0 no se reservan las 9000 partículas
  snow.particleTexture = A.snowTexture();
  snow.emitter = snowEmitter;
  snow.createBoxEmitter(new B.Vector3(-0.5, -3.4, 0), new B.Vector3(0.5, -2.6, 0), new B.Vector3(-1, 0, 0), new B.Vector3(1, 0, 0));
  snow.minSize = 0.07; snow.maxSize = 0.2;
  snow.color1 = new B.Color4(1, 1, 1, 0.95); snow.color2 = new B.Color4(0.8, 0.9, 1, 0.7); snow.colorDead = new B.Color4(1, 1, 1, 0);
  snow.minLifeTime = 4.4; snow.maxLifeTime = 5;
  snow.emitRate = CFG.snowDensity;
  snow.minEmitPower = 1; snow.maxEmitPower = 1;
  snow.minAngularSpeed = 0; snow.maxAngularSpeed = 1;
  snow.updateSpeed = 0.016;
  snow.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  snow.preWarmCycles = 40; snow.preWarmStepOffset = 5;
  if (CFG.snowDensity > 0) snow.start();
  let snowMul = 1;
  function setSnow(mode, speed) {
    const t = snow.particleEmitterType;
    if (mode === "menu") {
      snowEmitter.position.set(0, 6.5, -3);
      t.minEmitBox.set(-6, 0, 0); t.maxEmitBox.set(6, 0, 6.5);
      t.direction1.set(-0.3, -3.2, 0); t.direction2.set(0.3, -2.4, 0);
      snow.minLifeTime = 1.9; snow.maxLifeTime = 2.6; snow.emitRate = CFG.snowDensity * 0.25;
    } else {
      snowEmitter.position.set(0, 14, 0);
      t.minEmitBox.set(-24, 0, 0); t.maxEmitBox.set(24, 0, 120);
      const z = -speed;
      t.direction1.set(-0.5, -3.4, z); t.direction2.set(0.5, -2.6, z);
      snow.minLifeTime = 4.4; snow.maxLifeTime = 5; snow.emitRate = CFG.snowDensity * snowMul;
    }
  }
  setSnow("menu");

  /* ------------------------------ Audio (WebAudio, sin archivos) ------------------------------ */
  const readNum = (k, d) => { try { const v = parseFloat(localStorage.getItem(k)); return isFinite(v) ? RUN.clamp(v, 0, 1) : d; } catch (e) { return d; } };
  const Sfx = (function () {
    let ctx = null, muted = false, master = null, sfxVol = readNum("rr_vol_sfx", 1);
    try { muted = localStorage.getItem("rr_muted") === "1"; } catch (e) {}
    function ensure() {
      if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = sfxVol; master.connect(ctx.destination); } catch (e) { ctx = null; } }
      if (ctx && ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    function tone(f0, f1, dur, type, vol, delay) {
      if (muted || !ensure()) return;
      const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || "square"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
    }
    // "Whoosh": ruido filtrado con barrido de frecuencia (sonido de deslizarse/rodar)
    function whoosh() {
      if (muted || !ensure()) return;
      const dur = 0.42, t = ctx.currentTime, n = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.4;
      f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(380, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur);
    }
    return {
      unlock: ensure,
      context() { return ensure(); },
      coin() { tone(1319, 1319, 0.06, "triangle", 0.06); tone(1760, 1760, 0.2, "triangle", 0.06, 0.06); },   // "ting" de campanita
      jump() { tone(280, 640, 0.18, "triangle", 0.07); },
      slide() { whoosh(); },
      lane() { tone(500, 380, 0.06, "triangle", 0.03); },
      power() { tone(120, 90, 0.5, "sine", 0.12); tone(330, 990, 0.35, "triangle", 0.07, 0.05); tone(660, 1320, 0.45, "sine", 0.05, 0.2); },   // glup grave + brillo
      piano() { [523, 659, 784, 1047].forEach((f, i) => { tone(f, f, 0.45, "triangle", 0.07, i * 0.07); tone(f * 2, f * 2, 0.3, "sine", 0.025, i * 0.07); }); },   // arpegio de piano
      box() { tone(520, 1040, 0.12, "triangle", 0.07); tone(780, 1560, 0.25, "triangle", 0.06, 0.1); },
      shake() { tone(90, 70, 0.08, "square", 0.05); },
      open() { tone(110, 60, 0.45, "sawtooth", 0.06); [880, 1175, 1568, 2093].forEach((f, i) => tone(f, f, 0.3, "triangle", 0.06, 0.12 + i * 0.07)); },
      powerEnd() { tone(660, 160, 0.5, "triangle", 0.06); },
      horn() { tone(196, 188, 0.4, "sawtooth", 0.06); tone(247, 238, 0.4, "sawtooth", 0.045); },   // bocina del tren que arranca
      crash() { tone(160, 35, 0.5, "sawtooth", 0.12); tone(90, 30, 0.6, "square", 0.08); },
      toggle() { muted = !muted; try { localStorage.setItem("rr_muted", muted ? "1" : "0"); } catch (e) {} return muted; },
      get muted() { return muted; },
      get volume() { return sfxVol; },
      setVolume(v) { sfxVol = v; if (master) master.gain.value = v; try { localStorage.setItem("rr_vol_sfx", String(v)); } catch (e) {} }
    };
  })();
  /* ------------------------------ Música de fondo ------------------------------
     Reproduce las canciones de CFG.music en orden aleatorio (baraja y no repite hasta pasar por todas);
     cuando una termina, empieza otra sola. Arranca con el primer clic/tecla (los navegadores no permiten
     reproducir audio antes de que el usuario interactúe). */
  const Music = (function () {
    const list = CFG.music || [];
    let introPending = !!CFG.musicFirst, order = [], idx = 0, last = -1, el = null, playing = false, errors = 0, muted = Sfx.muted, userVol = readNum("rr_vol_music", CFG.musicVolume), curBase = CFG.musicVolume;
    let gainNode = null;
    // En iPhone/iPad el navegador ignora audio.volume (siempre suena al 100 %): por eso el volumen se aplica con WebAudio (un nodo de ganancia)
    const applyVol = () => { const v = muted ? 0 : RUN.clamp(curBase / CFG.musicVolume * userVol, 0, 1); if (gainNode) gainNode.gain.value = v; else if (el) el.volume = RUN.clamp(curBase / CFG.musicVolume * userVol, 0, 1); };
    function shuffle() {
      order = list.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (order.length > 1 && order[0] === last) { const t = order[0]; order[0] = order[order.length - 1]; order[order.length - 1] = t; }
      idx = 0;
    }
    let cur = "", hist = [], userPaused = false, initAt = 0; const subs = [];
    const emit = () => subs.forEach((f) => { try { f(); } catch (e) {} });
    function titleOf(src) {                                 // nombre para mostrar: CFG.musicTitles[ruta] o "Pista N" según el archivo
      const T = CFG.musicTitles || {}; if (T[src]) return T[src];
      const m = /pista-(\d+)\.[a-z0-9]+$/i.exec(src || ""); if (m) return "Pista " + m[1];
      return String(src || "").split("/").pop().replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
    }
    function playSrc(src) {
      cur = src; el.src = src; emit();
      const p = el.play();
      if (p && p.then) p.then(() => { playing = true; errors = 0; emit(); }).catch(() => { playing = false; emit(); });
    }
    function pickNext() {
      if (introPending) { introPending = false; last = -1; return CFG.musicFirst; }       // la canción de inicio siempre suena primero (una sola vez por visita)
      if (!list.length) return null;
      if (idx >= order.length) shuffle();
      last = order[idx++];
      return list[last];
    }
    function next(push) {
      const s = pickNext(); if (!s) return;
      if (push && cur) { hist.push(cur); if (hist.length > 30) hist.shift(); }
      playSrc(s);
    }
    function init() {
      if (el || (!list.length && !CFG.musicFirst)) return;
      el = new Audio(); el.preload = "auto"; el.muted = muted; initAt = Date.now();
      try {
        const ac = Sfx.context();
        if (ac && ac.createMediaElementSource) { const src = ac.createMediaElementSource(el); gainNode = ac.createGain(); src.connect(gainNode); gainNode.connect(ac.destination); el.volume = 1; }
      } catch (e) { gainNode = null; }
      applyVol();
      el.addEventListener("ended", () => next(true));
      el.addEventListener("play", emit); el.addEventListener("pause", emit);
      el.addEventListener("error", () => { console.warn("[Ramma Runner] No se pudo reproducir", cur); if (++errors <= list.length) next(false); else RUN.toast("No se pudo cargar la música", "warn"); });
      shuffle(); next(false);
    }
    return {
      start() { if (!el) init(); else if (!playing && el.paused && !userPaused) { const p = el.play(); if (p && p.then) p.then(() => (playing = true)).catch(() => {}); } },
      setMuted(m) { muted = m; if (el) el.muted = m; applyVol(); },       // con WebAudio el silencio se hace bajando la ganancia a 0 (en iPhone el.muted no alcanza)
      setVolume(v) { curBase = v; applyVol(); },                       // volumen "de escena" (normal / pausa), escalado por el volumen del jugador
      get userVolume() { return userVol; },
      get title() { return cur ? titleOf(cur) : ""; },
      get isPlaying() { return !!el && !el.paused; },
      onChange(f) { subs.push(f); },
      toggle() {                                                            // ⏯ pausar / reanudar (la pausa del jugador no se pisa con el arranque automático)
        if (!el) { init(); return; }
        if (Date.now() - initAt < 700) return;                              // el primer toque ya arrancó la música: no la pauses de inmediato
        if (el.paused) { userPaused = false; const p = el.play(); if (p && p.then) p.then(() => { playing = true; emit(); }).catch(() => {}); }
        else { userPaused = true; playing = false; el.pause(); }
      },
      skip() { if (!el) { init(); return; } userPaused = false; next(true); },        // ⏭ siguiente
      prev() {                                                              // ⏮ la canción anterior (si no hay, vuelve a empezar la actual)
        if (!el) { init(); return; }
        userPaused = false;
        if (hist.length) playSrc(hist.pop()); else { el.currentTime = 0; if (el.paused) el.play().catch(() => {}); }
      },
      setUserVolume(v) { userVol = v; applyVol(); try { localStorage.setItem("rr_vol_music", String(v)); } catch (e) {} }
    };
  })();
  // Primer gesto del usuario (clic, toque o tecla) → arranca la música
  ["pointerdown", "keydown"].forEach((ev) => window.addEventListener(ev, () => Music.start(), { passive: true }));

  /* ------------------------------ Menú de opciones (sonido y gráficos) ------------------------------ */
  const setUi = { scr: $("settingsScreen"), music: $("volMusic"), musicV: $("volMusicV"), sfx: $("volSfx"), sfxV: $("volSfxV"), mute: $("setMute"), seg: $("gfxSeg"), hint: $("gfxHint"), close: $("setClose") };
  let settingsOpen = false;
  function paintMute() { setUi.mute.textContent = Sfx.muted ? "🔇 Sonido desactivado (tocá para activar)" : "🔊 Sonido activado"; }
  function paintGfx() { [...setUi.seg.children].forEach((b) => b.classList.toggle("on", b.dataset.g === gfxPref)); setUi.hint.textContent = GFX_HINT[gfxPref]; }
  function toggleMute() { const m = Sfx.toggle(); Music.setMuted(m); paintMute(); RUN.toast && RUN.toast(m ? "Sonido desactivado" : "Sonido activado", "ok", 1200); }
  function openSettings() {
    if (settingsOpen) return;
    if (G.state === "playing" && !G.vs) pauseGame();      // en una partida normal se pausa (en 1v1 la carrera sigue)
    settingsOpen = true;
    setUi.music.value = Math.round(Music.userVolume * 100); setUi.musicV.textContent = setUi.music.value + "%";
    setUi.sfx.value = Math.round(Sfx.volume * 100); setUi.sfxV.textContent = setUi.sfx.value + "%";
    paintMute(); paintGfx();
    setUi.scr.classList.remove("hidden");
  }
  function closeSettings() { settingsOpen = false; setUi.scr.classList.add("hidden"); ui.mute.blur(); }
  ui.mute.addEventListener("click", () => { Sfx.unlock(); Music.start(); openSettings(); });
  setUi.close.addEventListener("click", closeSettings);
  setUi.scr.addEventListener("pointerdown", (e) => { if (e.target === setUi.scr) closeSettings(); });
  setUi.music.addEventListener("input", () => { setUi.musicV.textContent = setUi.music.value + "%"; Music.setUserVolume(setUi.music.value / 100); });
  let sfxTick = 0;
  setUi.sfx.addEventListener("input", () => { setUi.sfxV.textContent = setUi.sfx.value + "%"; Sfx.setVolume(setUi.sfx.value / 100); const n = performance.now(); if (n - sfxTick > 250) { sfxTick = n; Sfx.unlock(); Sfx.coin(); } });   // suena un "ting" mientras movés la barra
  setUi.sfx.addEventListener("change", () => { Sfx.unlock(); Sfx.coin(); });        // se escucha cómo quedó el volumen
  setUi.mute.addEventListener("click", toggleMute);
  setUi.seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setGfxPref(b.dataset.g); paintGfx(); } });

  /* ------------------------------ Estado del juego ------------------------------ */
  const G = {
    state: "menu",         // menu | playing | dead
    speed: 8, score: 0, coins: 0, best: 0, time: 0,
    lane: 1, x: 0, y: 0, vy: 0, grounded: true, airT: 0, landT: 0,
    sliding: false, slideT: 0, jumpBuf: 0, slideBuf: 0,
    deadT: 0, shake: 0, switching: false, vs: false, dist: 0,
    boxes: 0, fly: 0, flyT: 0, grace: 0, flyCam: 0, lootDone: false, smashed: 0, double: 0, glass: 0, magnet: 0, hitStop: 0, fovKick: 0, immortal: 0            // segundos de inmortalidad que quedan (poder de la miel negra)
  };
  try { G.best = parseInt(localStorage.getItem("rr_best") || "0", 10) || 0; } catch (e) {}
  /* Monedas totales acumuladas entre partidas (se guardan en el navegador) */
  G.totalCoins = 0;
  try { G.totalCoins = parseInt(localStorage.getItem("rr_coins") || "0", 10) || 0; } catch (e) {}
  function saveTotalCoins() { try { localStorage.setItem("rr_coins", String(G.totalCoins)); } catch (e) {} RUN.Account && RUN.Account.touch(); }
  function showTotalCoins() {
    const t = G.totalCoins.toLocaleString("es-AR");
    if (ui.totalCoins) ui.totalCoins.textContent = t;
    if (ui.finalTotal) ui.finalTotal.textContent = t;
  }

  function resetRun() {
    RUN.World.reset(); RUN.Sleigh.clearSky();
    Object.assign(G, { fly: 0, flyT: 0, grace: 0, flyCam: 0, speed: CFG.startSpeed, score: 0, coins: 0, time: 0, lane: 1, x: 0, y: 0, vy: 0, grounded: true, airT: 0, landT: 0, sliding: false, slideT: 0, jumpBuf: 0, slideBuf: 0, deadT: 0, shake: 0, immortal: 0, double: 0, glass: 0, magnet: 0, hitStop: 0, fovKick: 0, boxes: 0, lootDone: false, smashed: 0, dist: 0 });
    syncPower(); RUN.Player.setHoney && RUN.Player.setHoney(false); if (honeyAura) setAura(false);
    hudShown = { s: -1, c: -1 }; updateHud(); ui.boxPill.style.display = "none";
  }

  /* ------------------------------ Entrada ------------------------------ */
  function moveLane(d) {
    if (G.state !== "playing") return;
    const n = RUN.clamp(G.lane + d, 0, CFG.laneCount - 1);
    if (n !== G.lane) { G.lane = n; Sfx.lane(); }
  }
  function jump() {
    if (G.state !== "playing" || G.fly > 0) return;
    if (G.grounded) {
      G.vy = 4 * CFG.jumpHeight / CFG.jumpDuration; G.grounded = false; G.airT = 0; G.landT = 0; G.sliding = false; G.slideT = 0; Sfx.jump();
    } else G.jumpBuf = 0.15;
  }
  function slide() {
    if (G.state !== "playing" || G.fly > 0) return;
    if (!G.grounded) { G.vy = Math.min(G.vy, -26); G.slideBuf = 0.3; return; }   // caída rápida + rodar al aterrizar
    startSlide();
  }
  function startSlide() { G.rollDone = false; G.slideRestart = true; G.sliding = true; G.slideT = CFG.slideDuration; G.landT = 0; Sfx.slide(); }      // slideRestart: si ya estaba rodando, la animación vuelve a empezar

  const KEYS = {
    ArrowLeft: () => moveLane(-1), KeyA: () => moveLane(-1),
    ArrowRight: () => moveLane(1), KeyD: () => moveLane(1),
    ArrowUp: jump, KeyW: jump, Space: jump,
    ArrowDown: slide, KeyS: slide,
    KeyM: () => toggleMute(), KeyO: () => (settingsOpen ? closeSettings() : openSettings()),
    KeyP: () => togglePause(), Escape: () => togglePause()
  };
  window.addEventListener("keydown", (e) => {
    if (e.code === "Enter" && G.state === "dead" && !ui.over.classList.contains("hidden") && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) { e.preventDefault(); ui.again.click(); return; }
    if (settingsOpen) { if (e.code === "Escape" || e.code === "KeyO") { e.preventDefault(); closeSettings(); } return; }      // con las opciones abiertas, el teclado no mueve al personaje
    const f = KEYS[e.code];
    if (!f) return;
    e.preventDefault();
    if (e.repeat) return;
    Sfx.unlock();
    f();
  });
  /* Gestos táctiles: un deslizamiento = una sola acción (un carril, un salto o un agache). Se dispara apenas el dedo
     recorre ~28 px, sin esperar a soltar, y el gesto queda "usado" hasta levantar el dedo. */
  let tStart = null, lastSwipe = 0;
  const SWIPE = 28;
  canvas.style.touchAction = "none";      // (el atributo HTML touch-action no existe: sin esto el navegador del celular se queda con el gesto)
  canvas.addEventListener("pointerdown", (e) => { tStart = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  canvas.addEventListener("pointermove", (e) => {
    if (!tStart || tStart.used || e.pointerId !== tStart.id) return;
    const dx = e.clientX - tStart.x, dy = e.clientY - tStart.y;
    if (Math.hypot(dx, dy) < SWIPE) return;
    tStart.used = true;
    const now = performance.now(); if (now - lastSwipe < 120) return; lastSwipe = now;      // seguro extra: nunca dos acciones seguidas del mismo gesto
    Sfx.unlock();
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1); else (dy < 0 ? jump : slide)();
  });
  const endTouch = (e) => { if (!tStart || !e || e.pointerId === tStart.id) tStart = null; };
  canvas.addEventListener("pointerup", endTouch); canvas.addEventListener("pointercancel", endTouch);
  document.addEventListener("touchmove", (e) => { if (G.state === "playing" && !settingsOpen) e.preventDefault(); }, { passive: false });
  ["gesturestart", "gesturechange", "dblclick"].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target === canvas) e.preventDefault(); }));
  document.addEventListener("contextmenu", (e) => { if (e.target === canvas) e.preventDefault(); });

  /* ------------------------------ Efectos al agarrar / chocar ------------------------------ */
  /* Chispas: un solo sistema de partículas reutilizado (manualEmitCount); el color se fija al emitir. */
  const burstPS = (function () {
    const ps = new B.ParticleSystem("burst", 600, scene);
    ps.particleTexture = A.snowTexture(); ps.emitter = new B.Vector3(0, 1, 0);
    ps.minEmitBox = ps.maxEmitBox = new B.Vector3(0, 0, 0);
    ps.direction1 = new B.Vector3(-4, 1, -4); ps.direction2 = new B.Vector3(4, 6, 4);
    ps.minSize = 0.12; ps.maxSize = 0.34; ps.minLifeTime = 0.3; ps.maxLifeTime = 0.75;
    ps.emitRate = 0; ps.minEmitPower = 1; ps.maxEmitPower = 2.6; ps.gravity = new B.Vector3(0, -9, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ONEONE; ps.updateSpeed = 0.02;
    ps.start();
    return ps;
  })();
  const C4 = (h, a) => { const c = B.Color3.FromHexString(h); return new B.Color4(c.r, c.g, c.b, a === undefined ? 1 : a); };
  function burst(x, y, z, hex1, hex2, n) {
    if (gfxLevel === "low") return;                  // gráficos bajos: sin partículas
    burstPS.emitter.set(x, y, z);
    burstPS.color1 = C4(hex1); burstPS.color2 = C4(hex2); burstPS.colorDead = C4(hex2, 0);
    burstPS.manualEmitCount = Math.max(0, burstPS.manualEmitCount) + n;
  }
  /* Texto flotante sobre un punto 3D */
  function popAt(text, cls, pt) {
    const el = document.createElement("div"); el.className = "smashPop " + (cls || "gold"); el.textContent = text;
    let x = innerWidth / 2, y = innerHeight * 0.4;
    try {
      const cv = engine.getRenderingCanvas(), rw = engine.getRenderWidth(), rh = engine.getRenderHeight();
      const v = B.Vector3.Project(new B.Vector3(pt.x, pt.y + 0.6, pt.z), B.Matrix.IdentityReadOnly, scene.getTransformMatrix(), camera.viewport.toGlobal(rw, rh));
      if (v.z > 0 && v.z < 1) { const r = cv.getBoundingClientRect(); x = r.left + v.x * r.width / rw; y = r.top + v.y * r.height / rh; }
    } catch (e) {}
    x = Math.max(60, Math.min(innerWidth - 60, x)); y = Math.max(70, Math.min(innerHeight - 80, y));
    el.style.left = x + "px"; el.style.top = y + "px";
    document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
  const PICK = {
    honey:   { t: "¡INMORTAL!",    cls: "dark",  c1: "#222233", c2: "#ffffff" },
    piano:   { t: "¡PUNTOS x2!",   cls: "red",   c1: "#ff2230", c2: "#ffb0b6" },
    glasses: { t: "¡MONEDAS x2!",  cls: "white", c1: "#ffffff", c2: "#bcd6ff" },
    sleigh:  { t: "¡A VOLAR!",     cls: "gold",  c1: "#ffd34d", c2: "#ff3b2f" },
    magnet:  { t: "¡ATRAE MONEDAS!",   cls: "blue",  c1: "#1fb6ff", c2: "#c8f0ff" },
    box:     { t: "¡COFRE!",       cls: "gold",  c1: "#ffd34d", c2: "#ff9a2e" }
  };
  function pickFx(kind) {
    const k = PICK[kind];
    burst(G.x, G.y + 1.0, 0, k.c1, k.c2, kind === "box" ? 60 : 45);
    popAt(k.t, k.cls, { x: G.x, y: G.y + 1.6, z: 0 });
    if (gfxLevel !== "low") G.fovKick = 0.08;
    RUN.vibe(kind === "box" ? 40 : 28);
    if (kind !== "box") RUN.Daily.add("powers", 1);
  }
  function crashFx() {
    G.hitStop = 0.12; G.shake = 0.95; G.fovKick = 0.14; RUN.vibe([70, 40, 120]);
    burst(G.x, G.y + 1.0, 0, "#ffb347", "#ff3b2f", 70);
    burst(G.x, G.y + 1.0, 0, "#ffffff", "#ffe9a0", 30);
    ui.hitFlash.classList.remove("go"); void ui.hitFlash.offsetWidth; ui.hitFlash.classList.add("go");
  }

  /* ------------------------------ Ambiente fijo: ciudad de noche, despejada ------------------------------ */
  const CLEAR = { fog: "#2a1e50", fs: 42, fe: 215, hemi: 0.62, hc: "#c2b8ff", gc: "#594a68", ml: "#a9bfff", moon: 0.8, sky: "#000000", sv: 1, mv: 1 };
  ["fog", "hc", "gc", "ml", "sky"].forEach((k) => { CLEAR[k + "C"] = B.Color3.FromHexString(CLEAR[k]); });
  function applyFog() {
    const a = CLEAR;
    scene.fogColor.copyFrom(a.fogC); scene.clearColor.set(a.fogC.r, a.fogC.g, a.fogC.b, 1);
    scene.fogStart = a.fs; scene.fogEnd = a.fe;
    hemi.intensity = a.hemi; hemi.diffuse.copyFrom(a.hcC); hemi.groundColor.copyFrom(a.gcC);
    moonLight.intensity = a.moon; moonLight.diffuse.copyFrom(a.mlC);
    skyMat.emissiveColor.copyFrom(a.skyC);
    sky.visibility = a.sv; moon.visibility = moonHalo.visibility = a.mv;
  }
  function resetZone() { applyFog(); }
  function updateZone() {}

  /* ------------------------------ Poderes ------------------------------
     Miel negra: inmortal por CFG.honeyDuration s. El tiempo solo corre mientras se juega (la pausa lo congela).
     Cartel + barra se muestran solo mientras el poder está activo y se esconden al terminar. */
  /* "Brillo negro" del personaje: halo de humo/miel oscura que lo rodea (el brillo normal solo suma luz, no puede ser negro) */
  let honeyAura = null;
  function auraSystem() {
    if (honeyAura) return honeyAura;
    const tx = new B.DynamicTexture("auraTex", { width: 128, height: 128 }, scene, true), c = tx.getContext();
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, "rgba(0,0,0,0.9)"); g.addColorStop(0.5, "rgba(0,0,0,0.45)"); g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); tx.hasAlpha = true; tx.update();
    const ps = new B.ParticleSystem("honeyAura", 160, scene);
    ps.particleTexture = tx; ps.emitter = RUN.Player.root;
    ps.minEmitBox = new B.Vector3(-0.5, 0.1, -0.35); ps.maxEmitBox = new B.Vector3(0.5, 1.9, 0.35);
    ps.direction1 = new B.Vector3(-0.3, 0.3, -0.3); ps.direction2 = new B.Vector3(0.3, 1.0, 0.3);
    ps.minSize = 0.5; ps.maxSize = 1.1; ps.minLifeTime = 0.45; ps.maxLifeTime = 0.9; ps.emitRate = 90;
    ps.minEmitPower = 0.4; ps.maxEmitPower = 1.0; ps.gravity = new B.Vector3(0, 0.6, 0);
    ps.color1 = new B.Color4(0, 0, 0, 0.55); ps.color2 = new B.Color4(0.03, 0.03, 0.03, 0.4); ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    return (honeyAura = ps);
  }
  function setAura(on) { if (on && gfxLevel === "low") return; const ps = auraSystem(); if (on) { if (!ps.isStarted()) ps.start(); } else if (ps.isStarted()) ps.stop(); }
  /* Mejoras: cada nivel suma CFG.honeyStep segundos al poder (miel y piano usan los mismos valores y costos,
     pero cada uno tiene su propio nivel). El nivel se guarda en el navegador. */
  const MAXLV = CFG.honeyCosts.length;
  const lvLoad = (k) => { try { return RUN.clamp(parseInt(localStorage.getItem(k) || "0", 10) || 0, 0, MAXLV); } catch (e) { return 0; } };
  let honeyLv = lvLoad("rr_up_honey"), pianoLv = lvLoad("rr_up_piano"), glassLv = lvLoad("rr_up_glasses"), magnetLv = lvLoad("rr_up_magnet"), sleighLv = lvLoad("rr_up_sleigh");
  function honeyDur() { return CFG.honeyDuration + honeyLv * CFG.honeyStep; }
  function pianoDur() { return CFG.honeyDuration + pianoLv * CFG.honeyStep; }
  function glassDur() { return CFG.honeyDuration + glassLv * CFG.honeyStep; }
  function magnetDur() { return CFG.honeyDuration + magnetLv * CFG.honeyStep; }
  function sleighDur() { return CFG.honeyDuration + sleighLv * CFG.honeyStep; }       // mismo tiempo, mismas mejoras y mismos costos que los otros poderes
  let powerMax = honeyDur(), doubleMax = pianoDur(), glassMax = glassDur(), magnetMax = magnetDur(), flyMax = sleighDur();   // duración de la activación en curso (para la barra)
  function renderRow(lv, bars, timeEl, buyEl, dur, red) {
    bars.innerHTML = "";
    for (let i = 0; i < MAXLV; i++) { const d = document.createElement("div"); d.className = "upBar" + (i < lv ? " on" : "") + (red ? (typeof red === "string" ? " " + red : " red") : ""); bars.appendChild(d); }
    timeEl.textContent = dur + " s";
    if (lv >= MAXLV) { buyEl.textContent = "MÁX"; buyEl.disabled = true; }
    else {
      const cost = CFG.honeyCosts[lv];
      buyEl.innerHTML = '<span class="coinIcon"></span>' + cost.toLocaleString("es-AR");
      buyEl.disabled = G.totalCoins < cost;
    }
  }
  function renderUpgrades() {
    ui.upCoins.textContent = G.totalCoins.toLocaleString("es-AR");
    renderRow(honeyLv, ui.upBars, ui.upTime, ui.upBuy, honeyDur(), false);
    renderRow(pianoLv, ui.upBarsP, ui.upTimeP, ui.upBuyP, pianoDur(), true);
    renderRow(glassLv, ui.upBarsG, ui.upTimeG, ui.upBuyG, glassDur(), "white");
    renderRow(magnetLv, ui.upBarsM, ui.upTimeM, ui.upBuyM, magnetDur(), "blue");
    renderRow(sleighLv, ui.upBarsS, ui.upTimeS, ui.upBuyS, sleighDur(), "gold");
  }
  function buyUpgrade(which) {
    const lv = which === "sleigh" ? sleighLv : which === "piano" ? pianoLv : which === "glasses" ? glassLv : which === "magnet" ? magnetLv : honeyLv;
    if (lv >= MAXLV) return;
    const cost = CFG.honeyCosts[lv];
    if (G.totalCoins < cost) return;
    G.totalCoins -= cost; saveTotalCoins(); showTotalCoins();
    RUN.Account && RUN.Account.touch();
    if (which === "sleigh") { sleighLv++; try { localStorage.setItem("rr_up_sleigh", String(sleighLv)); } catch (e) {} }
    else if (which === "magnet") { magnetLv++; try { localStorage.setItem("rr_up_magnet", String(magnetLv)); } catch (e) {} }
    else if (which === "glasses") { glassLv++; try { localStorage.setItem("rr_up_glasses", String(glassLv)); } catch (e) {} }
    else if (which === "piano") { pianoLv++; try { localStorage.setItem("rr_up_piano", String(pianoLv)); } catch (e) {} }
    else { honeyLv++; try { localStorage.setItem("rr_up_honey", String(honeyLv)); } catch (e) {} }
    Sfx.power(); renderUpgrades();
  }
  ui.upBtn.addEventListener("click", () => { renderUpgrades(); ui.upScreen.classList.remove("hidden"); });
  ui.upClose.addEventListener("click", () => ui.upScreen.classList.add("hidden"));
  ui.helpBtn.addEventListener("click", () => ui.helpScreen.classList.remove("hidden"));
  ui.helpClose.addEventListener("click", () => ui.helpScreen.classList.add("hidden"));
  ui.upBuy.addEventListener("click", () => buyUpgrade("honey"));
  ui.upBuyP.addEventListener("click", () => buyUpgrade("piano"));
  ui.upBuyG.addEventListener("click", () => buyUpgrade("glasses"));
  ui.upBuyM.addEventListener("click", () => buyUpgrade("magnet"));
  ui.upBuyS.addEventListener("click", () => buyUpgrade("sleigh"));
  let powerShown = false, powerLow = false;
  function syncPower() {
    if (typeof syncDouble === "function") syncDouble();
    if (typeof syncGlass === "function") syncGlass();
    if (typeof syncMagnet === "function") syncMagnet();
    if (typeof syncFly === "function") syncFly();
    const on = G.immortal > 0 && G.state === "playing";
    if (on !== powerShown) {
      powerShown = on;
      ui.powerUI.classList.toggle("hidden", !on);
      if (on) { ui.banner.style.animation = "none"; void ui.banner.offsetWidth; ui.banner.style.animation = ""; }   // reinicia la entrada del cartel
    }
    if (!on) { if (powerLow) { powerLow = false; ui.powerBar.classList.remove("low"); } return; }
    const f = RUN.clamp(G.immortal / powerMax, 0, 1);
    ui.powerFill.style.transform = "scaleX(" + f.toFixed(4) + ")";
    ui.powerTime.textContent = Math.ceil(G.immortal) + " s";
    const low = G.immortal < 3;
    if (low !== powerLow) { powerLow = low; ui.powerBar.classList.toggle("low", low); }
  }
  /* Piano (puntos dobles): cartel rojo + barra roja; si la miel también está activa se apilan debajo */
  let dblShown = false, dblLow = false;
  function syncDouble() {
    const on = G.double > 0 && G.state === "playing";
    if (on !== dblShown) {
      dblShown = on;
      ui.dblUI.classList.toggle("hidden", !on);
      if (on) { ui.dblBanner.style.animation = "none"; void ui.dblBanner.offsetWidth; ui.dblBanner.style.animation = ""; }
    }
    ui.dblUI.classList.toggle("stack", G.immortal > 0 && G.state === "playing");
    if (!on) { if (dblLow) { dblLow = false; ui.dblBar.classList.remove("low"); } return; }
    ui.dblFill.style.transform = "scaleX(" + RUN.clamp(G.double / doubleMax, 0, 1).toFixed(4) + ")";
    ui.dblTime.textContent = Math.ceil(G.double) + " s";
    const low = G.double < 3;
    if (low !== dblLow) { dblLow = low; ui.dblBar.classList.toggle("low", low); }
  }
  /* Anteojos (monedas dobles): cartel y barra blancos; se apilan debajo de los de la miel y el piano si están activos */
  let glassShown = false, glassLow = false;
  function syncGlass() {
    const on = G.glass > 0 && G.state === "playing";
    if (on !== glassShown) {
      glassShown = on;
      ui.glassUI.classList.toggle("hidden", !on);
      if (on) { ui.glassBanner.style.animation = "none"; void ui.glassBanner.offsetWidth; ui.glassBanner.style.animation = ""; }
    }
    if (!on) { if (glassLow) { glassLow = false; ui.glassBar.classList.remove("low"); } return; }
    ui.glassUI.style.setProperty("--h", G.immortal > 0 ? 1 : 0); ui.glassUI.style.setProperty("--p", G.double > 0 ? 1 : 0);
    ui.glassFill.style.transform = "scaleX(" + RUN.clamp(G.glass / glassMax, 0, 1).toFixed(4) + ")";
    ui.glassTime.textContent = Math.ceil(G.glass) + " s";
    const low = G.glass < 3;
    if (low !== glassLow) { glassLow = low; ui.glassBar.classList.toggle("low", low); }
  }
  /* Micrófono: cartel y barra azules, se apilan debajo de los de miel, piano y anteojos */
  let magShown = false, magLow = false;
  function syncMagnet() {
    const on = G.magnet > 0 && G.state === "playing";
    if (on !== magShown) {
      magShown = on;
      ui.magUI.classList.toggle("hidden", !on);
      if (on) { ui.magBanner.style.animation = "none"; void ui.magBanner.offsetWidth; ui.magBanner.style.animation = ""; }
    }
    if (!on) { if (magLow) { magLow = false; ui.magBar.classList.remove("low"); } return; }
    ui.magUI.style.setProperty("--h", G.immortal > 0 ? 1 : 0); ui.magUI.style.setProperty("--p", G.double > 0 ? 1 : 0); ui.magUI.style.setProperty("--g", G.glass > 0 ? 1 : 0);
    ui.magFill.style.transform = "scaleX(" + RUN.clamp(G.magnet / magnetMax, 0, 1).toFixed(4) + ")";
    ui.magTime.textContent = Math.ceil(G.magnet) + " s";
    const low = G.magnet < 3;
    if (low !== magLow) { magLow = low; ui.magBar.classList.toggle("low", low); }
  }
  /* Trineo (volar): cartel y barra dorados, debajo de los demás poderes activos */
  let flyShown = false, flyLow = false;
  function syncFly() {
    const on = G.fly > 0 && G.state === "playing";
    if (on !== flyShown) {
      flyShown = on;
      ui.flyUI.classList.toggle("hidden", !on);
      if (on) { ui.flyBanner.style.animation = "none"; void ui.flyBanner.offsetWidth; ui.flyBanner.style.animation = ""; }
    }
    if (!on) { if (flyLow) { flyLow = false; ui.flyBar.classList.remove("low"); } return; }
    ui.flyUI.style.setProperty("--h", G.immortal > 0 ? 1 : 0); ui.flyUI.style.setProperty("--p", G.double > 0 ? 1 : 0); ui.flyUI.style.setProperty("--g", G.glass > 0 ? 1 : 0); ui.flyUI.style.setProperty("--m", G.magnet > 0 ? 1 : 0);
    ui.flyFill.style.transform = "scaleX(" + RUN.clamp(G.fly / flyMax, 0, 1).toFixed(4) + ")";
    ui.flyTime.textContent = Math.ceil(G.fly) + " s";
    const low = G.fly < 3;
    if (low !== flyLow) { flyLow = low; ui.flyBar.classList.toggle("low", low); }
  }
  function startFly() {
    flyMax = sleighDur(); G.fly = flyMax; G.flyT = 0;
    G.sliding = false; G.slideT = 0; G.jumpBuf = 0; G.slideBuf = 0; G.grounded = false; G.vy = 0; G.airT = 0;
    RUN.Sleigh.skyStart(); Sfx.power(); Sfx.box(); G.shake = Math.max(G.shake, 0.15); syncFly();
  }
  /* Altura del vuelo: sube al empezar, se mantiene y baja suave en los últimos segundos */
  function flyAltitude() {
    const sm = (k) => { k = RUN.clamp(k, 0, 1); return k * k * (3 - 2 * k); };
    return CFG.flyHeight * Math.min(sm(G.flyT / (CFG.flyRise || 1)), sm(G.fly / (CFG.flyFall || 1.4)));
  }
  function endFlight() {                                      // aterriza: unos segundos de gracia para no chocar al volver al piso
    G.fly = 0; G.y = 0; G.vy = 0; G.grounded = true; G.landT = CFG.landDuration || 0.2; G.grace = CFG.flyGrace || 1.5;
    RUN.Sleigh.skyStop(); Sfx.powerEnd();
    burst(G.x, 0.9, 0, "#ffffff", "#ff3b2f", 34);
    syncFly();
  }
  function cancelFly() {                                      // se interrumpe (fin de partida, volver al menú): se guarda todo en su lugar
    if (G.fly > 0) { G.y = 0; G.vy = 0; G.grounded = true; }
    G.fly = 0; G.grace = 0; RUN.Sleigh.clearSky();
  }
  function startMagnet() {
    magnetMax = magnetDur(); G.magnet = magnetMax; Sfx.power(); G.shake = Math.max(G.shake, 0.1); syncMagnet();
  }
  function startGlass() {
    glassMax = glassDur(); G.glass = glassMax; Sfx.coin(); Sfx.box(); G.shake = Math.max(G.shake, 0.1); syncGlass();
  }
  function startDouble() {
    doubleMax = pianoDur(); G.double = doubleMax; Sfx.piano(); G.shake = Math.max(G.shake, 0.1); syncDouble();
  }
  function startImmortal() {
    powerMax = honeyDur(); G.immortal = powerMax; Sfx.power(); G.shake = Math.max(G.shake, 0.15);
    RUN.Player.setHoney(true); setAura(true); syncPower();
  }
  let lastSpd = -1;
  function tickPower(dt) {
    if (G.grace > 0) G.grace = Math.max(0, G.grace - dt);
    if (G.fly > 0) { G.fly -= dt; G.flyT += dt; if (G.fly <= 0) endFlight(); }
    syncFly();
    if (G.magnet > 0) { G.magnet -= dt; if (G.magnet <= 0) { G.magnet = 0; Sfx.powerEnd(); } }
    syncMagnet();
    if (G.glass > 0) { G.glass -= dt; if (G.glass <= 0) { G.glass = 0; Sfx.powerEnd(); } }
    syncGlass();
    if (G.double > 0) { G.double -= dt; if (G.double <= 0) { G.double = 0; Sfx.powerEnd(); } syncDouble(); }
    if (G.immortal <= 0) return;
    G.immortal -= dt;
    if (G.immortal <= 0) { G.immortal = 0; RUN.Player.setHoney(false); setAura(false); Sfx.powerEnd(); }
    else { const v = G.immortal > 2.5 || Math.floor(G.immortal * 6) % 2 === 0; RUN.Player.setHoney(v); setAura(v); }   // parpadea al final
    syncPower();
  }

  /* ------------------------------ HUD ------------------------------ */
  let hudShown = { s: -1, c: -1 };
  /* "+200" que aparece donde se rompe el obstáculo y sube */
  function smashPop(pts, pt) { popAt("+" + pts, "gold", pt); }
  function updateHud() {
    const s = Math.floor(G.score), c = G.coins;
    if (s !== hudShown.s) { ui.score.textContent = s; hudShown.s = s; }
    if (c !== hudShown.c) { ui.coins.textContent = c; hudShown.c = c; }
  }

  /* Fundido a negro para cambiar de escena */
  function transition(fn) {
    if (G.switching) return;
    G.switching = true; ui.fade.classList.add("on");
    setTimeout(() => { fn(); ui.fade.classList.remove("on"); setTimeout(() => (G.switching = false), 300); }, 280);
  }

  function startGame() {
    Sfx.unlock();
    transition(() => {
      stage.setEnabled(false);
      RUN.World.setVisible(true);
      resetRun(); resetZone();
      G.runStart = { coins: G.totalCoins, daily: RUN.Daily.snap() };   // por si se abandona desde la pausa
      RUN.Leaderboard.startRun();             // ticket del servidor para poder guardar el puntaje
      RUN.Player.reset();
      RUN.Player.setHeight(CFG.characterHeight);
      faceStarted = false; facePrev = null;
      camPos.set(0, 4.9, -9.2); camLook.set(0, 1.7, 12); camera.fov = 0.92;
      setSnow("game", CFG.startSpeed);
      G.state = "playing";
      ui.start.classList.add("hidden"); ui.over.classList.add("hidden"); ui.hud.classList.remove("hidden");
    });
  }
  /* 1 vs 1: misma pista (semilla) y cuenta regresiva sincronizada; sin pausa ni ranking */
  function startVersus(seed) {
    Sfx.unlock();
    transition(() => {
      G.vs = true; RUN.seed(seed);                 // la pista sale de la semilla: igual para los dos
      stage.setEnabled(false);
      RUN.World.setVisible(true);
      resetRun(); resetZone();
      G.runStart = null; G.speed = 0;
      RUN.Leaderboard.startRun();             // ticket del servidor: así el puntaje de la carrera también entra al ranking
      RUN.Player.reset();
      RUN.Player.setHeight(CFG.characterHeight);
      faceStarted = false; facePrev = null;
      camPos.set(0, 4.9, -9.2); camLook.set(0, 1.7, 12); camera.fov = 0.92;
      setSnow("game", CFG.startSpeed);
      G.state = "vscount";
      ui.start.classList.add("hidden"); ui.over.classList.add("hidden"); ui.hud.classList.remove("hidden"); ui.hud.classList.add("vsMode"); document.documentElement.classList.add("vs");
      ui.boxPill.style.display = "none";
    });
  }
  /* Pausa: vuelve el escenario de ladrillos con el personaje en Idle y un solo botón "Continuar" */
  function togglePause() { if (G.state === "playing") pauseGame(); else if (G.state === "paused") resumeGame(); }
  function pauseGame() {
    if (G.state !== "playing" || G.switching || G.vs) return;
    G.state = "pausing";                      // el juego queda congelado desde este instante (mientras dura el fundido)
    syncPower();
    transition(() => {
      G.state = "paused";
      stage.setEnabled(true);
      RUN.World.setVisible(false);
      RUN.Player.reset();
      RUN.Player.setHeight(CFG.menuHeight);
      faceStarted = false; facePrev = null;
      setSnow("menu"); resetZone(); thawMats(); fzT = 2;
      ui.hud.classList.add("hidden"); ui.pause.classList.remove("hidden"); if (typeof showPauseConfirm === "function") showPauseConfirm(false);
      Music.setVolume(CFG.musicVolumePaused);
    });
  }
  function resumeGame() {
    if (G.state !== "paused" || G.switching) return;
    Sfx.unlock();
    transition(() => {
      stage.setEnabled(false);
      RUN.World.setVisible(true);
      RUN.Player.reset();
      RUN.Player.setHeight(CFG.characterHeight);
      faceStarted = false; facePrev = null;
      camPos.set(G.x * 0.55, 4.9 + G.y * 0.35, -9.2); camLook.set(G.x * 0.45, 1.7, 12); camera.fov = 0.92;
      setSnow("game", G.speed);
      ui.pause.classList.add("hidden"); ui.hud.classList.remove("hidden");
      Music.setVolume(CFG.musicVolume);
      G.sliding = false; G.slideT = 0; G.resumeSpeed = G.speed; G.speed = 0; G.resumeT = 3.0; G.resumeN = 0;
      G.state = "resuming"; syncPower();
    });
  }
  ui.pauseBtn.addEventListener("click", () => { pauseGame(); ui.pauseBtn.blur(); });
  ui.resumeBtn.addEventListener("click", resumeGame);
  const pauseCard = ui.pause.querySelector(".card"), pauseConfirm = $("pauseConfirm");
  function showPauseConfirm(on) { pauseCard.classList.toggle("hidden", on); pauseConfirm.classList.toggle("hidden", !on); }
  $("pauseHomeBtn").addEventListener("click", () => { if (G.state === "paused") showPauseConfirm(true); });
  $("pauseStayBtn").addEventListener("click", () => { showPauseConfirm(false); resumeGame(); });
  $("pauseLeaveBtn").addEventListener("click", () => {                      // abandonar: se descarta todo lo de esta partida
    if (G.state !== "paused" || G.switching) return;
    if (G.runStart) {
      G.totalCoins = G.runStart.coins; saveTotalCoins();
      RUN.Daily.restore(G.runStart.daily);
    }
    G.runStart = null; G.boxes = 0;
    goToMenu();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });   // pausa sola al cambiar de pestaña

  function gameOver() {
    if (G.vs) RUN.Versus.onCrash();
    G.state = "dead"; G.immortal = 0; G.double = 0; G.glass = 0; G.magnet = 0; cancelFly(); RUN.Player.setHoney(false); setAura(false); syncPower(); G.deadT = 0; G.shake = Math.max(G.shake, 0.6); Sfx.crash();
    const final = Math.floor(G.score), isBest = final > G.best && final > 0;
    if (final > G.best) { G.best = final; try { localStorage.setItem("rr_best", String(final)); } catch (e) {} }
    G.result = { score: final, coins: G.coins, best: G.best, isBest };
    ui.fScore.textContent = 0; ui.fCoins.textContent = 0; ui.best.textContent = G.best; ui.newBest.classList.add("hidden");
    showTotalCoins();
    RUN.Daily.add("games", 1); RUN.Daily.max("best", final);
    G.lastRun = { score: final, coins: G.coins, time: G.time, smashed: G.smashed || 0 };
    const LBd = RUN.Leaderboard;
    ui.submitMsg.textContent = ""; ui.sendBtn.disabled = false;
    const eligible = LBd.enabled && final > 0 && G.time >= 3.5;       // runs de menos de ~3 s no entran al ranking
    ui.submitBox.classList.toggle("hidden", !eligible);
    sending = false; if (eligible) offerSubmit();
  }

  /* Resultados: los números suben de 0 al valor final; si es récord aparece el cartel */
  let resRaf = 0;
  function showResults() {
    const r = G.result; if (!r) return;
    cancelAnimationFrame(resRaf);
    const t0 = performance.now(), dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      ui.fScore.textContent = Math.round(r.score * e).toLocaleString("es-AR");
      ui.fCoins.textContent = Math.round(r.coins * e);
      if (k < 1) resRaf = requestAnimationFrame(step);
      else { ui.fScore.textContent = r.score.toLocaleString("es-AR"); if (r.isBest) { ui.newBest.classList.remove("hidden"); Sfx.power(); RUN.vibe(35); } }
    };
    resRaf = requestAnimationFrame(step);
  }
  ui.again.addEventListener("click", () => { cancelAnimationFrame(resRaf); startGame(); });

  /* Ranking online */
  /* Con cuenta, el puntaje se guarda solo (el nombre es el de la cuenta). Sin cuenta se ofrece iniciar sesión. */
  let sending = false;
  function offerSubmit() {
    const A = RUN.Account;
    ui.sendBtn.classList.add("hidden"); ui.sendBtn.disabled = false;
    if (A.loggedIn()) { sendScore(); return; }
    if (A.session && !A.needUsername) { ui.submitMsg.textContent = "Conectando con tu cuenta…"; return; }       // la sesión se está cargando: al terminar se envía sola
    ui.sendBtn.textContent = "👤 Iniciar sesión para guardar tu puntaje"; ui.sendBtn.classList.remove("hidden");
    ui.submitMsg.textContent = "Con una cuenta tu puntaje entra solo al ranking.";
  }
  function sendScore() {
    const r = G.lastRun; if (!r || sending) return;
    const A = RUN.Account;
    if (!A.loggedIn()) { if (A.ui) A.ui.open(A.needUsername ? "username" : "in"); return; }
    sending = true; ui.sendBtn.classList.add("hidden"); ui.submitMsg.textContent = "Guardando en el ranking…";
    RUN.Leaderboard.submit(r.score, r.coins, r.time, r.smashed)
      .then(() => { ui.submitMsg.textContent = "¡Guardado en el ranking! 🎉"; G.lastRun = null; RUN.toast("¡Puntaje guardado en el ranking!", "ok"); })
      .catch((e) => {
        console.warn("ranking:", e);
        ui.submitMsg.textContent = RUN.Leaderboard.explain(e); RUN.toast(RUN.Leaderboard.explain(e), "warn", 4200);
        const final = /ticket|duracion|puntaje|monedas|nombre|demasiados/.test(String(e && e.message));       // error definitivo: no reintentar
        if (!final) { ui.sendBtn.textContent = "Reintentar"; ui.sendBtn.classList.remove("hidden"); }
      })
      .then(() => { sending = false; });
  }
  function openRanking() {
    ui.rankList.innerHTML = '<li class="empty">Cargando…</li>';
    ui.rankScreen.classList.remove("hidden");
    RUN.Leaderboard.top().then((rows) => {
      ui.rankList.innerHTML = "";
      if (!rows.length) ui.rankList.innerHTML = '<li class="empty">Todavía no hay puntajes</li>';
      rows.forEach((x) => { const li = document.createElement("li"); const n = document.createElement("span"); n.textContent = x.name; const b = document.createElement("b"); b.textContent = x.score; li.append(n, b); ui.rankList.appendChild(li); });
    }).catch((e) => { const m = navigator.onLine === false ? "Sin conexión" : "No se pudo cargar el ranking"; ui.rankList.innerHTML = '<li class="empty">' + m + '</li>'; RUN.toast(m + ". Probá de nuevo en un rato.", "warn"); });
  }
  ui.sendBtn.addEventListener("click", sendScore);   // sin cuenta abre el login; con error de red reintenta
  ui.rankBtn.addEventListener("click", openRanking);
  ui.rankClose.addEventListener("click", () => ui.rankScreen.classList.add("hidden"));

  /* Tras perder, el botón lleva a la pantalla de inicio (escenario de ladrillos, personaje en Idle) */
  function goToMenu(openVs) {
    if (G.switching) return;
    transition(() => {
      document.documentElement.classList.remove("looting"); G.vs = false; ui.hud.classList.remove("vsMode"); document.documentElement.classList.remove("vs"); RUN.seed(null);
      G.state = "menu"; G.immortal = 0; G.double = 0; G.glass = 0; G.magnet = 0; cancelFly(); RUN.Player.setHoney(false); setAura(false); syncPower();
      stage.setEnabled(true);
      RUN.World.setVisible(false);
      RUN.Player.reset();
      RUN.Player.setHeight(CFG.menuHeight);
      RUN.Player.tilt.rotation.x = 0; RUN.Player.tilt.rotation.z = 0;
      faceStarted = false; facePrev = null;
      setSnow("menu"); resetZone(); thawMats(); fzT = 2;
      showTotalCoins();
      ui.over.classList.add("hidden"); ui.hud.classList.add("hidden"); ui.pause.classList.add("hidden");
      ui.start.classList.remove("hidden");
      Music.setVolume(CFG.musicVolume);
      if (openVs === true) RUN.Versus.open();
    });
  }
  /* 1 vs 1 online */
  ui.vsBtn = $("vsBtn");
  /* ------------------------------ Cuenta: conexión con los datos del juego ------------------------------ */
  const Acc = RUN.Account;
  Acc.hooks.collect = () => ({
    coins: G.totalCoins, best: G.best,
    up: { magnet: magnetLv, glasses: glassLv, piano: pianoLv, honey: honeyLv },
    extra: { sleigh: sleighLv, daily: RUN.Daily.export(), streak: RUN.Streak.export(), vs: RUN.Versus.exportStreak && RUN.Versus.exportStreak() }
  });
  Acc.hooks.canApply = () => G.state === "menu";
  Acc.hooks.apply = (p, created) => {            // lo que hay en la nube manda (salvo el récord: se queda el mayor)
    if (created) return;
    G.totalCoins = p.coins;
    try { localStorage.setItem("rr_coins", String(p.coins)); } catch (e) {}
    if (p.best > G.best) { G.best = p.best; try { localStorage.setItem("rr_best", String(p.best)); } catch (e) {} }
    const lv = (n) => RUN.clamp(n | 0, 0, MAXLV);
    honeyLv = lv(p.up_honey); pianoLv = lv(p.up_piano); glassLv = lv(p.up_glasses); magnetLv = lv(p.up_magnet);
    try { localStorage.setItem("rr_up_honey", honeyLv); localStorage.setItem("rr_up_piano", pianoLv); localStorage.setItem("rr_up_glasses", glassLv); localStorage.setItem("rr_up_magnet", magnetLv); } catch (e) {}
    const x = p.extra || {};
    if (x.sleigh !== undefined) { sleighLv = lv(x.sleigh); try { localStorage.setItem("rr_up_sleigh", sleighLv); } catch (e) {} }
    if (x.daily) RUN.Daily.import(x.daily);
    if (x.streak) RUN.Streak.import(x.streak);
    if (x.vs && RUN.Versus.importStreak) RUN.Versus.importStreak(x.vs);
    showTotalCoins(); if (!ui.upScreen.classList.contains("hidden")) renderUpgrades();
  };
  Acc.hooks.reset = () => {                      // al cerrar sesión: se limpia lo de este dispositivo (queda guardado en la cuenta)
    ["rr_coins", "rr_best", "rr_up_honey", "rr_up_piano", "rr_up_glasses", "rr_up_magnet", "rr_up_sleigh", "rr_daily", "rr_streak", "rr_vs_streak", "rr_vs_best", "rr_name"].forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
    setTimeout(() => location.reload(), 250);
  };
  const accBtn = $("accBtn");
  function paintAccount() {
    accBtn.textContent = Acc.loggedIn() ? "👤 " + Acc.name() : Acc.session && !Acc.needUsername ? "👤 Conectando…" : "👤 Iniciar sesión / Crear cuenta";
    accBtn.classList.toggle("hidden", !Acc.enabled);
    if (G.state === "dead" && G.lastRun && !ui.submitBox.classList.contains("hidden") && !sending && Acc.loggedIn()) sendScore();      // recién entró: se guarda el puntaje que estaba esperando
    if (RUN.Versus.refreshWho) RUN.Versus.refreshWho();
  }
  accBtn.addEventListener("click", () => Acc.ui.open());
  Acc.onChange(paintAccount);
  Acc.start();
  paintAccount();

  RUN.Versus.init();
  RUN.Versus.hooks = {
    getDist: () => G.dist,
    startRace: startVersus,
    goMenu: (again) => goToMenu(again),
    endLocal: () => {                                       // el servidor decidió: si seguía corriendo, se frena
      if (G.state === "playing" || G.state === "vscount") { G.state = "dead"; G.deadT = 0; G.immortal = 0; G.double = 0; G.glass = 0; G.magnet = 0; cancelFly(); RUN.Player.setHoney(false); setAura(false); syncPower(); }
    }
  };
  ui.vsBtn.addEventListener("click", () => { Sfx.unlock(); RUN.Versus.open(); });
  /* Tutorial: la primera vez que se juega */
  /* Aviso de rendimiento: aparece una vez por visita antes de la primera partida, salvo que se haya marcado "No volver a mostrar" */
  let perfShown = false;
  function perfGate(next) {
    let hide = false; try { hide = localStorage.getItem("rr_perf_hide") === "1"; } catch (e) {}
    if (hide || perfShown) { next(); return; }
    perfShown = true;
    const scr = $("perfScreen"), chk = $("perfHide");
    chk.checked = false; scr.classList.remove("hidden");
    $("perfOk").onclick = () => {
      if (chk.checked) { try { localStorage.setItem("rr_perf_hide", "1"); } catch (e) {} }
      scr.classList.add("hidden"); next();
    };
  }
  function onPlay() {
    perfGate(() => {
      let seen = true; try { seen = localStorage.getItem("rr_tut") === "1"; } catch (e) {}
      if (seen) { startGame(); return; }
      ui.tutScreen.classList.remove("hidden");
    });
  }
  ui.play.addEventListener("click", onPlay);
  ui.tutGo.addEventListener("click", () => { try { localStorage.setItem("rr_tut", "1"); } catch (e) {} ui.tutScreen.classList.add("hidden"); startGame(); });
  /* Misiones diarias */
  ui.misBtn.addEventListener("click", () => {
    const pay = (coins) => { G.totalCoins += coins; saveTotalCoins(); showTotalCoins(); Sfx.power(); RUN.toast("+" + coins + " monedas", "ok", 1800); };
    RUN.Streak.render(ui.streakBox, pay);
    RUN.Daily.render(ui.misList, pay);
    ui.misScreen.classList.remove("hidden");
  });
  ui.misClose.addEventListener("click", () => ui.misScreen.classList.add("hidden"));
  ui.retry.addEventListener("click", goToMenu);
  showTotalCoins();

  /* ------------------------------ Luces de Navidad parpadeantes ------------------------------ */

  /* ------------------------------ Apertura de cofres ------------------------------
     Al terminar la partida, por cada cofre juntado: escena con el cofre cerrado → tocar → sacude, se abre con
     un estallido de luz y muestra las monedas (CFG.boxCoins) → tocar para seguir. Luego sale la pantalla de derrota. */
  const LOOT_X = 600;                      // el cofre está lejos de la ciudad, con su propio fondo
  const loot = { built: false, phase: "", t: 0, n: 0, total: 0, amt: 0, chest: null, root: null, rays: null, burst: null };
  function buildLoot() {
    if (loot.built) return;
    loot.built = true;
    const root = A.node("lootStage"); root.position.set(LOOT_X, 0, 0); loot.root = root;
    const ch = RUN.World.buildChest(A.node("lootChest", root)); loot.chest = ch;
    loot.chestRoot = ch.lid.parent;
    A.part("cyl", "chestFloor", root, { y: -0.06, sx: 9, sy: 0.12, sz: 9 });
    A.part("cyl", "chestGold", root, { y: 0.0, sx: 5.2, sy: 0.02, sz: 5.2 });
    A.part("cyl", "chestFloor", root, { y: 0.015, sx: 4.9, sy: 0.02, sz: 4.9 });
    loot.rays = A.part("cone", "lootRay", root, { y: 3.4, sx: 3.2, sy: 5.6, sz: 3.2, rx: Math.PI });
    loot.rays.setEnabled(false);
    const ps = new B.ParticleSystem("lootBurst", 400, scene);
    ps.particleTexture = A.snowTexture(); ps.emitter = new B.Vector3(LOOT_X, 1.0, 0);
    ps.minEmitBox = new B.Vector3(-0.8, 0, -0.4); ps.maxEmitBox = new B.Vector3(0.8, 0.1, 0.4);
    ps.direction1 = new B.Vector3(-2.2, 5, -2.2); ps.direction2 = new B.Vector3(2.2, 9, 2.2);
    ps.gravity = new B.Vector3(0, -9, 0); ps.minSize = 0.1; ps.maxSize = 0.3; ps.minLifeTime = 0.9; ps.maxLifeTime = 1.7;
    ps.emitRate = 0; ps.minEmitPower = 1; ps.maxEmitPower = 2;
    ps.color1 = new B.Color4(1, 0.85, 0.35, 1); ps.color2 = new B.Color4(1, 0.65, 0.15, 1); ps.colorDead = new B.Color4(1, 0.8, 0.2, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ONEONE;
    ps.start(); loot.burst = ps;
  }
  function lootCloseChest() {
    loot.phase = "closed"; loot.t = 0;
    loot.chest.lid.rotation.x = 0; loot.chest.inner.forEach((m) => m.setEnabled(false)); loot.rays.setEnabled(false);
    loot.chestRoot.rotation.set(0, 0, 0);
    ui.lootReward.classList.add("hidden"); ui.lootHint.textContent = "TOCAR PARA ABRIR"; ui.lootN.textContent = loot.n + "/" + loot.total;
    lantern.intensity = 1.5;
  }
  function startLoot() {
    document.documentElement.classList.add("looting");          // en el 1 vs 1 se esconde el resultado mientras se abren los cofres
    transition(() => {
      buildLoot();
      loot.n = 1; loot.total = G.boxes; loot.lock = 0.7;
      G.state = "loot";
      RUN.World.setVisible(false); RUN.Player.root.setEnabled(false); setAura(false);
      ui.hud.classList.add("hidden"); ui.lootScreen.classList.remove("hidden");
      lantern.position.set(LOOT_X, 2.8, -2.2); lantern.range = 16;
      camera.fov = 0.8; camera.position.set(LOOT_X, 2.1, -6.3);
      lootCloseChest();
    });
  }
  function endLoot() {
    G.lootDone = true;
    document.documentElement.classList.remove("looting");
    transition(() => {
      ui.lootScreen.classList.add("hidden");
      RUN.World.setVisible(true); RUN.Player.root.setEnabled(true);
      showTotalCoins();
      lantern.range = 24; camera.fov = 0.92;
      G.state = "dead";
    });
  }
  function lootTap() {
    if (G.state !== "loot" || loot.lock > 0 || G.switching) return;
    if (loot.phase === "closed") { loot.phase = "shake"; loot.t = 0; ui.lootHint.classList.add("hidden"); }
    else if (loot.phase === "opened") {
      if (loot.n < loot.total) { loot.n++; loot.lock = 0.3; ui.lootHint.classList.remove("hidden"); lootCloseChest(); }
      else endLoot();
    }
  }
  ui.lootScreen.addEventListener("pointerdown", (e) => { e.preventDefault(); Sfx.unlock(); lootTap(); });
  window.addEventListener("keydown", (e) => { if (G.state === "loot" && (e.code === "Space" || e.code === "Enter")) { e.preventDefault(); lootTap(); } });
  function updateLoot(dt) {
    loot.t += dt; loot.lock = Math.max(0, (loot.lock || 0) - dt);
    const ch = loot.chest, cr = loot.chestRoot, ph = loot.phase;
    camera.position.set(LOOT_X + Math.sin(clock * 0.4) * 0.5, 2.1, -6.3);
    camera.setTarget(new B.Vector3(LOOT_X, 0.9, 0));
    if (ph === "closed") {
      cr.position.y = Math.sin(clock * 2) * 0.04;
      lantern.intensity = 1.4 + 0.2 * Math.sin(clock * 3);
    } else if (ph === "shake") {
      const k = loot.t / 0.7;
      cr.rotation.z = Math.sin(loot.t * 55) * 0.05 * k; cr.rotation.x = Math.sin(loot.t * 47) * 0.03 * k; cr.position.y = 0;
      if ((loot.t * 8 | 0) !== ((loot.t - dt) * 8 | 0)) Sfx.shake();
      if (loot.t >= 0.7) {
        loot.phase = "opening"; loot.t = 0; cr.rotation.set(0, 0, 0);
        loot.amt = CFG.boxCoins[0] + Math.floor(Math.random() * (CFG.boxCoins[1] - CFG.boxCoins[0] + 1));
        G.totalCoins += loot.amt; saveTotalCoins();
        Sfx.open(); loot.burst.manualEmitCount = 220;
        ch.inner.forEach((m) => m.setEnabled(true)); loot.rays.setEnabled(true);
        ui.lootFlash.classList.remove("go"); void ui.lootFlash.offsetWidth; ui.lootFlash.classList.add("go");
      }
    } else if (ph === "opening") {
      const e = Math.min(1, loot.t / 0.5), s = 1 - Math.pow(1 - e, 3);
      ch.lid.rotation.x = 1.8 * s;
      lantern.intensity = 3.2 - 1.6 * Math.min(1, loot.t);
      loot.rays.scaling.x = loot.rays.scaling.z = 3.2 + Math.sin(clock * 6) * 0.2;
      if (loot.t >= 0.55) {
        loot.phase = "opened"; loot.t = 0;
        ui.lootAmt.textContent = "+" + loot.amt.toLocaleString("es-AR");
        ui.lootReward.classList.remove("hidden");
        ui.lootHint.textContent = loot.n < loot.total ? "TOCAR PARA SEGUIR" : "TOCAR PARA CONTINUAR"; ui.lootHint.classList.remove("hidden");
        loot.lock = 0.35;
      }
    } else if (ph === "opened") {
      loot.rays.scaling.x = loot.rays.scaling.z = 3.2 + Math.sin(clock * 6) * 0.2;
      loot.rays.rotation.y += dt * 0.5;
    }
  }

  /* ------------------------------ Animaciones del personaje ------------------------------ */
  /* Fotogramas (60/s) de cada clip que se usan:
     · Aterrizaje: el clip original arranca y termina PARADO (de pie). Se usa solo la parte agachada (amortiguación)
       y enseguida se mezcla con la carrera, así no queda ninguna pausa.
     · Rodada: se corta antes de que el personaje termine de pararse. */
  const LAND_FROM = 8, LAND_TO = 44, LAND_SPEED = 2.3;
  const ROLL_USED = 76;
  function speedT() { return RUN.clamp((G.speed - CFG.startSpeed) / (CFG.maxSpeed - CFG.startSpeed), 0, 1); }
  /* ¿La animación de rodar ya llegó al final (o terminó sola)? Pasa si el juego va más lento que el tiempo real (celulares con pocos FPS):
     el clip sigue el reloj real y la rodada dura en tiempo de juego. Sin esto el personaje quedaba "duro" hasta que terminaba la rodada. */
  function rollFinished(P) {
    if (G.rollDone) return true;
    const rg = P.groups.roll, c = P.cur;
    if (!rg || !c || c.g !== rg || G.slideRestart) return false;
    let mf = 0; try { const an = rg.animatables && rg.animatables[0]; if (an) mf = an.masterFrame || 0; } catch (e) {}
    if (!rg.isPlaying || mf >= ROLL_USED - 1) G.rollDone = true;
    return G.rollDone;
  }
  function updateAnim() {
    const P = RUN.Player;
    if (!P.hasAnims) return;
    if (G.state === "menu" || G.state === "paused" || G.state === "vscount" || G.state === "resuming") P.play("idle", { loop: true, speed: 1, fade: 0.2 });
    else if (G.state === "dead") P.pause();
    else if (G.fly > 0) P.play("idle", { loop: true, speed: 1, fade: 0.2 });          // va sentado en el trineo
    else if (G.sliding && !rollFinished(P)) { P.play("roll", { from: 0, to: 88, speed: ROLL_USED / 60 / CFG.slideDuration, fade: 0.07, force: G.slideRestart }); G.slideRestart = false; }
    else if (!G.grounded) {
      if (G.airT < 0.4 && G.vy > 0) P.play("jumpstart", { from: 2, speed: 2.4, fade: 0.07 });
      else P.play("jumpair", { loop: true, speed: 1, fade: 0.18 });
    } else if (G.landT > 0) P.play("jumpland", { from: LAND_FROM, to: LAND_TO, speed: LAND_SPEED, fade: 0.05 });
    else P.play("sprint", { loop: true, speed: 1.15 + speedT() * 0.45, fade: 0.14 });   // cadencia sube con la velocidad
  }

  /* ------------------------------ Bucle ------------------------------ */
  const camPos = camera.position.clone();
  let clock = 0;

  /* Orienta al personaje midiendo la línea de las caderas (compensa cualquier giro propio de la
     animación). target = 0: de frente a la cámara (menú); target = π: de espaldas a la cámara, corriendo
     hacia adelante (juego). Se autocorrige el sentido del giro si hiciera falta. */
  let faceGain = 1, facePrev = null, faceStarted = false, faceSnap = 0;
  function alignYaw(dt, target) {
    const P = RUN.Player, by = P.byName || {};
    const L = by["LeftUpLeg"], R = by["RightUpLeg"];
    if (!faceStarted) { P.tilt.rotation.y = target === 0 ? 0 : Math.PI; faceStarted = true; facePrev = null; faceSnap = 4; }
    if (!L || !R) { P.tilt.rotation.y += ((target === 0 ? 0 : Math.PI) - P.tilt.rotation.y) * (1 - Math.exp(-dt * 6)); return; }
    L.computeWorldMatrix(true); R.computeWorldMatrix(true);
    const v = L.getAbsolutePosition().subtract(R.getAbsolutePosition());
    if (Math.hypot(v.x, v.z) < 1e-5) return;
    let phi = Math.atan2(v.z, v.x) - target;           // error de giro respecto del objetivo
    phi = Math.atan2(Math.sin(phi), Math.cos(phi));     // normalizado a (-π, π]
    if (facePrev !== null && Math.abs(phi) > Math.abs(facePrev) + 0.03) faceGain = -faceGain;   // si diverge, invertir
    facePrev = phi;
    P.tilt.rotation.y += faceGain * phi * (faceSnap > 0 ? 1 : 1 - Math.exp(-dt * 10));   // al arrancar corrige de golpe (sin giro visible)
    if (faceSnap > 0) faceSnap--;
  }

  const menuOff = { v: 0, st: "", t: 0, w: 0, h: 0, por: null }, menuTarget = new B.Vector3(), camWant = new B.Vector3();
  function update(dt) {
    const W = RUN.World, P = RUN.Player;
    clock += dt;
    if (G.state === "pausing") return;   // congelado durante el fundido a la pantalla de pausa
    if (G.state === "loot") { updateLoot(dt); return; }
    if (G.hitStop > 0) { G.hitStop -= dt; return; }          // congelado un instante al chocar (impacto)
    if (G.vs) RUN.Versus.frame(G.dist, G.state);
    if (G.state === "vscount") {                              // 1v1: quieto hasta que termina la cuenta regresiva
      G.speed = 0;
      if (RUN.Versus.countLeft() <= 0) { G.state = "playing"; G.speed = CFG.startSpeed; }
    }
    if (G.state === "resuming") {                             // tras la pausa: cuenta regresiva 3, 2, 1
      G.speed = 0; G.resumeT -= dt;
      const n = Math.ceil(G.resumeT), cn = $("vsCount");
      if (n > 0 && n !== G.resumeN) {
        G.resumeN = n; cn.textContent = String(n); cn.classList.remove("hidden", "pop"); void cn.offsetWidth; cn.classList.add("pop"); Sfx.coin();
      }
      if (G.resumeT <= 0) { cn.classList.add("hidden"); cn.textContent = ""; G.speed = G.resumeSpeed || CFG.startSpeed; G.state = "playing"; syncPower(); }
    }
    const playing = G.state === "playing";

    if (G.state === "menu" || G.state === "paused") {
      // Plano medio (de la cintura para arriba), personaje a la izquierda y mirando de frente a la cámara
      const aspect = engine.getAspectRatio(camera);
      let vf = 0.55, dist = 1.9, camY = 1.33, tgtY = 1.33;
      const halfW0 = dist * Math.tan(Math.atan(Math.tan(vf / 2) * aspect));
      // Celular vertical: el personaje se ve de cuerpo entero en el hueco entre la barra de arriba y la tarjeta del menú.
      // Pantalla ancha: queda centrado entre los botones de la izquierda y el panel de la derecha. Se mide en pantalla.
      if (G.state !== menuOff.st || performance.now() - menuOff.t > 300 || menuOff.w !== window.innerWidth || menuOff.h !== window.innerHeight) {     // medir el DOM fuerza un recálculo de estilos: se hace pocas veces por segundo, no en cada cuadro
        menuOff.st = G.state; menuOff.t = performance.now(); menuOff.w = window.innerWidth; menuOff.h = window.innerHeight;
        const root = document.getElementById(G.state === "menu" ? "startScreen" : "pauseScreen");
        const card = root && root.querySelector(".card:not(.hidden)");
        const cr = card && card.getBoundingClientRect();
        menuOff.por = null; menuOff.v = 0;
        if (aspect > 1.15) {
          let left = 0, right = window.innerWidth * 0.62;
          if (cr && cr.width > 0) right = cr.left;
          if (G.state === "menu") root.querySelectorAll(".rankCorner").forEach((b) => { const r = b.getBoundingClientRect(); if (r.width > 0 && r.left < right) left = Math.max(left, r.right); });
          const cx = (left + right) / 2, ndc = (cx / window.innerWidth) * 2 - 1;
          menuOff.v = -ndc * halfW0;
        } else {
          // Celular vertical: Ramma ocupa toda la pantalla (de la cintura para arriba), con el menú encima de la parte baja
          const pvf = 0.8, H = 1.11;
          menuOff.por = { vf: pvf, d: H / (2 * Math.tan(pvf / 2)), y: 1.68 + 0.12 * H - H / 2 };
        }
      }
      let off = menuOff.v;
      if (menuOff.por) { vf = menuOff.por.vf; dist = menuOff.por.d; camY = tgtY = menuOff.por.y; }
      camera.position.set(0, camY, -dist); camera.fov = vf;
      menuTarget.set(off, tgtY, 0); camera.setTarget(menuTarget);
      lantern.position.set(-1.3, 2.2, -1.0); lantern.intensity = 1.25; lantern.range = 14;
      P.root.position.set(0, 0, 0);
      updateAnim();
      P.update(dt);
      alignYaw(dt, 0);       // 0 = de frente a la cámara
      return;
    }

    if (playing) {
      G.time += dt;
      tickPower(dt);
      fxWatch(dt); matWatch(dt);
      const sv = Math.round(speedT() * 20) / 20;       // intensidad de las líneas de velocidad (solo visual)
      if (sv !== lastSpd) { lastSpd = sv; document.documentElement.style.setProperty("--spd", sv); }
      G.speed = Math.min(CFG.maxSpeed, G.speed + CFG.acceleration * dt);
      updateZone();
    } else if (G.state === "dead") {
      G.speed = Math.max(0, G.speed - 60 * dt);
      G.deadT += dt;
      if (G.deadT > 0.8 && !G.switching) {
        if (G.boxes > 0 && !G.lootDone) startLoot();     // primero se abren los cofres (también en el 1 vs 1), después aparece la pantalla de derrota
        else if (!G.vs && ui.over.classList.contains("hidden")) { ui.over.classList.remove("hidden"); ui.hud.classList.add("hidden"); showResults(); }
      }
    }

    /* Física del jugador */
    if (playing) {
      const g = 8 * CFG.jumpHeight / (CFG.jumpDuration * CFG.jumpDuration);
      if (G.fly > 0) { G.y = flyAltitude(); G.vy = 0; G.grounded = false; G.airT = 0; G.sliding = false; }          // volando: sin gravedad
      else if (!G.grounded) {
        G.vy -= g * dt; G.y += G.vy * dt; G.airT += dt;
        if (G.y <= 0) {
          G.y = 0; G.vy = 0; G.grounded = true; G.landT = CFG.landDuration || 0.2;
          if (G.jumpBuf > 0) { G.jumpBuf = 0; jump(); }
          else if (G.slideBuf > 0) { G.slideBuf = 0; startSlide(); }
        }
      }
      G.landT = Math.max(0, G.landT - dt);
      G.jumpBuf = Math.max(0, G.jumpBuf - dt); G.slideBuf = Math.max(0, G.slideBuf - dt);
      if (G.sliding) { G.slideT -= dt; if (G.slideT <= 0) G.sliding = false; }
      const tx = (G.lane - 1) * CFG.laneWidth;
      G.x += (tx - G.x) * (1 - Math.exp(-dt * 4.6 / CFG.laneChangeTime));
      if (Math.abs(tx - G.x) < 0.005) G.x = tx;
    }

    W.update(dt, G.speed);

    if (playing) {
      const ph = G.sliding ? CFG.slideHeight : CFG.characterHeight;
      const mul = G.double > 0 ? CFG.pianoMult : 1;                       // piano: puntos dobles
      G.dist += G.speed * dt;
      G.score += G.speed * dt * CFG.pointsPerMeter * mul;
      if (G.magnet > 0 && G.fly <= 0) W.attractCoins(G.x, G.y, ph, dt, CFG.magnetRange || 9);     // el imán no actúa mientras volás (si no, levanta las monedas de la calle hasta el trineo)
      const n = W.collectCoins(G.x, G.y, ph) + RUN.Sleigh.collect(G.x, G.y, ph);            // monedas del piso + del cielo
      if (n) {
        const gain = n * (G.glass > 0 ? CFG.glassMult : 1);              // anteojos: monedas dobles
        G.coins += gain; G.totalCoins += gain; saveTotalCoins(); G.score += gain * CFG.pointsPerCoin * mul; Sfx.coin();
        RUN.Daily.add("coins", gain);
      }
      if (W.collectHoney(G.x, G.y, ph)) { startImmortal(); pickFx("honey"); }
      if (W.collectPiano(G.x, G.y, ph)) { startDouble(); pickFx("piano"); }
      if (W.collectGlasses(G.x, G.y, ph)) { startGlass(); pickFx("glasses"); }
      if (W.collectMagnet(G.x, G.y, ph)) { startMagnet(); pickFx("magnet"); }
      if (G.fly <= 0 && W.collectSleigh(G.x, G.y, ph)) { startFly(); pickFx("sleigh"); }
      if (W.collectBox(G.x, G.y, ph)) { G.boxes++; pickFx("box"); RUN.Daily.add("boxes", 1); Sfx.box(); ui.boxValue.textContent = G.boxes; ui.boxPill.style.display = ""; }
      if (G.immortal > 0) {                          // inmortal: los obstáculos se destruyen y dan puntos extra
        const k = W.smashObstacles(G.x, G.y, ph, G.speed * dt);
        if (k) { G.score += (CFG.smashPoints || 200) * k * mul; G.smashed += k; RUN.vibe(18); RUN.Daily.add("smash", k); Sfx.crash(); G.shake = Math.max(G.shake, 0.3); W.lastSmash.forEach((pt) => smashPop((CFG.smashPoints || 200) * mul, pt)); }
      } else if (G.fly > 0 || G.grace > 0) {                      // volando (o recién aterrizado): los obstáculos no lastiman y se llevan por delante
        if (G.y < 3.2) W.smashObstacles(G.x, G.y, ph, G.speed * dt);
      } else if (W.hitsObstacle(G.x, G.y, ph, G.speed * dt)) { crashFx(); gameOver(); }
      updateHud();
    }

    /* Personaje */
    P.root.position.set(G.x, G.y - RUN.Sleigh.sit() * (CFG.sleighDrop || 0.55) + RUN.Sleigh.bob(), -RUN.Sleigh.sit() * (CFG.sleighSitZ || 0));
    P.sit = RUN.Sleigh.sit();          // sentado: el cuerpo queda hundido en el trineo
    const bank = playing ? RUN.clamp((G.lane - 1) * CFG.laneWidth - G.x, -1.5, 1.5) * -0.1 : 0;
    const kt = 1 - Math.exp(-dt * 12);
    if ((playing || G.state === "vscount" || G.state === "resuming") && (G.grounded || G.fly > 0) && !G.sliding) alignYaw(dt, Math.PI);   // solo al correr (no durante salto/rodada)
    P.tilt.rotation.z += (bank - P.tilt.rotation.z) * kt;
    const lean = (playing && G.grounded && !G.sliding && G.landT <= 0) ? -(0.05 + 0.07 * speedT()) : 0;   // se inclina hacia adelante al correr
    P.tilt.rotation.x += ((G.state === "dead" ? -0.5 : lean) - P.tilt.rotation.x) * kt;
    RUN.Sleigh.update(dt, { active: G.fly > 0 && (playing || G.state === "resuming"), show: playing || G.state === "resuming" || G.state === "dead", x: G.x, y: G.y, bank, speed: (playing || G.state === "dead") ? G.speed : 0, left: G.fly });
    updateAnim();
    P.update(dt);

    /* Luces y nieve siguen al jugador */
    lantern.position.set(G.x * 0.6, 3.8, -3.2); lantern.intensity = 0.75; lantern.range = 24;
    if (playing || G.state === "dead") setSnow("game", G.speed);

    /* Cámara suave */
    const k = 1 - Math.exp(-dt * 6);
    // Volando: la cámara sube y mira hacia abajo (sin llegar a vertical) para ver por encima del trineo y los renos
    G.flyCam += ((G.fly > 0 && playing ? 1 : 0) - G.flyCam) * (1 - Math.exp(-dt * 2.4));
    const fc = G.flyCam < 0.001 ? 0 : G.flyCam;
    camWant.set(G.x * 0.55, (4.9 + G.y * 0.35) * (1 - fc) + (G.y + 5.8) * fc, -9.2 - 2.2 * fc);
    camPos.x += (camWant.x - camPos.x) * k; camPos.y += (camWant.y - camPos.y) * k; camPos.z += (camWant.z - camPos.z) * k;
    camLook.x += (G.x * 0.45 - camLook.x) * k;
    camLook.y += (((1.7 + G.y * 0.3) * (1 - fc) + (G.y - 1.6) * fc) - camLook.y) * k;
    camera.position.copyFrom(camPos);
    if (G.shake > 0) {
      G.shake = Math.max(0, G.shake - dt * 1.6);
      camera.position.x += (Math.random() - 0.5) * G.shake * 0.6; camera.position.y += (Math.random() - 0.5) * G.shake * 0.6;
    }
    camera.setTarget(camLook);
    G.fovKick *= Math.exp(-dt * 6);
    camera.fov += ((0.92 + RUN.clamp((G.speed - CFG.startSpeed) / (CFG.maxSpeed - CFG.startSpeed), 0, 1) * 0.14 + G.fovKick) - camera.fov) * k;
  }

  let errShown = false;
  engine.runRenderLoop(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    try { update(dt); } catch (e) { if (!errShown) { errShown = true; console.error(e); window.RUN_fail && window.RUN_fail("Error en el juego: " + (e && e.message)); } }
    scene.render();
  });
  window.addEventListener("resize", () => engine.resize());

  /* ------------------------------ Arranque ------------------------------ */
  function ready(ok) {
    ui.play.disabled = false; ui.play.textContent = "¡JUGAR!";
    ui.vsBtn.disabled = false;
    if (RUN.Versus.pendingCode) { RUN.Versus.open(RUN.Versus.pendingCode); RUN.Versus.pendingCode = null; }
    if (!ok) {
      ui.warn.classList.remove("hidden");
      ui.warn.textContent = "No se pudo cargar el modelo (" + CFG.modelFolder + CFG.modelFile + "). Se usa un personaje provisorio. Revisá la consola (F12).";
    }
  }
  // Si algo tarda demasiado (modelos pesados), igual se habilita el botón
  const watchdog = setTimeout(() => { if (ui.play.disabled) { console.warn("[Ramma Runner] La carga tarda demasiado."); ready(true); } }, 90000);
  ui.play.textContent = "Cargando…";
  Promise.all([
    RUN.Player.load(scene),
    RUN.Models.load((n, total) => { ui.play.textContent = "Cargando ciudad… " + n + "/" + total; })
      .then(() => { if (RUN.Models.buildings.length || RUN.Models.bench) RUN.World.reset(); })   // regenera la ciudad con tus modelos
      .catch((e) => console.warn("[Ramma Runner] Modelos de la ciudad:", e))
  ]).then(([ok]) => { ui.play.textContent = "Preparando ciudad…"; return new Promise((res) => RUN.World.prewarm(res)).then(() => ok); })
    .then((ok) => { clearTimeout(watchdog); ready(ok); })
    .catch((e) => { clearTimeout(watchdog); console.error(e); ready(false); });

  resetRun();
  RUN.debug = { G, scene, engine };   // para depurar desde la consola del navegador
})();
