const { execSync } = require('child_process');
const cwd = 'C:/Users/ybotet/Documentos/Programación/Sisgad5_1.0';
function run(cmd) {
  try {
    console.log(execSync(cmd, { cwd }).toString());
  } catch (e) {
    console.log('ERR:', (e.stderr || e.stdout || '').toString().slice(0, 500));
  }
}
run('git add -A');
run('git commit -m "chore: fix docker deployment and CI/CD configuration"');
run('git checkout main');
run('git merge document --no-edit');
run('git push origin main');
