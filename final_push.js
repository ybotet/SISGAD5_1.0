const { execSync } = require('child_process');
const cwd = 'C:/Users/ybotet/Documentos/Programación/Sisgad5_1.0';
try {
  execSync('git add -A && git commit -m chore: remove temp scripts && git push origin main', { cwd });
  console.log('done');
} catch (e) {
  console.log('ERR:', (e.stderr || e.stdout || '').toString().slice(0, 300));
}
