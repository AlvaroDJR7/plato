// Hoy: comidas del día y registro de lo que se come
import {
  sb, E, render, esc, num, miles, dec, icono, barraTabs, pulsado, avisoFlotante, aviso, inicial,
  cargarAlimentos, nutrReceta, nutrAlimento, COMIDAS, nombreDe, hoyISO, lunesDe, diaLargo, raciones,
  buscarLocal, buscarEnvasados, guardarEnvasado, productoPorCodigo, buscarAlimentoPorNombre, crearAlimento, ia, fotoABase64, REPARTO
} from './comun.js';
import { cargarPlan } from './plan.js';
import { abrirReceta } from './recetas.js';

export async function cargarHoy() {
  await cargarAlimentos();
  const hoy = hoyISO();
  if (!E.plan || E.semana !== lunesDe(hoy)) await cargarPlan(lunesDe(hoy));
  const { data, error } = await sb.from('registros').select('*').eq('dia', hoy).order('creado');
  if (error) throw error;
  E.registrosHoy = data;
}

const momentoAhora = () => {
  const h = new Date().getHours(); const ms = (E.hogar?.comidas || []);
  const m = h < 11 ? 'desayuno' : h < 12.5 ? 'media_manana' : h < 17 ? 'comida' : h < 20 ? 'merienda' : 'cena';
  return ms.includes(m) ? m : (ms.includes('comida') ? 'comida' : ms[0] || 'otro');
};

function anillo(valor, meta, color) {
  const C = 314.2; const pct = meta ? Math.min(valor / meta, 1) : 0;
  return `<div class="anillo"><svg width="116" height="116" viewBox="0 0 116 116" role="img" aria-label="${miles(valor)} de ${miles(meta)} kcal">
    <circle cx="58" cy="58" r="50" fill="none" stroke="var(--pista)" stroke-width="11"/>
    <circle cx="58" cy="58" r="50" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}" transform="rotate(-90 58 58)"/></svg>
    <div class="centro"><b>${miles(valor)}</b><span>de ${miles(meta)} kcal</span></div></div>`;
}

function vistaHoy() {
  const hoy = hoyISO();
  const p = E.perfiles.find((x) => x.id === E.verPersona) || E.perfil;
  const yo = E.perfil; const soyYo = p.id === E.uid;
  const color = p.color || 'var(--azul)';
  const regs = E.registrosHoy.filter((r) => r.perfil_id === p.id);
  const tot = regs.reduce((t, r) => ({ kcal: t.kcal + Number(r.kcal), proteina: t.proteina + Number(r.proteina), hidratos: t.hidratos + Number(r.hidratos), grasas: t.grasas + Number(r.grasas) }), { kcal: 0, proteina: 0, hidratos: 0, grasas: 0 });
  const comidas = E.plan ? E.plan.comidas.filter((c) => c.dia === hoy) : [];
  const quedan = (p.kcal || 0) - tot.kcal;
  const extra = regs.filter((r) => !r.comida_id);
  return `<div class="pantalla con-barra">
    <div class="cabecera">
      <div><p class="fecha">${esc(diaLargo(hoy))}</p><h1>Hoy</h1></div>
      <div style="display:flex;gap:8px;align-items:center">
        <button type="button" class="avatar" data-a="ir" data-v="progreso" aria-label="Progreso" style="background:var(--tarjeta);color:var(--verde);border:1px solid var(--linea)">${icono.progreso}</button>
        <button type="button" class="avatar" data-a="ir" data-v="perfil" aria-label="Perfil" style="background:var(--azul-claro);color:${esc(yo.color)}">${esc(inicial(yo.nombre))}</button>
      </div>
    </div>
    ${E.perfiles.length > 1 ? `<div class="segmento">${E.perfiles.map((x) => `<button type="button" data-a="persona" data-v="${x.id}" ${pulsado(x.id === E.verPersona)} style="${x.id === E.verPersona ? `color:${esc(x.color)}` : ''}">${esc(x.nombre)}</button>`).join('')}</div>` : ''}
    ${p.configurado ? `
    <div class="tarjeta resumen">
      ${anillo(tot.kcal, p.kcal, color)}
      <div class="barras">
        <p class="texto">${quedan >= 0 ? `Quedan <b style="color:var(--tinta)">${miles(quedan)} kcal</b>` : `<b style="color:var(--tinta)">${miles(-quedan)} kcal</b> por encima`}</p>
        ${[['Proteína', tot.proteina, p.proteina_g], ['Hidratos', tot.hidratos, p.hidratos_g], ['Grasas', tot.grasas, p.grasas_g]].map(([n, v, g]) => `<div><div class="barra-t"><b>${n}</b><span>${Math.round(v)} / ${g} g</span></div><div class="barra"><div style="width:${Math.min(100, (v / g) * 100)}%;background:${color}"></div></div></div>`).join('')}
      </div>
    </div>` : `<div class="tarjeta"><p class="texto"><b>${esc(p.nombre)}</b> todavía no ha hecho su configuración inicial.</p></div>`}
    ${soyYo ? `<button type="button" class="boton" data-a="registrar-abrir">${icono.mas} Registrar algo fuera del plan</button>` : ''}
    ${!E.plan ? `<div class="tarjeta"><p class="texto">No hay plan para esta semana.</p><button type="button" class="boton sec" data-a="ir" data-v="plan" style="margin-top:10px">Ir al plan</button></div>` : ''}
    ${comidas.map((c) => {
      const r = c.receta_id ? E.recetas.get(c.receta_id) : null;
      const rac = c.raciones.find((x) => x.perfil_id === p.id);
      const hecho = regs.some((x) => x.comida_id === c.id);
      const n = r && rac ? nutrReceta(r) : null;
      const pesoFinal = num(r?.peso_final_g);
      return `<div class="tarjeta comida-hoy">
        ${r && rac && soyYo ? `<button type="button" class="check ${hecho ? 'hecho' : ''}" data-a="hoy-marcar" data-v="${c.id}" aria-label="${hecho ? 'Desmarcar' : 'Marcar como comido'}: ${esc(r.titulo)}">${hecho ? icono.ok : ''}</button>` : `<span class="check ${hecho ? 'hecho' : ''}" aria-hidden="true">${hecho ? icono.ok : ''}</span>`}
        <div style="flex:1;min-width:0">
          <p class="fecha">${esc(nombreDe(COMIDAS, c.momento))}</p>
          ${r ? `<button type="button" class="enlace-titulo" data-a="hoy-receta" data-v="${c.id}">${esc(r.titulo)}</button>` : `<b>${c.fuera ? 'Coméis fuera' : 'Sin receta'}</b>`}
          ${n ? `<p class="porcion" style="color:${esc(color)}">${raciones(rac.factor)}${pesoFinal ? ` · ${miles(pesoFinal / Number(r.raciones) * rac.factor)} g` : ''} · ${miles(n.kcal * rac.factor)} kcal</p>` : ''}
        </div>
        ${c.de_batch ? '<span class="pastilla batch">Batch</span>' : ''}
      </div>`;
    }).join('')}
    ${extra.length ? `<p class="etiqueta">Fuera del plan</p><div class="lista">${extra.map((r) => `<div class="fila-sim"><span>${esc(r.descripcion)}${r.gramos ? ` · ${miles(r.gramos)} g` : ''}<br><span class="nota">${esc(nombreDe(COMIDAS, r.momento) || 'Otro')} · ${miles(r.kcal)} kcal</span></span>${soyYo ? `<button type="button" class="icono-btn" data-a="hoy-borrar" data-v="${r.id}" aria-label="Borrar ${esc(r.descripcion)}">${icono.borrar}</button>` : ''}</div>`).join('')}</div>` : ''}
  </div>${barraTabs('hoy')}${avisoFlotante()}`;
}

// ---------------------------------------------------------------- registrar
const METODOS = [['bascula', 'Báscula', 'Peso exacto'], ['codigo', 'Código', 'Envasados'], ['foto', 'Foto', 'Con IA'], ['texto', 'Texto', 'Con IA']];

function vistaRegistrar() {
  const f = E.f; const m = f.metodo;
  const sel = f.sel; const g = num(f.gramos) || 0;
  const momentos = [...(E.hogar?.comidas || []), 'otro'];
  return `<div class="pantalla">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <button type="button" class="atras" data-a="registrar-cerrar">${icono.atras} Hoy</button>
    </div>
    <h1>Registrar</h1>
    <div class="metodos">${METODOS.map(([k, t, s]) => `<button type="button" class="opcion" data-a="f-set" data-c="metodo" data-v="${k}" ${pulsado(m === k)}><b>${t}</b><span>${s}</span></button>`).join('')}</div>
    <label class="campo"><span>Comida</span><select data-f="momento" class="caja">${momentos.map((x) => `<option value="${x}" ${f.momento === x ? 'selected' : ''}>${x === 'otro' ? 'Otro momento' : esc(nombreDe(COMIDAS, x))}</option>`).join('')}</select></label>

    ${(m === 'bascula' || m === 'codigo') && !sel ? (m === 'bascula' ? `
      <form class="chip-input" data-form="reg-buscar"><span class="caja"><input data-f="busca" type="search" value="${esc(f.busca || '')}" placeholder="Buscar alimento" aria-label="Buscar alimento"></span><button class="boton sec peq" style="width:auto">Buscar</button></form>
      ${f.buscado ? `<div class="lista">${(f.resultados || []).map((a) => `<button type="button" class="fila" data-a="reg-elegir" data-v="${a.id}"><span class="t"><b>${esc(a.nombre)}</b><span>${a.marca ? esc(a.marca) + ' · ' : ''}${miles(a.kcal)} kcal / 100 g</span></span>${icono.flecha}</button>`).join('')}
        ${(f.envasados || []).map((a, k) => `<button type="button" class="fila" data-a="reg-envasado" data-v="${k}"><span class="t"><b>${esc(a.nombre)}</b><span>${a.marca ? esc(a.marca) + ' · ' : ''}${miles(a.kcal)} kcal / 100 g · envasado</span></span>${icono.flecha}</button>`).join('')}
        <div class="par" style="padding:8px 0"><button type="button" class="boton sec peq" data-a="reg-buscar-off">Buscar envasados</button><button type="button" class="boton sec peq" data-a="reg-estimar">${icono.chispa} Estimar con IA</button></div></div>` : ''}`
    : `
      ${f.escaneando ? `<div class="lector"><video id="lector-video" playsinline muted></video><div class="marco"></div></div>
        <button type="button" class="boton sec" data-a="reg-parar">Parar la cámara</button>`
      : `<button type="button" class="boton" data-a="reg-escanear">Escanear código de barras</button>`}
      <form class="chip-input" data-form="reg-codigo"><span class="caja"><input data-f="codigo" inputmode="numeric" value="${esc(f.codigo || '')}" placeholder="O escribe el número del código" aria-label="Número del código de barras"></span><button class="boton sec peq" style="width:auto">Buscar</button></form>
      <p class="nota">Los datos de los envasados vienen de Open Food Facts. Si no aparece, búscalo por nombre en Báscula.</p>`) : ''}

    ${sel ? `<div class="tarjeta" style="display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;justify-content:space-between;gap:10px">
        <div><b>${esc(sel.nombre)}</b><p class="nota">${sel.marca ? esc(sel.marca) + ' · ' : ''}${miles(sel.kcal)} kcal / 100 g${sel.origen === 'ia' ? ' · estimado' : ''}</p></div>
        <b style="font-size:18px">${miles(nutrAlimento(sel, g).kcal)} kcal</b>
      </div>
      ${(sel.alergenos || []).length ? `<p class="nota">Alérgenos: ${sel.alergenos.join(', ')}</p>` : ''}
      <div class="contador"><button type="button" data-a="reg-gramos" data-v="-10" aria-label="Restar 10 gramos">−</button>
        <label class="caja" style="flex:1"><span class="solo-lectores">Gramos</span><input data-f="gramos" inputmode="decimal" value="${esc(f.gramos)}" style="text-align:center;font-size:22px"><span class="ud">g</span></label>
        <button type="button" data-a="reg-gramos" data-v="10" aria-label="Sumar 10 gramos">+</button></div>
      ${Object.entries(sel.unidades || {}).length ? `<div class="chips">${Object.entries(sel.unidades).map(([u, gr]) => `<button type="button" class="chip" data-a="f-set" data-c="gramos" data-v="${gr}">1 ${esc(u)} (${gr} g)</button>`).join('')}</div>` : ''}
      <button type="button" class="boton texto-btn peq" data-a="reg-otro">Elegir otro alimento</button>
    </div>` : ''}

    ${m === 'foto' ? `
      <label class="boton" style="display:flex;align-items:center;justify-content:center">${f.cargando ? 'Analizando la foto…' : 'Hacer o elegir una foto'}<input type="file" accept="image/*" capture="environment" data-a="reg-foto" class="solo-lectores"></label>
      <p class="nota">El asistente reconoce los alimentos y estima los gramos. Revísalos antes de guardar: con la báscula es más preciso.</p>` : ''}
    ${m === 'texto' ? `
      <form data-form="reg-texto" style="display:flex;flex-direction:column;gap:10px">
        <label class="campo"><span>¿Qué has comido?</span><textarea data-f="texto" rows="3" placeholder="Un plátano y un puñado de almendras">${esc(f.texto || '')}</textarea></label>
        <button class="boton" ${f.cargando ? 'disabled' : ''}>${f.cargando ? 'Pensando…' : 'Calcular'}</button>
      </form>` : ''}
    ${(m === 'foto' || m === 'texto') && f.items?.length ? `<div class="tarjeta" style="display:flex;flex-direction:column;gap:8px">
      <p class="etiqueta" style="margin:0">Revisa los gramos</p>
      ${f.items.map((it, k) => `<div class="fila-ing"><span class="t">${esc(it.nombre)}<br><span class="nota">${miles((num(it.kcal100) || 0) * (num(it.gramos) || 0) / 100)} kcal</span></span>
        <span class="caja mini"><input data-f="items.${k}.gramos" inputmode="decimal" value="${esc(dec(it.gramos))}" aria-label="Gramos de ${esc(it.nombre)}"><span class="ud">g</span></span>
        <button type="button" class="icono-btn" data-a="reg-item-quitar" data-v="${k}" aria-label="Quitar ${esc(it.nombre)}">${icono.borrar}</button></div>`).join('')}
      ${f.nota ? `<p class="nota">${esc(f.nota)}</p>` : ''}
    </div>` : ''}
    ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
  </div>
  ${sel || f.items?.length ? `<div class="pie"><button type="button" class="boton" data-a="reg-guardar" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Guardando…' : 'Guardar'}</button></div>` : ''}
  ${avisoFlotante()}`;
}

// ---------------------------------------------------------------- escáner
let controles = null;
async function iniciarEscaner() {
  try {
    const { BrowserMultiFormatReader } = await import('https://cdn.jsdelivr.net/npm/@zxing/browser@0.1/+esm');
    const lector = new BrowserMultiFormatReader();
    const video = document.getElementById('lector-video');
    controles = await lector.decodeFromVideoDevice(undefined, video, async (res) => {
      if (!res) return;
      pararEscaner(); E.f.escaneando = false; E.f.codigo = res.getText();
      await buscarCodigo();
    });
  } catch (e) {
    pararEscaner(); E.f.escaneando = false;
    E.error = 'No se ha podido abrir la cámara. Revisa los permisos de Safari o escribe el número del código.'; render();
  }
}
function pararEscaner() { try { controles?.stop(); } catch { /* ya parado */ } controles = null; }

async function buscarCodigo() {
  E.error = ''; render();
  try {
    const a = await productoPorCodigo(E.f.codigo);
    if (!a) { E.error = 'No encuentro ese código. Prueba a buscarlo por nombre en Báscula.'; return render(); }
    E.f.sel = a; E.f.gramos = 100; render();
  } catch (e) { E.error = 'No se ha podido buscar el código: ' + e.message; render(); }
}

async function guardarRegistro() {
  const f = E.f; E.guardando = true; E.error = ''; render();
  try {
    const filas = [];
    const base = { perfil_id: E.uid, dia: hoyISO(), momento: f.momento, metodo: f.metodo };
    if (f.sel) {
      let a = f.sel; if (!a.id) a = await guardarEnvasado(a);
      const g = num(f.gramos); if (!g || g <= 0) throw new Error('Indica los gramos.');
      const n = nutrAlimento(a, g);
      filas.push({ ...base, alimento_id: a.id, descripcion: a.nombre, gramos: g, kcal: n.kcal, proteina: n.proteina, hidratos: n.hidratos, grasas: n.grasas });
    } else {
      for (const it of f.items) {
        const g = num(it.gramos); if (!g || g <= 0) continue;
        let a = buscarAlimentoPorNombre(it.nombre);
        if (!a) a = await crearAlimento(it, 'ia');
        const n = nutrAlimento(a, g);
        filas.push({ ...base, alimento_id: a.id, descripcion: a.nombre, gramos: g, kcal: n.kcal, proteina: n.proteina, hidratos: n.hidratos, grasas: n.grasas });
      }
    }
    if (!filas.length) throw new Error('No hay nada que guardar.');
    const { error } = await sb.from('registros').insert(filas); if (error) throw error;
    E.guardando = false; await cargarHoy(); E.vista = 'hoy'; E.f = {}; aviso('Registrado');
  } catch (e) { E.guardando = false; E.error = e.message; render(); }
}

async function analizarIA(accion, datos) {
  E.f.cargando = true; E.f.items = []; E.error = ''; render();
  try {
    const d = await ia(accion, datos);
    E.f.items = (d.items || []).filter((x) => x.nombre).map((x) => ({ ...x, gramos: Math.round(num(x.gramos) || 100) }));
    E.f.nota = d.nota || '';
    if (!E.f.items.length) E.error = 'No he reconocido ningún alimento.';
  } catch (e) { E.error = 'El asistente no ha respondido: ' + e.message; }
  E.f.cargando = false; render();
}

// ---------------------------------------------------------------- registro del módulo
export const vistas = { hoy: vistaHoy, registrar: vistaRegistrar };
export const entrar = { hoy: cargarHoy };
export const despues = {
  registrar: () => { if (E.f.escaneando && !controles) iniciarEscaner(); }
};

export const acciones = {
  'registrar-abrir': async () => { await cargarAlimentos(); E.f = { metodo: 'bascula', momento: momentoAhora(), gramos: 100 }; E.error = ''; E.vista = 'registrar'; render(); scrollTo(0, 0); },
  'registrar-cerrar': () => { pararEscaner(); E.f = {}; E.error = ''; E.vista = 'hoy'; render(); },
  'hoy-receta': (el) => {
    const c = E.plan.comidas.find((x) => x.id === el.dataset.v);
    const ctx = c.raciones.map((x) => { const p = E.perfiles.find((q) => q.id === x.perfil_id); return { nombre: p?.nombre || '', color: p?.color, factor: Number(x.factor) }; });
    abrirReceta(c.receta_id, ctx);
  },
  'hoy-marcar': async (el) => {
    const c = E.plan.comidas.find((x) => x.id === el.dataset.v);
    const ya = E.registrosHoy.find((x) => x.comida_id === c.id && x.perfil_id === E.uid);
    if (ya) {
      const { error } = await sb.from('registros').delete().eq('id', ya.id);
      if (error) return aviso('No se ha podido desmarcar.');
    } else {
      const r = E.recetas.get(c.receta_id); const rac = c.raciones.find((x) => x.perfil_id === E.uid);
      const n = nutrReceta(r); const f = Number(rac.factor);
      const { error } = await sb.from('registros').insert({ perfil_id: E.uid, dia: hoyISO(), momento: c.momento, metodo: 'plan', comida_id: c.id, receta_id: r.id, descripcion: r.titulo, kcal: n.kcal * f, proteina: n.proteina * f, hidratos: n.hidratos * f, grasas: n.grasas * f });
      if (error) return aviso('No se ha podido marcar: ' + error.message);
    }
    await cargarHoy(); render();
  },
  'hoy-borrar': async (el) => {
    const { error } = await sb.from('registros').delete().eq('id', el.dataset.v);
    if (error) return aviso('No se ha podido borrar.');
    await cargarHoy(); render();
  },
  'reg-elegir': (el) => { E.f.sel = E.alimentos.get(el.dataset.v); E.f.gramos = 100; render(); },
  'reg-otro': () => { E.f.sel = null; render(); },
  'reg-gramos': (el) => { E.f.gramos = Math.max(0, (num(E.f.gramos) || 0) + Number(el.dataset.v)); render(); },
  'reg-buscar-off': async () => {
    aviso('Buscando en productos envasados…');
    try { E.f.envasados = await buscarEnvasados(E.f.busca || ''); E.aviso = ''; if (!E.f.envasados.length) aviso('No he encontrado envasados con ese nombre.'); else render(); }
    catch { aviso('No se ha podido conectar con Open Food Facts.'); }
  },
  'reg-envasado': (el) => { E.f.sel = E.f.envasados[Number(el.dataset.v)]; E.f.gramos = 100; render(); },
  'reg-estimar': async () => {
    const nombre = (E.f.busca || '').trim(); if (!nombre) return;
    E.f.metodo = 'texto'; E.f.texto = `100 g de ${nombre}`; await analizarIA('texto', { texto: E.f.texto });
  },
  'reg-escanear': () => { E.f.escaneando = true; E.error = ''; render(); },
  'reg-parar': () => { pararEscaner(); E.f.escaneando = false; render(); },
  'reg-item-quitar': (el) => { E.f.items.splice(Number(el.dataset.v), 1); render(); },
  'reg-guardar': guardarRegistro
};

export const formularios = {
  'reg-buscar': () => { E.f.resultados = buscarLocal(E.f.busca || '', 15); E.f.envasados = []; E.f.buscado = true; render(); },
  'reg-codigo': () => buscarCodigo(),
  'reg-texto': () => { const t = (E.f.texto || '').trim(); if (t) analizarIA('texto', { texto: t }); }
};

export const cambios = {
  'reg-foto': async (el) => {
    const archivo = el.files?.[0]; if (!archivo) return;
    try { const imagen = await fotoABase64(archivo); await analizarIA('foto', { imagen, mime: 'image/jpeg' }); }
    catch (e) { E.error = 'No se ha podido leer la foto: ' + e.message; E.f.cargando = false; render(); }
  }
};
