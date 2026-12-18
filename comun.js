// Piezas compartidas por todas las pantallas: conexión, estado, utilidades y datos.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------------------------------------------------------------- estado global
export const E = {
  vista: 'cargando', uid: null,
  perfil: null, hogar: null, perfiles: [], alergias: [], alergiasHogar: [], peso: null,
  verPersona: null, onb: null, error: '', guardando: false,
  f: {},                       // formulario de la pantalla actual
  alimentos: null, recetas: null,
  plan: null, semana: null,    // plan de la semana que se está viendo
  registrosHoy: [], compra: [], despensa: [],
  receta: null, chat: [], pesajes: [], aviso: ''
};

let _render = () => {};
export const fijarRender = (fn) => { _render = fn; };
export const render = () => _render();

// ---------------------------------------------------------------- utilidades
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const miles = (n) => (n == null || !Number.isFinite(Number(n)) ? '—' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
export const dec = (n, d = 1) => (n == null || n === '' ? '' : String(Number.isInteger(Number(n)) ? Number(n) : Number(n).toFixed(d)).replace('.', ','));
export const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
export const hoyISO = () => iso(new Date());
export const sumaDias = (fechaISO, n) => { const d = new Date(fechaISO + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
export const lunesDe = (fechaISO) => { const d = new Date(fechaISO + 'T12:00:00'); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return iso(d); };
export const diaCorto = (fechaISO) => new Date(fechaISO + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
export const diaLargo = (fechaISO) => { const s = new Date(fechaISO + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return s.charAt(0).toUpperCase() + s.slice(1); };
export const inicial = (s) => (s || '?').trim().charAt(0).toUpperCase();
export const pulsado = (b) => `aria-pressed="${b ? 'true' : 'false'}"`;
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
export const raciones = (f) => `${dec(Math.round(f * 100) / 100, 2)} ${Math.abs(f - 1) < 0.001 ? 'ración' : 'raciones'}`;
export const redondea = (n, a) => Math.round(n / a) * a;

export function aviso(texto) {
  E.aviso = texto; render();
  clearTimeout(aviso.t); aviso.t = setTimeout(() => { E.aviso = ''; render(); }, 3500);
}

export const icono = {
  atras: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  flecha: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--gris)"><path d="M9 5l7 7-7 7"/></svg>',
  hoy: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  plan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  recetas: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
  compra: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h2l2 11h10l2-8H7"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>',
  asistente: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5h14v10H10l-5 4z"/><path d="M9 10h6"/></svg>',
  cambiar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  mas: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  chispa: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>',
  progreso: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/></svg>',
  borrar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>'
};

export function barraTabs(actual) {
  const t = [['hoy', 'Hoy'], ['plan', 'Plan'], ['recetas', 'Recetas'], ['compra', 'Compra'], ['asistente', 'Asistente']];
  return `<nav class="barra-tabs" aria-label="Secciones">${t.map(([k, n]) => `<button type="button" data-a="ir" data-v="${k}" ${actual === k ? 'aria-current="page"' : ''}>${icono[k]}${n}</button>`).join('')}</nav>`;
}
export const avisoFlotante = () => (E.aviso ? `<div class="toast" role="status">${esc(E.aviso)}</div>` : '');

// ---------------------------------------------------------------- catálogos
export const ALERGENOS = [['gluten', 'Gluten'], ['leche', 'Leche'], ['huevo', 'Huevo'], ['pescado', 'Pescado'], ['crustaceos', 'Crustáceos'], ['moluscos', 'Moluscos'], ['cacahuete', 'Cacahuete'], ['frutos_cascara', 'Frutos de cáscara'], ['soja', 'Soja'], ['sesamo', 'Sésamo'], ['mostaza', 'Mostaza'], ['apio', 'Apio'], ['sulfitos', 'Sulfitos'], ['altramuces', 'Altramuces']];
export const ACTIVIDAD = [['sentado', 'Sentado casi todo el día', 'Oficina, coche, estudio'], ['de_pie', 'De pie buena parte del día', 'Dar clase, tienda, hostelería'], ['fisico', 'Físico o en movimiento', 'Obra, reparto, almacén']];
export const OBJETIVOS = [['perder_grasa', 'Perder grasa', 'Comer algo menos de lo que gastas'], ['ganar_musculo', 'Ganar músculo', 'Comer algo más, con mucha proteína'], ['recomposicion', 'Recomposición', 'Perder grasa y ganar músculo despacio'], ['mantener', 'Mantener', 'Comer lo que gastas']];
export const RITMOS = { perder_grasa: ['Unos 0,25 kg por semana. Lo más fácil de sostener.', 'Unos 0,5 kg por semana. Buen equilibrio para entrenar bien.', 'Unos 0,75 kg por semana. Más hambre: mejor por poco tiempo.'], ganar_musculo: ['Subida muy lenta, casi sin grasa.', 'Unos 0,25 kg al mes por encima de lo ideal es normal.', 'Más rápido, con algo más de grasa.'], recomposicion: ['Déficit mínimo.', 'Déficit pequeño.', 'Déficit algo mayor.'], mantener: ['', '', ''] };
export const ENTRENOS = ['Fuerza', 'Correr', 'Bici', 'Natación', 'Deporte de equipo', 'Otro'];
export const COMIDAS = [['desayuno', 'Desayuno'], ['media_manana', 'Media mañana'], ['comida', 'Comida'], ['merienda', 'Merienda'], ['cena', 'Cena']];
export const SUPERS = [['mercadona', 'Mercadona'], ['alcampo', 'Alcampo'], ['lidl', 'Lidl'], ['carrefour', 'Carrefour'], ['dia', 'Dia'], ['aldi', 'Aldi']];
export const SECCIONES = [['fruta_verdura', 'Fruta y verdura'], ['carne', 'Carne'], ['pescado', 'Pescado'], ['lacteos_huevos', 'Lácteos, huevos y refrigerados'], ['panaderia', 'Panadería'], ['despensa', 'Despensa'], ['congelados', 'Congelados'], ['otros', 'Otros']];
export const nombreDe = (lista, k) => (lista.find((x) => x[0] === k) || [k, k])[1];
// Reparto orientativo de las calorías del día entre comidas
export const REPARTO = { desayuno: 0.25, media_manana: 0.1, comida: 0.35, merienda: 0.1, cena: 0.3 };

// ---------------------------------------------------------------- alimentos y recetas
export async function cargarAlimentos(forzar = false) {
  if (E.alimentos && !forzar) return E.alimentos;
  const todos = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from('alimentos').select('*').order('nombre').range(desde, desde + 999);
    if (error) throw error;
    todos.push(...data);
    if (data.length < 1000) break;
  }
  E.alimentos = new Map(todos.map((a) => [a.id, a]));
  return E.alimentos;
}

export async function cargarRecetas(forzar = false) {
  if (E.recetas && !forzar) return E.recetas;
  await cargarAlimentos();
  const [{ data: rs, error }, { data: ing, error: e2 }] = await Promise.all([
    sb.from('recetas').select('*').order('titulo'),
    sb.from('ingredientes_receta').select('*').order('orden')
  ]);
  if (error || e2) throw error || e2;
  const porReceta = new Map();
  for (const i of ing) { if (!porReceta.has(i.receta_id)) porReceta.set(i.receta_id, []); porReceta.get(i.receta_id).push(i); }
  E.recetas = new Map(rs.map((r) => [r.id, { ...r, ingredientes: porReceta.get(r.id) || [] }]));
  return E.recetas;
}

// Nutrientes de una cantidad de alimento
export function nutrAlimento(a, gramos) {
  const k = (gramos || 0) / 100;
  return { kcal: a.kcal * k, proteina: a.proteina * k, hidratos: a.hidratos * k, grasas: a.grasas * k, fibra: (a.fibra || 0) * k };
}
// Nutrientes de UNA ración de la receta
export function nutrReceta(r) {
  const t = { kcal: 0, proteina: 0, hidratos: 0, grasas: 0, fibra: 0 };
  for (const i of r.ingredientes) {
    const a = E.alimentos.get(i.alimento_id); if (!a) continue;
    const n = nutrAlimento(a, i.gramos);
    for (const k in t) t[k] += n[k];
  }
  const rac = Number(r.raciones) || 1;
  for (const k in t) t[k] /= rac;
  return t;
}
export function alergenosReceta(r) {
  const al = new Set(), tr = new Set();
  for (const i of r.ingredientes) {
    const a = E.alimentos.get(i.alimento_id); if (!a) continue;
    (a.alergenos || []).forEach((x) => al.add(x));
    (a.trazas || []).forEach((x) => tr.add(x));
  }
  return { alergenos: al, trazas: tr };
}

// Lo que no puede aparecer en el menú común
export function restriccionesHogar() {
  const alergias = new Set(E.alergiasHogar.map((a) => a.alergeno));
  const trazas = E.perfiles.some((p) => p.evitar_trazas && E.alergiasHogar.some((a) => a.perfil_id === p.id));
  const noGusta = E.perfiles.flatMap((p) => p.no_me_gusta || []).map(norm).filter(Boolean);
  return { alergias, trazas, noGusta };
}
export function motivoNoApta(r, restr = restriccionesHogar()) {
  const { alergenos, trazas } = alergenosReceta(r);
  const choque = [...restr.alergias].filter((x) => alergenos.has(x) || (restr.trazas && trazas.has(x)));
  if (choque.length) return 'Contiene: ' + choque.map((x) => nombreDe(ALERGENOS, x)).join(', ');
  const texto = norm(r.titulo + ' ' + r.ingredientes.map((i) => E.alimentos.get(i.alimento_id)?.nombre || '').join(' '));
  const ng = restr.noGusta.find((x) => texto.includes(x));
  if (ng) return 'Lleva algo que no os gusta: ' + ng;
  return '';
}

// Busca un alimento por nombre (para emparejar lo que devuelve la IA)
export function buscarAlimentoPorNombre(nombre) {
  const n = norm(nombre); if (!n) return null;
  let mejor = null;
  for (const a of E.alimentos.values()) {
    const an = norm(a.nombre);
    if (an === n) return a;
    if (!mejor && (an.startsWith(n + ' ') || an.startsWith(n + ' (') || n.startsWith(an + ' ') || an.replace(/\s*\(.*\)/, '') === n)) mejor = a;
  }
  return mejor;
}

// Crea un alimento del hogar con valores estimados (IA o a mano)
export async function crearAlimento(d, origen = 'ia') {
  const fila = {
    hogar_id: E.hogar.id, origen, nombre: String(d.nombre).trim().slice(0, 120),
    kcal: Math.max(0, num(d.kcal100) ?? 0), proteina: Math.max(0, num(d.proteina100) ?? 0),
    hidratos: Math.max(0, num(d.hidratos100) ?? 0), grasas: Math.max(0, num(d.grasas100) ?? 0),
    fibra: num(d.fibra100), alergenos: (d.alergenos || []).filter((x) => ALERGENOS.some((a) => a[0] === x)),
    seccion: d.seccion || 'otros'
  };
  const { data, error } = await sb.from('alimentos').insert(fila).select().single();
  if (error) throw error;
  E.alimentos.set(data.id, data);
  return data;
}

// ---------------------------------------------------------------- Open Food Facts (envasados)
const OFF_ALERGENOS = { 'en:gluten': 'gluten', 'en:milk': 'leche', 'en:eggs': 'huevo', 'en:fish': 'pescado', 'en:crustaceans': 'crustaceos', 'en:molluscs': 'moluscos', 'en:peanuts': 'cacahuete', 'en:nuts': 'frutos_cascara', 'en:soybeans': 'soja', 'en:sesame-seeds': 'sesamo', 'en:mustard': 'mostaza', 'en:celery': 'apio', 'en:sulphur-dioxide-and-sulphites': 'sulfitos', 'en:lupin': 'altramuces' };
const mapaOFF = (tags) => [...new Set((tags || []).map((t) => OFF_ALERGENOS[t]).filter(Boolean))];

function filaOFF(p, codigo) {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (kcal == null) return null;
  return {
    hogar_id: null, origen: 'openfoodfacts', codigo_barras: codigo || p.code,
    nombre: (p.product_name_es || p.product_name || 'Producto sin nombre').slice(0, 120),
    marca: (p.brands || '').split(',')[0].trim() || null,
    kcal: Math.round(kcal), proteina: n.proteins_100g ?? 0, hidratos: n.carbohydrates_100g ?? 0, azucares: n.sugars_100g ?? null,
    grasas: n.fat_100g ?? 0, saturadas: n['saturated-fat_100g'] ?? null, fibra: n.fiber_100g ?? null, sal: n.salt_100g ?? null,
    alergenos: mapaOFF(p.allergens_tags), trazas: mapaOFF(p.traces_tags), seccion: 'otros'
  };
}
const CAMPOS_OFF = 'code,product_name,product_name_es,brands,nutriments,allergens_tags,traces_tags';

export async function productoPorCodigo(codigo) {
  codigo = String(codigo).replace(/\D/g, '');
  if (!codigo) return null;
  for (const a of E.alimentos.values()) if (a.codigo_barras === codigo) return a;
  const { data: yaEsta } = await sb.from('alimentos').select('*').eq('codigo_barras', codigo).maybeSingle();
  if (yaEsta) { E.alimentos.set(yaEsta.id, yaEsta); return yaEsta; }
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=${CAMPOS_OFF}`);
  if (!r.ok) return null;
  const d = await r.json();
  if (!d.product) return null;
  const fila = filaOFF(d.product, codigo); if (!fila) return null;
  const { data, error } = await sb.from('alimentos').insert(fila).select().single();
  if (error) return { ...fila, id: null };
  E.alimentos.set(data.id, data);
  return data;
}

export async function buscarEnvasados(texto) {
  const u = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(texto)}&search_simple=1&action=process&json=1&page_size=15&fields=${CAMPOS_OFF}&tagtype_0=countries&tag_contains_0=contains&tag_0=spain`;
  const r = await fetch(u); if (!r.ok) return [];
  const d = await r.json();
  return (d.products || []).map((p) => filaOFF(p)).filter((x) => x && x.codigo_barras);
}
export async function guardarEnvasado(fila) {
  const { data: yaEsta } = await sb.from('alimentos').select('*').eq('codigo_barras', fila.codigo_barras).maybeSingle();
  if (yaEsta) { E.alimentos.set(yaEsta.id, yaEsta); return yaEsta; }
  const { data, error } = await sb.from('alimentos').insert(fila).select().single();
  if (error) throw error;
  E.alimentos.set(data.id, data);
  return data;
}

export function buscarLocal(texto, max = 25) {
  const t = norm(texto); if (!t) return [];
  const palabras = t.split(/\s+/);
  const res = [];
  for (const a of E.alimentos.values()) {
    const n = norm(a.nombre + ' ' + (a.marca || ''));
    if (palabras.every((p) => n.includes(p))) res.push(a);
  }
  return res.sort((x, y) => norm(x.nombre).indexOf(palabras[0]) - norm(y.nombre).indexOf(palabras[0]) || x.nombre.length - y.nombre.length).slice(0, max);
}

// ---------------------------------------------------------------- asistente (función de Supabase)
export async function ia(accion, datos) {
  const { data, error } = await sb.functions.invoke('asistente', { body: { accion, ...datos } });
  if (error) {
    let msg = error.message;
    try { const c = await error.context?.json?.(); if (c?.error) msg = c.error; } catch { /* sin detalle */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// Reduce una foto a un tamaño razonable antes de enviarla
export async function fotoABase64(archivo, max = 1024) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
