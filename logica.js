// Reglas del horario. No toca la pantalla: solo calcula.
(function (global) {
  'use strict';

  const MIN_UTIL = 20; // un hueco de menos de 20 minutos no cuenta como sesión

  const aMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const aHora = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const diaSemana = f => new Date(f + 'T12:00:00Z').getUTCDay();
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const copia = o => JSON.parse(JSON.stringify(o));

  function duracion(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return [h && h + ' h', m && m + ' min'].filter(Boolean).join(' ') || '0 min';
  }

  const partidor = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  function ahoraMadrid(ms) {
    const p = {};
    partidor.formatToParts(new Date(ms === undefined ? Date.now() : ms)).forEach(x => { p[x.type] = x.value; });
    return { fecha: p.year + '-' + p.month + '-' + p.day, min: Number(p.hour) * 60 + Number(p.minute) };
  }

  const planVacio = () => ({ contenido: {}, horas: {}, bloqueos: [], recolocadas: {}, fuera: [] });
  const estadoVacio = () => ({ v: 1, plan: planVacio(), marcas: {}, temas: {}, historial: [] });

  function crear(D) {
    const fechas = D.reparto.map(r => r[0]);
    const base = {};

    function leer(texto, id) {
      if (!texto) return { tipo: 'nada' };
      const ex = texto.match(/^EXAMEN (\w+)$/);
      if (ex) return { tipo: 'examen', asig: ex[1] };
      const ses = texto.match(/^(\w+): (.+)$/);
      if (ses && D.asignaturas[ses[1]]) return { tipo: 'estudio', asig: ses[1], tarea: ses[2], id };
      if (texto.startsWith('Preparación: ')) return { tipo: 'prep', tarea: texto.slice(13), id };
      const tipo = { Libre: 'libre', Margen: 'margen', Descanso: 'descanso', Fin: 'fin' }[texto.split(' ')[0]];
      if (!tipo) throw new Error('No entiendo esta sesión de datos.js: ' + texto);
      return { tipo, texto };
    }
    D.reparto.forEach(([f, m, t]) => { base[f + 'm'] = leer(m, f + 'm'); base[f + 't'] = leer(t, f + 't'); });
    const huecos = Object.keys(base);

    const puesto = a => D.ordenAlCambiar.indexOf(a);
    const fechaDe = h => h.slice(0, 10);
    const parteDe = h => h.slice(10);
    const contenido = (plan, h) => plan.contenido[h] || base[h];
    const esSesion = c => c.tipo === 'estudio' || c.tipo === 'prep';

    function horasBase(h) {
      const b = base[h];
      if (b.tipo === 'examen') { const e = D.asignaturas[b.asig].examen; return { ini: aMin(e.ini), fin: aMin(e.fin) }; }
      const f = parteDe(h) === 't' ? D.franjas.tarde : diaSemana(fechaDe(h)) === 1 ? D.franjas.mananaLunes : D.franjas.manana;
      return { ini: aMin(f.ini), fin: aMin(f.fin) };
    }
    const horas = (plan, h) => plan.horas[h] || horasBase(h);

    // El trozo libre más largo de una franja, quitando los bloqueos (y lo ya pasado, si se pide)
    function tramo(plan, h, desde) {
      const b = horas(plan, h), f = fechaDe(h);
      let trozos = [{ ini: Math.max(b.ini, desde || 0), fin: b.fin }];
      plan.bloqueos.filter(x => x.fecha === f).forEach(x => {
        trozos = trozos.flatMap(t => x.fin <= t.ini || x.ini >= t.fin ? [t]
          : [{ ini: t.ini, fin: x.ini }, { ini: x.fin, fin: t.fin }]);
      });
      return trozos.filter(t => t.fin > t.ini).sort((a, z) => (z.fin - z.ini) - (a.fin - a.ini))[0] || { ini: b.ini, fin: b.ini };
    }
    // Lo que ocupa de verdad la sesión de una franja
    function ventana(plan, h) {
      const t = tramo(plan, h), c = contenido(plan, h);
      return c.min && c.min < t.fin - t.ini ? { ini: t.ini, fin: t.ini + c.min } : t;
    }
    const largo = v => v.fin - v.ini;
    const bloqueada = (plan, h) => esSesion(contenido(plan, h)) && largo(tramo(plan, h)) < MIN_UTIL;

    function estudioDelDia(plan, fecha, salvo) {
      return [fecha + 'm', fecha + 't'].filter(h => h !== salvo && base[h] && esSesion(contenido(plan, h)))
        .reduce((s, h) => s + largo(ventana(plan, h)), 0);
    }

    // Minutos aprovechables de una franja a partir de ahora, respetando el máximo diario
    function capacidad(plan, h, ahora) {
      const f = fechaDe(h);
      if (f < ahora.fecha) return 0;
      const desde = f === ahora.fecha ? Math.ceil(ahora.min / 5) * 5 : 0;
      const c = Math.min(largo(tramo(plan, h, desde)), D.maxMinutosDia - estudioDelDia(plan, f, h));
      return c < MIN_UTIL ? 0 : c;
    }

    const yaEmpezada = (plan, h, ahora) => fechaDe(h) < ahora.fecha ||
      (fechaDe(h) === ahora.fecha && horas(plan, h).ini <= ahora.min);

    function buscar(estado, id) {
      const plan = estado.plan;
      const h = huecos.find(x => contenido(plan, x).id === id);
      if (h) return { c: contenido(plan, h), h };
      const c = plan.fuera.find(x => x.id === id);
      return c ? { c, h: null } : null;
    }

    // Minutos que faltan por hacer de una sesión pendiente
    function pendiente(estado, id) {
      const s = buscar(estado, id);
      if (!s) return 0;
      const total = s.h ? (bloqueada(estado.plan, s.h) ? s.c.min || largo(horas(estado.plan, s.h)) : largo(ventana(estado.plan, s.h))) : s.c.min;
      const m = estado.marcas[id];
      return m && m.estado === 'medias' ? Math.max(5, Math.round(total / 10) * 5) : total;
    }

    function sePuedeRecolocar(estado, id) {
      const s = buscar(estado, id);
      if (!s || s.c.tipo !== 'estudio' || estado.plan.recolocadas[id]) return false;
      const m = estado.marcas[id];
      return !s.h || bloqueada(estado.plan, s.h) || !!(m && (m.estado === 'no' || m.estado === 'medias'));
    }

    // Propuestas para una sesión pendiente, de mejor a peor. No cambia nada.
    function proponer(estado, id, minutos, ahora) {
      const plan = estado.plan, s = buscar(estado, id);
      if (!s || s.c.tipo !== 'estudio') return [];
      const asig = D.asignaturas[s.c.asig];
      const antes = huecos.filter(h => h !== s.h && fechaDe(h) < asig.examen.fecha);
      const hacer = (tipo, h, cap) => ({
        tipo, id, hueco: h, minutos: Math.min(minutos, cap), resto: Math.max(0, minutos - cap),
        quita: tipo === 'cambio' ? contenido(plan, h) : null
      });

      // El próximo margen después de la sesión; si no hay, uno anterior que aún no haya pasado
      const orden = antes.filter(h => !s.h || h > s.h).concat(antes.filter(h => s.h && h < s.h));
      for (const h of orden) {
        if (contenido(plan, h).tipo !== 'margen') continue;
        const cap = capacidad(plan, h, ahora);
        if (cap) return [hacer('margen', h, cap)];
      }
      return antes.filter(h => {
        const c = contenido(plan, h);
        return c.tipo === 'estudio' && c.asig !== s.c.asig &&
          puesto(c.asig) < puesto(s.c.asig) &&
          c.tarea !== 'repaso final' && !estado.marcas[c.id] && !plan.recolocadas[c.id] &&
          !yaEmpezada(plan, h, ahora) && capacidad(plan, h, ahora);
      }).sort((a, b) => puesto(contenido(plan, a).asig) - puesto(contenido(plan, b).asig) ||
        (a < b ? -1 : 1)).map(h => hacer('cambio', h, capacidad(plan, h, ahora)));
    }

    function aplicar(estado, p) {
      const plan = copia(estado.plan), s = buscar(estado, p.id);
      const duraQuita = p.quita ? largo(ventana(plan, p.hueco)) : 0;
      const raiz = p.id.split('~')[0];
      let n = 1;
      while (JSON.stringify(plan).includes('"' + raiz + '~' + n + '"') || estado.marcas[raiz + '~' + n]) n++;
      const nueva = { tipo: 'estudio', asig: s.c.asig, tarea: s.c.tarea, id: raiz + '~' + n, min: p.minutos, recuperada: true };
      if (p.quita) plan.fuera.push({ ...p.quita, min: duraQuita });
      plan.contenido[p.hueco] = nueva;
      if (s.h) plan.recolocadas[p.id] = { a: nueva.id, resto: p.resto };
      else plan.fuera = plan.fuera.filter(x => x.id !== p.id);
      return plan;
    }

    // Mover a mano: las dos franjas se intercambian. Devuelve { plan } o { error }.
    function mover(estado, id, destino, ahora) {
      const plan = copia(estado.plan), s = buscar(estado, id);
      if (!s || !base[destino] || s.h === destino) return { error: 'Elige otra franja.' };
      const d = contenido(plan, destino);
      if (d.tipo === 'examen' || d.tipo === 'nada') return { error: 'Esa franja no se puede usar.' };
      if (esSesion(d) && (estado.marcas[d.id] || plan.recolocadas[d.id])) return { error: 'La sesión de esa franja ya está marcada.' };
      if (!s.h && d.tipo !== 'margen' && d.tipo !== 'libre' && d.tipo !== 'descanso') return { error: 'Elige una franja sin sesión.' };
      const cabe = (c, h) => !esSesion(c) ? null
        : c.asig && fechaDe(h) >= D.asignaturas[c.asig].examen.fecha ? 'Quedaría después del examen de ' + D.asignaturas[c.asig].corto + '.'
        : fechaDe(h) < ahora.fecha || (fechaDe(h) === ahora.fecha && horas(plan, h).fin - ahora.min < MIN_UTIL) ? 'Esa franja ya ha pasado.'
        : largo(tramo(plan, h)) < MIN_UTIL ? 'Esa franja está bloqueada.' : null;
      const error = cabe(s.c, destino) || (s.h && cabe(d, s.h));
      if (error) return { error };
      plan.contenido[destino] = s.c;
      if (s.h) plan.contenido[s.h] = d; else plan.fuera = plan.fuera.filter(x => x.id !== id);
      for (const h of [destino, s.h]) {
        if (h && estudioDelDia(plan, fechaDe(h)) > D.maxMinutosDia) return { error: 'Ese día pasaría de ' + duracion(D.maxMinutosDia) + ' de estudio.' };
      }
      return { plan };
    }
    const destinos = (estado, id, ahora) => huecos.filter(h => mover(estado, id, h, ahora).plan);

    // Cambiar las horas de una franja. Devuelve { plan, aviso } o { error }.
    function cambiarHoras(estado, h, ini, fin) {
      const plan = copia(estado.plan), f = fechaDe(h);
      if (!(fin - ini >= MIN_UTIL)) return { error: 'La franja tiene que durar al menos ' + MIN_UTIL + ' minutos.' };
      if (fin > aMin(D.finDelDia)) return { error: 'A partir de las ' + D.finDelDia + ' no hay estudio.' };
      const pisa = x => ini < x.fin && fin > x.ini;
      const enMin = x => ({ ini: aMin(x.ini), fin: aMin(x.fin) });
      const no = D.noDisponible.find(x => x.dia === diaSemana(f) && pisa(enMin(x)));
      if (no) return { error: 'Los lunes de ' + no.ini + ' a ' + no.fin + ' no se puede estudiar.' };
      const otra = f + (parteDe(h) === 'm' ? 't' : 'm');
      if (contenido(plan, otra).tipo !== 'nada' && pisa(horas(plan, otra))) return { error: 'Se solapa con la otra franja del día.' };
      plan.horas[h] = { ini, fin };
      if (estudioDelDia(plan, f) > D.maxMinutosDia) return { error: 'Ese día pasaría de ' + duracion(D.maxMinutosDia) + ' de estudio.' };
      const prot = D.protegidos.find(x => pisa(enMin(x)));
      return { plan, aviso: prot ? 'Estas horas ocupan parte de ' + prot.nombre + '.' : null };
    }

    // Bloques de la sesión, ajustados al tiempo que queda de franja
    function fases(min) {
      const f = (tipo, m) => ({ tipo, min: m });
      if (min < MIN_UTIL) return [f('arranque', Math.max(1, Math.min(10, min)))];
      let b, d;
      if (min >= 175) { b = 75; d = 15; }
      else if (min >= 145) { b = 60; d = 15; }
      else { d = 10; b = Math.min(50, Math.floor((min - 20) / 10) * 5); }
      if (b < 25) return [f('arranque', 10), f('bloque', min - 10)];
      return [f('arranque', 10), f('bloque', b), f('descanso', d), f('bloque', b)];
    }

    // ¿Se puede empezar ahora? Devuelve los minutos disponibles (0 = no)
    function minutosParaEmpezar(plan, h, ahora) {
      if (fechaDe(h) !== ahora.fecha || bloqueada(plan, h)) return 0;
      const v = ventana(plan, h);
      if (ahora.min >= v.fin) return 0;
      if (D.noDisponible.some(x => x.dia === diaSemana(ahora.fecha) && ahora.min >= aMin(x.ini) && ahora.min < aMin(x.fin))) return 0;
      return ahora.min > v.ini ? v.fin - ahora.min : largo(v);
    }

    function progreso(estado) {
      const r = {};
      Object.keys(D.asignaturas).forEach(a => { r[a] = []; });
      huecos.forEach(h => {
        const c = contenido(estado.plan, h);
        if (c.tipo !== 'estudio' || estado.plan.recolocadas[c.id]) return;
        r[c.asig].push((estado.marcas[c.id] || {}).estado || '');
      });
      estado.plan.fuera.forEach(c => r[c.asig].push(''));
      return r;
    }

    function proximoExamen(ahora) {
      return Object.entries(D.asignaturas).map(([id, a]) => ({ id, ...a, dias: diasEntre(ahora.fecha, a.examen.fecha) }))
        .filter(a => a.dias > 0 || (a.dias === 0 && ahora.min < aMin(a.examen.fin)))
        .sort((a, b) => a.dias - b.dias)[0] || null;
    }

    // Revisa una copia importada: solo pasa lo que tiene la forma esperada
    function limpiar(x) {
      if (!x || typeof x !== 'object' || x.v !== 1 || !x.plan) return null;
      const r = estadoVacio(), txt = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);
      const idOk = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d[mt](~\d{1,3})?$/.test(s);
      const min = n => Number.isInteger(n) && n >= 0 && n <= 1440;
      const obj = o => o && typeof o === 'object' ? Object.entries(o) : [];
      const lista = a => Array.isArray(a) ? a : [];
      const limpiaC = c => {
        if (!c || typeof c !== 'object') return null;
        if (c.tipo === 'estudio' && D.asignaturas[c.asig] && idOk(c.id)) {
          const s = { tipo: 'estudio', asig: c.asig, tarea: txt(c.tarea, 80), id: c.id };
          if (min(c.min) && c.min > 0) s.min = c.min;
          if (c.recuperada) s.recuperada = true;
          return s;
        }
        if (c.tipo === 'prep' && idOk(c.id)) return { tipo: 'prep', tarea: txt(c.tarea, 120), id: c.id };
        return ['libre', 'margen', 'descanso', 'fin'].includes(c.tipo) ? { tipo: c.tipo, texto: txt(c.texto, 40) } : null;
      };
      obj(x.plan.contenido).forEach(([h, c]) => { const s = limpiaC(c); if (base[h] && base[h].tipo !== 'examen' && s) r.plan.contenido[h] = s; });
      obj(x.plan.horas).forEach(([h, v]) => { if (base[h] && v && min(v.ini) && min(v.fin) && v.fin > v.ini) r.plan.horas[h] = { ini: v.ini, fin: v.fin }; });
      lista(x.plan.bloqueos).forEach(b => {
        if (b && fechas.includes(b.fecha) && min(b.ini) && min(b.fin) && b.fin > b.ini) r.plan.bloqueos.push({ id: txt(b.id, 20), fecha: b.fecha, ini: b.ini, fin: b.fin, motivo: txt(b.motivo, 60) });
      });
      obj(x.plan.recolocadas).forEach(([id, v]) => { if (idOk(id) && v && idOk(v.a) && min(v.resto)) r.plan.recolocadas[id] = { a: v.a, resto: v.resto }; });
      lista(x.plan.fuera).forEach(c => { const s = limpiaC(c); if (s && s.tipo === 'estudio' && s.min) r.plan.fuera.push(s); });
      obj(x.marcas).forEach(([id, m]) => {
        if (idOk(id) && m) r.marcas[id] = { estado: ['hecha', 'medias', 'no'].includes(m.estado) ? m.estado : '', nota: txt(m.nota, 300) };
      });
      obj(x.temas).forEach(([a, l]) => {
        if (D.asignaturas[a]) r.temas[a] = lista(l).filter(t => t && t.txt).slice(0, 100).map((t, i) => ({ id: 't' + i + '-' + txt(t.id, 20).replace(/[^\w-]/g, ''), txt: txt(t.txt, 140), ap: !!t.ap, es: !!t.es }));
      });
      return r;
    }

    return {
      D, fechas, huecos, base, fechaDe, parteDe, contenido, esSesion, horas, ventana, largo, bloqueada, buscar, pendiente,
      sePuedeRecolocar, proponer, aplicar, mover, destinos, cambiarHoras, fases, minutosParaEmpezar, progreso, proximoExamen, limpiar
    };
  }

  global.LOGICA = { crear, estadoVacio, ahoraMadrid, aMin, aHora, diaSemana, diasEntre, duracion, copia };
})(typeof window === 'undefined' ? globalThis : window);
