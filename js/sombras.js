/* Sombras: más objetos urbanos proyectan sombra (postes, bancos, cestos). No cambia luces. */
RUN.Sombras = {
  ssao: null,
  level(level, scene, camera, shadow, rebuildFx) {
    const B = BABYLON;
    try { shadow.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; } catch (e) {}
    if (this.ssao) {                      // (ya no se crea: era exclusivo del nivel Alto anterior; por si quedara uno, se limpia)
      rebuildFx();
      try { this.ssao.dispose(); } catch (e) {}
      this.ssao = null;
      try { scene.disableGeometryBufferRenderer(); } catch (e) {}
    }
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
