import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electron from 'electron';

const server = await createServer({ server: { host: '127.0.0.1', port: 5175, strictPort: true } });
try {
  await server.listen();
  const env = { ...process.env, FRAMEFLOW_DESKTOP_DEV: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, ['.'], { env, stdio: 'inherit' });
  const stop = () => child.kill();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', value => resolve(value ?? 0)); });
  process.exitCode = code;
} finally { await server.close(); }
