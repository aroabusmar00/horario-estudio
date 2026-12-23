// Horario y exámenes. Para cambiar algo de forma permanente, edita este archivo.
// Los cambios que haces desde la web se guardan aparte, en el navegador.

window.DATOS = {
  // Horas por defecto de cada franja (hora de Madrid)
  franjas: {
    manana: { nombre: 'Mañana', ini: '10:30', fin: '13:30' },
    mananaLunes: { nombre: 'Mañana', ini: '10:30', fin: '13:00' },
    tarde: { nombre: 'Tarde', ini: '17:30', fin: '19:30' }
  },
  maxMinutosDia: 300,
  finDelDia: '19:30',

  // Los lunes no se puede estudiar en este rato (dia: 1 = lunes)
  noDisponible: [{ dia: 1, ini: '13:00', fin: '17:00' }],

  // Ratos protegidos: el horario nunca los ocupa
  protegidos: [
    { nombre: 'la partida al despertarte', ini: '09:30', fin: '10:30' },
    { nombre: 'la comida y la partida de después', ini: '13:30', fin: '17:30' }
  ],

  asignaturas: {
    operacions: {
      nombre: "Direcció d'Operacions", corto: 'Operacions',
      examen: { fecha: '2027-01-07', ini: '12:00', fin: '14:00' },
      formato: 'Todo test', minimo: '3,5'
    },
    rrhh: {
      nombre: 'Recursos Humanos', corto: 'Recursos Humanos',
      examen: { fecha: '2027-01-11', ini: '12:00', fin: '14:00' },
      formato: '60 % test, 40 % dos preguntas de desarrollo', minimo: '2,2'
    },
    costes: {
      nombre: 'Gestión de costes', corto: 'Costes',
      examen: { fecha: '2027-01-13', ini: '12:00', fin: '14:00' },
      formato: 'Caso práctico en Excel', minimo: '3,5'
    },
    macro: {
      nombre: 'Macroeconomía', corto: 'Macroeconomía',
      examen: { fecha: '2027-01-18', ini: '12:00', fin: '14:00' },
      formato: '70 % test, 30 % dos preguntas de desarrollo y análisis', minimo: null
    },
    estrategica: {
      nombre: 'Direcció estratègica', corto: 'Estratègica',
      examen: { fecha: '2027-01-21', ini: '12:00', fin: '14:00' },
      formato: 'Todo test', minimo: '4,9'
    }
  },

  // Al recolocar sin margen, una sesión solo puede ocupar el sitio de otra que esté antes en esta lista
  ordenAlCambiar: ['rrhh', 'costes', 'estrategica', 'operacions', 'macro'],

  // [fecha, mañana, tarde]. Una sesión se escribe 'asignatura: tarea'.
  // También valen: 'Libre', 'Margen', 'Descanso', 'Fin', 'EXAMEN asignatura' o null.
  reparto: [
    ['2026-12-23', null, 'Preparación: montar esta web y descargar los materiales del Moodle'],
    ['2026-12-24', 'operacions: apuntes', 'Libre (Nochebuena)'],
    ['2026-12-25', 'Libre', 'Libre'],
    ['2026-12-26', 'operacions: apuntes', 'operacions: apuntes'],
    ['2026-12-27', 'macro: apuntes', 'macro: apuntes'],
    ['2026-12-28', 'macro: apuntes', 'Libre'],
    ['2026-12-29', 'costes: apuntes', 'estrategica: apuntes'],
    ['2026-12-30', 'estrategica: apuntes', 'rrhh: apuntes'],
    ['2026-12-31', 'Libre', 'Libre'],
    ['2027-01-01', 'Libre', 'Libre'],
    ['2027-01-02', 'operacions: estudiar', 'operacions: estudiar'],
    ['2027-01-03', 'operacions: estudiar', 'operacions: estudiar'],
    ['2027-01-04', 'operacions: estudiar', 'Margen'],
    ['2027-01-05', 'operacions: tests', 'operacions: tests'],
    ['2027-01-06', 'operacions: repaso de fallos', 'operacions: repaso final'],
    ['2027-01-07', 'EXAMEN operacions', 'Descanso'],
    ['2027-01-08', 'macro: acabar apuntes y estudiar', 'macro: estudiar'],
    ['2027-01-09', 'macro: estudiar', 'rrhh: estudiar'],
    ['2027-01-10', 'rrhh: tests y desarrollo', 'rrhh: repaso final'],
    ['2027-01-11', 'EXAMEN rrhh', 'costes: casos en Excel'],
    ['2027-01-12', 'costes: casos en Excel', 'costes: repaso final'],
    ['2027-01-13', 'EXAMEN costes', 'macro: estudiar'],
    ['2027-01-14', 'macro: estudiar', 'macro: estudiar'],
    ['2027-01-15', 'macro: estudiar', 'Margen'],
    ['2027-01-16', 'macro: tests', 'macro: preguntas de desarrollo'],
    ['2027-01-17', 'macro: repaso de fallos', 'macro: repaso final'],
    ['2027-01-18', 'EXAMEN macro', 'estrategica: estudiar'],
    ['2027-01-19', 'estrategica: estudiar', 'estrategica: estudiar'],
    ['2027-01-20', 'estrategica: tests', 'estrategica: repaso final'],
    ['2027-01-21', 'EXAMEN estrategica', 'Fin']
  ],

  // Primera tarea de 10 minutos, según el tipo de sesión
  arranques: {
    'apuntes': 'Abre el tema y lee solo los títulos.',
    'acabar apuntes y estudiar': 'Abre el tema que te falte y lee solo los títulos.',
    'estudiar': 'Abre tus apuntes y lee solo los títulos.',
    'tests': 'Abre un test y haz solo las tres primeras preguntas.',
    'tests y desarrollo': 'Abre un test y haz solo las tres primeras preguntas.',
    'preguntas de desarrollo': 'Elige una pregunta y apunta tres ideas sueltas.',
    'casos en Excel': 'Abre un caso en Excel y lee solo el enunciado.',
    'repaso de fallos': 'Abre tus fallos y mira solo el primero.',
    'repaso final': 'Abre tus apuntes y pasa la vista por los títulos.',
    'preparación': 'Entra en el Moodle y descarga el material de una sola asignatura.'
  }
};
