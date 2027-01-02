/* Menú de inicio en celulares y tablets (puntero táctil): monedas chicas arriba a la izquierda con "Iniciar sesión" debajo,
   "Controles y reglas" dentro de Opciones, y el logo a la izquierda con Jugar / 1 vs 1 a la derecha (ver style.css, bloque "menú móvil").
   En PC todo queda donde estaba. Los botones conservan su id: el resto del juego no se entera de que cambiaron de lugar. */
(function () {
  const $ = (id) => document.getElementById(id), mq = matchMedia("(pointer: coarse)");
  const card = document.querySelector("#startScreen .card"), tl = document.querySelector("#startScreen .menuTL"), set = document.querySelector("#settingsScreen .setCard");
  const acc = $("accBtn"), help = $("helpBtn"), close = $("setClose"), warn = $("loadWarning");
  if (!card || !tl || !set || !acc || !help || !close) return;
  function place() {
    const on = mq.matches;
    document.documentElement.classList.toggle("menu-movil", on);
    if (on) { tl.appendChild(acc); set.insertBefore(help, close); }
    else { card.insertBefore(help, warn); card.insertBefore(acc, warn); }
    help.classList.toggle("setToggle", on);
  }
  place();
  if (mq.addEventListener) mq.addEventListener("change", place); else if (mq.addListener) mq.addListener(place);
})();
