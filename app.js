// Pantallas y acciones. Las reglas del horario están en logica.js.
(function () {
  'use strict';

  const { aMin, aHora, duracion, ahoraMadrid, diaSemana, copia } = LOGICA;
  const L = LOGICA.crear(DATOS);
  const A = DATOS.asignaturas;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

  const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = { '12': 'diciembre', '01': 'enero' };
  const dia = f => Number(f.slice(8));
  const mes = f => MESES[f.slice(5, 7)] || '';
  const fechaLarga = f => SEMANA[diaSemana(f)] + ' ' + dia(f) + ' de ' + mes(f);
  const parte = h => L.parteDe(h) === 'm' ? 'mañana' : 'tarde';
  const cuando = h => SEMANA[diaSemana(L.fechaDe(h))] + ' ' + dia(L.fechaDe(h)) + ' por la ' + parte(h);
  const sinHueco = m => (m === 60 ? 'Queda ' : 'Quedan ') + duracion(m) + ' sin recolocar';
  const rango = v => aHora(v.ini) + '–' + aHora(v.fin);

  /* ---------- Guardado ---------- */
  const CLAVE = 'horario-estudio', CLAVE_TIMER = 'horario-estudio-timer', CLAVE_TEMA = 'horario-estudio-tema';
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const escribir = (k, v) => {
    try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }
    catch (e) { avisar('No se ha podido guardar en este navegador.'); }
  };

  let estado = cargar();
  let timer = leer(CLAVE_TIMER);
  let vista = 'hoy';
  let alCerrar = null;

  function cargar() {
    const x = leer(CLAVE), r = L.limpiar(x);
    if (!r) return LOGICA.estadoVacio();
    r.historial = (Array.isArray(x.historial) ? x.historial : []).slice(-15)
      .map(h => ({ texto: String(h.texto), plan: (L.limpiar({ v: 1, plan: h.plan }) || {}).plan })).filter(h => h.plan);
    return r;
  }
  const guardar = () => escribir(CLAVE, estado);

  function cambiarPlan(plan, texto) {
    estado.historial = estado.historial.concat({ texto, plan: estado.plan }).slice(-15);
    estado.plan = plan;
    guardar(); cerrar(); pintar();
    avisar(texto, deshacer);
  }
  function deshacer() {
    const h = estado.historial.pop();
    if (!h) return;
    estado.plan = h.plan;
    guardar(); pintar();
    avisar('Deshecho: ' + h.texto.charAt(0).toLowerCase() + h.texto.slice(1));
  }

  /* ---------- Avisos y hojas ---------- */
  let relojAviso;
  function avisar(texto, volver) {
    const el = $('#aviso');
    el.innerHTML = '<span>' + esc(texto) + '</span>' + (volver ? '<button type="button">Deshacer</button>' : '');
    if (volver) el.querySelector('button').onclick = () => { el.classList.remove('visible'); volver(); };
    el.classList.add('visible');
    clearTimeout(relojAviso);
    relojAviso = setTimeout(() => el.classList.remove('visible'), volver ? 9000 : 4500);
  }
  function hoja(titulo, cuerpo, sub) {
    const d = $('#hoja');
    d.innerHTML = '<div class="pila"><div class="hoja-cab"><div><h2 id="hoja-titulo">' + titulo + '</h2>' +
      (sub ? '<p class="suave">' + sub + '</p>' : '') + '</div><button class="plano" data-a="cerrar">Cerrar</button></div>' + cuerpo + '</div>';
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  function cerrar() { if ($('#hoja').open) $('#hoja').close(); }
  $('#hoja').addEventListener('close', () => { const f = alCerrar; alCerrar = null; pintar(); if (f) f(); });
  $('#hoja').addEventListener('click', e => { if (e.target.id === 'hoja') cerrar(); });

  /* ---------- Piezas ---------- */
  const asigDe = c => c.asig ? ' data-asig="' + c.asig + '"' : '';
  const nombre = c => c.tipo === 'prep' ? 'Preparación' : c.asig ? A[c.asig].corto : { libre: 'Libre', margen: 'Margen', descanso: 'Descanso', fin: 'Fin', nada: '' }[c.tipo];
  const descr = c => c.tipo === 'prep' ? 'Preparación' : nombre(c) + ': ' + c.tarea;
  const NOMBRES = { hecha: 'Hecha', medias: 'A medias', no: 'No hecha' };
  const marcaDe = id => (estado.marcas[id] || {}).estado || '';

  const botonesMarca = id => '<div class="marcas" role="group" aria-label="Cómo ha ido">' + Object.keys(NOMBRES).map(k =>
    '<button type="button" data-a="marcar" data-id="' + id + '" data-v="' + k + '" aria-pressed="' + (marcaDe(id) === k) + '">' + NOMBRES[k] + '</button>').join('') + '</div>';

  function destinoDe(id) {
    const r = estado.plan.recolocadas[id];
    if (!r) return null;
    const s = L.buscar(estado, r.a);
    return { texto: s && s.h ? 'Recolocada al ' + cuando(s.h) : 'Recolocada', resto: r.resto };
  }

  function tarjeta(h, ahora, toca) {
    const c = L.contenido(estado.plan, h);
    if (c.tipo === 'nada') return '';
    if (c.tipo === 'examen') return '';
    if (!L.esSesion(c)) {
      const texto = { libre: 'Sin estudio.', margen: 'Hueco de reserva, por si queda algo pendiente.', descanso: 'Descansa.', fin: 'Ya has terminado los exámenes.' }[c.tipo];
      return '<section class="sesion tranquila"><p class="cuando">' + mayus(parte(h)) + '</p><h2>' + esc(c.texto || nombre(c)) + '</h2><p class="suave">' + texto + '</p></section>';
    }
    const v = L.ventana(estado.plan, h), bloq = L.bloqueada(estado.plan, h), rec = destinoDe(c.id), m = marcaDe(c.id);
    const enMarcha = timer && timer.id === c.id;
    const boton = rec || m === 'hecha' ? '' : enMarcha ? '<button class="principal" data-a="ver-sesion">Seguir</button>'
      : L.minutosParaEmpezar(estado.plan, h, ahora) ? '<button' + (toca ? ' class="principal"' : '') + ' data-a="empezar" data-h="' + h + '">Empezar</button>' : '';
    return '<section class="sesion"' + asigDe(c) + '><div class="arriba"><div>' +
      '<p class="cuando num">' + mayus(parte(h)) + ', ' + (bloq ? 'bloqueada' : rango(v)) + '</p><h2>' + esc(c.asig ? A[c.asig].nombre : nombre(c)) + '</h2>' +
      '<p class="tarea">' + esc(mayus(c.tarea)) + (c.recuperada ? ' (recolocada)' : '') + '</p></div>' + boton + '</div>' +
      (rec ? '<p>' + rec.texto + '.' + (rec.resto ? ' ' + sinHueco(rec.resto) + '.' : '') + '</p>' : botonesMarca(c.id)) +
      '<div class="pie"><button class="plano peq" data-a="detalle" data-h="' + h + '">' + (estado.marcas[c.id] && estado.marcas[c.id].nota ? 'Ver nota y opciones' : 'Nota y opciones') + '</button>' +
      (L.sePuedeRecolocar(estado, c.id) ? '<button class="plano peq" data-a="recolocar" data-id="' + c.id + '">Buscar otro hueco</button>' : '') + '</div></section>';
  }

  function sinMarcar(ahora) {
    return L.huecos.filter(h => {
      const c = L.contenido(estado.plan, h);
      return L.esSesion(c) && L.fechaDe(h) < ahora.fecha && !marcaDe(c.id) && !estado.plan.recolocadas[c.id];
    });
  }

  /* ---------- Pantallas ---------- */
  function vHoy() {
    const ahora = ahoraMadrid(), ex = L.proximoExamen(ahora), f = ahora.fecha;
    let r = '<div class="hoy"><h1>' + mayus(SEMANA[diaSemana(f)]) + ' ' + dia(f) + (mes(f) ? ' de ' + mes(f) : '') + '</h1>';
    if (ex) {
      const grande = ex.dias === 0 ? '<span class="dias texto">Hoy</span>' : ex.dias === 1 ? '<span class="dias texto">Mañana</span>'
        : '<span class="dias num" aria-hidden="true">' + ex.dias + '</span>';
      r += '<section class="proximo" data-asig="' + ex.id + '">' + grande + '<div>' +
        (ex.dias > 1 ? '<span class="peq">días para el examen de</span>' : '<span class="peq">es el examen de</span>') +
        '<strong>' + esc(ex.nombre) + '</strong><span class="peq num">' + mayus(SEMANA[diaSemana(ex.examen.fecha)]) + ' ' + dia(ex.examen.fecha) + ' de ' + mes(ex.examen.fecha) + ', ' + ex.examen.ini + '–' + ex.examen.fin + '</span></div></section>';
      if (ex.dias === 0 && ahora.min < aMin(ex.examen.ini)) r += '<p class="optativo">Si te apetece, un repaso ligero de 20 minutos antes de ir. Es opcional.</p>';
    }
    if (L.fechas.includes(f)) {
      // Solo destaca el botón de la sesión que toca: la que está en marcha o la primera disponible
      const hs = [f + 'm', f + 't'], id = h => L.contenido(estado.plan, h).id;
      const toca = hs.find(h => timer && timer.id === id(h)) || hs.find(h => L.esSesion(L.contenido(estado.plan, h)) &&
        marcaDe(id(h)) !== 'hecha' && !estado.plan.recolocadas[id(h)] && L.minutosParaEmpezar(estado.plan, h, ahora));
      r += hs.map(h => tarjeta(h, ahora, h === toca)).join('');
    }
    else if (f < L.fechas[0]) r += '<p class="suave">El horario empieza el ' + fechaLarga(L.fechas[0]) + '.</p>';
    else r += '<section class="sesion tranquila"><h2>Exámenes terminados</h2><p class="suave">El horario acabó el ' + fechaLarga(L.fechas[L.fechas.length - 1]) + '.</p></section>';
    const n = sinMarcar(ahora).length;
    if (n) r += '<div><button class="plano peq" data-a="sin-marcar">' + 'Marcar sesiones anteriores' + '</button></div>';
    return r + '</div>';
  }

  const HECHO = '<svg class="hecho" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8"/><path d="m4.4 8.3 2.4 2.4 4.8-5"/></svg>';
  function cosa(h) {
    const c = L.contenido(estado.plan, h), rec = c.id && destinoDe(c.id);
    if (c.tipo === 'nada') return '';
    const abre = '<button type="button" data-a="detalle" data-h="' + h + '"' + asigDe(c) + ' class="cosa ';
    const p = mayus(parte(h));
    if (c.tipo === 'examen') {
      const e = A[c.asig].examen;
      return abre + 'examen"><b>Examen: ' + esc(A[c.asig].corto) + '</b><small class="num">' + e.ini + '–' + e.fin + '</small></button>';
    }
    if (!L.esSesion(c)) return abre + (c.tipo === 'margen' ? 'margen' : 'vacia') + '"><span><span class="corto">' + p + ': </span>' + esc(c.texto || nombre(c)) + '</span></button>';
    const m = marcaDe(c.id);
    const nota = rec ? 'Recolocada' : L.bloqueada(estado.plan, h) ? 'Bloqueada' : m ? NOMBRES[m] : '';
    return abre + (rec ? 'recolocada' : '') + '"><b>' + esc(nombre(c)) + (m === 'hecha' && !rec ? HECHO : '') + '</b><small>' + esc(mayus(c.tipo === 'prep' ? 'web y materiales' : c.tarea)) +
      '</small><small class="num suave">' + rango(L.bloqueada(estado.plan, h) ? L.horas(estado.plan, h) : L.ventana(estado.plan, h)) + (nota ? ', ' + nota.toLowerCase() : '') + '</small></button>';
  }

  function vCalendario() {
    const hoy = ahoraMadrid().fecha, fuera = estado.plan.fuera;
    let r = '<div class="cabecera"><h1>Calendario</h1><div class="fila"><button data-a="bloquear">Bloquear un rato</button>' +
      (estado.historial.length ? '<button data-a="deshacer">Deshacer último cambio</button>' : '') + '</div></div>';
    if (fuera.length) r += '<section class="caja sin-sitio"><h2>Sin sitio en el horario</h2>' + fuera.map(c =>
      '<div class="fila"' + asigDe(c) + '><span>' + esc(descr(c)) + ' (' + duracion(c.min) + ')</span><button data-a="recolocar" data-id="' + c.id + '">Buscar hueco</button><button class="plano" data-a="mover" data-id="' + c.id + '">Elegir yo</button></div>').join('') + '</section>';
    r += '<div class="semana-dias" aria-hidden="true">' + [1, 2, 3, 4, 5, 6, 0].map(d => '<span>' + mayus(SEMANA[d]) + '</span>').join('') + '</div>';
    r += '<div class="cal" style="--col:' + ((diaSemana(L.fechas[0]) + 6) % 7 + 1) + '">' + L.fechas.map(f => {
      const bl = estado.plan.bloqueos.filter(b => b.fecha === f);
      return '<section class="dia' + (f === hoy ? ' hoy-dia' : f < hoy ? ' pasado' : '') + '" id="d-' + f + '" aria-label="' + fechaLarga(f) + '"><div class="fecha"><span class="sem">' +
        SEMANA[diaSemana(f)].slice(0, 3) + '</span><b class="num">' + dia(f) + '</b><span>' + (f === hoy ? 'hoy' : mes(f).slice(0, 3)) + '</span></div><div class="cosas">' +
        cosa(f + 'm') + cosa(f + 't') + bl.map(b => '<p class="bloqueo num">Bloqueado ' + rango(b) + (b.motivo ? ': ' + esc(b.motivo) : '') +
          ' <button class="plano peq" data-a="quitar-bloqueo" data-id="' + esc(b.id) + '">Quitar</button></p>').join('') + '</div></section>';
    }).join('') + '</div>';
    return r;
  }

  function vProgreso() {
    const p = L.progreso(estado);
    return '<div class="cabecera"><h1>Progreso y temas</h1></div><div class="asignaturas">' +
      Object.keys(A).sort((a, b) => A[a].examen.fecha < A[b].examen.fecha ? -1 : 1).map(a => {
        const x = A[a], s = p[a], hechas = s.filter(e => e === 'hecha').length, medias = s.filter(e => e === 'medias').length;
        const peso = { hecha: 0, medias: 1 }, orden = s.slice().sort((u, v) => (peso[u] ?? 2) - (peso[v] ?? 2));
        const temas = estado.temas[a] || [];
        return '<section class="caja asignatura" data-asig="' + a + '"><div><h2>' + esc(x.nombre) + '</h2><p class="suave peq num">Examen: ' + fechaLarga(x.examen.fecha) + ', ' + x.examen.ini + '–' + x.examen.fin + '</p>' +
          '<p class="suave peq">' + esc(x.formato) + '. ' + (x.minimo ? 'Mínimo en el final: ' + x.minimo + '.' : 'Sin nota mínima.') + '</p></div>' +
          '<div class="pila" style="gap:6px"><p><strong class="num">' + hechas + ' de ' + s.length + '</strong> sesiones hechas' + (medias ? ', ' + medias + ' a medias' : '') + '</p>' +
          '<div class="trozos" aria-hidden="true">' + orden.map(e => '<i class="' + e + '"></i>').join('') + '</div></div>' +
          '<div><h3 class="peq" style="margin-bottom:6px">Temas' + (temas.length ? ': ' + temas.filter(t => t.ap).length + ' con apuntes, ' + temas.filter(t => t.es).length + ' estudiados, de ' + temas.length : '') + '</h3>' +
          temas.map(t => '<div class="tema"><input type="text" maxlength="140" value="' + esc(t.txt) + '" aria-label="Nombre del tema" data-tema="' + esc(t.id) + '" data-as="' + a + '" data-c="txt">' +
            '<button class="quitar" data-a="quitar-tema" data-as="' + a + '" data-id="' + esc(t.id) + '" aria-label="Quitar ' + esc(t.txt) + '">×</button><div class="checks">' +
            [['ap', 'Apuntes hechos'], ['es', 'Estudiado']].map(k => '<label><input type="checkbox" data-tema="' + esc(t.id) + '" data-as="' + a + '" data-c="' + k[0] + '"' + (t[k[0]] ? ' checked' : '') + '><span>' + k[1] + '</span></label>').join('') + '</div></div>').join('') +
          '<form class="nuevo" data-f="tema" data-as="' + a + '"><input name="txt" type="text" maxlength="140" autocomplete="off" required placeholder="Escribe un tema" aria-label="Tema nuevo de ' + esc(x.nombre) + '"><button>Añadir</button></form></div></section>';
      }).join('') + '</div>';
  }

  function vAjustes() {
    const tema = leer(CLAVE_TEMA) || 'auto';
    return '<div class="ajustes"><h1>Ajustes</h1>' +
      '<section class="caja"><h2>Pasar a otro dispositivo</h2><p>Crea un enlace con todo tu progreso. En el otro dispositivo te preguntará antes de sustituir nada.</p>' +
      '<div class="fila"><button class="principal" data-a="enlace">Crear enlace</button><button data-a="pegar">Pegar un enlace</button></div>' +
      '<p class="suave peq">En el iPhone, si usas el icono de la pantalla de inicio, copia el enlace y pégalo aquí dentro: Safari y el icono guardan los datos por separado.</p></section>' +
      '<section class="caja"><h2>Copia en archivo</h2><div class="fila"><button data-a="exportar">Exportar copia</button><label class="boton fila" style="display:inline-flex">Importar copia<input type="file" id="archivo" accept=".json,application/json" hidden></label></div></section>' +
      '<section class="caja"><h2>Aspecto</h2><label>Tema<select id="tema">' + [['auto', 'Como el dispositivo'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(t => '<option value="' + t[0] + '"' + (tema === t[0] ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select></label></section>' +
      '<section class="caja"><h2>Añadir al iPhone</h2><p>Abre esta web en Safari, toca Compartir y elige «Añadir a pantalla de inicio». Después funciona sin conexión.</p></section>' +
      (estado.historial.length ? '<section class="caja"><h2>Último cambio del horario</h2><p>' + esc(estado.historial[estado.historial.length - 1].texto) + '</p><div><button data-a="deshacer">Deshacer</button></div></section>' : '') + '</div>';
  }

  /* ---------- Sesión en marcha ---------- */
  // Se calcula siempre con la hora real, así que sigue bien aunque el móvil se bloquee.
  const transcurrido = () => (timer.pausa || Date.now()) - timer.inicio;
  function posicion() {
    let t = transcurrido();
    for (let i = 0; i < timer.fases.length; i++) {
      const d = timer.fases[i].ms;
      if (t < d) return { i, queda: d - t };
      t -= d;
    }
    return { i: timer.fases.length, queda: 0 };
  }
  const guardarTimer = () => escribir(CLAVE_TIMER, timer);

  function primeraTarea(c) {
    const temas = estado.temas[c.asig] || [];
    const deApuntes = /apuntes/.test(c.tarea);
    const t = c.asig && temas.find(x => deApuntes ? !x.ap : !x.es);
    const base = DATOS.arranques[c.tipo === 'prep' ? 'preparación' : c.tarea] || 'Abre el material y lee solo los títulos.';
    return t && (deApuntes || c.tarea === 'estudiar') ? 'Abre «' + t.txt + '» y lee solo los títulos.' : base;
  }

  function empezar(h) {
    const ahora = ahoraMadrid(), c = L.contenido(estado.plan, h), min = L.minutosParaEmpezar(estado.plan, h, ahora);
    if (!min) return pintar();
    const dentro = ahora.min >= L.ventana(estado.plan, h).ini;
    timer = {
      id: c.id, asig: c.asig || null, tarea: c.tarea, titulo: c.asig ? A[c.asig].nombre : 'Preparación', primera: primeraTarea(c),
      inicio: Date.now(), pausa: null, vista: 0, limite: dentro ? Date.now() + min * 6e4 : null,
      fases: L.fases(min).map(f => ({ tipo: f.tipo, ms: f.min * 6e4 }))
    };
    prepararSonido(); guardarTimer(); ir('sesion');
  }
  // Tras una pausa, acorta los últimos bloques para no pasar del final de la franja
  function ajustarAlLimite() {
    if (!timer.limite) return;
    let sobra = timer.inicio + timer.fases.reduce((s, f) => s + f.ms, 0) - timer.limite;
    const { i, queda } = posicion();
    for (let k = timer.fases.length - 1; k >= i && sobra > 0; k--) {
      const quita = Math.min(sobra, k === i ? queda : timer.fases[k].ms);
      timer.fases[k].ms -= quita; sobra -= quita;
    }
  }

  let audio, bloqueoPantalla;
  function prepararSonido() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { audio = null; }
  }
  function sonar() {
    if (!audio) return;
    [0, .28].forEach((t, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + t;
      o.frequency.value = i ? 660 : 523; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.18, t0 + .03); g.gain.exponentialRampToValueAtTime(.0001, t0 + .5);
      o.start(t0); o.stop(t0 + .55);
    });
  }
  async function pantallaEncendida(si) {
    try {
      if (si && !bloqueoPantalla && 'wakeLock' in navigator) {
        bloqueoPantalla = await navigator.wakeLock.request('screen');
        bloqueoPantalla.addEventListener('release', () => { bloqueoPantalla = null; });
      } else if (!si && bloqueoPantalla) bloqueoPantalla.release();
    } catch (e) { bloqueoPantalla = null; }
  }

  function vSesion() {
    if (!timer) { vista = 'hoy'; return vHoy(); }
    const { i } = posicion(), f = timer.fases[i], n = timer.fases.filter(x => x.tipo === 'bloque').length;
    const cab = '<div class="fila" style="justify-content:space-between"><button class="plano" data-a="ir" data-v="hoy">Volver</button><span class="suave">' + esc(timer.titulo) + '</span></div>';
    if (!f) {
      return '<div class="marcha"' + asigDe(timer) + '>' + cab + '<div class="centro"><p class="que">Se ha acabado el tiempo. ¿Cómo ha ido?</p></div><div class="mandos"><div class="ancho">' + botonesMarca(timer.id) + '</div><button class="ancho plano" data-a="terminar">Ahora no</button></div></div>';
    }
    const bloque = timer.fases.slice(0, i + 1).filter(x => x.tipo === 'bloque').length;
    const fase = f.tipo === 'arranque' ? 'Para arrancar' : f.tipo === 'descanso' ? 'Descanso' : n > 1 ? 'Bloque ' + bloque + ' de ' + n : 'Bloque';
    const que = f.tipo === 'arranque' ? timer.primera : f.tipo === 'descanso' ? 'Levántate, bebe agua y estira un poco.' : mayus(timer.tarea);
    return '<div class="marcha"' + asigDe(timer) + '>' + cab + '<div class="centro"><p class="fase">' + fase + (timer.pausa ? ', en pausa' : '') + '</p><p class="que">' + esc(que) + '</p>' +
      '<p class="reloj num" id="reloj" role="timer"></p><div class="pasos" aria-hidden="true">' + timer.fases.map(x => '<i style="--m:' + Math.max(1, x.ms / 6e4) + '"></i>').join('') + '</div>' +
      '<p class="suave num" id="luego"></p></div><div class="mandos"><button class="principal" data-a="pausa">' + (timer.pausa ? 'Seguir' : 'Pausar') + '</button><button data-a="saltar">' +
      (f.tipo === 'arranque' ? 'Saltar al estudio' : f.tipo === 'descanso' ? 'Saltar descanso' : 'Saltar bloque') + '</button><button class="ancho plano" data-a="acabar">Terminar la sesión</button></div></div>';
  }

  function latido() {
    if (!timer) { pantallaEncendida(false); return; }
    const { i, queda } = posicion();
    if (i !== timer.vista) {
      timer.vista = i; guardarTimer(); sonar();
      if (vista === 'sesion') pintar();
    }
    if (vista !== 'sesion' || !$('#reloj')) return;
    pantallaEncendida(!timer.pausa);
    const s = Math.ceil(queda / 1000);
    $('#reloj').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    document.querySelectorAll('.pasos i').forEach((el, k) => el.style.setProperty('--p', (k < i ? 100 : k > i ? 0 : 100 - queda / timer.fases[k].ms * 100) + '%'));
    const sig = timer.fases.slice(i + 1).find(x => x.ms > 0);
    $('#luego').textContent = sig ? 'Después: ' + (sig.tipo === 'descanso' ? 'descanso' : 'bloque') + ' de ' + duracion(Math.round(sig.ms / 6e4)) : 'Es la última parte.';
  }
  setInterval(latido, 500);

  /* ---------- Hojas ---------- */
  function hDetalle(h) {
    const c = L.contenido(estado.plan, h), v = L.ventana(estado.plan, h), f = L.fechaDe(h);
    if (c.tipo === 'examen') {
      const x = A[c.asig];
      return hoja('Examen de ' + esc(x.nombre), '<p>' + esc(x.formato) + '.</p><p>' + (x.minimo ? 'Nota mínima en el final: ' + x.minimo + '.' : 'Sin nota mínima.') + '</p><p class="suave">Esa mañana puedes hacer un repaso ligero de 20 minutos, si te apetece.</p>',
        mayus(fechaLarga(f)) + ', ' + x.examen.ini + '–' + x.examen.fin);
    }
    const sub = mayus(fechaLarga(f)) + ', ' + parte(h) + (L.esSesion(c) ? ', ' + (L.bloqueada(estado.plan, h) ? 'bloqueada' : rango(v)) : '');
    if (!L.esSesion(c)) return hoja(esc(c.texto || nombre(c)), (c.tipo === 'fin' ? '' : '<p class="suave">Para poner aquí una sesión, ábrela y elige «Mover».</p>') + '<div class="fila"><button data-a="horas" data-h="' + h + '">Cambiar horas</button></div>', sub);
    const rec = destinoDe(c.id), pasado = f < ahoraMadrid().fecha;
    let r = '';
    if (rec) r += '<div class="caja"><p>' + rec.texto + '.' + (rec.resto ? ' ' + sinHueco(rec.resto) + '.' : '') + '</p></div>';
    else r += '<p>' + esc(mayus(c.tarea)) + (c.recuperada ? ' (sesión recolocada)' : '') + '</p>' + botonesMarca(c.id);
    r += '<label>Nota (opcional)<textarea id="nota" maxlength="300" data-id="' + c.id + '">' + esc((estado.marcas[c.id] || {}).nota || '') + '</textarea></label>';
    const b = [];
    if (L.sePuedeRecolocar(estado, c.id)) b.push('<button class="principal" data-a="recolocar" data-id="' + c.id + '">Buscar otro hueco</button>');
    if (!rec && !marcaDe(c.id)) b.push('<button data-a="mover" data-id="' + c.id + '">Mover</button>');
    if (!pasado) b.push('<button data-a="horas" data-h="' + h + '">Cambiar horas</button>');
    if (b.length) r += '<div class="fila">' + b.join('') + '</div>';
    hoja(esc(c.asig ? A[c.asig].nombre : nombre(c)), r, sub);
  }

  let propuesta = null;
  function hRecolocar(id, minutos, n) {
    const s = L.buscar(estado, id);
    if (!s) return;
    const maximo = L.pendiente({ ...estado, marcas: {} }, id), medias = marcaDe(id) === 'medias';
    minutos = Math.min(minutos || L.pendiente(estado, id), maximo);
    const lista = L.proponer(estado, id, minutos, ahoraMadrid());
    n = lista.length ? (n || 0) % lista.length : 0;
    const p = lista[n];
    propuesta = p ? { p, id, minutos, n } : { id, minutos, n };
    const titulo = 'Buscar otro hueco', sub = esc(descr(s.c)) + (s.h ? ', ' + cuando(s.h) : '');
    const cuanto = medias ? '<div><p style="margin-bottom:6px">¿Cuánto te queda por hacer?</p><div class="minutos"><button data-a="menos" aria-label="Menos tiempo"' + (minutos <= 15 ? ' disabled' : '') + '>−</button><output class="num">' + duracion(minutos) + '</output><button data-a="mas" aria-label="Más tiempo"' + (minutos >= maximo ? ' disabled' : '') + '>+</button></div></div>' : '';
    if (!p) {
      return hoja(titulo, cuanto + '<div class="caja"><p><strong>No hay ningún hueco antes del examen</strong> (' + fechaLarga(A[s.c.asig].examen.fecha) + ').</p><p class="suave">No queda margen libre ni una sesión de otra asignatura que se pueda cambiar. No he movido nada.</p></div>' +
        '<div class="fila"><button data-a="mover" data-id="' + id + '">Elegir yo la franja</button></div>', sub);
    }
    const c = p.quita;
    hoja(titulo, cuanto + '<div class="cambio"><div class="caja"><p class="suave peq">' + (c ? 'Cambiarla por otra sesión' : 'Usar el margen') + '</p><p><strong>' + mayus(cuando(p.hueco)) + '</strong>: ' + duracion(p.minutos) + '</p>' +
      (c ? '<p style="margin-top:6px">Ahora está ' + esc(descr(c)) + '. Se quedaría sin sitio y después podrías buscarle otro hueco.</p>' : '') +
      '</div>' + (p.resto ? '<div class="caja"><p><strong>' + sinHueco(p.resto) + '</strong>, porque este hueco es más corto que lo pendiente.</p></div>' : '') + '</div>' +
      '<div class="fila"><button class="principal" data-a="aceptar">Aceptar el cambio</button>' + (lista.length > 1 ? '<button data-a="otra">Ver otra opción</button>' : '') + '<button class="plano" data-a="cerrar">Ahora no</button></div>', sub);
  }

  function hMover(id) {
    const s = L.buscar(estado, id), ahora = ahoraMadrid(), d = L.destinos(estado, id, ahora);
    const ops = d.map(h => {
      const c = L.contenido(estado.plan, h);
      return '<option value="' + h + '">' + mayus(cuando(h)) + ': ' + esc(L.esSesion(c) ? descr(c) : (c.texto || nombre(c))) + '</option>';
    }).join('');
    hoja('Mover sesión', d.length ? '<form class="pila" data-f="mover" data-id="' + id + '"><label>Nueva franja<select name="h" required><option value="">Elige una franja</option>' + ops + '</select></label>' +
      '<p class="suave">' + (s.h ? 'Lo que haya en esa franja pasa a la de esta sesión.' : 'Puedes elegir una franja que no tenga sesión.') + '</p><p class="error" role="alert"></p><div><button class="principal">Mover</button></div></form>'
      : '<p>No hay ninguna franja disponible antes del examen.</p>', esc(descr(s.c)) + (s.h ? ', ' + cuando(s.h) : ''));
  }
  function hHoras(h) {
    const v = L.horas(estado.plan, h);
    hoja('Cambiar horas', '<form class="pila" data-f="horas" data-h="' + h + '"><div class="dos"><label>Desde<input type="time" name="ini" required value="' + aHora(v.ini) + '"></label><label>Hasta<input type="time" name="fin" required value="' + aHora(v.fin) + '"></label></div>' +
      '<p class="error" role="alert"></p><div class="fila"><button class="principal">Guardar</button>' + (estado.plan.horas[h] ? '<button type="button" data-a="horas-base" data-h="' + h + '">Volver a las horas de siempre</button>' : '') + '</div></form>', mayus(cuando(h)));
  }
  function hBloquear() {
    const hoy = ahoraMadrid().fecha, fs = L.fechas.filter(f => f >= hoy);
    if (!fs.length) return avisar('El horario ya ha terminado.');
    hoja('Bloquear un rato', '<form class="pila" data-f="bloquear"><label>Día<select name="f">' + fs.map(f => '<option value="' + f + '">' + mayus(fechaLarga(f)) + '</option>').join('') + '</select></label>' +
      '<div class="dos"><label>Desde<input type="time" name="ini" required value="17:30"></label><label>Hasta<input type="time" name="fin" required value="18:30"></label></div>' +
      '<label>Motivo (opcional)<input type="text" name="motivo" maxlength="60" placeholder="Práctica de coche"></label><p class="error" role="alert"></p><div><button class="principal">Bloquear</button></div></form>');
  }
  function hSinMarcar() {
    const l = sinMarcar(ahoraMadrid());
    if (!l.length) return cerrar();
    hoja('Sesiones sin marcar', l.map(h => {
      const c = L.contenido(estado.plan, h);
      return '<div class="pila" style="gap:6px"' + asigDe(c) + '><p><strong>' + esc(descr(c)) + '</strong>, ' + cuando(h) + '</p>' + botonesMarca(c.id) + '</div>';
    }).join(''));
  }

  /* ---------- Pasar los datos ---------- */
  const b64 = u => { let s = ''; u.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const pasar = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
  const paraLlevar = () => { const e = copia(estado); delete e.historial; return e; };

  async function crearCodigo() {
    const u = new TextEncoder().encode(JSON.stringify(paraLlevar()));
    if ('CompressionStream' in window) return 'z' + b64(await pasar(u, new CompressionStream('gzip')));
    return 'j' + b64(u);
  }
  async function leerCodigo(texto) {
    const m = String(texto).trim().match(/(?:#progreso=|^)([zj])([\w-]+)$/);
    if (!m) return null;
    try {
      let u = deB64(m[2]);
      if (m[1] === 'z') u = await pasar(u, new DecompressionStream('gzip'));
      return L.limpiar(JSON.parse(new TextDecoder().decode(u)));
    } catch (e) { return null; }
  }
  const resumen = e => {
    const n = Object.values(e.marcas).filter(m => m.estado).length, t = Object.values(e.temas).reduce((s, l) => s + l.length, 0);
    return (n === 1 ? '1 sesión marcada' : n + ' sesiones marcadas') + ' y ' + (t === 1 ? '1 tema' : t + ' temas');
  };
  let entrante = null;
  function preguntarSustituir(nuevo) {
    if (!nuevo) return avisar('No he podido leer ese progreso. Comprueba que está completo.');
    entrante = nuevo;
    hoja('¿Sustituir lo que hay aquí?', '<div class="cambio"><div class="caja"><p class="suave peq">En este dispositivo</p><p>' + resumen(estado) + '</p></div><div class="caja"><p class="suave peq">Lo que llega</p><p>' + resumen(nuevo) + '</p></div></div>' +
      '<p>Si aceptas, lo que llega sustituye todo lo de este dispositivo.</p><div class="fila"><button class="principal" data-a="sustituir">Sustituir</button><button data-a="cerrar">Dejar lo que hay</button></div>');
  }
  async function mirarEnlace() {
    if (!location.hash.startsWith('#progreso=')) return;
    const h = location.hash;
    history.replaceState(null, '', location.pathname + location.search);
    preguntarSustituir(await leerCodigo(h));
  }
  async function hEnlace() {
    const url = location.href.split('#')[0] + '#progreso=' + await crearCodigo();
    hoja('Tu enlace', '<label>Enlace con tu progreso<textarea id="url" readonly rows="4">' + esc(url) + '</textarea></label><div class="fila"><button class="principal" data-a="copiar">Copiar enlace</button>' +
      (navigator.share ? '<button data-a="compartir">Compartir</button>' : '') + '</div><p class="suave peq">' + (location.protocol === 'file:' ? 'Estás usando la web desde un archivo del ordenador. En el otro dispositivo, abre allí la web y usa «Pegar un enlace».' : 'Quien tenga el enlace puede ver tu progreso, tus notas de sesión y tus temas.') + '</p>');
  }

  /* ---------- Acciones ---------- */
  function ir(v) { vista = v; pintar(); window.scrollTo(0, 0); if (v === 'calendario') { const d = document.getElementById('d-' + ahoraMadrid().fecha); if (d && innerWidth < 800) d.scrollIntoView({ block: 'center' }); } }

  function marcar(id, v) {
    const m = estado.marcas[id] || { estado: '', nota: '' };
    m.estado = m.estado === v ? '' : v;
    estado.marcas[id] = m;
    guardar();
    const eraTimer = timer && timer.id === id && (vista === 'sesion' || m.estado);
    if (eraTimer) { timer = null; guardarTimer(); if (vista === 'sesion') vista = 'hoy'; }
    const lista = $('#hoja').open && $('#hoja-titulo').textContent === 'Sesiones sin marcar';
    if (m.estado && m.estado !== 'hecha' && L.sePuedeRecolocar(estado, id)) {
      if (lista) alCerrar = () => { if (sinMarcar(ahoraMadrid()).length) hSinMarcar(); };
      pintar(); return hRecolocar(id);
    }
    const s = L.buscar(estado, id);
    pintar();
    if (lista) hSinMarcar(); else if ($('#hoja').open && s && s.h) hDetalle(s.h);
  }

  const acciones = {
    ir: d => ir(d.v), cerrar, deshacer,
    marcar: d => marcar(d.id, d.v),
    detalle: d => hDetalle(d.h), recolocar: d => hRecolocar(d.id), mover: d => hMover(d.id), horas: d => hHoras(d.h),
    bloquear: hBloquear, 'sin-marcar': hSinMarcar,
    otra: () => hRecolocar(propuesta.id, propuesta.minutos, propuesta.n + 1),
    menos: () => hRecolocar(propuesta.id, Math.max(15, propuesta.minutos - 15)),
    mas: () => hRecolocar(propuesta.id, propuesta.minutos + 15),
    aceptar: () => { const p = propuesta.p; cambiarPlan(L.aplicar(estado, p), 'Sesión recolocada al ' + cuando(p.hueco)); },
    'horas-base': d => { const p = copia(estado.plan); delete p.horas[d.h]; cambiarPlan(p, 'Horas de siempre recuperadas'); },
    'quitar-bloqueo': d => { const p = copia(estado.plan); p.bloqueos = p.bloqueos.filter(b => b.id !== d.id); cambiarPlan(p, 'Bloqueo quitado'); },
    'quitar-tema': d => {
      const antes = estado.temas[d.as];
      estado.temas[d.as] = antes.filter(t => t.id !== d.id); guardar(); pintar();
      avisar('Tema quitado', () => { estado.temas[d.as] = antes; guardar(); pintar(); });
    },
    empezar: d => empezar(d.h), 'ver-sesion': () => { prepararSonido(); ir('sesion'); },
    pausa: () => {
      if (timer.pausa) { timer.inicio += Date.now() - timer.pausa; timer.pausa = null; ajustarAlLimite(); prepararSonido(); }
      else timer.pausa = Date.now();
      guardarTimer(); pintar();
    },
    saltar: () => {
      const { i, queda } = posicion();
      timer.fases[i].ms -= queda; timer.vista = i + 1;
      if (timer.pausa) { timer.inicio += Date.now() - timer.pausa; timer.pausa = null; }
      ajustarAlLimite(); guardarTimer(); pintar();
    },
    acabar: () => { timer.fases = timer.fases.slice(0, posicion().i); timer.fases.forEach(f => { f.ms = 0; }); timer.vista = timer.fases.length; guardarTimer(); pintar(); },
    terminar: () => { timer = null; guardarTimer(); ir('hoy'); },
    enlace: hEnlace,
    pegar: () => hoja('Pegar un enlace', '<form class="pila" data-f="pegar"><label>Enlace del otro dispositivo<textarea name="t" required rows="4"></textarea></label><p class="error" role="alert"></p><div><button class="principal">Continuar</button></div></form>'),
    copiar: async () => {
      const t = $('#url');
      try { await navigator.clipboard.writeText(t.value); } catch (e) { t.select(); document.execCommand('copy'); }
      cerrar(); avisar('Enlace copiado');
    },
    compartir: () => navigator.share({ url: $('#url').value }).catch(() => {}),
    exportar: () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(paraLlevar(), null, 1)], { type: 'application/json' }));
      a.download = 'horario-estudio-' + ahoraMadrid().fecha + '.json';
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    sustituir: () => {
      const antes = estado;
      estado = entrante; estado.historial = []; entrante = null; timer = null; guardarTimer(); guardar(); cerrar(); ir('hoy');
      avisar('Progreso sustituido', () => { estado = antes; guardar(); pintar(); });
    }
  };

  const formularios = {
    tema: (d, f) => {
      const txt = f.txt.value.trim();
      if (!txt) return;
      (estado.temas[d.as] = estado.temas[d.as] || []).push({ id: Date.now().toString(36), txt, ap: false, es: false });
      guardar(); pintar();
      $('[data-f=tema][data-as=' + d.as + '] input').focus();
    },
    mover: (d, f, error) => {
      const r = L.mover(estado, d.id, f.h.value, ahoraMadrid());
      r.error ? error(r.error) : cambiarPlan(r.plan, 'Sesión movida al ' + cuando(f.h.value));
    },
    horas: (d, f, error) => {
      const r = L.cambiarHoras(estado, d.h, aMin(f.ini.value), aMin(f.fin.value)), clave = f.ini.value + f.fin.value;
      if (r.error) return error(r.error);
      if (r.aviso && d.ok !== clave) { d.ok = clave; f.querySelector('.principal').textContent = 'Guardar igualmente'; return error(r.aviso); }
      cambiarPlan(r.plan, 'Horas cambiadas: ' + cuando(d.h));
    },
    bloquear: (d, f, error) => {
      const ini = aMin(f.ini.value), fin = aMin(f.fin.value), fecha = f.f.value;
      if (fin <= ini) return error('La hora de fin tiene que ser posterior a la de inicio.');
      const p = copia(estado.plan), hs = [fecha + 'm', fecha + 't'];
      p.bloqueos.push({ id: Date.now().toString(36), fecha, ini, fin, motivo: f.motivo.value.trim() });
      const nuevas = hs.filter(h => !L.bloqueada(estado.plan, h) && L.bloqueada(p, h)).map(h => L.contenido(p, h));
      cambiarPlan(p, 'Rato bloqueado: ' + fechaLarga(fecha) + ', ' + rango({ ini, fin }));
      const s = nuevas.find(c => c.tipo === 'estudio' && marcaDe(c.id) !== 'hecha' && L.sePuedeRecolocar(estado, c.id));
      if (s) hRecolocar(s.id);
    },
    pegar: async (d, f, error) => {
      const r = await leerCodigo(f.t.value);
      r ? preguntarSustituir(r) : error('No reconozco este enlace. Copia el enlace completo.');
    }
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (b && acciones[b.dataset.a]) acciones[b.dataset.a](b.dataset);
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (!f.dataset.f) return;
    e.preventDefault();
    const p = f.querySelector('.error');
    formularios[f.dataset.f](f.dataset, f, t => { p.textContent = t; });
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'nota') {
      const m = estado.marcas[t.dataset.id] || { estado: '', nota: '' };
      m.nota = t.value; estado.marcas[t.dataset.id] = m; guardar();
    } else if (t.dataset.tema && t.type === 'text' && t.value.trim()) {
      estado.temas[t.dataset.as].find(x => x.id === t.dataset.tema).txt = t.value.trim(); guardar();
    }
  });
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.tema && t.type === 'checkbox') {
      estado.temas[t.dataset.as].find(x => x.id === t.dataset.tema)[t.dataset.c] = t.checked; guardar(); pintar();
      const n = document.querySelector('[data-tema="' + t.dataset.tema + '"][data-as=' + t.dataset.as + '][data-c=' + t.dataset.c + ']'); if (n) n.focus();
    } else if (t.id === 'tema') { escribir(CLAVE_TEMA, t.value); ponerTema(); }
    else if (t.id === 'archivo' && t.files[0]) {
      let x = null;
      try { x = JSON.parse(await t.files[0].text()); } catch (err) { /* archivo no válido */ }
      t.value = ''; preguntarSustituir(L.limpiar(x));
    }
  });

  /* ---------- Arranque ---------- */
  const oscuro = matchMedia('(prefers-color-scheme: dark)');
  function ponerTema() {
    const t = leer(CLAVE_TEMA);
    document.documentElement.dataset.tema = t === 'oscuro' || (t !== 'claro' && oscuro.matches) ? 'oscuro' : 'claro';
    const color = getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim();
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = color; });
  }
  oscuro.addEventListener('change', ponerTema);

  const NAV = [
    ['hoy', 'Hoy', '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'],
    ['calendario', 'Calendario', '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'],
    ['progreso', 'Progreso', '<path d="M5 20v-6M12 20V9M19 20V4"/>'],
    ['ajustes', 'Ajustes', '<path d="M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9"/><circle cx="15.5" cy="7.5" r="2.3"/><circle cx="8.5" cy="16.5" r="2.3"/>']
  ];
  const vistas = { hoy: vHoy, calendario: vCalendario, progreso: vProgreso, ajustes: vAjustes, sesion: vSesion };
  function pintar() {
    $('#vista').innerHTML = vistas[vista]();
    document.body.classList.toggle('en-sesion', vista === 'sesion');
    $('#nav').innerHTML = NAV.map(n => '<button data-a="ir" data-v="' + n[0] + '"' + (vista === n[0] ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + n[2] + '</svg>' + n[1] + '</button>').join('');
    latido();
  }

  ponerTema(); pintar(); mirarEnlace();
  window.addEventListener('hashchange', mirarEnlace);
  // Al volver a la web, o al cambiar de día o de franja, pone al día la pantalla de hoy
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#hoja').open && (vista === 'hoy' || vista === 'sesion')) pintar(); });
  setInterval(() => { if (vista === 'hoy' && !document.hidden && !$('#hoja').open) pintar(); }, 60000);
  // Si está abierta en otra pestaña, usa lo último guardado
  window.addEventListener('storage', e => {
    if (e.key !== CLAVE && e.key !== CLAVE_TIMER) return;
    estado = cargar(); timer = leer(CLAVE_TIMER);
    if (!$('#hoja').open) pintar();
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
