/* Asfalto mojado: un PBRMaterial con rugosidad variable y ondas. */
RUN.Agua = {
  maps(W, H) {                       // máscara irregular por ruido fractal: seco, húmedo y charco
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise = (u, v, px, py) => { const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const h = (p, q) => hash(p % px, q % py); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
    const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const water = new Float32Array(W * H), damp = new Float32Array(W * H), hgt = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, i = y * W + x;
      const n = noise(u, v, 4, 9) * 0.6 + noise(u, v, 11, 25) * 0.28 + noise(u, v, 37, 83) * 0.12;
      water[i] = step(0.6, 0.66, n); damp[i] = step(0.45, 0.64, n);
      hgt[i] = water[i] * noise(u, v, 24, 70) * 0.5 + (1 - water[i]) * hash(x, y) * 0.9;
    }
    return { water, damp, hgt };
  },
  apply(scene) {
    const B = BABYLON, A = RUN.assets, W = 256, H = 512, { water, damp, hgt } = this.maps(W, H);
    const canvas = (fill) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), im = x.createImageData(W, H);
      for (let i = 0; i < W * H; i++) im.data.set(fill(i), i * 4); x.putImageData(im, 0, 0); return c; };
    const dyn = (name, src) => { const t = new B.DynamicTexture(name, { width: W, height: H }, scene, true); t.getContext().drawImage(src, 0, 0); t.update(); t.anisotropicFilteringLevel = 8; return t; };
    // el agua oscurece el asfalto (bordes suaves)
    const ctx = A.texTrack.getContext(), s = A.texTrack.getSize();
    ctx.drawImage(canvas((i) => [6, 10, 22, 28 + damp[i] * 40 + water[i] * 60]), 0, 0, s.width, s.height); A.texTrack.update();
    const rough = dyn("wetR", canvas((i) => [255, 255 * ((0.44 - damp[i] * 0.12 + (((i * 7919) % 97) / 97 - 0.5) * 0.1) * (1 - water[i]) + 0.07 * water[i]), 0, 255]));
    const bump = dyn("wetN", canvas((i) => { const x = i % W, row = i - x, dx = hgt[row + (x + 1) % W] - hgt[i], dy = hgt[(i + W) % (W * H)] - hgt[i]; return [128 - dx * 110, 128 + dy * 110, 255, 255]; }));
    bump.level = 0.5;
    const m = new B.PBRMaterial("wetTrack", scene);
    m.albedoTexture = A.texTrack; m.bumpTexture = bump; m.metallicTexture = rough; m.metallic = 1; m.roughness = 1;
    m.useRoughnessFromMetallicTextureAlpha = false; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true;
    m.usePhysicalLightFalloff = false; m.environmentIntensity = 0.8; m.directIntensity = 1.2;
    m.reflectionTexture = A.envTex(0.9);
    scene.meshes.forEach((x) => { if (x.material === A.matTrack) x.material = m; });
    A.dropPbr(A.matTrack); A.matTrack = m;            // el asfalto viejo ya no se dibuja: no se le generan mapas
    // veredas y fondo: mismas texturas de humedad y ondas, con acabado más mate
    const joints = null;       // antes se forzaba la generación de TODOS los mapas PBR solo para leer este; edificios.js reemplaza esta vereda por pbrPave
    const wet = (old, name, roughness, normal, glow) => {
      const p = new B.PBRMaterial(name, scene);
      p.albedoTexture = old.diffuseTexture; p.albedoColor = new B.Color3(0.85, 0.85, 0.9);
      p.bumpTexture = normal || bump; p.metallicTexture = rough; p.metallic = 1; p.roughness = roughness;
      p.useRoughnessFromMetallicTextureAlpha = false; p.useRoughnessFromMetallicTextureGreen = true; p.useMetallnessFromMetallicTextureBlue = true;
      p.usePhysicalLightFalloff = false; p.environmentIntensity = 0.65; p.reflectionTexture = m.reflectionTexture;
      p.emissiveColor = new B.Color3(glow, glow, glow * 1.4);
      scene.meshes.forEach((x) => { if (x.material === old) x.material = p; });
      A.dropPbr(old);
      return p;
    };
    A.matPave = wet(A.matPave, "wetPave", 1.3, joints, 0.025);
    A.matBack = wet(A.matBack, "wetBack", 1.15, null, 0.015);
    // cordones: brillo húmedo suave
    const curb = A.mats.curb;
    if (curb) { curb.specularColor = new B.Color3(0.35, 0.35, 0.42); curb.specularPower = 48; }
  }
};
