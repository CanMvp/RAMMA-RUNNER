/* ==========================================================================
   leaderboard.js — Ranking online con Supabase (solo fetch, sin librerías).
   Flujo: startRun() al empezar → submit() al perder → top() para mostrar la lista.
   El servidor valida todo (ver supabase/ranking.sql).
   ========================================================================== */
(function () {
  const S = RUN.CONFIG.supabase || {};
  const LB = (RUN.Leaderboard = { runId: null, enabled: !!(S.url && S.key) });

  function call(path, opt) {
    return RUN.Account.fetch(S.url + "/rest/v1/" + path, opt || {})
      .then((r) => r.ok ? r.text().then((t) => (t ? JSON.parse(t) : null)) : r.text().then((t) => { let m = t; try { m = JSON.parse(t).message || t; } catch (e) {} throw new Error(m || ("HTTP " + r.status)); }));
  }

  /* Pide un ticket al empezar la partida (el servidor anota la hora de inicio) */
  LB.startRun = function () {
    LB.runId = null;
    if (!LB.enabled) return;
    const ask = (left) => call("rpc/start_run", { method: "POST", body: "{}" })
      .then((id) => { LB.runId = id; })
      .catch((e) => { LB.lastError = e; if (left > 0) return new Promise((ok) => setTimeout(ok, 1500)).then(() => ask(left - 1)); });
    LB.pending = ask(2);
  };

  /* Texto amigable para cada error del servidor */
  LB.explain = function (e) {
    const m = String((e && e.message) || e || "");
    if (/demasiados|ocupado/.test(m)) return "Demasiados intentos seguidos. Esperá un rato y probá de nuevo.";
    if (/duracion/.test(m)) return "Partida demasiado corta para el ranking.";
    if (/ticket|sin ticket/.test(m)) return "No se pudo validar la partida. Jugá otra y probá de nuevo.";
    if (/inicia sesion/.test(m)) return "Iniciá sesión para guardar tu puntaje.";
    if (/nombre/.test(m)) return "Nombre inválido (1 a 16 caracteres).";
    if (/puntaje|monedas/.test(m)) return "El puntaje no pasó la validación.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sin conexión con el ranking. Probá de nuevo.";
    return "No se pudo guardar (" + m.slice(0, 60) + ")";
  };

  /* Envía el puntaje de la partida que terminó. Devuelve una promesa. */
  LB.submit = function (score, coins, seconds, smashed) {      // el nombre lo pone el servidor: es el de la cuenta
    if (!LB.enabled) return Promise.reject(new Error("sin ticket"));
    return Promise.resolve(LB.pending).then(() => {
    if (!LB.runId) throw new Error("sin ticket");
    const id = LB.runId;
    return call("rpc/submit_score", {
      method: "POST",
      body: JSON.stringify({ p_run: id, p_score: Math.floor(score), p_coins: coins, p_duration: Math.round(seconds * 10) / 10, p_smashed: smashed || 0 })
    }).then(() => { LB.runId = null; });
    });
  };

  /* Top 10 */
  LB.top = function () {
    if (!LB.enabled) return Promise.resolve([]);
    return call("leaderboard?select=name,score&order=score.desc&limit=100");
  };
})();
