# Horario de estudio

Web para seguir el horario de estudio de los exámenes de enero de 2027. HTML, CSS y JavaScript, sin framework ni servidor.

- `datos.js`: horario y exámenes. Es el único archivo que hay que tocar para cambiar el reparto.
- `logica.js`: reglas para recolocar, mover y bloquear sesiones.
- `app.js` y `estilos.css`: pantallas.
- `sw.js`: hace que funcione sin conexión cuando está publicada.
- `pruebas.js`: comprobaciones. Se ejecutan con `node pruebas.js`.

Para usarla en el ordenador basta con abrir `index.html`. El progreso se guarda en el navegador.
