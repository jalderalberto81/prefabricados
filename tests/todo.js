// Corre todas las pruebas en paralelo; las largas se reparten en partes.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
const n = Math.max(1, Math.min(6, availableParallelism() - 2));
const correr = (archivo, env = {}) => new Promise((ok) => {
  let out = ''; const p = spawn(process.execPath, [new URL(archivo, import.meta.url).pathname], { env: { ...process.env, ...env } });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => { console.log(out.trim()); ok(c); });
});
const r = await Promise.all([correr('modelo.test.js'), correr('casa.test.js'), correr('borde.test.js'), correr('servidor.test.js'), correr('vista3d.test.js'), ...[1, 2, 3].map((i) => correr('techo-redes.test.js', { PARTE: `${i}/3` })), ...Array.from({ length: n }, (_, i) => correr('alinear.test.js', { PARTE: `${i + 1}/${n}` }))]);
process.exit(r.some((c) => c !== 0) ? 1 : 0);
