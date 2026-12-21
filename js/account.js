/* ==========================================================================
   account.js — Cuentas de usuario (email + contraseña) con Supabase Auth, solo fetch.
   · Registro / inicio de sesión / cerrar sesión / recuperar contraseña (el mail trae un link a este juego).
   · La sesión queda guardada en el navegador y se renueva sola.
   · El progreso (monedas, mejoras, mejor puntaje, misiones y racha) se guarda en la nube (tabla profiles,
     ver supabase/cuentas.sql) para poder seguir jugando desde cualquier dispositivo.
   El juego (script.js) conecta sus datos con hooks: A.hooks.collect() / apply() / reset() / canApply().
   ========================================================================== */
(function () {
  const S = RUN.CONFIG.supabase || {};
  const A = (RUN.Account = { enabled: !!(S.url && S.key), session: null, profile: null, hooks: {}, listeners: [] });
  const KEY = "rr_session";
  const $ = (id) => document.getElementById(id);
  const now = () => Math.floor(Date.now() / 1000);
  const emit = () => A.listeners.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  A.onChange = (f) => A.listeners.push(f);
  A.loggedIn = () => !!(A.session && A.profile);
  A.name = () => (A.profile ? A.profile.username : "");

  /* ------------------------------ Red ------------------------------ */
  function errText(t, status) {
    let m = t; try { const j = JSON.parse(t); m = j.msg || j.error_description || j.message || j.error || t; } catch (e) {}
    return m || ("HTTP " + status);
  }
  function authCall(path, body, method, token) {
    const h = { apikey: S.key, "Content-Type": "application/json" };
    if (token) h.Authorization = "Bearer " + token;
    return fetch(S.url + "/auth/v1/" + path, { method: method || "POST", headers: h, body: body ? JSON.stringify(body) : undefined })
      .then((r) => r.text().then((t) => { if (!r.ok) { const e = new Error(errText(t, r.status)); e.status = r.status; throw e; } return t ? JSON.parse(t) : null; }));
  }
  /* fetch hacia la base de datos con la sesión puesta; si el token venció lo renueva y reintenta una vez */
  A.fetch = function (url, opt, keepalive) {
    const go = () => {
      const h = { apikey: S.key, "Content-Type": "application/json" };
      if (A.session) h.Authorization = "Bearer " + A.session.access_token;
      return fetch(url, Object.assign({}, opt, { headers: h, keepalive: !!keepalive }));
    };
    return A.fresh().then(go).then((r) => {
      if (r.status === 401 && A.session) return refresh(true).then(go);
      return r;
    });
  };
  A.rpc = function (fn, body, keepalive) {
    return A.fetch(S.url + "/rest/v1/rpc/" + fn, { method: "POST", body: JSON.stringify(body || {}) }, keepalive)
      .then((r) => r.text().then((t) => { if (!r.ok) throw new Error(errText(t, r.status)); return t ? JSON.parse(t) : null; }));
  };

  /* ------------------------------ Sesión ------------------------------ */
  function saveSession() { try { if (A.session) localStorage.setItem(KEY, JSON.stringify(A.session)); else localStorage.removeItem(KEY); } catch (e) {} }
  function setSession(d) {
    A.session = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || now() + (d.expires_in || 3600), user: d.user || (A.session && A.session.user) || null };
    saveSession();
  }
  let refreshing = null;
  function refresh(force) {
    if (!A.session) return Promise.resolve();
    if (!force && A.session.expires_at - now() > 90) return Promise.resolve();
    if (refreshing) return refreshing;
    refreshing = authCall("token?grant_type=refresh_token", { refresh_token: A.session.refresh_token })
      .then((d) => setSession(d))
      .catch((e) => {
        if (e.status === 400 || e.status === 401 || e.status === 403) { dropSession(); }       // la sesión ya no sirve (cerrada en otro lado, cuenta borrada…)
        else throw e;
      })
      .then(() => { refreshing = null; }, (e) => { refreshing = null; throw e; });
    return refreshing;
  }
  A.fresh = () => refresh(false).catch(() => {});
  function dropSession() { A.session = null; A.profile = null; saveSession(); emit(); }

  /* ------------------------------ Mensajes en castellano ------------------------------ */
  A.explain = function (e) {
    const m = String((e && e.message) || e || "");
    if (/Invalid login credentials/i.test(m)) return "Email o contraseña incorrectos.";
    if (/Email not confirmed/i.test(m)) return "Todavía no confirmaste tu email. Revisá tu bandeja de entrada (y el spam).";
    if (/already registered|already been registered|ya está registrado/i.test(m)) return "Ese email ya tiene una cuenta. Probá iniciar sesión.";
    if (/at least|should be at least|weak/i.test(m)) return "La contraseña es muy corta (mínimo 6 caracteres).";
    if (/rate limit|too many|over_email_send_rate_limit|security purposes/i.test(m)) return "Demasiados intentos o mails seguidos. Esperá unos minutos y probá de nuevo.";
    if (/valid email|invalid format|Unable to validate email/i.test(m)) return "Ese email no parece válido.";
    if (/usuario en uso/i.test(m)) return "Ese nombre de usuario ya está ocupado. Elegí otro.";
    if (/nombre invalido/i.test(m)) return "Nombre de usuario inválido: 3 a 16 caracteres, solo letras, números, _ . -";
    if (/same password|different from the old/i.test(m)) return "Elegí una contraseña distinta de la anterior.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sin conexión. Probá de nuevo.";
    if (/function .* does not exist|Could not find the function|relation .* does not exist/i.test(m)) return "Falta instalar las cuentas en Supabase (ejecutar cuentas.sql).";
    if (/signup.*disabled|Signups not allowed/i.test(m)) return "El registro de cuentas está desactivado en Supabase.";
    return "No se pudo (" + m.slice(0, 80) + ")";
  };
  const validUser = (n) => /^[A-Za-z0-9_.\-\u00C0-\u024F]{3,16}$/.test(n);

  /* ------------------------------ Perfil y sincronización ------------------------------ */
  function collectArgs(c) {
    return { p_coins: c.coins | 0, p_up_magnet: c.up.magnet | 0, p_up_glasses: c.up.glasses | 0, p_up_piano: c.up.piano | 0, p_up_honey: c.up.honey | 0, p_extra: c.extra || {} };
  }
  /* Después de entrar: trae el perfil; si es la primera vez lo crea subiendo el progreso de este dispositivo */
  A.loadProfile = function () {
    return A.rpc("profile_get").then((p) => {
      if (p) return { p, created: false };
      const meta = (A.session.user && A.session.user.user_metadata) || {};
      const nm = A.pendingName || meta.username;
      if (!nm || !validUser(nm)) { A.needUsername = true; return { p: null }; }
      const c = A.hooks.collect ? A.hooks.collect() : { coins: 0, best: 0, up: {}, extra: {} };
      return A.rpc("profile_create", Object.assign({ p_username: nm, p_best: c.best | 0 }, collectArgs(Object.assign({ up: {} }, c)))).then((p) => ({ p, created: true }));
    }).then((r) => {
      A.needUsername = !r.p;
      if (r.p) { A.profile = r.p; A.pendingName = null; if (A.hooks.apply) A.hooks.apply(r.p, r.created); }
      emit();
      return r;
    });
  };
  A.chooseUsername = function (name) {
    if (!validUser(name)) return Promise.reject(new Error("nombre invalido"));
    A.pendingName = name; A.needUsername = false;
    return A.loadProfile().catch((e) => { A.needUsername = true; throw e; });
  };

  let saveT = 0, dirty = false, saving = false;
  A.touch = function () {          // el juego avisa que cambió algo: se guarda en la nube en un par de segundos
    if (!A.loggedIn()) return;
    dirty = true; clearTimeout(saveT); saveT = setTimeout(() => A.save(), 2500);
  };
  A.save = function (keepalive) {
    clearTimeout(saveT);
    if (!A.loggedIn() || !dirty || !A.hooks.collect || saving) return Promise.resolve();
    saving = true; dirty = false;
    return A.rpc("profile_save", collectArgs(A.hooks.collect()), keepalive)
      .catch((e) => { dirty = true; console.warn("No se pudo guardar el progreso:", e); setTimeout(() => A.touch(), 15000); })
      .then(() => { saving = false; });
  };
  A.flush = () => { if (dirty) A.save(true); };
  addEventListener("pagehide", A.flush);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { A.flush(); return; }
    // al volver a la pestaña: renovar la sesión y, si estamos en el menú, traer lo último de la nube (por si se jugó en otro dispositivo)
    if (A.session) A.fresh().then(() => {
      if (A.loggedIn() && !dirty && A.hooks.canApply && A.hooks.canApply() && Date.now() - (A.lastPull || 0) > 120000) pull();
    });
  });
  function pull() {
    A.lastPull = Date.now();
    return A.rpc("profile_get").then((p) => { if (p && A.hooks.apply) { A.profile = p; A.hooks.apply(p, false); emit(); } }).catch(() => {});
  }

  /* ------------------------------ Acciones ------------------------------ */
  A.signIn = function (email, password) {
    return authCall("token?grant_type=password", { email, password }).then((d) => { setSession(d); return A.loadProfile(); });
  };
  A.signUp = function (email, password, username) {
    if (!validUser(username)) return Promise.reject(new Error("nombre invalido"));
    return A.rpc("username_free", { p_name: username }).then((free) => {
      if (!free) throw new Error("usuario en uso");
      return authCall("signup", { email, password, data: { username } });
    }).then((d) => {
      if (d && d.access_token) { A.pendingName = username; setSession(d); return A.loadProfile().then((r) => ({ confirm: false, r })); }       // sin confirmación de email: ya entró
      if (d && d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0) throw new Error("User already registered");
      if (d && Array.isArray(d.identities) && d.identities.length === 0) throw new Error("User already registered");
      return { confirm: true };                                                   // hay que confirmar el email
    });
  };
  A.signOut = function () {
    const tk = A.session && A.session.access_token;
    if (tk) authCall("logout", null, "POST", tk).catch(() => {});
    A.flush();
    A.session = null; A.profile = null; saveSession();
    if (A.hooks.reset) A.hooks.reset();                      // se limpia el progreso local: queda guardado en la cuenta
    emit();
  };
  A.recover = function (email) {
    const back = encodeURIComponent(location.origin + location.pathname);
    return authCall("recover?redirect_to=" + back, { email });
  };
  A.setPassword = function (password) {
    return A.fresh().then(() => authCall("user", { password }, "PUT", A.session.access_token));
  };

  /* ------------------------------ Arranque ------------------------------ */
  A.start = function () {
    if (!A.enabled) return;
    try { const x = JSON.parse(localStorage.getItem(KEY) || "null"); if (x && x.access_token && x.refresh_token) A.session = x; } catch (e) {}
    let recovering = false, fromLink = false;
    // vuelta desde el link del email (confirmar cuenta / cambiar contraseña): Supabase manda los tokens en el # de la dirección
    if (/access_token=/.test(location.hash)) {
      const q = new URLSearchParams(location.hash.slice(1));
      if (q.get("access_token") && q.get("refresh_token")) {
        setSession({ access_token: q.get("access_token"), refresh_token: q.get("refresh_token"), expires_in: parseInt(q.get("expires_in") || "3600", 10) });
        recovering = q.get("type") === "recovery"; fromLink = true;
      }
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    } else if (/error_description=/.test(location.hash)) {
      const q = new URLSearchParams(location.hash.slice(1));
      setTimeout(() => RUN.toast(/expired|invalid/i.test(q.get("error_description") || "") ? "El link del email venció. Pedí uno nuevo." : "No se pudo usar el link del email.", "warn", 5000), 600);
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }
    if (A.session) {
      refresh(fromLink).then(() => (A.session ? authCall("user", null, "GET", A.session.access_token).then((u) => { A.session.user = u; saveSession(); }).catch(() => {}) : null))
        .then(() => (A.session ? A.loadProfile() : null))
        .then(() => {
          if (fromLink && A.session) {
            if (recovering) A.ui && A.ui.open("newpass");
            else if (A.profile) RUN.toast("¡Email confirmado! Ya estás dentro, " + A.profile.username, "ok", 3600);
          }
        })
        .catch((e) => console.warn("Cuenta:", e));
    }
    setInterval(() => { if (A.session) A.fresh(); }, 60000);
    emit();
  };
})();

/* ==========================================================================
   Pantalla de cuenta (iniciar sesión / crear cuenta / recuperar contraseña / mi cuenta)
   ========================================================================== */
(function () {
  const A = RUN.Account, $ = (id) => document.getElementById(id);
  const el = {};
  ["accScreen", "accTitle", "accTabs", "accInfo", "accUser", "accEmail", "accPass", "accGo", "accForgot", "accBack", "accMsg", "accClose", "accOut"].forEach((i) => (el[i] = $(i)));
  if (!el.accScreen) return;
  let mode = "in", busy = false;
  const show = (n, on) => el[n].classList.toggle("hidden", !on);
  const msg = (t, ok) => { el.accMsg.textContent = t || ""; el.accMsg.style.color = ok ? "#9be7a8" : ""; };
  const MODES = {
    in:       { title: "Iniciar sesión", go: "Entrar", f: { tabs: 1, accEmail: 1, accPass: 1, accGo: 1, accForgot: 1 }, info: "Entrá con tu cuenta para guardar tu progreso y jugar online desde cualquier dispositivo." },
    up:       { title: "Crear cuenta", go: "Crear cuenta", f: { tabs: 1, accUser: 1, accEmail: 1, accPass: 1, accGo: 1 }, info: "El nombre de usuario es el que va a aparecer en el ranking y en el 1 vs 1. Tu progreso actual de este dispositivo se guarda en la cuenta." },
    reset:    { title: "Recuperar contraseña", go: "Enviar link", f: { accEmail: 1, accGo: 1, accBack: 1 }, info: "Te mandamos un mail con un link para elegir una contraseña nueva." },
    newpass:  { title: "Nueva contraseña", go: "Guardar contraseña", f: { accPass: 1, accGo: 1 }, info: "Elegí tu contraseña nueva (mínimo 6 caracteres)." },
    username: { title: "Elegí tu nombre de usuario", go: "Continuar", f: { accUser: 1, accGo: 1 }, info: "Tu cuenta ya está lista. Falta el nombre que va a aparecer en el ranking (3 a 16 caracteres: letras, números, _ . -)." },
    sent:     { title: "¡Revisá tu mail!", go: "", f: { accBack: 1 }, info: "" },
    me:       { title: "Mi cuenta", go: "", f: { accOut: 1 }, info: "" }
  };
  function setMode(m, extra) {
    mode = m; const d = MODES[m]; el.accTitle.textContent = d.title; el.accGo.textContent = d.go;
    show("accTabs", !!d.f.tabs);
    ["accUser", "accEmail", "accPass", "accGo", "accForgot", "accBack", "accOut"].forEach((n) => show(n, !!d.f[n]));
    [...el.accTabs.children].forEach((b) => b.classList.toggle("on", b.dataset.t === m));
    el.accPass.autocomplete = m === "in" ? "current-password" : "new-password";
    el.accInfo.textContent = extra || d.info;
    if (m === "me") el.accInfo.textContent = "Sesión iniciada como " + A.name() + (A.session && A.session.user && A.session.user.email ? " (" + A.session.user.email + "). " : ". ") + "Tu progreso se guarda solo en la nube.";
    msg("");
  }
  function open(m) {
    if (!A.enabled) { RUN.toast("Las cuentas no están configuradas.", "warn", 3000); return; }
    if (!m) m = A.loggedIn() ? "me" : A.needUsername ? "username" : "in";
    setMode(m); el.accScreen.classList.remove("hidden");
    el.accClose.classList.toggle("hidden", m === "username");
  }
  function close() { el.accScreen.classList.add("hidden"); }
  A.ui = { open, close };

  el.accTabs.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setMode(b.dataset.t); });
  el.accForgot.addEventListener("click", () => { setMode("reset"); });
  el.accBack.addEventListener("click", () => setMode("in"));
  el.accClose.addEventListener("click", close);
  el.accOut.addEventListener("click", () => {
    if (!confirm("¿Cerrar sesión? Tu progreso queda guardado en la cuenta.")) return;
    A.signOut(); close(); RUN.toast("Sesión cerrada", "ok", 2200);
  });
  const stop = (e) => e.stopPropagation();
  ["accUser", "accEmail", "accPass"].forEach((i) => { el[i].addEventListener("keydown", (e) => { stop(e); if (e.key === "Enter") el.accGo.click(); }); el[i].addEventListener("keyup", stop); });

  el.accGo.addEventListener("click", () => {
    if (busy) return;
    const email = el.accEmail.value.trim(), pass = el.accPass.value, user = el.accUser.value.trim();
    const need = (c, t) => { if (!c) { msg(t); return false; } return true; };
    let p;
    if (mode === "in") { if (!need(email && pass, "Completá el email y la contraseña.")) return; p = A.signIn(email, pass).then(afterLogin); }
    else if (mode === "up") {
      if (!need(user, "Elegí un nombre de usuario.") || !need(email, "Escribí tu email.") || !need(pass.length >= 6, "La contraseña tiene que tener al menos 6 caracteres.")) return;
      if (!need(/^[A-Za-z0-9_.\-\u00C0-\u024F]{3,16}$/.test(user), "Usuario: 3 a 16 caracteres, solo letras, números, _ . -")) return;
      p = A.signUp(email, pass, user).then((r) => { if (r.confirm) setMode("sent", "Te mandamos un mail a " + email + ". Tocá el link para confirmar tu cuenta y después volvé acá a iniciar sesión. (Si no aparece, mirá en spam.)"); else afterLogin(r.r); });
    }
    else if (mode === "reset") { if (!need(email, "Escribí tu email.")) return; p = A.recover(email).then(() => msg("Listo, te mandamos el mail. Revisá tu bandeja (y el spam).", true)); }
    else if (mode === "newpass") { if (!need(pass.length >= 6, "La contraseña tiene que tener al menos 6 caracteres.")) return; p = A.setPassword(pass).then(() => { close(); RUN.toast("Contraseña cambiada ✔", "ok", 3000); }); }
    else if (mode === "username") { if (!need(user, "Elegí un nombre de usuario.")) return; p = A.chooseUsername(user).then(afterLogin); }
    else return;
    busy = true; el.accGo.disabled = true; msg("Un momento…");
    p.catch((e) => msg(A.explain(e))).then(() => { busy = false; el.accGo.disabled = false; if (el.accMsg.textContent === "Un momento…") msg(""); });
  });
  function afterLogin(r) {
    if (A.needUsername) { setMode("username"); return; }
    el.accPass.value = "";
    close(); RUN.toast("¡Hola, " + A.name() + "!", "ok", 2800);
  }
})();
