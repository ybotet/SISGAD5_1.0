const { execSync } = require('child_process');
const cwd = 'C:/Users/ybotet/Documentos/Programación/Sisgad5_1.0';
const files = [
  'backend-materiales-go/internal/handlers/consumo_handler.go',
  'backend-mp/src/features/asignacion/asignacion.controller.js',
  'backend-mp/src/features/historial/HistorialService.js',
  'backend-mp/src/features/prueba/prueba.controller.js',
  'backend-mp/src/features/queja/queja.controller.js',
  'backend-mp/src/features/trabajo/trabajo.controller.js',
  'backend-mp/src/features/trabajo/trabajo.validation.js',
  'backend-mp/tests/historial.test.js',
];
try {
  execSync('git checkout --theirs ' + files.join(' ') + ' && git add -A && git commit -m "merge document into main"', { cwd });
  console.log('merged committed');
} catch (e) {
  console.log('ERR:', (e.stderr || e.stdout || '').toString().slice(0, 800));
}
try {
  console.log(execSync('git push origin main', { cwd }).toString());
} catch (e) {
  console.log('PUSH ERR:', (e.stderr || e.stdout || '').toString().slice(0, 800));
}
