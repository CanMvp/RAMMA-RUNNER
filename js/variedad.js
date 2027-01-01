/* Variedad de edificios: los 8 modelos base tienen variantes con otro color, otra altura y otros carteles.
   Las variantes reutilizan las mismas texturas (solo se cambia el tinte del material), así que casi no suman memoria. */
RUN.Variedad = (function () {
  const B = BABYLON, A = RUN.assets;
  // tinte por variante k (multiplica el color de la pared y de las molduras)
  const TINT = { 1: [1.14, 0.93, 0.84], 2: [0.84, 0.97, 1.16] }, TRIM = { 1: [1.05, 0.97, 0.9], 2: [0.92, 0.98, 1.06] };
  const made = {}, tiers = {};
  const TIER_WALL = ["#86443a", "#a79c8a", "#566f93"];

  function copyPbr(src, name, tint) {
    const m = new B.PBRMaterial(name, A.scene);
    ["albedoTexture", "bumpTexture", "metallicTexture", "reflectionTexture", "emissiveTexture"].forEach((k) => { if (src[k]) m[k] = src[k]; });
    ["metallic", "roughness", "useRoughnessFromMetallicTextureAlpha", "useRoughnessFromMetallicTextureGreen", "useMetallnessFromMetallicTextureBlue", "useAmbientOcclusionFromMetallicTextureRed",
      "usePhysicalLightFalloff", "environmentIntensity", "directIntensity", "maxSimultaneousLights", "emissiveIntensity"].forEach((k) => { if (src[k] !== undefined) m[k] = src[k]; });
    m.emissiveColor = src.emissiveColor.clone();
    m.albedoColor = new B.Color3(src.albedoColor.r * tint[0], src.albedoColor.g * tint[1], src.albedoColor.b * tint[2]);
    return m;
  }

  return {
    /* nombres de los materiales de la variante k del edificio i (null = el original) */
    mats(i, k) {
      if (!k || RUN.CONFIG.buildingVariety === false) return null;
      const id = i + "t" + k;
      if (made[id]) return made[id];
      const r = {};
      for (const base of ["side", "face", "trim"]) {
        const src = A.mats[base + i], key = base + id;
        if (src && src.getClassName && src.getClassName() === "PBRMaterial") {
          A.mats[key] = copyPbr(src, "v_" + key, base === "trim" ? TRIM[k] : TINT[k]);
          r[base] = key;
        } else r[base] = base + i;       // sin PBR: queda el original
      }
      return (made[id] = r);
    },
    /* pared del cuerpo superior retranqueado (3 colores compartidos entre edificios) */
    tier(i) {
      const v = A.buildingVariants[i], g = v.brick ? 0 : v.arch ? 1 : 2, key = "tier" + g;
      if (!tiers[key]) {
        const m = A.facadeMat(key, TIER_WALL[g], 8.4, 6.4);
        if (m.emissiveTexture) m.emissiveTexture.level = 1.45;
        m.diffuseColor = new B.Color3(1.3, 1.3, 1.32);
        tiers[key] = key;
      }
      return key;
    }
  };
})();
