// One-command upload: saves your changes and sends them to GitHub (Vercel then rebuilds the site).
// Run:  npm run ship -- "what you changed"
import { execSync } from 'node:child_process';

const msg = process.argv.slice(2).join(' ').replace(/"/g, '') || 'update site';
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

run('git add .');
try {
  run(`git commit -m "${msg}"`);
} catch {
  console.log('\nNothing new to save.');
}
run('git pull --rebase origin main'); // bring in anything changed on the GitHub website
run('git push origin main');
console.log('\nDone. Vercel will rebuild in about a minute.');