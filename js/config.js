/* ==========================================================================
   config.js — Ajustes del juego. Casi todo lo "personalizable" está acá.
   ========================================================================== */
window.RUN = window.RUN || {};

RUN.CONFIG = {
  // ---------- Calidad visual ----------
  postFx: true,               // efectos de imagen (suavizado MSAA, contraste y color cinematográfico). Se apaga solo si el juego va lento
  maxPixelRatio: 2,           // nitidez en pantallas de alta densidad (1 = más liviano, 2 = más nítido)

  // ---------- Personaje ----------
  // Ruta relativa a index.html. El GLB "ramma_anim.glb" es tu modelo + las animaciones del FBX
  // (Sprint, JumpStart, JumpAir, JumpLand, Roll, Idle).
  modelFolder: "models/",
  modelFile: "ramma_anim.glb",
  modelFallbackFiles: ["ramma.glb"],   // si falla, se prueba el modelo sin animaciones
  characterHeight: 2.5,       // altura del personaje DURANTE el juego (unidades del juego)
  menuHeight: 1.75,           // altura del personaje en la pantalla inicial
  slideHeight: 0.95,          // altura de la hitbox al rodar/deslizarse (menor que 1.1, el borde de los carteles bajos)

  // ---------- Imágenes ----------
  menuBackground: "assets/ladrillos.jpg",   // fondo de la pantalla inicial
  coinLogo: "assets/logo.png",              // logo grabado en las monedas (PNG blanco con transparencia)

  // ---------- Música de fondo (orden aleatorio; al terminar una empieza otra) ----------
  musicFirst: "assets/music/pista-inicio.mp3",   // suena SIEMPRE primera al entrar al juego (después siguen las de abajo, al azar)
  music: [
    "assets/music/pista-1.mp3",
    "assets/music/pista-2.mp3",
    "assets/music/pista-3.mp3",
    "assets/music/pista-4.mp3",
    "assets/music/pista-5.mp3",
    "assets/music/pista-6.mp3",
    "assets/music/pista-7.mp3",
    "assets/music/pista-8.mp3",
    "assets/music/pista-9.mp3",
    "assets/music/pista-10.mp3"
  ],
  musicTitles: {},            // nombres para mostrar, por ejemplo: { "assets/music/pista-1.mp3": "Mi canción" } (si no, se muestra "Pista N")
  musicVolume: 0.5,           // 0 a 1
  musicVolumePaused: 0.18,    // volumen mientras el juego está en pausa

  // ---------- Modelos 3D de la ciudad (carpeta models/city/) ----------
  // Cada edificio se escala solo para entrar en su lugar:
  //   fitWidth = ancho máximo de la fachada, maxDepth = fondo máximo (hacia adentro de la manzana),
  //   weight = frecuencia relativa, maxPerChunk = máximo por segmento (útil para modelos pesados),
  //   yaw = giro extra en radianes si la fachada no queda mirando a la calle (ej: Math.PI, Math.PI / 2).
  cityFolder: "models/city/",
  buildings: [],              // vacío = edificios hechos por código (livianos). Para volver a usar modelos 3D,
                              // agregá entradas como: { file: "edificio_3.glb", fitWidth: 12, maxDepth: 10, weight: 3, maxPerChunk: 4, yaw: 0 }
  bench: { file: "banco.glb", length: 2.3 },   // largo final del banco (los faroles son los de código de siempre)

  // Look nocturno de los edificios (ajustá a gusto)
  buildingLook: {
    streetLight: 0.85,        // luz cálida de la calle sobre las fachadas (0 = apagada)
    streetColor: "#ffb36b",
    lift: 0.2,                // cuánto se "aclara" la sombra de la fachada (evita que se vea apagado)
    tint: [0.93, 0.97, 1.06], // tinte frío general (r,g,b) para que combine con la noche azul
    lightPool: true           // charco de luz cálida sobre la vereda
  },

  // ---------- Pista ----------
  laneWidth: 3,
  laneCount: 3,
  chunkLength: 56,            // largo de cada segmento de ciudad
  chunkCount: 6,              // segmentos activos a la vez
  rowSpacing: 14,             // separación MÍNIMA entre "filas" de obstáculos (a velocidad inicial)
  minRowTime: 0.85,           // segundos mínimos entre filas: al subir la velocidad, las filas se separan más

  // ---------- Velocidad / dificultad ----------
  startSpeed: 17,
  maxSpeed: 38,
  acceleration: 0.35,         // unidades/s por segundo
  safeStartDistance: 70,      // metros sin obstáculos al comenzar

  // ---------- Movimiento ----------
  laneChangeTime: 0.14,       // seg. (más bajo = más rápido)
  jumpHeight: 2.5,
  jumpDuration: 0.78,
  slideDuration: 0.75,
  landDuration: 0.2,          // tiempo de amortiguación al aterrizar (s)

  // ---------- Trenes que se mueven ----------
  movingTrainChance: 0.4,     // probabilidad de que un tren sea de los que se mueven (solo arrancan si es seguro)
  movingTrainFrom: 600,       // desde qué distancia (m) pueden aparecer
  movingTrainRange: 55,       // a cuántos metros del jugador arranca a moverse
  movingTrainSpeed: [9, 15],  // velocidad propia (u/s) que se suma a la del mundo

  // ---------- Lootboxes ----------
  boxFirstDist: 1800,         // distancia (m) a la que puede aparecer el primer cofre
  boxEvery: [4000, 8000],     // cada cuántos metros aparece otro (mín, máx): son poco frecuentes
  boxCoins: [500, 1000],      // monedas que da cada cofre (mín, máx)

  // ---------- Poderes (items) ----------
  smashPoints: 200,           // puntos extra por cada obstáculo destruido con la miel
  honeyDuration: 10,          // seg. base de inmortalidad de la miel negra (sin mejoras)
  honeyStep: 2,               // seg. extra por cada mejora
  honeyCosts: [500, 1000, 2000, 3000, 5000],   // costo (monedas) de cada mejora; la cantidad de mejoras = largo de la lista
  // Aparición de poderes: al azar. Tipo (miel / piano / anteojos / micrófono) al azar, sin orden, y puede repetirse.
  powerFirst: [650, 690],     // distancia (m) a la que sale el primer poder: ~30 s de partida (17 m/s al inicio, +0,35 m/s por segundo)
  powerEvery: [1450, 1850],   // metros entre un poder y el siguiente: ~40 a 50 s a velocidad alta (38 m/s). Nunca baja de la distancia mínima de abajo
  powerExtra: [0, 2600],      // (ya no se usa) antes: metros extra al azar entre poderes
                              // (la que alcanza para que nunca se junten dos poderes: duración máxima × velocidad máxima)
  pianoMult: 2,               // multiplicador de puntos mientras dura el piano
  glassMult: 2,               // cada moneda vale esto mientras duran los anteojos
  flyHeight: 9.0,             // altura (m) a la que vuela el trineo: pasa por encima de los semáforos (carteles a 7,8 m)
  flyRise: 1.0,               // seg. que tarda en subir
  flyFall: 1.4,               // seg. que tarda en bajar al final del poder
  flyGrace: 1.5,              // seg. sin poder chocar después de aterrizar
  sleighScale: 0.68,          // tamaño del trineo y los renos (1 = el original)
  sleighSitZ: 0.15,           // cuánto se corre Ramma hacia atrás en el asiento
  sleighDrop: 0.85,           // cuánto se hunde Ramma en el trineo (queda "sentado")
  magnetRange: 26,            // alcance (m) del micrófono: atrae las monedas que estén a esta distancia
  // Niebla: evento de dificultad (se cierra la niebla y se ve menos mapa un rato)

  // ---------- Puntuación ----------
  pointsPerMeter: 1,
  pointsPerCoin: 10,

  // ---------- Nieve ----------
  snowDensity: 0,             // partículas por segundo (bajalo si va lento)

  // ---------- Carteles (ciudad personalizable) ----------
  bigScreens: false,          // pantallas grandes colgadas de los edificios (false = no aparecen; true = vuelven)
  streetSigns: false,         // carteles sobre poste en la vereda (false = no aparecen; true = vuelven)
  // Agregá los tuyos. Si ponés "image", se usa esa imagen (ruta relativa) en vez del texto.
  billboards: [
    { text: "BUENAS NOCHES", bg: "#ff8d22", fg: "#ff8d22" },
    { text: "INSÓLITO",     bg: "#ff8d22", fg: "#ff8d22" },
    { text: "1/1",    bg: "#ff8d22", fg: "#ff8d22" },
    { text: "OTRA VEZ",  bg: "#ff8d22", fg: "#ff8d22" },
    { text: "2027", bg: "#ff8d22", fg: "#ff8d22" }
    // { image: "assets/mi-cartel.png" }
  ],

  // ---------- Ranking online (Supabase) ----------
  // Se usa la clave PÚBLICA (publishable). Nunca pongas acá la secret / service_role.
  supabase: { url: "https://lxbdoblreqpvsmkcmxjy.supabase.co", key: "sb_publishable_iWcbsRFg9uqZ23J9dzp20g_xP6kGwkc" },

  // Colores de trenes
  trainColors: ["#b3b8be", "#a2a9b3", "#d9dde3", "#6c1b1a"]
};

/* Ganchos de personalización:
   RUN.hooks.onChunkBuilt(chunk, helpers)  -> se llama al crear cada segmento de ciudad.
   RUN.hooks.onChunkRecycled(chunk, helpers) -> se llama cada vez que un segmento se reutiliza.
   Dentro podés crear tus propios meshes y hacerlos hijos de chunk.root (z local 0..chunkLength). */
RUN.hooks = { onChunkBuilt: null, onChunkRecycled: null };
