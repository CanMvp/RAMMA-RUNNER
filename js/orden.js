/* Control único de decoración: densidad y distancias mínimas sobre el anillo de segmentos (circular, sin azar del juego). */
RUN.Orden = (function () {
  // modelo -> categoría
  const CAT = { hydrant: "hidrante", hidrante: "hidrante", bench: "banco", bancoModerno: "banco", banco: "banco", bin: "basura", reciclaje: "basura", contenedor: "basura", bags: "basura",
    gabinete: "electrico", telecom: "electrico", tablero: "electrico", cabinet: "electrico", posteTecnico: "electrico", barrera: "proteccion", bollards: "proteccion", bolardos: "proteccion",
    valla: "proteccion", cones: "proteccion", semaforo: "semaforo", senal: "senal", bicis: "bicis", bicicletero: "bicis", parada: "parada", cabina: "cabina", mailbox: "buzon" };
  // metros mínimos entre objetos de la misma categoría (a la vista entran unos 170 m)
  const GAP = { hidrante: 100, banco: 12, basura: 10, electrico: 7, proteccion: 10, semaforo: 70, senal: 60, bicis: 30, parada: 90, cabina: 90, buzon: 80 };
  const MODEL_GAP = 26, placed = [], count = {}, plan = {};
  let seed = 99991; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return {
    CAT, GAP, placed, plan,
    ring: 336,
    take(z, names) {
      const dist = (a) => { const d = Math.abs(a - z) % this.ring; return Math.min(d, this.ring - d); };
      const ok = names.filter((n) => (count[n] || 0) < 7 && !placed.some((p) => (p.name === n && dist(p.z) < Math.max(MODEL_GAP, GAP[CAT[n]])) || (CAT[p.name] === CAT[n] && dist(p.z) < GAP[CAT[n]])));
      if (!ok.length) return null;
      const score = ok.map((n) => (count[n] || 0) + rnd() * 1.5), n = ok[score.indexOf(Math.min(...score))];   // primero los menos usados
      count[n] = (count[n] || 0) + 1; placed.push({ name: n, z }); return n;
    },
    chance: (p) => rnd() < p
  };
})();
