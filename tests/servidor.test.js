// Pruebas del servidor local (API de proyectos y precios)
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';

const dir = mkdtempSync(path.join(tmpdir(), 'prefab-'));
process.env.DATA_DIR = dir;
process.env.AUTH = 'off';
const { crearServidor, asegurarCarpetas, respaldoDiario } = await import('../server/server.js');
await asegurarCarpetas();
const srv = crearServidor();
await new Promise((ok) => srv.listen(0, ok));
const base = `http://127.0.0.1:${srv.address().port}`;
const pedir = async (m, ruta, cuerpo) => {
  const r = await fetch(base + ruta, { method: m, headers: { 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { status: r.status, datos: await r.json().catch(() => null) };
};
try {
  assert.equal((await pedir('GET', '/api/salud')).datos.ok, true);
  const ej = JSON.parse(readFileSync(new URL('../ejemplos/casa-12x9.json', import.meta.url)));
  const { status, datos } = await pedir('POST', '/api/proyectos', ej);
  assert.equal(status, 201);
  const id = datos.id;
  const lista = (await pedir('GET', '/api/proyectos')).datos;
  assert.equal(lista.length, 1); assert.equal(lista[0].ancho, 12); assert.equal(lista[0].fondo, 9);
  ej.nombre = 'Cambiado';
  assert.equal((await pedir('PUT', `/api/proyectos/${id}`, ej)).status, 200);
  assert.equal((await pedir('GET', `/api/proyectos/${id}`)).datos.nombre, 'Cambiado');
  const dup = (await pedir('POST', `/api/proyectos/${id}/duplicar`)).datos.id;
  assert.equal((await pedir('GET', '/api/proyectos')).datos.length, 2);
  assert.equal((await pedir('DELETE', `/api/proyectos/${dup}`)).status, 200);
  assert.equal((await pedir('GET', '/api/proyectos')).datos.length, 1);
  assert.ok(readdirSync(path.join(dir, 'respaldos')).some((f) => f.includes('borrado')), 'el borrado deja respaldo');
  assert.equal((await pedir('GET', '/api/proyectos/../../etc/passwd')).status, 404);
  assert.equal((await pedir('PUT', '/api/proyectos/x', { muros: [] })).status, 400);
  assert.equal((await pedir('POST', '/api/proyectos', { hola: 1 })).status, 400);
  const pr = (await pedir('PUT', '/api/precios', { cemento: 350, 'mal dato': 3, arena: -1 })).datos;
  assert.deepEqual(pr, { cemento: 350 });
  assert.deepEqual((await pedir('GET', '/api/precios')).datos, { cemento: 350 });
  const html = await fetch(base + '/'); assert.equal(html.status, 200); assert.match(await html.text(), /Prefabricado/);
  assert.equal((await fetch(base + '/server/server.js')).status, 404, 'no expone el código del servidor');
  assert.equal((await fetch(base + '/vendor/three/three.module.js')).status, 200);
  // dos personas editando: la segunda que guarda con una revisión vieja recibe 409
  const rev = (await pedir('GET', `/api/proyectos/${id}`)).datos._rev;
  assert.equal((await pedir('PUT', `/api/proyectos/${id}`, { ...ej, _rev: rev })).status, 200);
  const choque = await pedir('PUT', `/api/proyectos/${id}`, { ...ej, _rev: rev });
  assert.equal(choque.status, 409); assert.equal(choque.datos._rev, rev + 1);
  assert.equal((await pedir('PUT', `/api/proyectos/${id}`, { ...ej })).status, 200, 'guardar forzado');
  // versiones e historial de precios
  assert.equal((await pedir('POST', `/api/proyectos/${id}/versiones`, { nombre: 'Antes del cambio' })).status, 201);
  const vers = (await pedir('GET', `/api/proyectos/${id}/versiones`)).datos;
  assert.ok(vers.some((v) => v.nombre === 'Antes del cambio'));
  const vg = vers.find((v) => v.tipo === 'guardada');
  assert.equal((await pedir('GET', `/api/proyectos/${id}/versiones/${vg.id}`)).datos.nombre, 'Cambiado');
  assert.equal((await pedir('GET', `/api/proyectos/${id}/versiones/../../x`)).status >= 400, true);
  await pedir('PUT', '/api/precios', { cemento: 380 });
  const hist = (await pedir('GET', '/api/precios/historial')).datos;
  assert.deepEqual(hist[0].cambios[0], { clave: 'cemento', antes: 350, despues: 380 });
  // respaldo diario y exportar todo
  assert.ok(await respaldoDiario(true));
  assert.ok(readdirSync(path.join(dir, 'respaldos', 'diario')).length === 1);
  const todo = (await pedir('GET', '/api/exportar')).datos;
  assert.equal(Object.keys(todo.proyectos).length, 1);
  assert.equal((await pedir('POST', '/api/importar', { ...todo, proyectos: { 'p-nuevo-1': ej } })).datos.proyectos, 1);
  assert.equal((await pedir('GET', '/api/proyectos')).datos.length, 2);
  // usuarios y contraseña
  process.env.AUTH = 'on';
  assert.equal((await pedir('GET', '/api/proyectos')).status, 401, 'sin sesión no hay datos');
  assert.equal((await pedir('GET', '/api/sesion')).datos.configurar, true);
  const conf = await fetch(base + '/api/configurar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'dueno', nombre: 'Prueba', clave: 'secreta123' }) });
  assert.equal(conf.status, 201);
  const cookie = conf.headers.get('set-cookie').split(';')[0];
  const conS = (m, ruta, cuerpo, ck = cookie) => fetch(base + ruta, { method: m, headers: { 'Content-Type': 'application/json', Cookie: ck }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  assert.equal((await conS('GET', '/api/proyectos')).status, 200);
  assert.equal((await conS('GET', '/api/proyectos', null, cookie.slice(0, -3) + 'abc')).status, 401, 'cookie alterada');
  assert.equal((await pedir('POST', '/api/configurar', { usuario: 'otro', clave: '1234567' })).status, 409);
  assert.equal((await conS('POST', '/api/usuarios', { usuario: 'maestro', clave: 'obra2026', rol: 'usuario' })).status, 201);
  assert.equal((await pedir('POST', '/api/entrar', { usuario: 'maestro', clave: 'mala' })).status, 401);
  const ent = await fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'maestro', clave: 'obra2026' }) });
  assert.equal(ent.status, 200);
  const ck2 = ent.headers.get('set-cookie').split(';')[0];
  assert.equal((await conS('GET', '/api/usuarios', null, ck2)).status, 403, 'un usuario normal no maneja usuarios');
  assert.equal((await conS('DELETE', '/api/usuarios/dueno')).status, 400, 'no se borra el único admin');
  // cambiar la contraseña cierra las sesiones anteriores y deja abierta la nueva
  const cam = await conS('PUT', '/api/usuarios/maestro', { actual: 'obra2026', clave: 'obra2027' }, ck2);
  assert.equal(cam.status, 200);
  assert.equal((await conS('GET', '/api/proyectos', null, ck2)).status, 401, 'la sesión vieja ya no sirve');
  assert.equal((await conS('GET', '/api/proyectos', null, cam.headers.get('set-cookie').split(';')[0])).status, 200);
  // una dirección mal formada no tumba el servidor
  for (const linea of ['GET // HTTP/1.1', 'GET /%E0%A4%A HTTP/1.1', 'GET /js/%2e%2e/datos/usuarios.json HTTP/1.1']) {
    const resp = await new Promise((ok, mal) => { const c = net.connect(srv.address().port, '127.0.0.1', () => c.write(linea + '\r\nHost: x\r\nConnection: close\r\n\r\n')); let s = ''; c.on('data', (d) => { s += d; }); c.on('end', () => ok(s)); c.on('error', mal); });
    assert.match(resp, /^HTTP\/1\.1 40[034]/, linea);
  }
  // con %2f tampoco se sale de las carpetas públicas, ni sin sesión
  for (const r of ['/js/..%2fserver%2fserver.js', '/js/..%2fpackage.json', '/js/..%2fDockerfile', '/css/..%2f..%2fetc%2fpasswd', '/js/%2e%2e%2ftests%2ftodo.js']) assert.equal((await fetch(base + r)).status, 404, r);
  assert.equal((await fetch(base + '/js/app.js')).status, 200);
  // varios guardados a la vez: gana uno, los demás reciben el aviso y el archivo queda sano
  const pid = (await (await conS('GET', '/api/proyectos')).json())[0].id, pry = { ...await (await conS('GET', '/api/proyectos/' + pid)).json(), _rev: undefined }; pry._rev = (await (await conS('PUT', '/api/proyectos/' + pid, pry)).json())._rev;
  const juntos = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => conS('PUT', '/api/proyectos/' + pid, { ...pry, relleno: 'x'.repeat(i * 200000) })));
  assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409], 'solo un guardado gana');
  assert.equal((await (await conS('GET', '/api/proyectos/' + pid)).json())._rev, pry._rev + 1, 'el archivo se lee bien después');
  // guardar encima de lo de otra persona deja su trabajo como versión
  const otra = await (await conS('GET', '/api/proyectos/' + pid)).json(), nv = (await (await conS('GET', `/api/proyectos/${pid}/versiones`)).json()).length;
  assert.equal((await conS('PUT', '/api/proyectos/' + pid, { ...otra, _rev: undefined }, cam.headers.get('set-cookie').split(';')[0])).status, 200);
  assert.ok((await (await conS('GET', `/api/proyectos/${pid}/versiones`)).json()).some((v) => /guardara encima/.test(v.nombre)) && nv >= 0, 'queda la versión anterior');
  // datos mal formados no entran ni tumban el servidor
  assert.equal((await conS('POST', '/api/proyectos', { nombre: 'x', muros: [null] })).status, 400);
  assert.equal((await fetch(base + '/api/precios', { method: 'PUT', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: 'null' })).status, 400);
  assert.equal((await conS('GET', '/api/proyectos', null, cookie.slice(0, -2) + 'éé')).status, 401, 'firma con letras raras');
  assert.equal((await conS('POST', '/api/usuarios', { usuario: ['dueno2'], clave: '1234567' })).status, 400);
  // cinco fallos bloquean esa cuenta, no a los demás; y entrar con otra cuenta no borra los fallos
  assert.equal((await conS('POST', '/api/usuarios', { usuario: 'vecino', clave: 'vecino123' })).status, 201);
  for (let i = 0; i < 5; i++) { assert.equal((await pedir('POST', '/api/entrar', { usuario: 'vecino', clave: 'mala' + i })).status, 401); if (i === 2) assert.equal((await pedir('POST', '/api/entrar', { usuario: 'dueno', clave: 'secreta123' })).status, 200); }
  assert.equal((await pedir('POST', '/api/entrar', { usuario: 'vecino', clave: 'vecino123' })).status, 429, 'cuenta bloqueada');
  assert.equal((await pedir('POST', '/api/entrar', { usuario: 'dueno', clave: 'secreta123' })).status, 200, 'los demás siguen entrando');
  // la sesión de un usuario borrado no revive al crear otro con el mismo nombre; salir la cierra de verdad
  const t1 = (await fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'maestro', clave: 'obra2027' }) })).headers.get('set-cookie').split(';')[0];
  assert.equal((await conS('DELETE', '/api/usuarios/maestro')).status, 200);
  assert.equal((await conS('POST', '/api/usuarios', { usuario: 'maestro', clave: 'otra12345', rol: 'admin' })).status, 201);
  assert.equal((await conS('GET', '/api/usuarios', null, t1)).status, 401, 'la sesión del usuario borrado no sirve');
  const t2 = (await fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'maestro', clave: 'otra12345' }) })).headers.get('set-cookie').split(';')[0];
  assert.equal((await conS('GET', '/api/usuarios', null, t2)).status, 200);
  assert.equal((await fetch(base + '/api/salir', { method: 'POST', headers: { Cookie: t2 } })).status, 200);
  assert.equal((await conS('GET', '/api/usuarios', null, t2)).status, 401, 'después de salir la sesión no sirve');
  // otra página web no puede mandar cambios, y la página solo corre sus propios scripts
  assert.equal((await fetch(base + '/api/salir', { method: 'POST', headers: { Origin: 'http://malo.example' } })).status, 403);
  assert.equal((await fetch(base + '/api/salir', { method: 'POST', headers: { Origin: base } })).status, 200);
  const csp = (await fetch(base + '/')).headers.get('content-security-policy');
  assert.match(csp, /script-src 'self' 'sha256-/); assert.ok(!/script-src[^;]*unsafe/.test(csp));
  assert.ok(!/\son[a-z]+="/.test(readFileSync(new URL('../index.html', import.meta.url), 'utf8')), 'sin código dentro de las etiquetas');
  const usuarios = JSON.parse(readFileSync(path.join(dir, 'usuarios.json'), 'utf8'));
  assert.ok(!JSON.stringify(usuarios).includes('secreta123'), 'la contraseña no se guarda en claro');
  console.log('OK: servidor (proyectos, bloqueo de edición, precios, respaldos, versiones, historial, usuarios y archivos)');
} finally { srv.close(); }
