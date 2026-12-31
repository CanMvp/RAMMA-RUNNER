/* Atmósfera: horizonte urbano lejano y bruma luminosa al fondo de la calle. No agrega luces ni postprocesos. */
RUN.Atmos = {
  FOG: "#2a1e50",
  skyline(c, w, h) {                    // dos capas de siluetas: la lejana, más clara por el aire
    const R = Math.random;
    [["#342866", 0.62, 0.12], ["#211a44", 0.42, 0.3]].forEach(([col, max, lit]) => {
      for (let x = 0; x < w;) {
        const bw = 14 + R() * 34, bh = h * (0.14 + R() * R() * max), y = h * 0.72 - bh;
        c.fillStyle = col; c.fillRect(x, y, bw, h - y);
        if (R() < 0.25) c.fillRect(x + bw / 2 - 1, y - 12, 2, 12);
        for (let j = y + 5; j < h * 0.68; j += 7) for (let i = x + 3; i < x + bw - 3; i += 6) if (R() < lit) {
          c.fillStyle = R() < 0.7 ? "rgba(255,200,130,.5)" : "rgba(150,190,255,.45)"; c.fillRect(i, j, 2, 3);
        }
        x += bw + R() * 5;
      }
    });
    const g = c.createLinearGradient(0, h * 0.35, 0, h * 0.75);       // bruma que funde las bases con la niebla
    g.addColorStop(0, "rgba(42,30,80,0)"); g.addColorStop(1, this.FOG);
    c.globalCompositeOperation = "source-atop"; c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "source-over"; c.fillStyle = this.FOG; c.fillRect(0, h * 0.75, w, h * 0.25);
  },
  init(scene) {
    const B = BABYLON;
    const mat = (name, t) => {
      const m = new B.StandardMaterial(name, scene);
      m.disableLighting = true; m.fogEnabled = false; m.backFaceCulling = false; m.disableDepthWrite = true;
      m.diffuseColor = B.Color3.Black(); m.emissiveTexture = t;
      return m;
    };
    const t = new B.DynamicTexture("skylineT", { width: 2048, height: 256 }, scene, true);
    this.skyline(t.getContext(), 2048, 256); t.update(); t.hasAlpha = true; t.uScale = 2;
    const ring = B.MeshBuilder.CreateCylinder("skyline", { diameter: 540, height: 130, tessellation: 48, cap: B.Mesh.NO_CAP }, scene);
    ring.material = mat("skylineM", t); ring.material.opacityTexture = t;
    ring.position.y = 28; ring.infiniteDistance = true; ring.isPickable = false; ring.alphaIndex = 1000;
    const gt = new B.DynamicTexture("hazeT", 128, scene, true), c = gt.getContext();
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, "rgb(150,95,170)"); g.addColorStop(0.5, "rgb(55,38,95)"); g.addColorStop(1, "#000");
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); gt.update();
    const hm = mat("hazeM", gt); hm.alphaMode = B.Engine.ALPHA_ADD; hm.alpha = 0.35;
    const haze = [[115, 34, 16], [175, 80, 36]].map(([z, w, h], i) => {   // detrás de lo cercano: la oculta el depth test
      const p = B.MeshBuilder.CreatePlane("haze" + i, { width: w, height: h }, scene);
      p.material = hm; p.position.set(0, h * 0.2, z); p.isPickable = false; p.alphaIndex = 1001 + i;
      if (RUN.assets.glow) RUN.assets.glow.addExcludedMesh(p);
      return p;
    });
    if (RUN.assets.glow) RUN.assets.glow.addExcludedMesh(ring);
    const moon = scene.getMeshByName("moon");       // en las zonas sin luna también se ocultan
    scene.onBeforeRenderObservable.add(() => { const v = moon ? moon.visibility : 1; ring.visibility = v; haze.forEach((p) => { p.visibility = v; }); });
  }
};
