// Plan semanal: generador de menús con raciones para cada persona
import {
  sb, E, render, esc, miles, dec, icono, barraTabs, pulsado, avisoFlotante, aviso, norm,
  cargarRecetas, nutrReceta, motivoNoApta, restriccionesHogar, REPARTO, COMIDAS, nombreDe,
  hoyISO, lunesDe, sumaDias, diaCorto, diaLargo, raciones, redondea
} from './comun.js';
import { abrirReceta } from './recetas.js';

const ORDEN = COMIDAS.map((c) => c[0]);
const momentosHogar = () => ORDEN.filter((m) => (E.hogar?.comidas || ['desayuno', 'comida', 'merienda', 'cena']).includes(m));
const etiquetaDe = (m) => (m === 'media_manana' ? 'merienda' : m);
const comensales = () => E.perfiles.filter((p) => p.configurado && p.kcal);

// ---------------------------------------------------------------- carga
export async function cargarPlan(lunes) {
  await cargarRecetas();
  E.semana = lunes;
  const { data: plan, error } = await sb.from('planes').select('*').eq('semana_inicio', lunes).maybeSingle();
  if (error) throw error;
  if (!plan) { E.plan = null; return null; }
  const { data: comidas, error: e2 } = await sb.from('comidas_plan').select('*, raciones(*)').eq('plan_id', plan.id);
  if (e2) throw e2;
  comidas.sort((a, b) => a.dia.localeCompare(b.dia) || ORDEN.indexOf(a.momento) - ORDEN.indexOf(b.momento));
  E.plan = { ...plan, comidas };
  return E.plan;
}

// ---------------------------------------------------------------- raciones
// Reparte las calorías del día de cada persona entre sus comidas
function repartirDia(comidasDia) {
  const momentos = momentosHogar();
  const totalReparto = momentos.reduce((s, m) => s + (REPARTO[m] || 0.1), 0);
  const res = new Map(comidasDia.map((c) => [c, []]));
  for (const p of comensales()) {
    const con = comidasDia.filter((c) => c.receta_id && !c.fuera && E.recetas.get(c.receta_id));
    if (!con.length) continue;
    const kc = (c) => Math.max(nutrReceta(E.recetas.get(c.receta_id)).kcal, 50);
    const objetivo = (c) => p.kcal * (REPARTO[c.momento] || 0.1) / totalReparto;
    let f = con.map((c) => Math.min(3, Math.max(0.4, objetivo(c) / kc(c))));
    const meta = con.reduce((s, c) => s + objetivo(c), 0);
    const actual = con.reduce((s, c, i) => s + f[i] * kc(c), 0);
    f = f.map((x) => Math.min(3, Math.max(0.4, x * meta / actual)));
    con.forEach((c, i) => res.get(c).push({ perfil_id: p.id, factor: Math.round(Math.max(0.25, redondea(f[i], 0.05)) * 100) / 100 }));
  }
  return res;
}

// ---------------------------------------------------------------- generador
function candidatas(momento, restr) {
  return [...E.recetas.values()].filter((r) => (r.etiquetas || []).includes(etiquetaDe(momento)) && !motivoNoApta(r, restr) && r.ingredientes.length);
}
function elegir(lista, usos, evitar) {
  if (!lista.length) return null;
  const puntos = lista.map((r) => ({ r, p: (usos.get(r.id) || 0) * 10 + (evitar.has(r.id) ? 100 : 0) + (r.favorita ? -3 : 0) + Math.random() * 6 }));
  puntos.sort((a, b) => a.p - b.p);
  return puntos[0].r;
}

export function generarSemana(lunes) {
  const restr = restriccionesHogar();
  const momentos = momentosHogar();
  const dias = [...Array(7)].map((_, i) => sumaDias(lunes, i));
  const usos = new Map(); const recientes = []; // recetas de los dos últimos días
  const usar = (r) => { if (r) usos.set(r.id, (usos.get(r.id) || 0) + 1); };

  // Batch cooking: dos guisos para las comidas de lunes a viernes
  const batch = {};
  if (E.hogar?.batch_cooking && momentos.includes('comida')) {
    const aptas = candidatas('comida', restr).filter((r) => r.apta_batch);
    const a = elegir(aptas, usos, new Set()); usar(a);
    const b = elegir(aptas.filter((r) => r !== a), usos, new Set()); usar(b);
    if (a) { batch[dias[0]] = a; batch[dias[1]] = a; batch[dias[2]] = a; }
    if (b) { batch[dias[3]] = b; batch[dias[4]] = b; }
  }

  const comidas = [];
  dias.forEach((dia, i) => {
    const hoy = new Set();
    for (const m of momentos) {
      let r = null; let deBatch = false;
      if (m === 'comida' && batch[dia]) { r = batch[dia]; deBatch = true; }
      else {
        const evitar = new Set([...recientes.flat(), ...hoy]);
        r = elegir(candidatas(m, restr), usos, evitar); usar(r);
      }
      if (r) hoy.add(r.id);
      comidas.push({ dia, momento: m, receta_id: r?.id || null, de_batch: deBatch, fuera: false });
    }
    recientes.push([...hoy]); if (recientes.length > 2) recientes.shift();
  });
  // Raciones por día
  for (const dia of dias) {
    const delDia = comidas.filter((c) => c.dia === dia);
    const rep = repartirDia(delDia);
    delDia.forEach((c) => { c.raciones = rep.get(c); });
  }
  return comidas;
}

async function guardarSemana(lunes, comidas) {
  let plan = E.plan && E.plan.semana_inicio === lunes ? E.plan : null;
  if (!plan) {
    const { data, error } = await sb.from('planes').insert({ hogar_id: E.hogar.id, semana_inicio: lunes, estado: 'activo' }).select().single();
    if (error) throw error; plan = data;
  } else {
    const { error } = await sb.from('comidas_plan').delete().eq('plan_id', plan.id); if (error) throw error;
  }
  const { data: filas, error: e2 } = await sb.from('comidas_plan').insert(comidas.map((c) => ({ plan_id: plan.id, dia: c.dia, momento: c.momento, receta_id: c.receta_id, de_batch: c.de_batch, fuera: c.fuera }))).select();
  if (e2) throw e2;
  const raciones = [];
  for (const f of filas) {
    const c = comidas.find((x) => x.dia === f.dia && x.momento === f.momento);
    (c?.raciones || []).forEach((r) => raciones.push({ comida_id: f.id, ...r }));
  }
  if (raciones.length) { const { error: e3 } = await sb.from('raciones').insert(raciones); if (e3) throw e3; }
  await cargarPlan(lunes);
}

// Vuelve a calcular las raciones de un día tras un cambio
async function rehacerRacionesDia(dia) {
  const delDia = E.plan.comidas.filter((c) => c.dia === dia);
  const rep = repartirDia(delDia);
  const ids = delDia.map((c) => c.id);
  const { error } = await sb.from('raciones').delete().in('comida_id', ids); if (error) throw error;
  const filas = delDia.flatMap((c) => rep.get(c).map((r) => ({ comida_id: c.id, ...r })));
  if (filas.length) { const { error: e2 } = await sb.from('raciones').insert(filas); if (e2) throw e2; }
  await cargarPlan(E.semana);
}

async function cambiarReceta(comida, recetaId, extra = {}) {
  const { error } = await sb.from('comidas_plan').update({ receta_id: recetaId, de_batch: false, fuera: false, ...extra }).eq('id', comida.id);
  if (error) throw error;
  comida.receta_id = recetaId; Object.assign(comida, { de_batch: false, fuera: false, ...extra });
  await rehacerRacionesDia(comida.dia);
}

// ---------------------------------------------------------------- vistas
function kcalPersonaDia(dia, perfilId) {
  let t = 0;
  for (const c of E.plan.comidas.filter((x) => x.dia === dia && x.receta_id)) {
    const r = E.recetas.get(c.receta_id); const rac = c.raciones.find((x) => x.perfil_id === perfilId);
    if (r && rac) t += nutrReceta(r).kcal * rac.factor;
  }
  return t;
}

function vistaPlan() {
  const lunes = E.semana; const dias = [...Array(7)].map((_, i) => sumaDias(lunes, i));
  const dia = dias.includes(E.f.dia) ? E.f.dia : (dias.includes(hoyISO()) ? hoyISO() : dias[0]);
  const gente = comensales();
  const rango = `${new Date(lunes + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${new Date(dias[6] + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  const cab = `<div class="cabecera">
      <div><p class="fecha">Semana del ${rango}</p><h1>Plan</h1></div>
      <div style="display:flex;gap:6px">
        <button type="button" class="icono-btn caja-btn" data-a="plan-semana" data-v="-7" aria-label="Semana anterior">${icono.atras}</button>
        <button type="button" class="icono-btn caja-btn" data-a="plan-semana" data-v="7" aria-label="Semana siguiente" style="transform:scaleX(-1)">${icono.atras}</button>
      </div></div>`;
  if (!gente.length) return `<div class="pantalla con-barra">${cab}<div class="tarjeta"><p class="texto">Termina tu configuración inicial para poder generar un plan.</p></div></div>${barraTabs('plan')}`;
  if (!E.plan) {
    return `<div class="pantalla con-barra">${cab}
      <div class="tarjeta" style="display:flex;flex-direction:column;gap:12px">
        <h2 style="margin:0">Aún no hay plan para esta semana</h2>
        <p class="texto">La app elegirá recetas aptas para los dos, ${E.hogar?.batch_cooking ? 'con dos guisos de batch cooking para las comidas de diario, ' : ''}y calculará la ración de cada uno para que cuadréis con vuestras calorías.</p>
        <button type="button" class="boton" data-a="plan-generar" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Generando…' : 'Generar plan'}</button>
      </div></div>${barraTabs('plan')}${avisoFlotante()}`;
  }
  const delDia = E.plan.comidas.filter((c) => c.dia === dia);
  const batchRecetas = [...new Set(E.plan.comidas.filter((c) => c.de_batch && c.receta_id).map((c) => c.receta_id))];
  return `<div class="pantalla con-barra">${cab}
    <div class="dias">${dias.map((d) => `<button type="button" data-a="f-set" data-c="dia" data-v="${d}" ${pulsado(d === dia)} aria-label="${esc(diaLargo(d))}"><span>${diaCorto(d).charAt(0).toUpperCase()}</span><b>${Number(d.slice(8))}</b></button>`).join('')}</div>
    <div class="leyenda">${gente.map((p) => `<span><i style="background:${esc(p.color)}"></i>${esc(p.nombre)}</span>`).join('')}<span style="margin-left:auto">raciones de la receta</span></div>
    ${delDia.map((c) => {
      const r = c.receta_id ? E.recetas.get(c.receta_id) : null;
      return `<div class="tarjeta comida">
        <div class="comida-cab">
          <div style="flex:1;min-width:0"><p class="fecha">${esc(nombreDe(COMIDAS, c.momento))}</p>
            ${r ? `<button type="button" class="enlace-titulo" data-a="plan-receta" data-v="${c.id}">${esc(r.titulo)}</button>` : `<b class="texto">${c.fuera ? 'Coméis fuera' : 'Sin receta'}</b>`}</div>
          <button type="button" class="icono-btn caja-btn" data-a="plan-cambiar" data-v="${c.id}" aria-label="Cambiar por otra receta">${icono.cambiar}</button>
        </div>
        <div class="chips">
          ${r ? c.raciones.map((x) => { const p = E.perfiles.find((q) => q.id === x.perfil_id); const n = nutrReceta(r); return p ? `<span class="pastilla" style="color:${esc(p.color)};background:color-mix(in srgb, ${esc(p.color)} 14%, transparent)">${dec(x.factor, 2)} · ${miles(n.kcal * x.factor)} kcal</span>` : ''; }).join('') : ''}
          ${c.de_batch ? '<span class="pastilla batch">Batch del domingo</span>' : ''}
        </div>
        <div class="acciones-comida">
          <button type="button" class="boton texto-btn peq" data-a="plan-elegir" data-v="${c.id}">Elegir receta</button>
          <button type="button" class="boton texto-btn peq" data-a="plan-fuera" data-v="${c.id}">${c.fuera ? 'Cocinamos en casa' : 'Comemos fuera'}</button>
        </div>
      </div>`;
    }).join('')}
    <div class="tarjeta oscura">
      <p class="antetitulo" style="color:inherit;opacity:.8">Total del día</p>
      ${gente.map((p) => `<div class="fila-sim" style="border:0"><span>${esc(p.nombre)}</span><b>${miles(kcalPersonaDia(dia, p.id))} / ${miles(p.kcal)} kcal</b></div>`).join('')}
    </div>
    ${batchRecetas.length ? `<div class="tarjeta"><h2 style="margin:0 0 6px">Batch cooking del domingo</h2>
      ${batchRecetas.map((id) => { const r = E.recetas.get(id); const tot = E.plan.comidas.filter((c) => c.receta_id === id && c.de_batch).reduce((s, c) => s + c.raciones.reduce((a, x) => a + x.factor, 0), 0); return `<p class="texto">• ${esc(r?.titulo || '')}: cocinad unas ${dec(Math.ceil(tot * 2) / 2)} raciones (receta x${dec(Math.ceil(tot / Number(r?.raciones || 1) * 10) / 10)}).</p>`; }).join('')}
    </div>` : ''}
    <div class="par">
      <button type="button" class="boton" data-a="compra-generar">Hacer la lista</button>
      <button type="button" class="boton sec" data-a="plan-generar">${E.guardando ? 'Generando…' : 'Rehacer semana'}</button>
    </div>
  </div>${barraTabs('plan')}${avisoFlotante()}`;
}

function vistaElegir() {
  const c = E.plan.comidas.find((x) => x.id === E.f.comidaId);
  const restr = restriccionesHogar(); const t = norm(E.f.busca || '');
  const todas = [...E.recetas.values()].filter((r) => !t || norm(r.titulo).includes(t));
  const aptas = todas.filter((r) => !motivoNoApta(r, restr));
  const delMomento = aptas.filter((r) => (r.etiquetas || []).includes(etiquetaDe(c.momento)));
  const otras = aptas.filter((r) => !delMomento.includes(r));
  const fila = (r) => { const n = nutrReceta(r); return `<button type="button" class="fila" data-a="plan-poner" data-v="${r.id}"><span class="t"><b>${esc(r.titulo)}</b><span>${miles(n.kcal)} kcal · ${Math.round(n.proteina)} g prot. por ración</span></span>${icono.flecha}</button>`; };
  return `<div class="pantalla">
    <div><button type="button" class="atras" data-a="ir" data-v="plan">${icono.atras} Plan</button></div>
    <h1>${esc(nombreDe(COMIDAS, c.momento))} del ${esc(diaLargo(c.dia).toLowerCase())}</h1>
    <label class="caja"><span class="solo-lectores">Buscar</span><input data-f="busca" type="search" value="${esc(E.f.busca || '')}" placeholder="Buscar receta"></label>
    <p class="etiqueta">Recetas de ${esc(nombreDe(COMIDAS, c.momento).toLowerCase())}</p>
    <div class="lista">${delMomento.map(fila).join('') || '<p class="texto" style="padding:12px 0">Ninguna.</p>'}</div>
    ${otras.length ? `<p class="etiqueta">Otras recetas aptas</p><div class="lista">${otras.map(fila).join('')}</div>` : ''}
    <p class="nota">Solo salen recetas sin vuestros alérgenos ni alimentos que no os gustan.</p>
  </div>${avisoFlotante()}`;
}

// ---------------------------------------------------------------- registro del módulo
export const vistas = { plan: vistaPlan, 'plan-elegir': vistaElegir };
export const entrar = {
  plan: async () => { const dia = E.f?.dia; E.f = { dia }; await cargarPlan(E.semana || lunesDe(hoyISO())); }
};

const comidaDe = (id) => E.plan.comidas.find((c) => c.id === id);
export const acciones = {
  'plan-semana': async (el) => { E.f.dia = null; await cargarPlan(sumaDias(E.semana, Number(el.dataset.v))); render(); },
  'plan-generar': async () => {
    if (E.plan && !confirm('Se rehará toda la semana y perderás los cambios hechos a mano. ¿Seguir?')) return;
    E.guardando = true; render();
    try {
      await cargarRecetas(true);
      const comidas = generarSemana(E.semana);
      if (!comidas.some((c) => c.receta_id)) throw new Error('No hay recetas aptas para vuestras restricciones. Añade recetas en la pestaña Recetas.');
      await guardarSemana(E.semana, comidas);
      E.guardando = false; aviso('Plan de la semana listo');
    } catch (e) { E.guardando = false; aviso('No se ha podido generar: ' + e.message); }
  },
  'plan-receta': (el) => {
    const c = comidaDe(el.dataset.v);
    const ctx = c.raciones.map((x) => { const p = E.perfiles.find((q) => q.id === x.perfil_id); return { nombre: p?.nombre || '', color: p?.color || '#2B5FA8', factor: Number(x.factor) }; });
    abrirReceta(c.receta_id, ctx);
  },
  'plan-cambiar': async (el) => {
    const c = comidaDe(el.dataset.v);
    const usadosDia = new Set(E.plan.comidas.filter((x) => x.dia === c.dia).map((x) => x.receta_id));
    const usos = new Map(); E.plan.comidas.forEach((x) => x.receta_id && usos.set(x.receta_id, (usos.get(x.receta_id) || 0) + 1));
    const r = elegir(candidatas(c.momento, restriccionesHogar()).filter((x) => x.id !== c.receta_id), usos, usadosDia);
    if (!r) return aviso('No hay otra receta apta para esta comida.');
    try { await cambiarReceta(c, r.id); aviso('Cambiado por ' + r.titulo); } catch (e) { aviso('No se ha podido cambiar: ' + e.message); }
  },
  'plan-elegir': (el) => { E.f = { ...E.f, comidaId: el.dataset.v, busca: '' }; E.vista = 'plan-elegir'; render(); scrollTo(0, 0); },
  'plan-poner': async (el) => {
    const c = comidaDe(E.f.comidaId);
    try { await cambiarReceta(c, el.dataset.v); E.vista = 'plan'; E.f.dia = c.dia; render(); } catch (e) { aviso('No se ha podido cambiar: ' + e.message); }
  },
  'plan-fuera': async (el) => {
    const c = comidaDe(el.dataset.v);
    try {
      if (c.fuera) {
        const r = elegir(candidatas(c.momento, restriccionesHogar()), new Map(), new Set());
        await cambiarReceta(c, r?.id || null, { fuera: false });
      } else await cambiarReceta(c, null, { fuera: true });
    } catch (e) { aviso('No se ha podido cambiar: ' + e.message); }
  }
};
