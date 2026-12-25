// Dónde se guardan los proyectos:
//  - con el servidor local (Docker): en la carpeta de datos del servidor
//  - sin servidor (abriendo la página suelta): en el navegador (localStorage)
import { resumenCuartos } from './ambientes.js';
const LS_PROY = 'prefabricado.proyectos';
const LS_PRECIOS = 'prefabricado.precios';

async function pedir(metodo, ruta, cuerpo) {
  const r = await fetch(ruta, { method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.status === 401 && !/sesion|entrar|configurar/.test(ruta)) { window.dispatchEvent(new Event('sesion-vencida')); }
  if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`), { status: r.status });
  return r.json();
}

class AlmacenServidor {
  constructor() { this.tipo = 'servidor'; this.revs = {}; }
  listar() { return pedir('GET', 'api/proyectos'); }
  async crear(p) { const r = await pedir('POST', 'api/proyectos', p); this.revs[r.id] = r._rev; return r.id; }
  async abrir(id) { const p = await pedir('GET', `api/proyectos/${id}`); this.revs[id] = p._rev; delete p._rev; return p; }
  // guarda con la revisión con que se abrió; si otro guardó antes, el servidor responde 409
  async guardar(id, p, forzar = false) { const r = await pedir('PUT', `api/proyectos/${id}`, { ...p, _rev: forzar ? undefined : this.revs[id] }); this.revs[id] = r._rev; return r; }
  borrar(id) { return pedir('DELETE', `api/proyectos/${id}`); }
  async duplicar(id) { return (await pedir('POST', `api/proyectos/${id}/duplicar`)).id; }
  precios() { return pedir('GET', 'api/precios'); }
  guardarPrecios(p) { return pedir('PUT', 'api/precios', p); }
  empresa() { return pedir('GET', 'api/empresa'); }
  guardarEmpresa(e) { return pedir('PUT', 'api/empresa', e); }
  versiones(id) { return pedir('GET', `api/proyectos/${id}/versiones`); }
  guardarVersion(id, nombre, proyecto) { return pedir('POST', `api/proyectos/${id}/versiones`, { nombre, proyecto }); }
  abrirVersion(id, vid) { return pedir('GET', `api/proyectos/${id}/versiones/${vid}`); }
  borrarVersion(id, vid) { return pedir('DELETE', `api/proyectos/${id}/versiones/${vid}`); }
  historialPrecios() { return pedir('GET', 'api/precios/historial'); }
  sesion() { return pedir('GET', 'api/sesion'); }
  entrar(usuario, clave) { return pedir('POST', 'api/entrar', { usuario, clave }); }
  configurar(usuario, nombre, clave) { return pedir('POST', 'api/configurar', { usuario, nombre, clave }); }
  salir() { return pedir('POST', 'api/salir'); }
  usuarios() { return pedir('GET', 'api/usuarios'); }
  crearUsuario(u) { return pedir('POST', 'api/usuarios', u); }
  cambiarUsuario(usuario, datos) { return pedir('PUT', `api/usuarios/${encodeURIComponent(usuario)}`, datos); }
  borrarUsuario(usuario) { return pedir('DELETE', `api/usuarios/${encodeURIComponent(usuario)}`); }
  exportarTodo() { return pedir('GET', 'api/exportar'); }
  importarTodo(b) { return pedir('POST', 'api/importar', b); }
  respaldarAhora() { return pedir('POST', 'api/respaldo'); }
}

class AlmacenNavegador {
  constructor() { this.tipo = 'navegador'; }
  _todos() { try { return JSON.parse(localStorage.getItem(LS_PROY)) || {}; } catch { return {}; } }
  _poner(t) { localStorage.setItem(LS_PROY, JSON.stringify(t)); }
  async listar() {
    return Object.entries(this._todos()).map(([id, r]) => ({ id, nombre: r.p.nombre, muros: r.p.muros.length, cuartos: resumenCuartos(r.p.ambientes), modificado: r.t, miniatura: r.p.miniatura }))
      .sort((a, b) => b.modificado.localeCompare(a.modificado));
  }
  async abrir(id) { const r = this._todos()[id]; if (!r) throw new Error('No existe'); return r.p; }
  async crear(p) { const id = 'p-' + Date.now().toString(36); const t = this._todos(); t[id] = { p, t: new Date().toISOString() }; this._poner(t); return id; }
  async guardar(id, p) { const t = this._todos(); t[id] = { p, t: new Date().toISOString() }; this._poner(t); }
  async borrar(id) { const t = this._todos(); delete t[id]; this._poner(t); }
  async duplicar(id) { const p = structuredClone(await this.abrir(id)); p.nombre += ' (copia)'; return this.crear(p); }
  async precios() { try { return JSON.parse(localStorage.getItem(LS_PRECIOS)) || {}; } catch { return {}; } }
  async guardarPrecios(p) { localStorage.setItem(LS_PRECIOS, JSON.stringify(p)); return p; }
  async empresa() { try { return JSON.parse(localStorage.getItem('prefabricado.empresa')) || {}; } catch { return {}; } }
  async guardarEmpresa(e) { localStorage.setItem('prefabricado.empresa', JSON.stringify(e)); return e; }
  _vers(id) { try { return JSON.parse(localStorage.getItem('prefabricado.versiones.' + id)) || []; } catch { return []; } }
  async versiones(id) { return this._vers(id).map(({ proyecto, ...v }) => v); }
  async guardarVersion(id, nombre, proyecto) { const l = this._vers(id); const v = { id: 'v-' + Date.now(), nombre, fecha: new Date().toISOString(), tipo: 'guardada', proyecto }; l.unshift(v); localStorage.setItem('prefabricado.versiones.' + id, JSON.stringify(l.slice(0, 20))); return { id: v.id }; }
  async abrirVersion(id, vid) { const v = this._vers(id).find((x) => x.id === vid); if (!v) throw new Error('No existe'); return v.proyecto; }
  async borrarVersion(id, vid) { localStorage.setItem('prefabricado.versiones.' + id, JSON.stringify(this._vers(id).filter((x) => x.id !== vid))); }
  async historialPrecios() { return []; }
  async sesion() { return { usuario: 'local', nombre: 'Local', rol: 'admin', sinAuth: true }; }
  async exportarTodo() { const proyectos = {}; for (const [id, r] of Object.entries(this._todos())) proyectos[id] = r.p; return { tipo: 'prefabricados-respaldo', version: 1, fecha: new Date().toISOString(), proyectos, precios: await this.precios(), empresa: await this.empresa() }; }
  async importarTodo(b) { const t = this._todos(); let n = 0; for (const [id, p] of Object.entries(b.proyectos || {})) if (Array.isArray(p?.muros)) { t[id] = { p, t: new Date().toISOString() }; n++; } this._poner(t); if (b.precios) await this.guardarPrecios(b.precios); if (b.empresa) await this.guardarEmpresa(b.empresa); return { proyectos: n }; }
}

export async function abrirAlmacen() {
  try {
    const r = await fetch('api/salud', { cache: 'no-store' });
    if (r.ok && (await r.json()).ok) return new AlmacenServidor();
  } catch { /* sin servidor */ }
  return new AlmacenNavegador();
}
