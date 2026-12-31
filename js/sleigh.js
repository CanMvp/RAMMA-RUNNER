/* ==========================================================================
   sleigh.js — Poder "Trineo": Ramma vuela sentado en un trineo rojo tirado por dos renos.
   · RUN.Sleigh.buildIcon(root)  → trineo chico que flota en la pista (el item que se agarra).
   · RUN.Sleigh.update(...)      → trineo + renos a tamaño real que siguen al jugador mientras vuela.
   · Monedas del cielo           → hileras de monedas en el aire, sin obstáculos (como el jetpack de Subway Surfers).
   No usa RUN.gr(): no cambia la pista del 1 vs 1.
   ========================================================================== */
(function () {
  const B = BABYLON, A = RUN.assets, CFG = RUN.CONFIG;
  const S = (RUN.Sleigh = {});
  const laneX = (i) => (i - 1) * CFG.laneWidth;
  let ready = false;

  function mats() {
    if (ready) return; ready = true;
    A.mat("sleighRed", "#c4121b", { spec: 0.45, emissive: "#3c0508" });
    A.mat("sleighRedDark", "#86090f", { spec: 0.3, emissive: "#220305" });
    A.mat("sleighGold", "#e0b040", { spec: 0.9, emissive: "#5a4210" });
    A.mat("sleighWood", "#6a3d20", { spec: 0.15, emissive: "#1e1008" });
    A.mat("sleighCream", "#f4ead2", { spec: 0.2, emissive: "#6a6250" });
    A.mat("sleighIron", "#2b2e35", { spec: 0.7, emissive: "#0d0e11" });
    A.mat("sleighLamp", "#ffe6a0", { spec: 0.4, emissive: "#ffcf66" });
    A.mat("giftGreen", "#1f8a4a", { spec: 0.3, emissive: "#073018" });
    A.mat("giftBlue", "#2a62c9", { spec: 0.3, emissive: "#0a1d44" });
    A.mat("deerBrown", "#8c5028", { spec: 0.18, emissive: "#2c1809" });
    A.mat("deerLight", "#cf9460", { spec: 0.15, emissive: "#4a2f1a" });
    A.mat("deerAntler", "#dcc59b", { spec: 0.2, emissive: "#4a402c" });
    A.mat("deerNose", "#ff2233", { spec: 0.8, emissive: "#ff1a2a" });
    A.mat("deerEye", "#0c0c10", { spec: 0.9 });
    A.mat("deerHoof", "#2a2118", { spec: 0.3 });
    A.mat("deerHarness", "#5b1710", { spec: 0.3, emissive: "#1c0805" });
  }

  /* ---------- Trineo rojo (el piso del trineo está en y = 0; el asiento en z ≈ 0) ---------- */
  function buildSleigh(root) {
    mats();
    const P = (k, m, o) => A.part(k, m, root, o);
    const PI2 = Math.PI / 2;
    for (const s of [-0.85, 0.85]) {
      P("box", "sleighIron", { x: s, y: -0.42, z: 0.2, sx: 0.12, sy: 0.12, sz: 3.8 });                       // patín
      P("box", "sleighIron", { x: s, y: -0.2, z: 2.3, sx: 0.12, sy: 0.12, sz: 0.8, rx: -0.75 });             // punta curvada del patín
      P("sph", "sleighGold", { x: s, y: 0.0, z: 2.62, sx: 0.2, sy: 0.2, sz: 0.2 });
      for (const z of [-1.1, 0.2, 1.3]) P("cyl", "sleighIron", { x: s, y: -0.2, z, sx: 0.08, sy: 0.5, sz: 0.08 });   // soportes
    }
    P("box", "sleighWood", { y: 0.0, z: 0, sx: 1.9, sy: 0.14, sz: 3.0 });                                      // piso
    for (const s of [-0.95, 0.95]) {
      P("box", "sleighRed", { x: s, y: 0.52, z: 0, sx: 0.16, sy: 1.0, sz: 2.9 });                              // costados
      P("box", "sleighGold", { x: s, y: 1.04, z: 0, sx: 0.2, sy: 0.07, sz: 2.9 });                             // vivo dorado
      P("box", "sleighGold", { x: s * 1.04, y: 0.5, z: 0, sx: 0.04, sy: 0.1, sz: 2.5 });
      P("cyl", "sleighRed", { x: s, y: 1.0, z: 1.55, rz: PI2, sx: 0.55, sy: 0.2, sz: 0.55 });                    // voluta delantera
      P("cyl", "sleighGold", { x: s * 1.1, y: 1.0, z: 1.55, rz: PI2, sx: 0.3, sy: 0.05, sz: 0.3 });
    }
    P("box", "sleighRed", { y: 0.55, z: 1.45, sx: 1.9, sy: 0.9, sz: 0.14 });                                   // frente
    P("sph", "sleighGold", { y: 0.62, z: 1.54, sx: 0.36, sy: 0.36, sz: 0.08 });
    P("box", "sleighRed", { y: 1.0, z: -1.45, sx: 1.9, sy: 1.55, sz: 0.2, rx: -0.18 });                        // respaldo
    P("box", "sleighCream", { y: 0.95, z: -1.3, sx: 1.5, sy: 1.1, sz: 0.12, rx: -0.18 });                      // almohadón del respaldo
    P("cyl", "sleighRed", { y: 1.82, z: -1.55, rz: PI2, sx: 0.4, sy: 1.9, sz: 0.4 });                          // voluta del respaldo
    P("cyl", "sleighGold", { y: 1.82, z: -1.55, rz: PI2, sx: 0.2, sy: 2.0, sz: 0.2 });
    P("box", "sleighCream", { y: 0.3, z: -0.2, sx: 1.6, sy: 0.3, sz: 1.5 });                                   // asiento
    P("box", "sleighRedDark", { y: 0.47, z: -0.2, sx: 1.5, sy: 0.06, sz: 1.4 });
    P("box", "giftGreen", { x: -0.6, y: 0.32, z: 1.0, sx: 0.5, sy: 0.5, sz: 0.5, ry: 0.3 });                   // regalos adelante
    P("box", "sleighGold", { x: -0.6, y: 0.32, z: 1.0, sx: 0.1, sy: 0.52, sz: 0.52, ry: 0.3 });
    P("box", "giftBlue", { x: 0.6, y: 0.28, z: 1.05, sx: 0.42, sy: 0.42, sz: 0.42, ry: -0.4 });
    P("box", "sleighCream", { x: 0.6, y: 0.28, z: 1.05, sx: 0.09, sy: 0.44, sz: 0.44, ry: -0.4 });
    P("cyl", "sleighGold", { x: 0.95, y: 1.7, z: -1.5, sx: 0.06, sy: 0.7, sz: 0.06 });                          // farolito
    P("box", "sleighLamp", { x: 0.95, y: 2.1, z: -1.5, sx: 0.22, sy: 0.3, sz: 0.22 });
    P("cone", "sleighGold", { x: 0.95, y: 2.34, z: -1.5, sx: 0.3, sy: 0.14, sz: 0.3 });
    return root;
  }

  /* ---------- Reno (el centro del cuerpo está en y = 0; las patas cuelgan hasta ≈ -1) ---------- */
  function buildDeer(parent, phase) {
    const D = A.node("deer", parent);
    const P = (k, m, o, p) => A.part(k, m, p || D, o);
    P("sph", "deerBrown", { y: 0.0, z: 0.05, sx: 0.85, sy: 0.9, sz: 1.75 });                                   // cuerpo
    P("sph", "deerBrown", { y: 0.12, z: 0.7, sx: 0.9, sy: 1.0, sz: 0.9 });                                     // pecho
    P("sph", "deerBrown", { y: 0.05, z: -0.7, sx: 0.85, sy: 0.9, sz: 0.9 });                                   // grupa
    P("sph", "deerLight", { y: -0.22, z: 0.1, sx: 0.6, sy: 0.5, sz: 1.2 });                                    // panza clara
    P("sph", "deerLight", { y: 0.4, z: -1.1, sx: 0.3, sy: 0.3, sz: 0.3 });                                     // cola
    P("sph", "deerBrown", { y: 0.55, z: 1.05, sx: 0.5, sy: 0.55, sz: 0.5 });                                   // cuello
    P("sph", "deerBrown", { y: 0.88, z: 1.2, sx: 0.44, sy: 0.5, sz: 0.44 });
    P("sph", "deerBrown", { y: 1.18, z: 1.36, sx: 0.4, sy: 0.45, sz: 0.4 });
    P("sph", "deerBrown", { y: 1.45, z: 1.55, sx: 0.5, sy: 0.5, sz: 0.6 });                                    // cabeza
    P("sph", "deerLight", { y: 1.36, z: 1.88, sx: 0.34, sy: 0.3, sz: 0.4 });                                   // hocico
    P("sph", "deerNose", { y: 1.4, z: 2.07, sx: 0.2, sy: 0.2, sz: 0.2 });                                      // nariz roja
    for (const s of [-1, 1]) {
      P("sph", "deerEye", { x: s * 0.2, y: 1.53, z: 1.8, sx: 0.09, sy: 0.11, sz: 0.09 });
      P("sph", "deerBrown", { x: s * 0.3, y: 1.78, z: 1.38, sx: 0.14, sy: 0.34, sz: 0.2, rz: -s * 0.6 });       // orejas
      P("cyl", "deerAntler", { x: s * 0.2, y: 2.05, z: 1.4, sx: 0.07, sy: 0.75, sz: 0.07, rz: -s * 0.3 });      // cuernos: tronco y púas
      P("cyl", "deerAntler", { x: s * 0.38, y: 2.28, z: 1.4, sx: 0.05, sy: 0.4, sz: 0.05, rz: -s * 0.95 });
      P("cyl", "deerAntler", { x: s * 0.3, y: 2.0, z: 1.58, sx: 0.05, sy: 0.34, sz: 0.05, rz: -s * 0.5, rx: 0.8 });
      P("cyl", "deerAntler", { x: s * 0.5, y: 2.5, z: 1.4, sx: 0.05, sy: 0.32, sz: 0.05, rz: s * 0.15 });
    }
    P("box", "deerHarness", { y: 0.52, z: 1.0, sx: 0.98, sy: 0.14, sz: 0.14 });                                // arnés
    P("box", "deerHarness", { y: 0.15, z: 0.62, sx: 0.98, sy: 0.12, sz: 0.12 });
    for (const x of [-0.3, 0, 0.3]) P("sph", "sleighGold", { x, y: 0.4, z: 1.08, sx: 0.15, sy: 0.15, sz: 0.15 });  // cascabeles
    const legs = [];
    for (const [x, z, ph] of [[-0.28, 0.7, 0], [0.28, 0.7, Math.PI], [-0.28, -0.7, Math.PI], [0.28, -0.7, 0]]) {
      const pivot = A.node("leg", D); pivot.position.set(x, -0.35, z);
      P("cyl", "deerBrown", { y: -0.5, sx: 0.17, sy: 1.0, sz: 0.17 }, pivot);
      P("cyl", "deerHoof", { y: -1.02, sx: 0.2, sy: 0.12, sz: 0.2 }, pivot);
      legs.push({ pivot, ph });
    }
    return { root: D, legs, phase };
  }

  /* ---------- Item del mundo: trineo chico flotando ---------- */
  S.buildIcon = function (root) {
    const body = A.node("sleighIcon", root);
    buildSleigh(body);
    body.scaling.setAll(0.36); body.rotation.y = 0.5;
    body.position.y = -0.1;
    return body;
  };

  /* ---------- Trineo + renos a tamaño real ---------- */
  let rig = null;
  function getRig() {
    if (rig) return rig;
    mats();
    const root = A.node("sleighRig");
    const body = A.node("rigBody", root); body.scaling.setAll(CFG.sleighScale || 0.68);      // tamaño del trineo y los renos en relación a Ramma
    const sl = A.node("sleigh", body);
    buildSleigh(sl);
    const deer = [];
    for (const [x, ph] of [[-0.75, 0], [0.75, 1.3]]) {
      const d = buildDeer(body, ph);
      d.root.position.set(x, 0.95, 4.6);
      deer.push(d);
    }
    const P = (k, m, o) => A.part(k, m, body, o);
    for (const s of [-0.75, 0.75]) P("cyl", "sleighWood", { x: s, y: 0.7, z: 2.95, rx: Math.PI / 2, sx: 0.1, sy: 3.2, sz: 0.1 });   // varas hasta los renos
    for (const s of [-0.38, 0.38]) P("cyl", "deerHarness", { x: s, y: 1.2, z: 2.6, rx: Math.PI / 2, sx: 0.05, sy: 4.2, sz: 0.05 });  // riendas
    root.setEnabled(false);
    rig = { root, body, sleigh: sl, deer, on: false, sit: 0, t: 0, bob: 0, px: null, py: 0, vx: 0, vy: 0 };
    return rig;
  }
  S.warm = function (parent) { const r = getRig(); r.root.parent = parent; r.root.position.set(0, 0, 0); r.root.setEnabled(true); return r; };
  S.unwarm = function () { if (rig) { rig.root.parent = null; rig.root.setEnabled(false); } };

  S.sit = () => (rig ? rig.sit : 0);
  S.bob = () => (rig ? rig.bob * rig.sit : 0);          // vaivén vertical del trineo (Ramma lo acompaña)

  /* active: vuela y se ve · x,y: posición del jugador · bank: inclinación lateral · left: segundos de vuelo que quedan */
  S.update = function (dt, o) {
    if (sky.root) sky.root.setEnabled(o.show !== false);
    if (!rig && !o.active) { skyStep(dt, o.speed, 0, false); return; }
    const r = getRig();
    if (o.active !== r.on) { r.on = o.active; r.root.setEnabled(o.active); }
    r.sit += ((o.active ? 1 : 0) - r.sit) * (1 - Math.exp(-dt * 10));
    if (!o.active) { skyStep(dt, o.speed, 0, false); return; }
    r.t += dt;
    const t = r.t, run = o.speed > 0.5 ? 1 : 0.15;
    if (r.px === null) { r.px = o.x; r.py = o.y; }
    const ds = dt > 1e-4 ? dt : 1e-4;
    const kv = 1 - Math.exp(-dt * 7);
    r.vx += ((o.x - r.px) / ds - r.vx) * kv; r.vy += ((o.y - r.py) / ds - r.vy) * kv;      // velocidades suavizadas (lateral y vertical)
    r.px = o.x; r.py = o.y;
    const w = 7.5;                                                                          // frecuencia del galope
    const g1 = Math.sin(t * w + 1.1), g2 = Math.sin(t * w * 0.5);
    // el trineo "siente" el galope: rebote por zancada, cabeceo, balanceo al alternar patas y pequeñas sacudidas de los patines
    r.bob = (g1 * 0.075 + Math.sin(t * 2.1) * 0.035 + Math.sin(t * 17.0) * 0.008) * run;
    r.root.position.set(o.x, o.y + r.bob, 0);
    const clampN = (v, m) => Math.max(-m, Math.min(m, v));
    const kr = 1 - Math.exp(-dt * 6);
    const roll = (o.bank || 0) * 1.4 + (g2 * 0.04 + Math.sin(t * 1.5) * 0.02) * run;
    const yaw = clampN(Math.atan2(r.vx, Math.max(8, o.speed)) * 0.9, 0.3) + Math.sin(t * w * 0.5 + 0.6) * 0.022 * run;   // trompa hacia donde va + leve coleo
    const pitch = clampN(-r.vy * 0.045, 0.28) + (Math.cos(t * w + 1.1) * 0.035 + Math.sin(t * 1.9 + 0.7) * 0.02) * run;
    const ks = 1 - Math.exp(-dt * 14);                                                    // el movimiento del galope responde rápido
    r.root.rotation.z += (roll - r.root.rotation.z) * ks;
    r.root.rotation.y += (yaw - r.root.rotation.y) * kr;
    r.root.rotation.x += (pitch - r.root.rotation.x) * ks;
    for (const d of r.deer) {
      const ph = t * w + d.phase;
      d.root.position.y = 0.95 + Math.sin(ph + 1.1) * 0.11 * run;                           // un rebote por zancada
      d.root.rotation.x = Math.cos(ph + 0.4) * 0.07 * run;                                  // cabecea con el galope
      d.root.rotation.z = Math.sin(ph * 0.5) * 0.03 * run;
      for (const l of d.legs) {
        const front = l.pivot.position.z > 0;
        const sw = Math.sin(ph + l.ph);
        l.pivot.rotation.x = (sw * (front ? 0.85 : 0.65) + (front ? -0.18 : 0.12)) * run;   // patas delanteras se adelantan más
      }
    }
    skyStep(dt, o.speed, o.left, true);
  };

  /* ---------- Monedas del cielo ---------- */
  const sky = { list: [], zNext: 0, seg: null, on: false, root: null, t: 0 };
  function skyRoot() { if (!sky.root) sky.root = A.node("skyCoins"); return sky.root; }
  function spawnCoin(x, y, z) {
    const it = A.acquire("coinT", RUN.World.newCoin);
    it.root.parent = skyRoot();
    it.root.position.set(x, y, z);
    sky.list.push({ it, x, y, z });
  }
  function nextCoin() {
    let s = sky.seg;
    if (!s || s.i >= s.n) {                                    // nueva hilera: otro carril (a veces el mismo), con un hueco antes
      const lane = !s ? 1 : Math.max(0, Math.min(2, s.lane + [-1, 0, 1][Math.floor(Math.random() * 3)]));
      s = sky.seg = { lane, i: 0, n: 7 + Math.floor(Math.random() * 4) };
      if (sky.first) sky.first = false; else sky.zNext += 6;
    }
    const y = CFG.flyHeight + 1.4;                              // hileras rectas: todas a la misma altura
    spawnCoin(laneX(s.lane), y, sky.zNext);
    sky.zNext += 2.0; s.i++;
  }
  S.skyStart = function () { sky.on = true; sky.zNext = 24; sky.seg = null; sky.first = true; };
  S.skyStop = function () { sky.on = false; };
  function skyStep(dt, speed, left, flying) {
    sky.t += dt;
    const dz = speed * dt;
    sky.zNext -= dz;
    for (let i = sky.list.length - 1; i >= 0; i--) {
      const c = sky.list[i]; c.z -= dz;
      if (c.z < -8) { A.release(c.it); sky.list.splice(i, 1); continue; }
      c.it.root.position.z = c.z; RUN.World.spinCoin(c.it, sky.t * 4);
    }
    const fall = CFG.flyFall || 1.4;
    if (flying && left <= fall + 0.05) {                                              // empezó el descenso: las monedas que ya quedaron atrás o arriba desaparecen
      for (let i = sky.list.length - 1; i >= 0; i--) if (sky.list[i].z < 1.5) { A.release(sky.list[i].it); sky.list.splice(i, 1); }
    }
    if (flying && sky.on) {
      // la última moneda se genera tan temprano que ya pasó (y salió de cámara) cuando arranca el descenso
      const lead = 8 / Math.max(speed, 1) + 0.35;
      const limit = Math.min(150, Math.max(0, left - fall - lead) * speed);
      let guard = 0;
      while (sky.zNext < limit && guard++ < 80) nextCoin();
    }
  }
  /* Recoge las monedas del cielo que toca el jugador; devuelve cuántas */
  S.collect = function (px, py, ph) {
    let n = 0;
    for (let i = sky.list.length - 1; i >= 0; i--) {
      const c = sky.list[i];
      if (Math.abs(c.z) < 1.1 && Math.abs(c.x - px) < 1.4 && c.y > py - 0.4 && c.y < py + ph + 0.4) { A.release(c.it); sky.list.splice(i, 1); n++; }
    }
    return n;
  };
  S.skyCount = () => sky.list.length;
  S.skyFar = () => sky.list.reduce((m, c) => Math.max(m, c.z), -99);
  S.clearSky = function () { for (const c of sky.list) A.release(c.it); sky.list.length = 0; sky.on = false; sky.seg = null; };
})();
