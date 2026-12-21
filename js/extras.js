/* ==========================================================================
   extras.js — Avisos (toasts) y misiones diarias. No toca la jugabilidad:
   script.js los usa para mostrar mensajes y contar progreso.
   ========================================================================== */
(function () {
  /* ------------------------------ Avisos ------------------------------ */
  let box = null;
  RUN.toast = function (msg, kind, ms) {
    try {
      if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
      const t = document.createElement("div");
      t.className = "toast" + (kind ? " " + kind : "");
      t.textContent = msg;
      box.appendChild(t);
      while (box.children.length > 3) box.firstChild.remove();
      setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, ms || 3200);
    } catch (e) {}
  };
  window.addEventListener("offline", () => RUN.toast("Sin conexión: el ranking no va a funcionar hasta que vuelva internet.", "warn", 4200));
  window.addEventListener("online", () => RUN.toast("Conexión recuperada", "ok", 2200));

  /* Vibración (solo celulares que la tienen) */
  RUN.vibe = function (p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };

  /* ------------------------------ Misiones diarias ------------------------------
     Cada día (hora local) salen 3 misiones, las mismas durante todo el día. Se guardan en el navegador. */
  const POOL = [
    { id: "coins",  stat: "coins",  text: (n) => "Juntá " + n + " monedas",                   t: [150, 250, 400],  r: [250, 400, 600] },
    { id: "powers", stat: "powers", text: (n) => "Agarrá " + n + " poderes",                  t: [2, 3, 5],        r: [250, 350, 600] },
    { id: "boxes",  stat: "boxes",  text: (n) => n === 1 ? "Juntá 1 cofre" : "Juntá " + n + " cofres", t: [1, 1, 2], r: [350, 350, 700] },
    { id: "games",  stat: "games",  text: (n) => "Jugá " + n + " partidas",                   t: [3, 4, 6],        r: [200, 300, 450] },
    { id: "score",  stat: "best",   text: (n) => "Llegá a " + n + " puntos en una partida",   t: [2500, 5000, 8000], r: [300, 500, 800] },
    { id: "smash",  stat: "smash",  text: (n) => "Destruí " + n + " obstáculos con la miel",  t: [4, 8, 12],       r: [300, 450, 650] }
  ];
  const KEY = "rr_daily";
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  let D = null;
  function load() {
    const day = today();
    try { D = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { D = null; }
    if (!D || D.day !== day || !Array.isArray(D.m)) {
      const r = rng(hash(day)), pool = POOL.slice(), m = [];
      for (let i = 0; i < 3; i++) { const p = pool.splice(Math.floor(r() * pool.length), 1)[0]; m.push({ id: p.id, lv: i, claimed: false, done: false }); }
      D = { day, stats: { coins: 0, powers: 0, boxes: 0, games: 0, best: 0, smash: 0 }, m };
      save();
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} if (RUN.Account) RUN.Account.touch(); }
  const def = (m) => POOL.find((p) => p.id === m.id);
  const target = (m) => def(m).t[m.lv];
  const reward = (m) => def(m).r[m.lv];
  const value = (m) => Math.min(D.stats[def(m).stat] || 0, target(m));

  const Daily = (RUN.Daily = {});
  Daily.add = function (stat, n) {
    if (!D) load();
    D.stats[stat] = (D.stats[stat] || 0) + n;
    check();
  };
  Daily.export = function () { if (!D) load(); return D; };
  Daily.import = function (d) {          // viene de la nube: solo sirve si es de hoy (las misiones cambian cada día)
    if (d && d.day === today() && Array.isArray(d.m) && d.stats) { D = d; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} updateBadge(); }
  };
  Daily.snap = function () { if (!D) load(); return JSON.stringify(D); };           // foto del progreso diario (para descartar una partida abandonada)
  Daily.restore = function (j) { try { D = JSON.parse(j); save(); updateBadge(); } catch (e) {} };
  Daily.max = function (stat, v) {
    if (!D) load();
    if (v > (D.stats[stat] || 0)) { D.stats[stat] = v; check(); }
  };
  function check() {
    let changed = false;
    for (const m of D.m) {
      if (!m.done && (D.stats[def(m).stat] || 0) >= target(m)) {
        m.done = true; changed = true;
        RUN.toast("✔ Misión cumplida: " + def(m).text(target(m)), "ok", 3600);
      }
    }
    if (changed) save(); else if (!Daily._t) { Daily._t = setTimeout(() => { Daily._t = 0; save(); }, 1500); }
    updateBadge();
  }
  function pending() { return (D ? D.m.filter((m) => m.done && !m.claimed).length : 0) + (Streak.canClaim() ? 1 : 0); }
  function updateBadge() {
    const b = document.getElementById("misBadge");
    if (!b) return;
    const n = pending(); b.textContent = n; b.classList.toggle("hidden", !n);
  }
  /* Panel */
  Daily.render = function (listEl, onReward) {
    if (!D) load();
    listEl.innerHTML = "";
    D.m.forEach((m) => {
      const row = document.createElement("div"); row.className = "misRow" + (m.claimed ? " claimed" : m.done ? " ready" : "");
      const info = document.createElement("div"); info.className = "misInfo";
      const t = document.createElement("b"); t.textContent = def(m).text(target(m));
      const bar = document.createElement("div"); bar.className = "misBar";
      const fill = document.createElement("i"); fill.style.width = Math.round(100 * value(m) / target(m)) + "%";
      bar.appendChild(fill);
      const num = document.createElement("small"); num.textContent = value(m).toLocaleString("es-AR") + " / " + target(m).toLocaleString("es-AR");
      info.append(t, bar, num);
      const btn = document.createElement("button"); btn.className = "smallBtn misBtn";
      if (m.claimed) { btn.textContent = "Cobrada ✔"; btn.disabled = true; }
      else {
        btn.innerHTML = '<span class="coinIcon"></span>' + reward(m);
        btn.disabled = !m.done;
        btn.addEventListener("click", () => { if (!m.done || m.claimed) return; m.claimed = true; save(); onReward(reward(m)); Daily.render(listEl, onReward); updateBadge(); });
      }
      row.append(info, btn); listEl.appendChild(row);
    });
  };
  /* ------------------------------ Racha diaria ------------------------------
     Entrar días seguidos sube la racha (1, 2, 3…). Cada día se puede cobrar un premio que crece con la racha (tope: día 7).
     Si pasa un día sin entrar, vuelve a empezar. */
  const SKEY = "rr_streak";
  const dayNum = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
  const Streak = (RUN.Streak = {});
  let S = { last: -1, n: 0, claimed: -1 };
  try { const x = JSON.parse(localStorage.getItem(SKEY) || "null"); if (x && typeof x.n === "number") S = x; } catch (e) {}
  function visit() {
    const t = dayNum();
    if (S.last === t) return;
    S.n = (S.last === t - 1) ? S.n + 1 : 1; S.last = t; sSave();
  }
  visit();
  function sSave() { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} if (RUN.Account) RUN.Account.touch(); }
  Streak.export = () => S;
  Streak.import = function (x) {         // viene de la nube: manda el servidor, y se cuenta la visita de hoy si todavía no estaba
    if (x && typeof x.n === "number" && typeof x.last === "number") { S = { last: x.last, n: x.n, claimed: typeof x.claimed === "number" ? x.claimed : -1 }; visit(); sSave(); updateBadge(); }
  };
  Streak.days = () => S.n;
  Streak.reward = () => Math.min(S.n, 7) * 100;
  Streak.canClaim = () => S.claimed !== dayNum();
  Streak.claim = function () { if (!Streak.canClaim()) return 0; S.claimed = dayNum(); sSave(); updateBadge(); return Streak.reward(); };
  Streak.render = function (el, onReward) {
    el.innerHTML = "";
    const days = document.createElement("div"); days.className = "stDays";
    const cur = Math.min(S.n, 7);
    for (let i = 1; i <= 7; i++) {
      const d = document.createElement("div"); d.className = "stDay" + (i < cur || (i === cur && !Streak.canClaim()) ? " done" : i === cur ? " now" : "");
      d.innerHTML = "<small>Día " + i + "</small><b>" + i * 100 + "</b>";
      days.appendChild(d);
    }
    const head = document.createElement("div"); head.className = "stHead";
    const t = document.createElement("b"); t.textContent = "🔥 Racha: " + S.n + (S.n === 1 ? " día" : " días");
    const btn = document.createElement("button"); btn.className = "smallBtn misBtn";
    if (Streak.canClaim()) { btn.innerHTML = '<span class="coinIcon"></span>' + Streak.reward(); btn.addEventListener("click", () => { const r = Streak.claim(); if (r) { onReward(r); Streak.render(el, onReward); } }); }
    else { btn.textContent = "Cobrada ✔"; btn.disabled = true; }
    head.append(t, btn); el.append(head, days);
  };
  load(); updateBadge();
  window.addEventListener("DOMContentLoaded", updateBadge);
})();
