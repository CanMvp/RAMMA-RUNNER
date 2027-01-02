/* Sombras de contacto: SSAO2 (solo PC en calidad Alta) y más objetos urbanos que proyectan sombra. No cambia luces. */
RUN.Sombras = {
  ssao: null,
  level(level, scene, camera, shadow, rebuildFx) {
    const B = BABYLON;
    const want = level === "high" && !matchMedia("(pointer: coarse)").matches && B.SSAO2RenderingPipeline && B.SSAO2RenderingPipeline.IsSupported;
    try { shadow.filteringQuality = level === "high" && !matchMedia("(pointer: coarse)").matches ? B.ShadowGenerator.QUALITY_HIGH : B.ShadowGenerator.QUALITY_MEDIUM; } catch (e) {}
    if (!!want === !!this.ssao) return;
    rebuildFx();                          // la oclusión va antes del tonemapping: se rearma la cadena
    if (this.ssao) {
      this.ssao.dispose(); this.ssao = null;
      try { scene.disableGeometryBufferRenderer(); } catch (e) {}     // sin esto el búfer de geometría seguiría dibujando toda la escena en cada cuadro aunque ya no haya SSAO
      return;
    }
    try {
      const s = new B.SSAO2RenderingPipeline("ssao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, [camera], true);
      s.radius = 1.1; s.totalStrength = 0.85; s.base = 0.15; s.samples = 12; s.maxZ = 70; s.minZAspect = 0.3; s.expensiveBlur = true;
      if (scene.geometryBufferRenderer) scene.geometryBufferRenderer.renderTransparentMeshes = false;   // bruma y halos no ocluyen
      this.ssao = s;
    } catch (e) { console.warn("[Ramma Runner] SSAO no disponible", e); }
  },
  cast(root) {                            // postes, bancos, cestos y piezas metálicas
    const A = RUN.assets; if (!A.shadow) return;
    root.getChildMeshes().forEach((x) => {
      const m = x.sourceMesh || x;
      if (m._casts || !m.receiveShadows || !/^(cyl|sph):|bench|wood|bin|steel|black|lampPost/i.test(m.name)) return;
      m._casts = true; A.shadow.addShadowCaster(m);
    });
  },
  receivers() { Object.values(RUN.assets.masters).forEach((m) => { if (m.material && /^pbr(Side|Face|Trim)/.test(m.material.name)) m.receiveShadows = true; }); if (RUN.assets.syncBaked) RUN.assets.syncBaked(); }
};
