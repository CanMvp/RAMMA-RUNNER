/* ==========================================================================
   versus.js — Modo 1 vs 1 ONLINE (Supabase, solo fetch).
   Los dos jugadores corren la MISMA pista (misma semilla) a la vez. Cada ~0,4 s se manda la
   distancia y se recibe la del rival. Quién gana lo decide el servidor (ver supabase/versus.sql).
   Reglas: si chocás y el rival ya llegó más lejos, perdés al instante; si no, el rival sigue
   corriendo y gana apenas supera tu distancia (si choca antes, gana el que llegó más lejos).
   ========================================================================== */
(function () {
  const S = RUN.CONFIG.supabase || {};
  const V = (RUN.Versus = { enabled: !!(S.url && S.key), active: false, hooks: {} });
  const $ = (id) => document.getElementById(id);

  let room = null;            // { code, token, slot, seed }
  let st = null;              // último estado del servidor
  let offset = 0;             // reloj del servidor - reloj local (ms)
  let timer = 0, phase = "idle", fails = 0, startAt = 0, myDead = false, ended = false, waitSince = 0, crashedAt = 0;

  function call(fn, body) { return RUN.Account.rpc(fn, body); }
  function explain(e) {
    const m = String((e && e.message) || e || "");
    if (/demasiados|ocupado/.test(m)) return "Demasiados intentos seguidos. Esperá un rato y probá de nuevo.";
    if (/sala no disponible/.test(m)) return "Esa sala no existe o ya empezó.";
    if (/inicia sesion/.test(m)) return "Iniciá sesión para jugar online.";
    if (/nombre/.test(m)) return "Poné un nombre (1 a 16 caracteres).";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sin conexión con el servidor. Probá de nuevo.";
    if (/function .* does not exist|Could not find the function/i.test(m)) return "Falta instalar el modo online en Supabase (ejecutar versus.sql).";
    return "No se pudo conectar (" + m.slice(0, 60) + ")";
  }
  const serverNow = () => Date.now() + offset;

  /* ------------------------------ UI ------------------------------ */
  const el = {};
  function grab() {
    ["vsScreen", "vsHome", "vsWait", "vsWho", "vsFind", "vsCreate", "vsCode", "vsJoin", "vsMsg", "vsBack", "vsWaitTxt", "vsCodeBox", "vsCodeBig", "vsShare", "vsCancel",
      "vsCount", "vsHud", "vsMe", "vsOpp", "vsOppName", "vsNote", "vsEnd", "vsEndTitle", "vsEndSub", "vsEndMe", "vsEndOpp", "vsEndOppLbl", "vsEndWait", "vsAgain", "vsHome2", "vsEndBtns"].forEach((i) => (el[i] = $(i)));
  }
  const show = (n) => el[n].classList.remove("hidden"), hide = (n) => el[n].classList.add("hidden");
  const fmt = (m) => Math.floor(m || 0).toLocaleString("es-AR") + " m";
  function msg(t) { el.vsMsg.textContent = t || ""; }
  function paintWho() {
    const A = RUN.Account;
    el.vsWho.textContent = ""; 
    if (A.loggedIn()) { el.vsWho.append("Jugás como "); const b = document.createElement("b"); b.textContent = A.name(); el.vsWho.append(b); }
    else el.vsWho.textContent = "Para jugar online necesitás una cuenta gratis (así tu nombre y tu progreso quedan guardados).";
  }

  V.refreshWho = function () { if (el.vsWho) paintWho(); };
  V.open = function (code) {
    if (!el.vsScreen) grab();
    paintWho();
    if (code) el.vsCode.value = String(code).toUpperCase().slice(0, 5);
    msg(V.enabled ? "" : "El modo online no está configurado.");
    show("vsHome"); hide("vsWait"); show("vsScreen");
  };
  V.close = function () { if (el.vsScreen) hide("vsScreen"); };

  /* ------------------------------ Sala ------------------------------ */
  function enterRoom(r, pub) {
    room = r; st = null; fails = 0; ended = false; myDead = false; crashedAt = 0; phase = "wait"; waitSince = Date.now();
    hide("vsHome"); show("vsWait");
    el.vsWaitTxt.textContent = pub ? "Buscando rival…" : (r.slot === 1 ? "Esperando a tu amigo…" : "Entrando…");
    if (!pub && r.slot === 1) { el.vsCodeBig.textContent = r.code; show("vsCodeBox"); } else hide("vsCodeBox");
    el.vsPublic = !!pub;
    clearInterval(timer); timer = setInterval(tick, 700); tick();
  }
  function begin(fn, body, pub) {
    if (!V.enabled) { msg("El modo online no está configurado."); return; }
    msg("Conectando…");
    [el.vsFind, el.vsCreate, el.vsJoin].forEach((b) => (b.disabled = true));
    call(fn, body).then((r) => enterRoom(r, pub)).catch((e) => msg(explain(e)))
      .then(() => [el.vsFind, el.vsCreate, el.vsJoin].forEach((b) => (b.disabled = false)));
  }
  function needName() {          // el nombre es el de la cuenta; si no hay sesión se abre la pantalla de login
    const A = RUN.Account;
    if (A.loggedIn()) return A.name();
    msg("Iniciá sesión para jugar online."); if (A.ui) A.ui.open(A.needUsername ? "username" : "in");
    return "";
  }

  function leaveRoom(silent) {
    clearInterval(timer); timer = 0;
    if (room && !silent) call("versus_leave", { p_code: room.code, p_token: room.token }).catch(() => {});
    room = null; phase = "idle";
  }

  /* ------------------------------ Sincronización ------------------------------ */
  function tick() {
    if (!room) return;
    const racing = phase === "race";
    const dist = racing ? (V.hooks.getDist ? V.hooks.getDist() : 0) : 0;
    const t0 = Date.now();
    call("versus_sync", { p_code: room.code, p_token: room.token, p_dist: Math.round(dist * 10) / 10, p_dead: myDead && racing })
      .then((s) => {
        if (!room) return;
        fails = 0;
        offset = Date.parse(s.now) - (t0 + (Date.now() - t0) / 2);
        st = s;
        onState(s);
      })
      .catch((e) => {
        if (!room) return;
        if (/sala no disponible|distancia invalida/.test(String(e.message))) { fail(/distancia/.test(e.message) ? "Se detectó un dato inválido." : "La sala ya no existe."); return; }
        if (++fails >= 6) fail("Se perdió la conexión.");
      });
  }
  function fail(text) {
    if (phase === "race") { finish({ result: "lose", win_reason: "conexion", my_dist: V.hooks.getDist ? V.hooks.getDist() : 0, opp_dist: st ? st.opp_dist : 0 }, text); return; }
    leaveRoom(true); hide("vsWait"); show("vsHome"); msg(text);
  }

  function onState(s) {
    if (phase === "wait") {
      if (s.status === "playing") { startRace(s); }
      else if (s.status === "expired" || s.status === "finished") { leaveRoom(true); hide("vsWait"); show("vsHome"); msg("La sala venció. Probá de nuevo."); }
      else if (el.vsPublic && Date.now() - waitSince > 60000) { leaveRoom(); hide("vsWait"); show("vsHome"); msg("No hay rivales ahora. Probá de nuevo o invitá a un amigo."); }
      return;
    }
    if (phase !== "race") return;
    el.vsOppName.textContent = s.opp_name || "Rival";
    el.vsOpp.textContent = fmt(s.opp_dist);
    updateNote(s);
    if (s.status === "finished") finish(s);
  }

  function startRace(s) {
    phase = "race"; startAt = Date.parse(s.start_at);
    clearInterval(timer); timer = setInterval(tick, 400);
    V.active = true;
    hide("vsScreen"); hide("vsEnd");
    el.vsOppName.textContent = s.opp_name || "Rival"; el.vsOpp.textContent = fmt(0); el.vsMe.textContent = fmt(0); el.vsNote.textContent = "";
    show("vsHud");
    V.hooks.startRace && V.hooks.startRace(room.seed);
  }

  /* segundos que faltan para la largada (hora del servidor) */
  V.countLeft = () => (startAt - serverNow()) / 1000;

  /* Se llama en cada cuadro desde el juego */
  V.frame = function (dist, state) {
    if (!V.active || !el.vsCount) return;
    if (state === "vscount") {
      const left = V.countLeft();
      const t = left > 0 ? String(Math.ceil(left)) : "¡YA!";
      if (el.vsCount.textContent !== t) { el.vsCount.textContent = t; el.vsCount.classList.remove("pop"); void el.vsCount.offsetWidth; el.vsCount.classList.add("pop"); }
      show("vsCount");
    } else if (!hidden("vsCount") && el.vsCount.textContent === "¡YA!" && state === "playing") {
      setTimeout(() => hide("vsCount"), 500); el.vsCount.textContent = "";
    }
    if (state === "playing" || state === "dead") el.vsMe.textContent = fmt(dist);
  };
  const hidden = (n) => el[n].classList.contains("hidden");

  function updateNote(s) {
    let t = "";
    if (s.opp_dead) t = "💥 " + (s.opp_name || "El rival") + " chocó a los " + fmt(s.opp_dead_dist) + " — superalo para ganar";
    else if (!myDead && s.opp_dist - s.my_dist > 1) t = "Rival adelante por " + fmt(s.opp_dist - s.my_dist);
    else if (!myDead && s.my_dist - s.opp_dist > 1) t = "Vas adelante por " + fmt(s.my_dist - s.opp_dist);
    el.vsNote.textContent = t;
    if (myDead && !ended) {
      el.vsEndWait.textContent = s.opp_dead ? "Calculando…" : "Tu rival va a " + fmt(s.opp_dist) + ". Si te supera (" + fmt(s.my_dist) + "), perdés; si choca antes, gana el que llegó más lejos.";
    }
  }

  /* El jugador chocó */
  V.onCrash = function () {
    if (!V.active || myDead) return;
    myDead = true; crashedAt = Date.now();
    tick();
    setTimeout(() => {
      if (!V.active || ended) return;
      el.vsEndTitle.textContent = "💥 ¡CHOCASTE!"; el.vsEndSub.textContent = "Esperando que termine tu rival…";
      el.vsEndMe.textContent = fmt(V.hooks.getDist()); el.vsEndOpp.textContent = st ? fmt(st.opp_dist) : "—"; el.vsEndOppLbl.textContent = (st && st.opp_name) || "Rival";
      el.vsEndWait.textContent = ""; hide("vsEndBtns"); show("vsEnd"); if (st) updateNote(st);
    }, 900);
  };

  const REASON = {
    win: { supero: "Superaste la distancia de tu rival", ambos: "Llegaste más lejos que tu rival", desconexion: "Tu rival se desconectó", abandono: "Tu rival abandonó" },
    lose: { supero: "Tu rival superó tu distancia", ambos: "Tu rival llegó más lejos", desconexion: "Perdiste la conexión", abandono: "Abandonaste la partida", conexion: "Perdiste la conexión" },
    draw: { ambos: "Los dos llegaron a la misma distancia", desconexion: "Los dos se desconectaron" }
  };
  function finish(s, extra) {
    if (ended) return; ended = true;
    clearInterval(timer); timer = 0;
    const res = s.result || "draw";
    el.vsEndTitle.textContent = res === "win" ? "🏆 ¡GANASTE!" : res === "lose" ? "😵 PERDISTE" : "🤝 EMPATE";
    el.vsEndSub.textContent = extra || ((REASON[res] || {})[s.win_reason] || "");
    el.vsEndMe.textContent = fmt(s.my_dist); el.vsEndOpp.textContent = fmt(s.opp_dist);
    el.vsEndOppLbl.textContent = (st && st.opp_name) || "Rival";
    el.vsEndWait.textContent = "";
    show("vsEndBtns"); hide("vsHud"); hide("vsCount"); show("vsEnd");
    if (V.hooks.endLocal) V.hooks.endLocal(res);
    room = null;
  }

  /* Vuelve al menú (desde el final o si se abandona) */
  V.exit = function () {
    if (room && !ended) leaveRoom(); else leaveRoom(true);
    V.active = false; phase = "idle"; myDead = false; ended = false;
    if (el.vsEnd) { hide("vsEnd"); hide("vsHud"); hide("vsCount"); hide("vsScreen"); }
    RUN.seed(null);
  };

  V.init = function () {
    grab();
    const stop = (e) => e.stopPropagation();
    ["vsCode"].forEach((i) => { el[i].addEventListener("keydown", stop); el[i].addEventListener("keyup", stop); });
    el.vsCode.addEventListener("input", () => (el.vsCode.value = el.vsCode.value.toUpperCase().replace(/[^A-Z0-9]/g, "")));
    el.vsFind.addEventListener("click", () => { const n = needName(); if (n) begin("versus_find", { p_name: n }, true); });
    el.vsCreate.addEventListener("click", () => { const n = needName(); if (n) begin("versus_create", { p_name: n, p_public: false }, false); });
    el.vsJoin.addEventListener("click", () => {
      const n = needName(); if (!n) return;
      const c = el.vsCode.value.trim(); if (c.length < 4) { msg("Escribí el código de la sala"); return; }
      begin("versus_join", { p_code: c, p_name: n }, false);
    });
    el.vsCode.addEventListener("keydown", (e) => { if (e.key === "Enter") el.vsJoin.click(); });
    el.vsBack.addEventListener("click", V.close);
    el.vsCancel.addEventListener("click", () => { leaveRoom(); hide("vsWait"); show("vsHome"); msg(""); });
    el.vsShare.addEventListener("click", () => {
      if (!room) return;
      const url = location.origin + location.pathname + "?sala=" + room.code;
      const text = "¡Jugá un 1 vs 1 conmigo en Ramma Runner! Código: " + room.code;
      if (navigator.share) navigator.share({ title: "Ramma Runner 1v1", text, url }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => RUN.toast && RUN.toast("Link copiado", "ok"), () => {});
    });
    el.vsAgain.addEventListener("click", () => { V.exit(); V.hooks.goMenu && V.hooks.goMenu(true); });
    el.vsHome2.addEventListener("click", () => { V.exit(); V.hooks.goMenu && V.hooks.goMenu(false); });
    window.addEventListener("pagehide", () => { if (room && !ended) { try { navigator.sendBeacon && navigator.sendBeacon(S.url + "/rest/v1/rpc/versus_leave?apikey=" + S.key, new Blob([JSON.stringify({ p_code: room.code, p_token: room.token })], { type: "application/json" })); } catch (e) {} } });
    const m = /[?&]sala=([A-Za-z0-9]{4,5})/.exec(location.search);
    if (m) V.pendingCode = m[1].toUpperCase();
  };
})();
