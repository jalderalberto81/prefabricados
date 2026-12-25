// Vista 3D con three.js: columnas, losetas fila por fila, techo, terrazas y muebles.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Q, LOSETA_POR_Q, COLUMNA } from './catalogo.js';
import { sistemaDe, infoSistema, coronaDe, columnasDe } from './sistemas.js';
import { filasDeTramo } from './modelo.js';
import { espacios } from './minimos.js';
import { partes3D } from './muebles3d.js';
import { rectangulos } from './techo.js';
import { normRect, postesTerraza, techoTerraza } from './exterior.js';

// ---------- Texturas hechas en el navegador (sin archivos externos) ----------
function texturaCanvas(w, h, pintar, repetir = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  pintar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repetir);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const ruido = (ctx, w, h, base, var_) => {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * var_; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
};
let TEX = null;
function texturas() {
  if (TEX) return TEX;
  TEX = {
    concreto: texturaCanvas(256, 256, (c, w, h) => { ruido(c, w, h, '#c9c6bf', 18); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(90,90,90,${Math.random() * 0.12})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, Math.random() * 2.2, 0, 7); c.fill(); } }),
    zinc: texturaCanvas(128, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 8; i++) { g.addColorStop(i / 8, i % 2 ? '#9aa3ad' : '#d7dde3'); } c.fillStyle = g; c.fillRect(0, 0, w, h); }),
    zincRojo: texturaCanvas(128, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 8; i++) { g.addColorStop(i / 8, i % 2 ? '#7f2a20' : '#b44233'); } c.fillStyle = g; c.fillRect(0, 0, w, h); }),
    pasto: texturaCanvas(256, 256, (c, w, h) => { ruido(c, w, h, '#7fa35b', 26); }, [60, 60]),
    piso: texturaCanvas(256, 256, (c, w, h) => { ruido(c, w, h, '#e8e2d6', 8); c.strokeStyle = 'rgba(120,110,95,.35)'; c.lineWidth = 2; for (let i = 0; i <= 2; i++) { c.beginPath(); c.moveTo(i * w / 2, 0); c.lineTo(i * w / 2, h); c.moveTo(0, i * h / 2); c.lineTo(w, i * h / 2); c.stroke(); } }),
    cielo: texturaCanvas(16, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5b8fd1'); g.addColorStop(0.55, '#a9c9ea'); g.addColorStop(1, '#e9f1f8'); c.fillStyle = g; c.fillRect(0, 0, w, h); }),
  };
  return TEX;
}

export class Vista3D {
  constructor(cont, { mini = false, preservar = false } = {}) {
    this.cont = cont; this.mini = mini;
    this.modo = 'real'; this.verTecho = true; this.verMuebles = true;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: preservar });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    cont.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = texturas().cielo;
    this.scene.fog = new THREE.Fog('#dfe9f3', 60, 160);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2.03;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#6b7a5a', 0.9));
    const sol = new THREE.DirectionalLight('#fff4e0', 2.2);
    sol.position.set(18, 26, 12); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 90 });
    sol.shadow.bias = -0.0004;
    this.sol = sol; this.scene.add(sol); this.scene.add(sol.target);
    this.grupo = new THREE.Group(); this.scene.add(this.grupo);
    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: texturas().pasto, roughness: 1 }));
    suelo.rotation.x = -Math.PI / 2; suelo.position.y = -0.02; suelo.receiveShadow = true; this.scene.add(suelo);
    this.mats = {};
    // recorrido a pie
    this.caminar = new PointerLockControls(this.camera, this.renderer.domElement);
    this.teclas = {};
    this.caminar.addEventListener('unlock', () => { this.controls.enabled = true; this.onRecorrido?.(false); if (this._camPrev) { this.camera.position.copy(this._camPrev.p); this.controls.target.copy(this._camPrev.t); } });
    window.addEventListener('keydown', (e) => { this.teclas[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.teclas[e.code] = false; });
    new ResizeObserver(() => this._tam()).observe(cont);
    let t0 = performance.now();
    const loop = (t) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
      if (!this.visible) return;
      if (this.caminar.isLocked) {
        const v = 2.4 * dt * (this.teclas.ShiftLeft ? 2 : 1);
        if (this.teclas.KeyW || this.teclas.ArrowUp) this.caminar.moveForward(v);
        if (this.teclas.KeyS || this.teclas.ArrowDown) this.caminar.moveForward(-v);
        if (this.teclas.KeyA || this.teclas.ArrowLeft) this.caminar.moveRight(-v);
        if (this.teclas.KeyD || this.teclas.ArrowRight) this.caminar.moveRight(v);
      } else this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }
  _tam() {
    const w = this.cont.clientWidth, h = this.cont.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  _mat(clave, crear) { return this.mats[clave] ||= crear(); }
  matColor(color, rough = 0.85) { return this._mat('c' + color + rough, () => new THREE.MeshStandardMaterial({ color, roughness: rough })); }

  recorrido() {
    if (!this.datos) return;
    const { caja } = this.datos.res;
    this._camPrev = { p: this.camera.position.clone(), t: this.controls.target.clone() };
    const puerta = this.datos.res.tramos.find((t) => t.tipo === 'puerta');
    const p = puerta ? [((puerta.p1[0] + puerta.p2[0]) / 2) * Q, ((puerta.p1[1] + puerta.p2[1]) / 2) * Q] : [(caja.minX + caja.maxX) / 2 * Q, caja.maxY * Q + 2];
    this.camera.position.set(p[0], 1.6, p[1] + 1.5);
    this.camera.lookAt(p[0], 1.6, p[1] - 3);
    this.controls.enabled = false;
    this.caminar.lock();
    this.onRecorrido?.(true);
  }
  captura(tipo = 'image/png') { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL(tipo, 0.88); }

  construir(datos, primeraVez) {
    this.datos = datos;
    const { res, cfg, techo: techo0, proy } = datos;
    this.grupo.clear();
    const piezas = this.modo === 'piezas';
    const T = texturas();
    const sis = sistemaDe(cfg), deLoseta = sis === 'loseta', vc = coronaDe(cfg);
    const h = cfg.altoLoseta, g = deLoseta ? Math.max(cfg.gruesoLoseta, 0.05) : infoSistema(cfg).grueso, s = deLoseta ? COLUMNA.seccion : 0.15;
    const caja = res.caja;
    const add = (mesh, sombra = true) => { mesh.castShadow = sombra; mesh.receiveShadow = true; this.grupo.add(mesh); return mesh; };
    if (caja) {
      // el piso sigue la forma de la casa (en L o en U no tapa el patio)
      const matPiso = this._mat('piso', () => new THREE.MeshStandardMaterial({ map: T.piso, roughness: 0.7 })), canto = this.matColor('#bdb6a9');
      const esp = espacios(res.muros), celdas = [];
      for (let i = caja.minX; i < caja.maxX; i++) for (let j = caja.minY; j < caja.maxY; j++) if (esp.en(i, j) >= 0) celdas.push([i, j]);
      for (const r of celdas.length ? rectangulos(celdas) : [caja]) {
        const w = (r.maxX - r.minX) * Q + 0.2, d = (r.maxY - r.minY) * Q + 0.2, x = (r.minX + r.maxX) * Q / 2, z = (r.minY + r.maxY) * Q / 2;
        const geo = new THREE.BoxGeometry(w, 0.12, d), uv = geo.attributes.uv, po = geo.attributes.position;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (po.getX(k) + x) / 0.6, (po.getZ(k) + z) / 0.6); // cerámica corrida entre rectángulos
        const piso = add(new THREE.Mesh(geo, [canto, canto, matPiso, canto, canto, canto]), false);
        piso.position.set(x, 0, z);
      }
    }
    const matCol = piezas ? this.matColor('#6b7280') : this._mat('colReal', () => new THREE.MeshStandardMaterial({ map: T.concreto, color: '#b9b5ad', roughness: 0.9 }));
    const geoCol = new THREE.BoxGeometry(deLoseta ? s : s + 0.01, cfg.altoMuro + 0.05, deLoseta ? s : s + 0.01);
    if (deLoseta || (piezas && sis === 'bloque')) for (const c of columnasDe(cfg, res)) { const m = add(new THREE.Mesh(geoCol, matCol)); m.position.set(c.p[0] * Q, (cfg.altoMuro + 0.05) / 2, c.p[1] * Q); }
    const matLosetaReal = this._mat('losReal', () => new THREE.MeshStandardMaterial({ map: T.concreto, color: '#dedad2', roughness: 0.92 }));
    const total = Math.round(cfg.altoMuro / h);
    for (const t of res.tramos) {
      if (t.tipo === 'vano' || t.tipo === 'error') continue;
      const L = deLoseta ? t.largo * Q - s + 0.04 : t.largo * Q + g; // bloque y concreto: pared corrida, sin columnas a la vista
      const mat = !deLoseta ? (piezas ? this.matColor(sis === 'bloque' ? '#a8a29e' : '#8b949e') : this._mat('muroLiso', () => new THREE.MeshStandardMaterial({ color: '#efe9dd', roughness: 0.95 }))) : piezas ? this.matColor(LOSETA_POR_Q[t.largo]?.color || '#999') : matLosetaReal;
      const f = filasDeTramo(t, cfg);
      const filas = [];
      for (let i = 0; i < f.abajo; i++) filas.push(i);
      for (let i = total - f.arriba; i < total; i++) filas.push(i);
      const jun = deLoseta || (piezas && sis === 'bloque') ? 0.012 : 0;
      const geo = t.horizontal ? new THREE.BoxGeometry(L, h - jun, g) : new THREE.BoxGeometry(g, h - jun, L);
      const cx = (t.p1[0] + t.p2[0]) * Q / 2, cz = (t.p1[1] + t.p2[1]) * Q / 2;
      for (const i of filas) { const m = add(new THREE.Mesh(geo, mat)); m.position.set(cx, i * h + h / 2 + 0.06, cz); }
      if (t.tipo === 'ventana') {
        const alto = (total - f.arriba - f.abajo) * h;
        const vg = t.horizontal ? new THREE.BoxGeometry(L, alto, 0.02) : new THREE.BoxGeometry(0.02, alto, L);
        const v = add(new THREE.Mesh(vg, t.alta ? this._mat('vidrioOpaco', () => new THREE.MeshStandardMaterial({ color: '#e8f1f4', transparent: true, opacity: 0.85, roughness: 0.6 })) : this._mat('vidrio', () => new THREE.MeshStandardMaterial({ color: '#9fd4ea', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2 }))), false);
        v.position.set(cx, f.abajo * h + alto / 2 + 0.06, cz);
        const marco = t.horizontal ? new THREE.BoxGeometry(L, 0.05, g + 0.02) : new THREE.BoxGeometry(g + 0.02, 0.05, L);
        for (const yy of [f.abajo * h + 0.06, (total - f.arriba) * h + 0.06]) { const mm = add(new THREE.Mesh(marco, this.matColor('#e5e7eb', 0.4))); mm.position.set(cx, yy, cz); }
      }
      if (t.tipo === 'puerta') {
        const alto = (total - f.arriba) * h;
        const pg = t.horizontal ? new THREE.BoxGeometry(L - 0.04, alto - 0.02, 0.04) : new THREE.BoxGeometry(0.04, alto - 0.02, L - 0.04);
        const p = add(new THREE.Mesh(pg, this.matColor('#8b5e3c', 0.6)));
        p.position.set(cx, alto / 2 + 0.06, cz);
      }
    }
    // Viga corona sobre todas las paredes
    for (const mu of proy.muros) {
      const lx = Math.abs(mu.b[0] - mu.a[0]) * Q + vc.ancho + 0.004, lz = Math.abs(mu.b[1] - mu.a[1]) * Q + vc.ancho + 0.004;
      const viga = add(new THREE.Mesh(new THREE.BoxGeometry(lx, vc.alto, lz), piezas ? this.matColor('#0f766e', 0.6) : vc.metalica ? this.matColor('#6b7785', 0.6) : this.matColor('#d9d2c4', 0.9)));
      viga.position.set((mu.a[0] + mu.b[0]) * Q / 2, (vc.abajo + vc.arriba) / 2 + 0.06, (mu.a[1] + mu.b[1]) * Q / 2);
    }
    // Recuadro metálico forrado sobre la pared exterior
    const realce = Number(cfg.realce) || 0;
    if (realce > 0 && caja) {
      const esp = espacios(res.muros), matR = this._mat('realce', () => new THREE.MeshStandardMaterial({ color: '#e7e2d8', roughness: 0.9 }));
      for (const t of res.tramos) {
        const [x, y] = t.p1; if (esp.en(x, y) >= 0 && (t.horizontal ? esp.en(x, y - 1) : esp.en(x - 1, y)) >= 0) continue;
        const L = t.largo * Q; const m = add(new THREE.Mesh(t.horizontal ? new THREE.BoxGeometry(L, realce, 0.07) : new THREE.BoxGeometry(0.07, realce, L), matR));
        m.position.set((t.p1[0] + t.p2[0]) * Q / 2, vc.arriba + realce / 2 + 0.06, (t.p1[1] + t.p2[1]) * Q / 2);
      }
    }
    // Techo principal
    this.techo = new THREE.Group(); this.techo.visible = this.verTecho;
    const matZinc = (L, F) => { const t = (piezas ? T.zinc : T.zincRojo).clone(); t.needsUpdate = true; t.repeat.set(L / 0.8, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }); };
    const plano = (pts, mat) => { const geo = new THREE.BufferGeometry().setFromPoints(pts); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
    for (const techo of (datos.cubierta?.partes || (techo0 ? [techo0] : []))) {
      const L = techo.largo, H0 = cfg.altoMuro + (Number(cfg.realce) || 0) + vc.sobre + 0.07;
      const faldones = techo.dos ? [[-techo.alero, techo.luzMuros / 2], [techo.luzMuros + techo.alero, techo.luzMuros / 2]] : [[techo.luzMuros + techo.alero, -techo.alero]];
      const altura = (sv) => H0 + (techo.dos ? Math.min(sv, techo.luzMuros - sv) : techo.luzMuros - sv) * techo.p;
      const P = (a, sv, hh) => (techo.ejeX ? new THREE.Vector3(techo.x0 - techo.alero + a, hh, techo.y0 + sv) : new THREE.Vector3(techo.x0 + sv, hh, techo.y0 - techo.alero + a));
      const mz = matZinc(L);
      // cada faldón con sus puntas: las limatesas lo recortan y las alas entran en el techo principal
      for (const f of techo.faldonesP) {
        const larga = Boolean(f.u[0]) === techo.ejeX, tope = Math.min(f.run, f.largo / 2), V = (s, d) => { const x = f.o[0] + f.u[0] * s + f.n[0] * d, y = f.o[1] + f.u[1] * s + f.n[1] * d; return new THREE.Vector3(x, H0 + f.z(x, y), y); };
        const r0 = !larga || techo.h0 ? tope : 0, r1 = !larga || techo.h1 ? tope : 0;
        this.techo.add(plano([V(0, 0), V(f.largo, 0), V(f.largo - r1, f.run), V(0, 0), V(f.largo - r1, f.run), V(r0, f.run)], mz));
      }
      // culatas (triángulos sobre las paredes)
      if (techo.dos && !techo.cuatro) {
        const deLosetas = (datos.estructura?.culatas || []).some((c) => c.tipo === 'losetas' || c.tipo === 'bloque');
        const mc = deLosetas ? this._mat('culataL', () => new THREE.MeshStandardMaterial({ map: T.concreto, color: '#d9d4ca', side: THREE.DoubleSide, roughness: 0.9 })) : this._mat('culata', () => new THREE.MeshStandardMaterial({ color: '#b8bec6', metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }));
        for (const [k, a] of [techo.alero, L - techo.alero].entries()) if (techo.union !== k) this.techo.add(plano([P(a, 0, H0 - 0.11), P(a, techo.luzMuros, H0 - 0.11), P(a, techo.luzMuros / 2, altura(techo.luzMuros / 2)), P(a, 0, cfg.altoMuro + 0.06), P(a, techo.luzMuros / 2, altura(techo.luzMuros / 2)), P(a, 0, H0 - 0.11)], mc));
      }
    }
    // Estructura del techo (se ve desde adentro): perlines, vigas, medias vigas, limatesas y limahoyas
    if (datos.cubierta?.armado) {
      const A = datos.cubierta.armado, H0 = cfg.altoMuro + (Number(cfg.realce) || 0) + vc.sobre + 0.07;
      const barra = (a, b, baja, alto, ancho, color) => {
        const va = new THREE.Vector3(a[0], H0 + A.altura(...a) - baja, a[1]), vb = new THREE.Vector3(b[0], H0 + A.altura(...b) - baja, b[1]), L = va.distanceTo(vb);
        if (!(L > 0.05)) return;
        const x = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, L), this.matColor(color, 0.5)); x.position.copy(va).add(vb).multiplyScalar(0.5); x.lookAt(vb); this.techo.add(x);
      };
      for (const q of A.perlines) barra(q.a, q.b, 0.06, 0.1, 0.05, '#3b82f6');
      for (const q of [...A.medias, ...A.quiebres.filter((x) => x.clase !== 'cumbrera')]) barra(q.a, q.b, 0.17, 0.1, 0.1, '#64748b');
      for (const v of A.vigas) if (Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1]) > 0.1) { if (techo0?.dos) { barra(v.a, v.medio, 0.17, 0.1, 0.1, '#475569'); barra(v.medio, v.b, 0.17, 0.1, 0.1, '#475569'); } else barra(v.a, v.b, 0.17, 0.1, 0.1, '#475569'); }
    }
    // Terrazas
    for (const t of proy.terrazas || []) {
      const r = normRect(t), tt = techoTerraza(t, caja, cfg);
      const w = (r.x1 - r.x0) * Q, d = (r.y1 - r.y0) * Q, cx = (r.x0 + r.x1) * Q / 2, cz = (r.y0 + r.y1) * Q / 2;
      const losa = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), this._mat('losaT', () => new THREE.MeshStandardMaterial({ map: T.concreto, color: '#d8cfc0', roughness: 0.9 }))), false);
      losa.position.set(cx, 0.0, cz);
      const alturaEn = (x, z) => { const dist = tt.lado === 'N' ? z - r.y0 * Q : tt.lado === 'S' ? r.y1 * Q - z : tt.lado === 'O' ? x - r.x0 * Q : r.x1 * Q - x; return tt.hAlto - dist * tt.p; };
      for (const p of postesTerraza(t, proy.muros)) {
        const x = p[0] * Q, z = p[1] * Q, hh = alturaEn(x, z);
        const m = add(new THREE.Mesh(new THREE.BoxGeometry(0.15, hh, 0.15), matCol)); m.position.set(x, hh / 2, z);
      }
      const esq = [[r.x0 * Q, r.y0 * Q], [r.x1 * Q, r.y0 * Q], [r.x1 * Q, r.y1 * Q], [r.x0 * Q, r.y1 * Q]].map(([x, z]) => new THREE.Vector3(x, alturaEn(x, z) + 0.12, z));
      this.techo.add(plano([esq[0], esq[1], esq[2], esq[0], esq[2], esq[3]], matZinc(tt.largo)));
    }
    this.grupo.add(this.techo);
    // Muro perimetral de losetas alrededor del lote
    if (proy.lote && Number(cfg.muroPerimetral)) {
      const l = normRect(proy.lote), hP = Number(cfg.altoPerimetral) || 2, pw = Number(cfg.portonAncho) || 3;
      const X0 = l.x0 * Q, X1 = l.x1 * Q, Z0 = l.y0 * Q, Z1 = l.y1 * Q, cx = (X0 + X1) / 2;
      const seg = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) return; const m = add(new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0) || g, hP, Math.abs(z1 - z0) || g), matLosetaReal)); m.position.set((x0 + x1) / 2, hP / 2, (z0 + z1) / 2); };
      seg(X0, Z0, X1, Z0); seg(X0, Z0, X0, Z1); seg(X1, Z0, X1, Z1); seg(X0, Z1, cx - pw / 2, Z1); seg(cx + pw / 2, Z1, X1, Z1);
      const porton = add(new THREE.Mesh(new THREE.BoxGeometry(pw, hP - 0.1, 0.04), this.matColor('#334155', 0.5))); porton.position.set(cx, hP / 2, Z1);
    }
    // Muebles
    this.muebles = new THREE.Group(); this.muebles.visible = this.verMuebles;
    for (const m of proy.muebles || []) {
      const gm = new THREE.Group();
      for (const p of partes3D(m.tipo)) {
        const geo = p.f === 'caja' ? new THREE.BoxGeometry(p.w, p.h, p.d) : p.f === 'bola' ? new THREE.SphereGeometry(p.r, 16, 12) : new THREE.CylinderGeometry(p.r, p.r, p.h, 20);
        const mat = p.alfa ? this._mat('t' + p.color + p.alfa, () => new THREE.MeshStandardMaterial({ color: p.color, transparent: true, opacity: p.alfa, roughness: 0.1 })) : this.matColor(p.color, 0.75);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = !p.alfa; mesh.receiveShadow = true;
        const medio = p.f === 'bola' || p.acostado || p.deLado ? p.r : p.h / 2;
        mesh.position.set(p.x, p.y + medio, p.z);
        if (p.acostado) mesh.rotation.x = Math.PI / 2;
        if (p.deLado) mesh.rotation.z = Math.PI / 2;
        if (p.largo) mesh.scale.z = p.largo;
        gm.add(mesh);
      }
      gm.position.set(m.x * Q, 0.06, m.y * Q);
      gm.rotation.y = -((m.rot || 0) * Math.PI) / 180;
      this.muebles.add(gm);
    }
    this.grupo.add(this.muebles);
    if (caja) {
      const cx = (caja.minX + caja.maxX) * Q / 2, cz = (caja.minY + caja.maxY) * Q / 2;
      this.sol.position.set(cx + 14, 24, cz + 16); this.sol.target.position.set(cx, 0, cz);
      if (primeraVez) {
        const r = Math.max(caja.ancho, caja.fondo);
        this.camera.position.set(cx + r * 0.75, r * 0.65, cz + r * 1.25);
        this.controls.target.set(cx, 1.0, cz); this.controls.update();
      }
    }
  }
}

// Imagen 3D sin mostrar en pantalla (para la cotización)
export async function imagen3D(datos, ancho = 1400, alto = 800, tipo = 'image/png') {
  const div = document.createElement('div');
  Object.assign(div.style, { position: 'fixed', left: '-10000px', top: '0', width: ancho + 'px', height: alto + 'px' });
  document.body.appendChild(div);
  const v = new Vista3D(div, { preservar: true });
  v.visible = true; v._tam(); v.construir(datos, true);
  const r = Math.max(datos.res.caja.ancho, datos.res.caja.fondo);
  const cx = (datos.res.caja.minX + datos.res.caja.maxX) * Q / 2, cz = (datos.res.caja.minY + datos.res.caja.maxY) * Q / 2;
  v.camera.position.set(cx + r * 0.85, r * 0.55, cz + r * 1.15); v.controls.target.set(cx, 1.2, cz); v.controls.update();
  await new Promise((ok) => setTimeout(ok, 150));
  const url = v.captura(tipo);
  v.visible = false; v.renderer.dispose(); div.remove();
  return url;
}
