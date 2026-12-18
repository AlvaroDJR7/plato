// Lista de la compra compartida (en tiempo real) y despensa
import {
  sb, E, render, esc, num, miles, dec, icono, barraTabs, pulsado, avisoFlotante, aviso, norm,
  cargarRecetas, SUPERS, SECCIONES, nombreDe, hoyISO, lunesDe, buscarLocal
} from './comun.js';
import { cargarPlan } from './plan.js';

let canal = null;
export async function cargarCompra() {
  await cargarRecetas();
  const [{ data: items, error }, { data: desp, error: e2 }] = await Promise.all([
    sb.from('lista_compra').select('*').order('seccion').order('nombre'),
    sb.from('despensa').select('*')
  ]);
  if (error || e2) throw error || e2;
  E.compra = items; E.despensa = desp;
  if (!canal) {
    // Lo que marque uno aparece al momento en el móvil del otro
    canal = sb.channel('compra-hogar')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lista_compra' }, async () => {
        const { data } = await sb.from('lista_compra').select('*').order('seccion').order('nombre');
        if (data) { E.compra = data; if (E.vista === 'compra') render(); }
      })
      .subscribe();
  }
}

// Cantidad legible para la compra
export function cantidadLegible(a, g) {
  const u = a?.unidades || {};
  const nombre = norm(a?.nombre);
  if (u.ud) return `${Math.max(1, Math.ceil(g / u.ud - 0.15))} ${Math.ceil(g / u.ud - 0.15) > 1 ? 'uds' : 'ud'}`;
  if (u.bote) return `${Math.max(1, Math.ceil(g / u.bote))} ${Math.ceil(g / u.bote) > 1 ? 'botes' : 'bote'}`;
  if (u.lata) return `${Math.max(1, Math.ceil(g / u.lata))} ${Math.ceil(g / u.lata) > 1 ? 'latas' : 'lata'}`;
  if (/^(leche|bebida|caldo|kefir)/.test(nombre)) return g >= 1000 ? `${dec(Math.ceil(g / 100) / 10)} L` : `${redondeaA(g, 50)} ml`;
  return g >= 1000 ? `${dec(Math.ceil(g / 100) / 10)} kg` : `${redondeaA(g, g < 100 ? 5 : 25)} g`;
}
const redondeaA = (g, a) => Math.max(a, Math.ceil(g / a) * a);

// Junta los ingredientes del plan de la semana, resta la despensa y rehace la lista
export async function generarDesdePlan() {
  await cargarRecetas();
  const lunes = lunesDe(hoyISO());
  if (!E.plan || E.semana !== lunes) await cargarPlan(lunes);
  if (!E.plan) throw new Error('No hay plan para esta semana.');
  const desde = hoyISO();
  const totales = new Map();
  for (const c of E.plan.comidas) {
    if (!c.receta_id || c.dia < desde) continue;
    const r = E.recetas.get(c.receta_id); if (!r) continue;
    const rac = c.raciones.reduce((s, x) => s + Number(x.factor), 0);
    const k = rac / Number(r.raciones);
    for (const i of r.ingredientes) totales.set(i.alimento_id, (totales.get(i.alimento_id) || 0) + Number(i.gramos) * k);
  }
  // Resta lo que hay en casa y descuenta de la despensa lo que se va a usar
  const { data: desp } = await sb.from('despensa').select('*');
  const cambiosDesp = [];
  for (const d of desp || []) {
    const necesita = totales.get(d.alimento_id); if (!necesita) continue;
    const usa = Math.min(necesita, Number(d.gramos));
    totales.set(d.alimento_id, necesita - usa);
    cambiosDesp.push({ ...d, gramos: Number(d.gramos) - usa });
  }
  const supers = E.hogar?.supermercados?.length ? E.hogar.supermercados : ['mercadona'];
  const filas = [];
  for (const [id, g] of totales) {
    if (g < 5) continue;
    const a = E.alimentos.get(id); if (!a || norm(a.nombre) === 'sal') continue;
    filas.push({ hogar_id: E.hogar.id, plan_id: E.plan.id, alimento_id: id, nombre: a.nombre, cantidad: cantidadLegible(a, g), gramos: Math.round(g), supermercado: supers[0], seccion: a.seccion || 'otros' });
  }
  // Mantiene en qué súper puso cada cosa la vez anterior
  const previos = new Map(E.compra.filter((x) => x.plan_id === E.plan.id).map((x) => [x.alimento_id, x.supermercado]));
  filas.forEach((f) => { if (previos.has(f.alimento_id)) f.supermercado = previos.get(f.alimento_id); });

  const { error } = await sb.from('lista_compra').delete().eq('plan_id', E.plan.id); if (error) throw error;
  if (filas.length) { const { error: e2 } = await sb.from('lista_compra').insert(filas); if (e2) throw e2; }
  for (const d of cambiosDesp) {
    if (d.gramos <= 1) await sb.from('despensa').delete().eq('hogar_id', d.hogar_id).eq('alimento_id', d.alimento_id);
    else await sb.from('despensa').update({ gramos: d.gramos }).eq('hogar_id', d.hogar_id).eq('alimento_id', d.alimento_id);
  }
  await cargarCompra();
  return filas.length;
}

function vistaCompra() {
  const supers = E.hogar?.supermercados?.length ? E.hogar.supermercados : ['mercadona'];
  const tienda = E.f.tienda || 'todo';
  const items = E.compra.filter((x) => tienda === 'todo' || x.supermercado === tienda);
  const pendientes = items.filter((x) => !x.comprado).length;
  const quien = (id) => E.perfiles.find((p) => p.id === id)?.nombre || '';
  const grupos = SECCIONES.map(([k, n]) => [n, items.filter((x) => (x.seccion || 'otros') === k)]).filter(([, l]) => l.length);
  const abierto = E.f.abierto;
  return `<div class="pantalla con-barra">
    <div class="cabecera"><div><p class="fecha">${pendientes} por comprar</p><h1>Compra</h1></div>
      <span class="pastilla" style="background:var(--verde-claro);color:var(--verde-osc)">● Compartida</span></div>
    <div class="segmento">${[['todo', 'Todo'], ...supers.map((s) => [s, nombreDe(SUPERS, s)])].map(([k, n]) => `<button type="button" data-a="f-set" data-c="tienda" data-v="${k}" ${pulsado(tienda === k)}>${esc(n)}</button>`).join('')}</div>
    <div class="par">
      <button type="button" class="boton peq" data-a="compra-generar">Generar desde el plan</button>
      <button type="button" class="boton sec peq" data-a="compra-limpiar">Quitar lo comprado</button>
    </div>
    <form class="chip-input" data-form="compra-anadir"><span class="caja"><input data-f="nuevo" value="${esc(E.f.nuevo || '')}" placeholder="Añadir algo a la lista" aria-label="Añadir producto"></span><button class="boton sec peq" style="width:auto">Añadir</button></form>
    ${grupos.map(([n, l]) => `<div class="lista"><p class="seccion-tit">${esc(n)}</p>${l.map((x) => `
      <div class="item-compra">
        <label class="item-principal"><input type="checkbox" data-a="compra-marcar" data-v="${x.id}" ${x.comprado ? 'checked' : ''}>
          <span class="t" style="${x.comprado ? 'text-decoration:line-through;color:var(--gris)' : ''}">${esc(x.nombre)}${x.comprado && x.comprado_por && x.comprado_por !== E.uid ? `<span class="nota"> · lo cogió ${esc(quien(x.comprado_por))}</span>` : ''}</span>
          <b class="cant">${esc(x.cantidad)}</b></label>
        <button type="button" class="icono-btn" data-a="f-set" data-c="abierto" data-v="${abierto === x.id ? '' : x.id}" aria-label="Opciones de ${esc(x.nombre)}" aria-expanded="${abierto === x.id}">⋯</button>
      </div>
      ${abierto === x.id ? `<div class="opciones-item">
        <label class="campo"><span>Comprar en</span><select class="caja" data-a="compra-super" data-v="${x.id}">${supers.map((s) => `<option value="${s}" ${x.supermercado === s ? 'selected' : ''}>${esc(nombreDe(SUPERS, s))}</option>`).join('')}</select></label>
        <div class="par">${x.alimento_id && x.gramos ? `<button type="button" class="boton sec peq" data-a="compra-casa" data-v="${x.id}">Ya lo tengo en casa</button>` : ''}
        <button type="button" class="boton sec peq rojo-txt" data-a="compra-borrar" data-v="${x.id}">Quitar</button></div>
      </div>` : ''}`).join('')}</div>`).join('') || `<div class="tarjeta"><p class="texto">La lista está vacía. Genérala desde el plan de la semana o añade cosas a mano.</p></div>`}
    <details class="tarjeta"><summary><b>Despensa</b> <span class="nota">· lo que tenéis en casa (${E.despensa.length})</span></summary>
      <p class="nota" style="margin:8px 0">Al generar la lista, se descuenta lo que haya aquí. Añade cosas con «Ya lo tengo en casa».</p>
      ${E.despensa.map((d) => { const a = E.alimentos.get(d.alimento_id); return `<div class="fila-sim"><span>${esc(a?.nombre || '')}</span><span>${miles(d.gramos)} g <button type="button" class="icono-btn" data-a="despensa-quitar" data-v="${d.alimento_id}" aria-label="Quitar ${esc(a?.nombre || '')} de la despensa">${icono.borrar}</button></span></div>`; }).join('')}
    </details>
  </div>${barraTabs('compra')}${avisoFlotante()}`;
}

export const vistas = { compra: vistaCompra };
export const entrar = { compra: async () => { E.f = { tienda: E.f?.tienda || 'todo' }; await cargarCompra(); } };

const item = (id) => E.compra.find((x) => x.id === id);
export const acciones = {
  'compra-generar': async () => {
    if (E.compra.some((x) => x.plan_id && x.comprado) && !confirm('Se rehará la lista del plan (lo añadido a mano se mantiene). ¿Seguir?')) return;
    aviso('Preparando la lista…');
    try { const n = await generarDesdePlan(); E.vista = 'compra'; E.f = { tienda: 'todo' }; aviso(`Lista lista: ${n} productos para lo que queda de semana`); }
    catch (e) { aviso('No se ha podido generar: ' + e.message); }
  },
  'compra-limpiar': async () => {
    const ids = E.compra.filter((x) => x.comprado).map((x) => x.id); if (!ids.length) return;
    const { error } = await sb.from('lista_compra').delete().in('id', ids);
    if (error) return aviso('No se ha podido quitar.');
    E.compra = E.compra.filter((x) => !x.comprado); render();
  },
  'compra-borrar': async (el) => {
    const { error } = await sb.from('lista_compra').delete().eq('id', el.dataset.v);
    if (error) return aviso('No se ha podido quitar.');
    E.compra = E.compra.filter((x) => x.id !== el.dataset.v); E.f.abierto = ''; render();
  },
  'compra-casa': async (el) => {
    const x = item(el.dataset.v);
    const ya = E.despensa.find((d) => d.alimento_id === x.alimento_id);
    const { error } = await sb.from('despensa').upsert({ hogar_id: E.hogar.id, alimento_id: x.alimento_id, gramos: Number(x.gramos) + Number(ya?.gramos || 0) }, { onConflict: 'hogar_id,alimento_id' });
    if (error) return aviso('No se ha podido guardar en la despensa.');
    await sb.from('lista_compra').delete().eq('id', x.id);
    E.f.abierto = ''; await cargarCompra(); aviso(`${x.nombre}: a la despensa`);
  },
  'despensa-quitar': async (el) => {
    const { error } = await sb.from('despensa').delete().eq('hogar_id', E.hogar.id).eq('alimento_id', el.dataset.v);
    if (error) return aviso('No se ha podido quitar.');
    E.despensa = E.despensa.filter((d) => d.alimento_id !== el.dataset.v); render();
  }
};

export const cambios = {
  'compra-marcar': async (el) => {
    const x = item(el.dataset.v); const v = el.checked;
    Object.assign(x, { comprado: v, comprado_por: v ? E.uid : null }); render();
    const { error } = await sb.from('lista_compra').update({ comprado: v, comprado_por: v ? E.uid : null, comprado_en: v ? new Date().toISOString() : null }).eq('id', x.id);
    if (error) { x.comprado = !v; render(); aviso('No se ha podido guardar.'); }
  },
  'compra-super': async (el) => {
    const x = item(el.dataset.v); x.supermercado = el.value;
    const { error } = await sb.from('lista_compra').update({ supermercado: el.value }).eq('id', x.id);
    if (error) aviso('No se ha podido cambiar.'); else { E.f.abierto = ''; render(); }
  }
};

export const formularios = {
  'compra-anadir': async () => {
    const texto = (E.f.nuevo || '').trim(); if (!texto) return;
    const m = texto.match(/^(.*?)(?:\s+(\d+(?:[.,]\d+)?\s*(?:g|kg|uds?|l|ml|latas?|botes?|paquetes?)?))?$/i);
    const nombre = (m?.[1] || texto).trim(); const cantidad = (m?.[2] || '').trim();
    const a = buscarLocal(nombre, 1)[0];
    const supers = E.hogar?.supermercados?.length ? E.hogar.supermercados : ['mercadona'];
    const tienda = E.f.tienda && E.f.tienda !== 'todo' ? E.f.tienda : supers[0];
    const { error } = await sb.from('lista_compra').insert({ hogar_id: E.hogar.id, nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), cantidad: cantidad || '—', supermercado: tienda, seccion: a && norm(a.nombre).startsWith(norm(nombre)) ? a.seccion : 'otros' });
    if (error) return aviso('No se ha podido añadir.');
    E.f.nuevo = ''; await cargarCompra(); render();
    document.querySelector('[data-f="nuevo"]')?.focus();
  }
};
