// Servidor local de Prefabricados: sirve la aplicación y guarda proyectos y precios en disco.
// Sin dependencias externas: solo Node.js (versión 18 o más nueva).
//
//   PORT      puerto (por defecto 8080)
//   DATA_DIR  carpeta donde se guardan los datos (por defecto ./datos)
//   AUTH      'off' para usar sin usuarios ni contraseña (por defecto pide entrar)
//   BACKUP_DIR        carpeta extra donde copiar el respaldo diario (opcional, p. ej. un disco externo)
//   RESPALDOS_DIAS    cuántos respaldos diarios guardar (por defecto 14)
import http from 'node:http';
import { promises as fs, constants as FS } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resumenCuartos } from '../js/ambientes.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.env.PORT) || 8080;
const DATOS = path.resolve(process.env.DATA_DIR || path.join(RAIZ, 'datos'));
const DIR_PROY = path.join(DATOS, 'proyectos');
const DIR_RESP = path.join(DATOS, 'respaldos');
const ARCH_PRECIOS = path.join(DATOS, 'precios.json');
const ARCH_EMPRESA = path.join(DATOS, 'empresa.json');
const ARCH_HIST = path.join(DATOS, 'precios_historial.json');
const ARCH_USUARIOS = path.join(DATOS, 'usuarios.json');
const DIR_VERS = path.join(DATOS, 'versiones');
const DIR_DIARIO = path.join(DIR_RESP, 'diario');
const LIMITE = 10 * 1024 * 1024; // 10 MB por proyecto
const LIMITE_IMPORTAR = 200 * 1024 * 1024;
const authActiva = () => (process.env.AUTH || 'on').toLowerCase() !== 'off';

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
// Solo estas carpetas/archivos de la app se sirven al navegador
const PUBLICO = ['index.html', 'css', 'js', 'vendor', 'ejemplos', 'docs'];

const idValido = (id) => /^[a-z0-9-]{4,64}$/.test(id);
const MAX_VERSIONES = 60; // versiones guardadas a mano por proyecto
const nuevoId = () => `p-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

async function asegurarCarpetas() {
  await fs.mkdir(DIR_PROY, { recursive: true });
  await fs.mkdir(DIR_RESP, { recursive: true });
  await fs.mkdir(DIR_VERS, { recursive: true });
}
async function leerJSON(arch, porDefecto = null) {
  try { return JSON.parse(await fs.readFile(arch, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return porDefecto; throw e; }
}
// Escritura segura: primero a un archivo temporal y luego se renombra
// Cada escritura usa su propio temporal y las de un mismo archivo van una detrás de otra: dos guardados a la vez no lo dañan
const colas = new Map();
function enSerie(clave, fn) {
  const p = (colas.get(clave) || Promise.resolve()).then(fn, fn), fin = p.catch(() => {});
  colas.set(clave, fin); fin.then(() => { if (colas.get(clave) === fin) colas.delete(clave); });
  return p;
}
function escribirJSON(arch, datos) {
  return enSerie('w:' + arch, async () => {
    const tmp = `${arch}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      const fh = await fs.open(tmp, 'w');
      try { await fh.writeFile(JSON.stringify(datos, null, 1)); await fh.sync(); } finally { await fh.close(); }
      await fs.rename(tmp, arch);
    } catch (e) { await fs.rm(tmp, { force: true }); throw e; }
  });
}
function leerCuerpo(req, limite = LIMITE) {
  return new Promise((ok, mal) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => { tam += c.length; if (tam > limite) { mal(Object.assign(new Error('El proyecto es demasiado grande'), { status: 413 })); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { const v = partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}; if (!v || typeof v !== 'object') throw new Error(); ok(v); } catch { mal(Object.assign(new Error('JSON inválido'), { status: 400 })); } });
    req.on('error', mal);
  });
}
function responder(res, status, datos, extra = {}) {
  const cuerpo = JSON.stringify(datos);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(cuerpo);
}
// Lo que se acepta al guardar o importar: el mismo filtro en los dos caminos
const proyectoValido = (p) => Array.isArray(p?.muros) && p.muros.every((m) => Array.isArray(m?.a) && Array.isArray(m?.b));
function preciosLimpios(p) {
  const limpio = {};
  for (const [k, v] of Object.entries(p)) if (/^[a-z0-9_]{1,40}$/.test(k) && Number.isFinite(Number(v)) && Number(v) >= 0) limpio[k] = Number(v);
  return limpio;
}
function empresaLimpia(p) {
  const limpio = {};
  for (const k of ['nombre', 'telefono', 'correo', 'direccion', 'validez']) if (p[k] !== undefined) limpio[k] = String(p[k]).slice(0, 300);
  if (typeof p.logo === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p.logo) && p.logo.length < 3_000_000) limpio.logo = p.logo;
  return limpio;
}
function resumenProyecto(id, p, mtime) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const m of p.muros || []) for (const q of [m?.a, m?.b]) { if (!Array.isArray(q)) continue; minX = Math.min(minX, q[0]); minY = Math.min(minY, q[1]); maxX = Math.max(maxX, q[0]); maxY = Math.max(maxY, q[1]); }
  const ancho = isFinite(minX) ? (maxX - minX) * 0.25 : 0, fondo = isFinite(minY) ? (maxY - minY) * 0.25 : 0;
  const miniatura = typeof p.miniatura === 'string' && p.miniatura.length < 60000 && p.miniatura.startsWith('<svg') ? p.miniatura : null;
  return { id, nombre: p.nombre || 'Sin nombre', muros: (p.muros || []).length, cuartos: resumenCuartos(p.ambientes), ancho, fondo, modificado: mtime, miniatura };
}

// ---------------- Usuarios y sesiones ----------------
// Contraseñas con scrypt (sal propia por usuario). La sesión es una cookie firmada con HMAC.
const DURACION_SESION = 30 * 24 * 3600 * 1000;
async function leerUsuarios() {
  const u = await leerJSON(ARCH_USUARIOS, null);
  if (u && u.secreto) return u;
  const nuevo = { secreto: crypto.randomBytes(32).toString('hex'), usuarios: u?.usuarios || [] };
  await escribirJSON(ARCH_USUARIOS, nuevo);
  return nuevo;
}
function hashClave(clave, sal = crypto.randomBytes(16).toString('hex')) {
  return { sal, hash: crypto.scryptSync(String(clave), sal, 64).toString('hex') };
}
function claveCorrecta(u, clave) {
  const h = crypto.scryptSync(String(clave), u.sal, 64);
  return crypto.timingSafeEqual(h, Buffer.from(u.hash, 'hex'));
}
const firmar = (secreto, texto) => crypto.createHmac('sha256', secreto).update(texto).digest('base64url');
// La firma incluye cuántas veces cambió la contraseña: al cambiarla, las sesiones anteriores dejan de servir
// y un número propio de cada cuenta: si se borra un usuario y se crea otro con el mismo nombre, la sesión vieja no sirve
const conCambios = (val, u) => val + (u.sid ? `.${u.sid}` : '') + (u.cambios ? `.${u.cambios}` : '');
const nuevoSid = () => crypto.randomBytes(8).toString('hex');
const cambiarClave = (u, clave) => Object.assign(u, hashClave(clave), { cambios: (u.cambios || 0) + 1 });
function cookieSesion(secreto, u) {
  const exp = Date.now() + DURACION_SESION;
  const val = `${Buffer.from(u.usuario).toString('base64url')}.${exp}`;
  return `sesion=${val}.${firmar(secreto, conCambios(val, u))}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${DURACION_SESION / 1000}`;
}
function leerCookie(req, nombre) {
  for (const c of (req.headers.cookie || '').split(';')) { const [k, ...v] = c.trim().split('='); if (k === nombre) return v.join('='); }
  return null;
}
async function usuarioDeSesion(req) {
  const c = leerCookie(req, 'sesion'); if (!c) return null;
  const [u64, exp, firma] = c.split('.'); if (!u64 || !exp || !firma) return null;
  const db = await leerUsuarios();
  const u = db.usuarios.find((x) => x.usuario === Buffer.from(u64, 'base64url').toString());
  if (!u) return null;
  const esperada = firmar(db.secreto, conCambios(`${u64}.${exp}`, u));
  const fa = Buffer.from(firma), fb = Buffer.from(esperada);
  if (fa.length !== fb.length || !crypto.timingSafeEqual(fa, fb)) return null;
  if (Number(exp) < Date.now()) return null;
  return u;
}
const publico = (u) => ({ usuario: u.usuario, nombre: u.nombre, rol: u.rol });
const usuarioValido = (u) => typeof u === 'string' && /^[a-zA-Z0-9._-]{3,32}$/.test(u);
// Freno contra adivinar contraseñas: 5 intentos fallidos contra una cuenta desde una IP la bloquean 5 minutos.
// Va por cuenta: quien falla no bloquea a los demás, ni borra su cuenta de fallos entrando con otro usuario.
const intentos = new Map(), FALSO = hashClave('x');
setInterval(() => { for (const [k, x] of intentos) if (Date.now() - x.t > 5 * 60 * 1000) intentos.delete(k); }, 10 * 60 * 1000).unref();
function bloqueado(ip) { const x = intentos.get(ip); return x && x.n >= 5 && Date.now() - x.t < 5 * 60 * 1000; }
function fallo(ip) { const x = intentos.get(ip); if (!x || Date.now() - x.t > 5 * 60 * 1000) intentos.set(ip, { n: 1, t: Date.now() }); else { x.n++; x.t = Date.now(); } }

async function apiSesion(req, res, partes, metodo) {
  const db = await leerUsuarios();
  if (partes[1] === 'sesion' && metodo === 'GET') {
    if (!authActiva()) return responder(res, 200, { usuario: 'local', nombre: 'Local', rol: 'admin', sinAuth: true });
    const u = await usuarioDeSesion(req);
    return u ? responder(res, 200, publico(u)) : responder(res, 401, { error: 'Debes entrar', configurar: !db.usuarios.length });
  }
  if (partes[1] === 'configurar' && metodo === 'POST') {
    if (db.usuarios.length) return responder(res, 409, { error: 'Ya hay usuarios creados' });
    const b = await leerCuerpo(req);
    if (!usuarioValido(b.usuario) || String(b.clave || '').length < 6) return responder(res, 400, { error: 'Usuario de 3 a 32 letras y contraseña de al menos 6' });
    const u = { usuario: b.usuario, nombre: String(b.nombre || b.usuario).slice(0, 60), rol: 'admin', sid: nuevoSid(), ...hashClave(b.clave) };
    db.usuarios.push(u); await escribirJSON(ARCH_USUARIOS, db);
    return responder(res, 201, publico(u), { 'Set-Cookie': cookieSesion(db.secreto, u) });
  }
  if (partes[1] === 'entrar' && metodo === 'POST') {
    const b = await leerCuerpo(req), ip = `${req.socket.remoteAddress || ''}|${String(b.usuario).slice(0, 32)}`;
    if (bloqueado(ip)) return responder(res, 429, { error: 'Demasiados intentos. Espera 5 minutos.' });
    const u = db.usuarios.find((x) => x.usuario === b.usuario), bien = claveCorrecta(u || FALSO, b.clave || ''); // se calcula igual aunque el usuario no exista
    if (!u || !bien) { fallo(ip); return responder(res, 401, { error: 'Usuario o contraseña incorrectos' }); }
    intentos.delete(ip);
    return responder(res, 200, publico(u), { 'Set-Cookie': cookieSesion(db.secreto, u) });
  }
  if (partes[1] === 'salir' && metodo === 'POST') {
    // salir cierra la sesión en todos los dispositivos de esa cuenta
    const yo = authActiva() && await usuarioDeSesion(req), u = yo && db.usuarios.find((x) => x.usuario === yo.usuario);
    if (u) { u.cambios = (u.cambios || 0) + 1; await escribirJSON(ARCH_USUARIOS, db); }
  }
  if (partes[1] === 'salir' && metodo === 'POST') return responder(res, 200, { ok: true }, { 'Set-Cookie': 'sesion=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  return null;
}

async function apiUsuarios(req, res, partes, metodo, yo) {
  const db = await leerUsuarios();
  const objetivo = partes[2];
  // cada quien puede cambiar su propia contraseña
  if (objetivo && objetivo === yo.usuario && metodo === 'PUT') {
    const b = await leerCuerpo(req);
    const u = db.usuarios.find((x) => x.usuario === yo.usuario);
    if (!u || !claveCorrecta(u, b.actual || '')) return responder(res, 401, { error: 'La contraseña actual no es correcta' });
    if (String(b.clave || '').length < 6) return responder(res, 400, { error: 'La nueva contraseña debe tener al menos 6 caracteres' });
    cambiarClave(u, b.clave); if (b.nombre) u.nombre = String(b.nombre).slice(0, 60);
    await escribirJSON(ARCH_USUARIOS, db); return responder(res, 200, publico(u), { 'Set-Cookie': cookieSesion(db.secreto, u) });
  }
  if (yo.rol !== 'admin') return responder(res, 403, { error: 'Solo el administrador puede manejar usuarios' });
  if (!objetivo && metodo === 'GET') return responder(res, 200, db.usuarios.map(publico));
  if (!objetivo && metodo === 'POST') {
    const b = await leerCuerpo(req);
    if (!usuarioValido(b.usuario) || String(b.clave || '').length < 6) return responder(res, 400, { error: 'Usuario de 3 a 32 letras y contraseña de al menos 6' });
    if (db.usuarios.some((x) => x.usuario === b.usuario)) return responder(res, 409, { error: 'Ese usuario ya existe' });
    const u = { usuario: b.usuario, nombre: String(b.nombre || b.usuario).slice(0, 60), rol: b.rol === 'admin' ? 'admin' : 'usuario', sid: nuevoSid(), ...hashClave(b.clave) };
    db.usuarios.push(u); await escribirJSON(ARCH_USUARIOS, db); return responder(res, 201, publico(u));
  }
  const u = db.usuarios.find((x) => x.usuario === objetivo);
  if (!u) return responder(res, 404, { error: 'No existe ese usuario' });
  const admins = db.usuarios.filter((x) => x.rol === 'admin').length;
  if (metodo === 'DELETE') {
    if (u.rol === 'admin' && admins === 1) return responder(res, 400, { error: 'No puedes borrar el único administrador' });
    db.usuarios = db.usuarios.filter((x) => x !== u); await escribirJSON(ARCH_USUARIOS, db); return responder(res, 200, { borrado: true });
  }
  if (metodo === 'PUT') {
    const b = await leerCuerpo(req);
    if (b.clave) { if (String(b.clave).length < 6) return responder(res, 400, { error: 'Contraseña de al menos 6 caracteres' }); cambiarClave(u, b.clave); }
    if (b.nombre) u.nombre = String(b.nombre).slice(0, 60);
    if (b.rol && b.rol !== u.rol) { if (u.rol === 'admin' && admins === 1) return responder(res, 400, { error: 'Debe quedar al menos un administrador' }); u.rol = b.rol === 'admin' ? 'admin' : 'usuario'; }
    await escribirJSON(ARCH_USUARIOS, db); return responder(res, 200, publico(u));
  }
  return responder(res, 405, { error: 'Método no permitido' });
}

// ---------------- Respaldos ----------------
async function copiarCarpeta(origen, destino) {
  await fs.mkdir(destino, { recursive: true });
  for (const e of await fs.readdir(origen, { withFileTypes: true }).catch(() => [])) {
    const o = path.join(origen, e.name), d = path.join(destino, e.name);
    if (e.isDirectory()) await copiarCarpeta(o, d); else if (e.isFile()) await fs.copyFile(o, d);
  }
}
// Un respaldo completo por día (proyectos, precios, empresa, usuarios y versiones); se guardan los últimos N
export async function respaldoDiario(forzar = false) {
  const hoy = new Date().toISOString().slice(0, 10);
  const destino = path.join(DIR_DIARIO, hoy);
  if (!forzar && await fs.stat(destino).then(() => true, () => false)) return null;
  // se arma aparte y se renombra al final: un respaldo a medias no cuenta como hecho
  const tmp = destino + '.parcial';
  await fs.rm(tmp, { recursive: true, force: true }); await fs.mkdir(tmp, { recursive: true });
  await copiarCarpeta(DIR_PROY, path.join(tmp, 'proyectos'));
  await copiarCarpeta(DIR_VERS, path.join(tmp, 'versiones'));
  for (const a of [ARCH_PRECIOS, ARCH_EMPRESA, ARCH_HIST, ARCH_USUARIOS]) await fs.copyFile(a, path.join(tmp, path.basename(a))).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  await fs.rm(destino, { recursive: true, force: true }); await fs.rename(tmp, destino);
  const guardar = Math.max(1, Number(process.env.RESPALDOS_DIAS) || 14);
  const dias = (await fs.readdir(DIR_DIARIO)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  for (const d of dias.slice(0, Math.max(0, dias.length - guardar))) await fs.rm(path.join(DIR_DIARIO, d), { recursive: true, force: true });
  if (process.env.BACKUP_DIR) {
    try { await copiarCarpeta(destino, path.join(path.resolve(process.env.BACKUP_DIR), 'prefabricados-' + hoy)); } catch (e) { console.error('No se pudo copiar el respaldo a BACKUP_DIR:', e.message); }
  }
  return hoy;
}
async function exportarTodo() {
  const proyectos = {};
  for (const f of (await fs.readdir(DIR_PROY)).filter((x) => x.endsWith('.json'))) { try { proyectos[f.slice(0, -5)] = await leerJSON(path.join(DIR_PROY, f)); } catch { /* dañado */ } }
  return { tipo: 'prefabricados-respaldo', version: 1, fecha: new Date().toISOString(), proyectos, precios: await leerJSON(ARCH_PRECIOS, {}), empresa: await leerJSON(ARCH_EMPRESA, {}), historialPrecios: await leerJSON(ARCH_HIST, []) };
}

// ---------------- Versiones de un proyecto ----------------
async function listarVersiones(id) {
  const lista = [];
  const dir = path.join(DIR_VERS, id);
  for (const f of await fs.readdir(dir).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    try { const v = await leerJSON(path.join(dir, f)); lista.push({ id: 'v-' + f.slice(0, -5), nombre: v.nombre, autor: v.autor || '', fecha: v.fecha, tipo: 'guardada' }); } catch { /* dañado */ }
  }
  for (const f of await fs.readdir(DIR_RESP).catch(() => [])) {
    const m = f.match(new RegExp(`^${id}_(\\d{4}-\\d{2}-\\d{2}-\\d{2})\\.json$`));
    if (m) { const [a, me, d, h] = m[1].split('-'); lista.push({ id: 'a-' + m[1], nombre: 'Guardado automático', fecha: new Date(`${a}-${me}-${d}T${h}:00:00Z`).toISOString(), tipo: 'auto' }); }
  }
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
function archivoVersion(id, vid) {
  if (/^v-\d{10,16}$/.test(vid)) return path.join(DIR_VERS, id, vid.slice(2) + '.json');
  if (/^a-\d{4}-\d{2}-\d{2}-\d{2}$/.test(vid)) return path.join(DIR_RESP, `${id}_${vid.slice(2)}.json`);
  return null;
}

async function api(req, res, url) {
  const partes = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const metodo = req.method;
  if (partes[1] === 'salud') return responder(res, 200, { ok: true, version: 3, auth: authActiva() });
  if (['sesion', 'configurar', 'entrar', 'salir'].includes(partes[1])) { const r = await apiSesion(req, res, partes, metodo); if (r !== null) return r; }
  // Todo lo demás necesita sesión (salvo con AUTH=off)
  let yo = { usuario: 'local', nombre: 'Local', rol: 'admin' };
  if (authActiva()) {
    yo = await usuarioDeSesion(req);
    if (!yo) return responder(res, 401, { error: 'Debes entrar con tu usuario' });
  }
  if (partes[1] === 'usuarios') return apiUsuarios(req, res, partes, metodo, yo);

  if (partes[1] === 'exportar' && metodo === 'GET') {
    return responder(res, 200, await exportarTodo(), { 'Content-Disposition': `attachment; filename="prefabricados-respaldo-${new Date().toISOString().slice(0, 10)}.json"` });
  }
  if (partes[1] === 'importar' && metodo === 'POST') {
    if (yo.rol !== 'admin') return responder(res, 403, { error: 'Solo el administrador puede importar' });
    const b = await leerCuerpo(req, LIMITE_IMPORTAR);
    if (b.tipo !== 'prefabricados-respaldo' || typeof b.proyectos !== 'object') return responder(res, 400, { error: 'No es un respaldo de Prefabricados' });
    await respaldoDiario(true);
    let n = 0;
    for (const [pid, p] of Object.entries(b.proyectos)) { if (!proyectoValido(p)) continue; await escribirJSON(path.join(DIR_PROY, (idValido(pid) ? pid : nuevoId()) + '.json'), p); n++; }
    if (b.precios && typeof b.precios === 'object') await escribirJSON(ARCH_PRECIOS, preciosLimpios(b.precios));
    if (b.empresa && typeof b.empresa === 'object') await escribirJSON(ARCH_EMPRESA, empresaLimpia(b.empresa));
    return responder(res, 200, { proyectos: n });
  }
  if (partes[1] === 'respaldo' && metodo === 'POST') {
    if (yo.rol !== 'admin') return responder(res, 403, { error: 'Solo el administrador' });
    return responder(res, 200, { respaldo: await respaldoDiario(true) });
  }
  if (partes[1] === 'precios' && partes[2] === 'historial' && metodo === 'GET') return responder(res, 200, await leerJSON(ARCH_HIST, []));

  if (partes[1] === 'precios' && partes.length === 2) {
    if (metodo === 'GET') return responder(res, 200, await leerJSON(ARCH_PRECIOS, {}));
    if (metodo === 'PUT') {
      const p = await leerCuerpo(req);
      if (typeof p !== 'object' || Array.isArray(p)) return responder(res, 400, { error: 'Formato inválido' });
      const limpio = preciosLimpios(p);
      // historial: qué precio cambió, cuándo y quién lo cambió
      const antes = await leerJSON(ARCH_PRECIOS, {});
      const cambios = [...new Set([...Object.keys(antes), ...Object.keys(limpio)])].filter((k) => antes[k] !== limpio[k]).map((k) => ({ clave: k, antes: antes[k] ?? null, despues: limpio[k] ?? null }));
      if (cambios.length) {
        const hist = await leerJSON(ARCH_HIST, []);
        hist.unshift({ fecha: new Date().toISOString(), usuario: yo.nombre, cambios });
        await escribirJSON(ARCH_HIST, hist.slice(0, 300));
      }
      await escribirJSON(ARCH_PRECIOS, limpio);
      return responder(res, 200, limpio);
    }
  }

  if (partes[1] === 'empresa' && partes.length === 2) {
    if (metodo === 'GET') return responder(res, 200, await leerJSON(ARCH_EMPRESA, {}));
    if (metodo === 'PUT') {
      const p = await leerCuerpo(req);
      const limpio = empresaLimpia(p);
      await escribirJSON(ARCH_EMPRESA, limpio);
      return responder(res, 200, limpio);
    }
  }

  if (partes[1] === 'proyectos') {
    const id = partes[2];
    if (!id) {
      if (metodo === 'GET') {
        const archivos = (await fs.readdir(DIR_PROY)).filter((f) => f.endsWith('.json'));
        const lista = [];
        for (const f of archivos) {
          const arch = path.join(DIR_PROY, f);
          try { const [p, st] = await Promise.all([leerJSON(arch), fs.stat(arch)]); lista.push(resumenProyecto(f.slice(0, -5), p, st.mtime.toISOString())); } catch { /* archivo dañado: se omite */ }
        }
        lista.sort((a, b) => b.modificado.localeCompare(a.modificado));
        return responder(res, 200, lista);
      }
      if (metodo === 'POST') {
        const p = await leerCuerpo(req);
        if (!proyectoValido(p)) return responder(res, 400, { error: 'No es un proyecto válido' });
        const nid = nuevoId();
        p._rev = 1; p.modificadoPor = yo.nombre;
        await escribirJSON(path.join(DIR_PROY, nid + '.json'), p);
        return responder(res, 201, { id: nid, _rev: 1 });
      }
    } else {
      if (!idValido(id)) return responder(res, 400, { error: 'Identificador inválido' });
      const arch = path.join(DIR_PROY, id + '.json');
      if (partes[3] === 'versiones') {
        if (!partes[4] && metodo === 'GET') return responder(res, 200, await listarVersiones(id));
        if (!partes[4] && metodo === 'POST') {
          const b = await leerCuerpo(req);
          if (!await leerJSON(arch)) return responder(res, 404, { error: 'No existe' });
          const p = b.proyecto || await leerJSON(arch);
          if (!proyectoValido(p)) return responder(res, 400, { error: 'No es un proyecto válido' });
          if ((await fs.readdir(path.join(DIR_VERS, id)).catch(() => [])).length >= MAX_VERSIONES) return responder(res, 400, { error: `Ya hay ${MAX_VERSIONES} versiones guardadas de este proyecto. Borra alguna para guardar otra.` });
          await fs.mkdir(path.join(DIR_VERS, id), { recursive: true });
          const ts = String(Date.now());
          await escribirJSON(path.join(DIR_VERS, id, ts + '.json'), { nombre: String(b.nombre || 'Versión').slice(0, 80), autor: yo.nombre, fecha: new Date().toISOString(), proyecto: p });
          return responder(res, 201, { id: 'v-' + ts });
        }
        const av = archivoVersion(id, partes[4] || '');
        if (!av) return responder(res, 400, { error: 'Versión inválida' });
        if (metodo === 'GET') { const v = await leerJSON(av); return v ? responder(res, 200, v.proyecto || v) : responder(res, 404, { error: 'No existe' }); }
        if (metodo === 'DELETE' && partes[4].startsWith('v-')) { await fs.rm(av, { force: true }); return responder(res, 200, { borrado: true }); }
      }
      if (partes[3] === 'duplicar' && metodo === 'POST') {
        const p = await leerJSON(arch);
        if (!p) return responder(res, 404, { error: 'No existe' });
        p.nombre = (p.nombre || 'Proyecto') + ' (copia)';
        const nid = nuevoId();
        await escribirJSON(path.join(DIR_PROY, nid + '.json'), p);
        return responder(res, 201, { id: nid });
      }
      if (metodo === 'GET') {
        const p = await leerJSON(arch);
        return p ? responder(res, 200, p) : responder(res, 404, { error: 'No existe' });
      }
      if (metodo === 'PUT') {
        const p = await leerCuerpo(req);
        if (!proyectoValido(p)) return responder(res, 400, { error: 'No es un proyecto válido' });
        return enSerie(arch, async () => {
        // respaldo de la versión anterior (una por hora como máximo)
        try {
          const st = await fs.stat(arch);
          const marca = new Date(st.mtime).toISOString().slice(0, 13).replace(/[:T]/g, '-');
          const resp = path.join(DIR_RESP, `${id}_${marca}.json`);
          await fs.copyFile(arch, resp, FS.COPYFILE_EXCL).catch(() => {});
        } catch { /* primera vez: no hay versión anterior */ }
        // Bloqueo optimista: si otra persona guardó después de que abriste el proyecto, no se pisa su trabajo
        const actual = await leerJSON(arch);
        const revActual = actual?._rev || 0;
        if (p._rev !== undefined && actual && p._rev !== revActual) return responder(res, 409, { error: `${actual.modificadoPor || 'Otra persona'} guardó cambios en este proyecto mientras lo tenías abierto`, _rev: revActual, modificadoPor: actual.modificadoPor || '' });
        // quien decide guardar encima de lo de otra persona no le borra el trabajo: queda como versión
        if (actual && p._rev === undefined && actual.modificadoPor && actual.modificadoPor !== yo.nombre) {
          await fs.mkdir(path.join(DIR_VERS, id), { recursive: true });
          await escribirJSON(path.join(DIR_VERS, id, Date.now() + '.json'), { nombre: `Antes de que ${yo.nombre} guardara encima`.slice(0, 80), autor: actual.modificadoPor, fecha: new Date().toISOString(), proyecto: actual });
        }
        p._rev = revActual + 1;
        p.modificadoPor = yo.nombre;
        await escribirJSON(arch, p);
        return responder(res, 200, { id, guardado: new Date().toISOString(), _rev: p._rev });
        });
      }
      if (metodo === 'DELETE') {
        try { await fs.rename(arch, path.join(DIR_RESP, `${id}_borrado_${Date.now()}.json`)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        return responder(res, 200, { id, borrado: true });
      }
    }
  }
  return responder(res, 404, { error: 'Ruta no encontrada' });
}

// La página solo puede correr sus propios scripts: si alguien importa un proyecto con código escondido, el navegador no lo ejecuta.
// Los dos scripts escritos dentro de index.html se permiten por su huella.
async function politica() {
  const html = await fs.readFile(path.join(RAIZ, 'index.html'), 'utf8');
  const huellas = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  return `default-src 'self'; script-src 'self' ${huellas.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
}

async function estatico(req, res, url) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  // se revisa la ruta YA resuelta: «js/..%2fserver» no puede salir de las carpetas públicas
  const arch = path.resolve(RAIZ, rel), real = path.relative(RAIZ, arch);
  if (!real || real.startsWith('..') || path.isAbsolute(real) || rel.includes('\0') || !PUBLICO.includes(real.split(path.sep)[0])) { res.writeHead(404); return res.end('No encontrado'); }
  try {
    const st = await fs.stat(arch);
    if (!st.isFile()) throw Object.assign(new Error(), { code: 'ENOENT' });
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arch).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ...(path.extname(arch) === '.html' ? { 'Content-Security-Policy': await politica() } : {}) });
    if (req.method === 'HEAD') return res.end();
    (await fs.open(arch)).createReadStream().pipe(res);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end(e.code === 'ENOENT' ? 'No encontrado' : 'Error');
  }
}

export function crearServidor() {
  return http.createServer(async (req, res) => {
    try {
      let url;
      try { url = new URL(req.url, 'http://localhost'); decodeURIComponent(url.pathname); } catch { return responder(res, 400, { error: 'Dirección inválida' }); }
      // otra página web abierta en el mismo navegador no puede mandar cambios a este servidor
      const origen = req.headers.origin;
      if (origen && !['GET', 'HEAD'].includes(req.method) && origen.replace(/^https?:\/\//, '') !== (req.headers['x-forwarded-host'] || req.headers.host)) return responder(res, 403, { error: 'Petición de otro sitio' });
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else if (req.method === 'GET' || req.method === 'HEAD') await estatico(req, res, url);
      else { res.writeHead(405); res.end(); }
    } catch (e) {
      if (!e.status) console.error(e); // los errores de quien llama (400, 404…) no ensucian el registro
      if (!res.headersSent) responder(res, e.status || 500, { error: e.status ? e.message : 'Error interno' });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await asegurarCarpetas();
  const diario = () => respaldoDiario().then((d) => d && console.log('Respaldo diario creado:', d)).catch((e) => console.error('Respaldo diario falló:', e.message));
  diario(); setInterval(diario, 60 * 60 * 1000); // revisa cada hora; crea uno por día
  crearServidor().listen(PUERTO, '0.0.0.0', () => {
    console.log(`Prefabricados listo en http://localhost:${PUERTO}`);
    console.log(`Datos guardados en ${DATOS}`);
    console.log(authActiva() ? 'Acceso con usuario y contraseña (AUTH=off para desactivar)' : 'Acceso SIN contraseña (AUTH=off)');
  });
}
export { asegurarCarpetas };
