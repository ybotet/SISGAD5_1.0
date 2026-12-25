const { execSync } = require('child_process');
const fs = require('fs');
const cwd = 'C:/Users/ybotet/Documentos/Programación/Sisgad5_1.0';
fs.writeFileSync(cwd + '/msg.txt', 'chore: remove temp scripts');
try {
  execSync('git add -A && git commit -F msg.txt && git push origin main && rm -f msg.txt', { cwd });
  console.log('done');
} catch (e) {
  console.log('ERR:', (e.stderr || e.stdout || '').toString().slice(0, 300));
}
