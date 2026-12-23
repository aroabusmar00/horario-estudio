// Comprobaciones de las reglas. Se ejecutan con: node pruebas.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = global;
for (const f of ['datos.js', 'logica.js']) (0, eval)(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const L = LOGICA.crear(DATOS), H = h => LOGICA.aMin(h);
const nuevo = () => LOGICA.estadoVacio();
const ahora = (fecha, h) => ({ fecha, min: H(h) });
const marca = (e, id, x) => { e.marcas[id] = { estado: x, nota: '' }; return e; };
let n = 0;
const prueba = (t, f) => { f(); n++; console.log('ok  ' + t); };

prueba('No hecha el 3 ene por la mañana: margen del 4 ene y 1 h sin recolocar', () => {
  const e = marca(nuevo(), '2027-01-03m', 'no');
  const [p, ...mas] = L.proponer(e, '2027-01-03m', L.pendiente(e, '2027-01-03m'), ahora('2027-01-03', '14:00'));
  assert.deepEqual([p.tipo, p.hueco, p.minutos, p.resto, mas.length], ['margen', '2027-01-04t', 120, 60, 0]);
});
prueba('No hecha el 14 ene por la mañana: margen del 15 ene y 1 h sin recolocar', () => {
  const e = marca(nuevo(), '2027-01-14m', 'no');
  const [p] = L.proponer(e, '2027-01-14m', L.pendiente(e, '2027-01-14m'), ahora('2027-01-14', '14:00'));
  assert.deepEqual([p.tipo, p.hueco, p.minutos, p.resto], ['margen', '2027-01-15t', 120, 60]);
});
prueba('Proponer no cambia nada; aplicar mantiene el total de sesiones', () => {
  const e = marca(nuevo(), '2027-01-03m', 'no'), antes = JSON.stringify(e), total = L.progreso(e).operacions.length;
  const [p] = L.proponer(e, '2027-01-03m', 180, ahora('2027-01-03', '14:00'));
  const plan = L.aplicar(e, p);
  assert.equal(JSON.stringify(e), antes);
  e.plan = plan;
  assert.equal(L.progreso(e).operacions.length, total);
  assert.equal(plan.recolocadas['2027-01-03m'].resto, 60);
});
prueba('Sin margen: cambia por otra anterior en la lista, nunca por un repaso final', () => {
  const e = marca(nuevo(), '2027-01-09m', 'no');
  e.plan.contenido['2027-01-15t'] = { tipo: 'libre' };
  const ps = L.proponer(e, '2027-01-09m', 180, ahora('2027-01-09', '14:00'));
  assert.equal(ps[0].tipo, 'cambio'); assert.equal(ps[0].hueco, '2027-01-09t');
  assert(ps.every(p => p.quita.tarea !== 'repaso final' && p.quita.asig !== 'macro' && p.hueco < '2027-01-18'));
  e.plan = L.aplicar(e, ps[0]);
  assert.equal(e.plan.fuera[0].id, '2027-01-09t'); assert.equal(e.plan.fuera[0].min, 120);
  assert.equal(L.progreso(e).rrhh.length, L.progreso(nuevo()).rrhh.length);
});
prueba('Sin ninguna opción, no propone nada', () => {
  const e = marca(nuevo(), '2027-01-10m', 'no');
  assert.deepEqual(L.proponer(e, '2027-01-10m', 180, ahora('2027-01-10', '14:00')), []);
});
prueba('Barrido: cualquier sesión, en cualquier momento, respeta los límites', () => {
  for (const id of L.huecos) {
    const c = L.contenido(nuevo().plan, id);
    if (c.tipo !== 'estudio') continue;
    for (const f of L.fechas) for (const h of ['09:00', '12:00', '18:00', '22:00']) {
      const e = marca(nuevo(), id, 'no'), t = ahora(f, h);
      for (const p of L.proponer(e, id, 180, t)) {
        const d = L.fechaDe(p.hueco);
        assert(d < DATOS.asignaturas[c.asig].examen.fecha && d >= f);
        assert(['margen', 'estudio'].includes(L.base[p.hueco].tipo));
        const s = { ...e, plan: L.aplicar(e, p) }, v = L.ventana(s.plan, p.hueco);
        assert(v.ini >= H('10:30') && v.fin <= H('19:30'));
        assert(L.largo(L.ventana(s.plan, d + 'm')) + L.largo(L.ventana(s.plan, d + 't')) <= 300);
      }
    }
  }
});
prueba('Mover: intercambia, y no deja estudio después del examen', () => {
  const e = nuevo(), t = ahora('2026-12-24', '09:00');
  const r = L.mover(e, '2026-12-26m', '2026-12-28t', t);
  assert.equal(r.plan.contenido['2026-12-26m'].tipo, 'libre');
  assert(L.mover(e, '2027-01-02m', '2027-01-08m', t).error);
  assert(L.mover(e, '2027-01-08m', '2027-01-02m', t).error);
  assert(L.mover(e, '2027-01-02m', '2027-01-07m', t).error);
});
prueba('Horas: 5 h al día, 19:30, lunes y solapes', () => {
  const e = nuevo();
  assert(L.cambiarHoras(e, '2026-12-26t', H('18:00'), H('20:00')).error);
  assert(L.cambiarHoras(e, '2026-12-28m', H('10:30'), H('13:30')).error);
  assert(L.cambiarHoras(e, '2026-12-26m', H('10:00'), H('13:30')).error);
  assert(L.cambiarHoras(e, '2026-12-26m', H('16:00'), H('18:00')).error);
  assert(L.cambiarHoras(e, '2026-12-26m', H('10:00'), H('13:00')).aviso);
  assert.equal(L.cambiarHoras(e, '2026-12-26m', H('11:00'), H('13:00')).aviso, null);
});
prueba('Bloqueos: acortan la sesión o la dejan pendiente', () => {
  const e = nuevo();
  e.plan.bloqueos.push({ id: 'a', fecha: '2027-01-02', ini: H('17:30'), fin: H('18:30'), motivo: '' });
  assert.equal(L.largo(L.ventana(e.plan, '2027-01-02t')), 60);
  e.plan.bloqueos.push({ id: 'b', fecha: '2027-01-02', ini: H('18:30'), fin: H('19:30'), motivo: '' });
  assert(L.sePuedeRecolocar(e, '2027-01-02t'));
  assert.equal(L.pendiente(e, '2027-01-02t'), 120);
});
prueba('Bloques de la sesión', () => {
  const f = m => L.fases(m).map(x => x.min).join('+');
  assert.equal(f(180), '10+75+15+75'); assert.equal(f(120), '10+50+10+50'); assert.equal(f(150), '10+60+15+60');
  for (let m = 1; m <= 180; m++) assert(L.fases(m).reduce((s, x) => s + x.min, 0) <= Math.max(m, 1));
});
prueba('Próximo examen y días que faltan', () => {
  assert.equal(L.proximoExamen(ahora('2026-12-23', '12:00')).dias, 15);
  assert.equal(L.proximoExamen(ahora('2027-01-07', '13:00')).id, 'operacions');
  assert.equal(L.proximoExamen(ahora('2027-01-07', '14:00')).id, 'rrhh');
  assert.equal(L.proximoExamen(ahora('2027-01-21', '14:00')), null);
});
console.log(n + ' comprobaciones correctas');
