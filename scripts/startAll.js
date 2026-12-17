/**
 * Starts the API (:3000) and the Next.js web app (:3001) together for local development.
 *   npm run start:all                    API + web
 *   npm run start:all -- --consumers     + notification-service and audit-service
 * Ctrl+C stops everything.
 */
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const procs = [
  ['api', ['start']],
  ['web', ['--prefix', 'web', 'run', 'dev']],
];
if (process.argv.includes('--consumers')) {
  procs.push(['notify', ['run', 'consumer:notify']], ['audit', ['run', 'consumer:audit']]);
}

const colors = { api: 36, web: 35, notify: 33, audit: 32 };
const children = procs.map(([name, args]) => {
  const child = spawn(npm, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const prefix = `\x1b[${colors[name]}m[${name}]\x1b[0m `;
  const pipe = (stream, out) =>
    stream.on('data', (buf) => buf.toString().split('\n').filter(Boolean).forEach((l) => out.write(prefix + l + '\n')));
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`${prefix}exited with code ${code}`));
  return child;
});

console.log('API http://localhost:3000  ·  Web http://localhost:3001  (Ctrl+C to stop)');
const stop = () => {
  children.forEach((c) => c.kill('SIGINT'));
  setTimeout(() => process.exit(0), 500);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
