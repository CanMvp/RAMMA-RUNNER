/* Medidor de rendimiento opcional. Se activa de cualquiera de estas formas:
   - tocando 5 veces seguidas el contador de monedas del menú (sirve en celulares; se recuerda hasta que lo repitas para apagarlo),
   - con ?perf=1 (o #perf) al final de la dirección.
   Muestra FPS, tiempos de CPU/GPU, draw calls y memoria, y un botón para copiar el informe. */
(function () {
  const KEY = "rr_perf";
  let inUrl = false; try { inUrl = /[?&#]perf(=1|&|$)/.test(location.search + location.hash) || /[?&#]perf(=1|&|$)/.test(document.referrer); } catch (e) {}
  let on = inUrl || localStorage.getItem(KEY) === "1", built = false, box, timer;
  let taps = [];
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest || !e.target.closest(".totalCoins")) return;
    const n = performance.now(); taps = taps.filter((t) => n - t < 2500); taps.push(n);
    if (taps.length >= 5) { taps = []; on = !on; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (err) {} apply(); }
  }, true);
  function apply() { if (on) { if (!built) build(); else box.style.display = "block"; } else if (box) box.style.display = "none"; }
  apply();
  function build() {
    built = true;
  const B = BABYLON;
  box = document.createElement("div");
  box.style.cssText = "position:fixed;left:6px;bottom:6px;z-index:999;background:rgba(0,0,0,.72);color:#9f9;font:11px/1.35 monospace;padding:6px 8px;border-radius:8px;white-space:pre;pointer-events:auto";
  const btn = document.createElement("button");
  btn.textContent = "Copiar informe"; btn.style.cssText = "display:block;margin-top:5px;font:11px monospace;padding:3px 6px";
  const txt = document.createElement("div"); box.appendChild(txt); box.appendChild(btn); document.body.appendChild(box);
  let report = "", fr = 0, t0 = performance.now(), worst = 0, last = performance.now(), ein, sin, samples = [];
  function start() {
    const d = RUN.debug; if (!d || !d.scene || !d.engine) return setTimeout(start, 500);
    const scene = d.scene, engine = d.engine;
    sin = new B.SceneInstrumentation(scene); sin.captureFrameTime = sin.captureActiveMeshesEvaluationTime = sin.captureRenderTime = sin.captureRenderTargetsRenderTime = sin.captureParticlesRenderTime = sin.captureSpritesRenderTime = sin.captureCameraRenderTime = true; sin.captureDrawCalls = true;
    ein = new B.EngineInstrumentation(engine); ein.captureGPUFrameTime = true;
    scene.onAfterRenderObservable.add(() => { const n = performance.now(), dt = n - last; last = n; if (dt > worst) worst = dt; fr++; });
    setInterval(() => {
      const n = performance.now(), fps = fr * 1000 / (n - t0), m = performance.memory;
      const gpu = ein.gpuFrameTimeCounter.current ? (ein.gpuFrameTimeCounter.current * 1e-6).toFixed(1) + " ms" : "n/d";
      const lines = [
        "FPS " + fps.toFixed(0) + "   peor cuadro " + worst.toFixed(0) + " ms",
        "CPU cuadro " + sin.frameTimeCounter.current.toFixed(1) + " ms  (meshes activos " + sin.activeMeshesEvaluationTimeCounter.current.toFixed(1) + ", render " + sin.renderTimeCounter.current.toFixed(1) + ", sombras/targets " + sin.renderTargetsRenderTimeCounter.current.toFixed(1) + ")",
        "GPU cuadro " + gpu,
        "draw calls " + sin.drawCallsCounter.current + "   meshes activos " + scene.getActiveMeshes().length + "   triángulos " + ((scene.getActiveIndices() / 3) | 0),
        "resolución " + engine.getRenderWidth() + "x" + engine.getRenderHeight() + "  (escala " + engine.getHardwareScalingLevel().toFixed(2) + ")  gráficos " + (localStorage.getItem("rr_gfx") || "auto"),
        "texturas " + scene.textures.length + "   materiales " + scene.materials.length + (m ? "   heap JS " + (m.usedJSHeapSize / 1048576).toFixed(0) + " MB" : "")
      ];
      txt.textContent = lines.join("\n"); report = lines.join("\n") + "\n" + navigator.userAgent + "\n" + engine.getGlInfo().renderer;
      samples.push(fps); if (samples.length > 60) samples.shift();
      fr = 0; t0 = n; worst = 0;
    }, 1000);
  }
  btn.onclick = () => { const r = report + "\nFPS (últimos " + samples.length + " s): " + samples.map((x) => x.toFixed(0)).join(","); (navigator.clipboard ? navigator.clipboard.writeText(r) : Promise.reject()).then(() => (btn.textContent = "¡Copiado!"), () => prompt("Copiá el informe:", r)); setTimeout(() => (btn.textContent = "Copiar informe"), 1500); };
  start();
  }
})();
