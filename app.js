import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { calcularObjetivos, edad } from './calc.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');

// ---------------------------------------------------------------- estado
const E = {
  vista: 'cargando',
  uid: null,
  perfil: null, hogar: null, perfiles: [], alergias: [], peso: null,
  verPersona: null,
  onb: null,          // { pasos, i, f, modo: 'inicial' | 'editar', manual }
  error: '', guardando: false
};

// ---------------------------------------------------------------- utilidades
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const miles = (n) => (n == null ? '—' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
const dec = (n) => (n == null ? '' : String(n).replace('.', ','));
const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const inicial = (s) => (s || '?').trim().charAt(0).toUpperCase();
const pulsado = (b) => `aria-pressed="${b ? 'true' : 'false'}"`;
const icono = {
  atras: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  flecha: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--gris)"><path d="M9 5l7 7-7 7"/></svg>',
  hoy: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  plan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  recetas: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
  compra: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h2l2 11h10l2-8H7"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>',
  asistente: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5h14v10H10l-5 4z"/><path d="M9 10h6"/></svg>'
};

// ---------------------------------------------------------------- catálogos
const ALERGENOS = [['gluten', 'Gluten'], ['leche', 'Leche'], ['huevo', 'Huevo'], ['pescado', 'Pescado'], ['crustaceos', 'Crustáceos'], ['moluscos', 'Moluscos'], ['cacahuete', 'Cacahuete'], ['frutos_cascara', 'Frutos de cáscara'], ['soja', 'Soja'], ['sesamo', 'Sésamo'], ['mostaza', 'Mostaza'], ['apio', 'Apio'], ['sulfitos', 'Sulfitos'], ['altramuces', 'Altramuces']];
const ACTIVIDAD = [['sentado', 'Sentado casi todo el día', 'Oficina, coche, estudio'], ['de_pie', 'De pie buena parte del día', 'Dar clase, tienda, hostelería'], ['fisico', 'Físico o en movimiento', 'Obra, reparto, almacén']];
const OBJETIVOS = [['perder_grasa', 'Perder grasa', 'Comer algo menos de lo que gastas'], ['ganar_musculo', 'Ganar músculo', 'Comer algo más, con mucha proteína'], ['recomposicion', 'Recomposición', 'Perder grasa y ganar músculo despacio'], ['mantener', 'Mantener', 'Comer lo que gastas']];
const RITMOS = { perder_grasa: ['Unos 0,25 kg por semana. Lo más fácil de sostener.', 'Unos 0,5 kg por semana. Buen equilibrio para entrenar bien.', 'Unos 0,75 kg por semana. Más hambre: mejor por poco tiempo.'], ganar_musculo: ['Subida muy lenta, casi sin grasa.', 'Unos 0,25 kg al mes por encima de lo ideal es normal.', 'Más rápido, con algo más de grasa.'], recomposicion: ['Déficit mínimo.', 'Déficit pequeño.', 'Déficit algo mayor.'], mantener: ['', '', ''] };
const ENTRENOS = ['Fuerza', 'Correr', 'Bici', 'Natación', 'Deporte de equipo', 'Otro'];
const COMIDAS = [['desayuno', 'Desayuno'], ['media_manana', 'Media mañana'], ['comida', 'Comida'], ['merienda', 'Merienda'], ['cena', 'Cena']];
const SUPERS = [['mercadona', 'Mercadona'], ['alcampo', 'Alcampo'], ['lidl', 'Lidl'], ['carrefour', 'Carrefour'], ['dia', 'Dia'], ['aldi', 'Aldi']];
const nombreDe = (lista, k) => (lista.find((x) => x[0] === k) || [k, k])[1];

// ---------------------------------------------------------------- datos
async function cargar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { E.vista = 'login'; return render(); }
  E.uid = session.user.id;

  const [{ data: perfil, error }, { data: perfiles }, { data: hogares }, { data: alergias }, { data: pesos }] = await Promise.all([
    sb.from('perfiles').select('*').eq('id', E.uid).maybeSingle(),
    sb.from('perfiles').select('id,nombre,color,configurado,kcal,proteina_g,hidratos_g,grasas_g'),
    sb.from('hogares').select('*'),
    sb.from('alergias_perfil').select('alergeno').eq('perfil_id', E.uid),
    sb.from('pesajes').select('peso_kg,dia').eq('perfil_id', E.uid).order('dia', { ascending: false }).limit(1)
  ]);
  if (error) { E.vista = 'sin-hogar'; E.error = 'Error de la base de datos: ' + error.message; return render(); }
  if (!perfil) { E.vista = 'sin-hogar'; E.error = ''; return render(); }
  E.perfil = perfil; E.perfiles = perfiles || []; E.hogar = (hogares || [])[0];
  E.alergias = (alergias || []).map((a) => a.alergeno);
  E.peso = pesos && pesos[0] ? Number(pesos[0].peso_kg) : null;
  E.verPersona = E.verPersona || E.uid;

  if (!perfil.configurado) empezarOnboarding('inicial');
  else if (E.vista === 'cargando' || E.vista === 'login') E.vista = 'hoy';
  render();
}

function formularioDesdePerfil() {
  const p = E.perfil, h = E.hogar || {};
  return {
    nombre: p.nombre || '', sexo: p.sexo, fecha_nacimiento: p.fecha_nacimiento || '',
    altura_cm: p.altura_cm ?? '', peso_kg: E.peso ?? '', grasa_pct: p.grasa_pct ?? '',
    actividad: p.actividad || 'sentado', dias_entreno: p.dias_entreno ?? 3,
    tipos_entreno: p.tipos_entreno || [], minutos_entreno: p.minutos_entreno || 60,
    objetivo: p.objetivo || 'perder_grasa', ritmo: p.ritmo || 'moderado', peso_objetivo: p.peso_objetivo ?? '',
    alergias: [...E.alergias], evitar_trazas: p.evitar_trazas ?? true, no_me_gusta: [...(p.no_me_gusta || [])], nuevoNoGusta: '',
    comidas: [...(h.comidas || ['desayuno', 'comida', 'merienda', 'cena'])], minutos_cocina: h.minutos_cocina || 30,
    batch_cooking: h.batch_cooking ?? true, taper: h.taper ?? true, supermercados: [...(h.supermercados || ['mercadona', 'alcampo', 'lidl'])],
    kcal: p.kcal, proteina_g: p.proteina_g, hidratos_g: p.hidratos_g, grasas_g: p.grasas_g
  };
}

function empezarOnboarding(modo, paso) {
  const otroConfigurado = E.perfiles.some((x) => x.id !== E.uid && x.configurado);
  const pasos = ['sobre', 'actividad', 'objetivo', 'alergias'];
  if (!otroConfigurado || modo === 'editar') pasos.push('casa');
  pasos.push('resultado');
  E.onb = { pasos, i: paso ? Math.max(0, pasos.indexOf(paso)) : 0, f: formularioDesdePerfil(), modo, manual: modo === 'editar' && paso === 'resultado' };
  E.error = '';
  E.vista = 'onb';
}

// ---------------------------------------------------------------- guardar perfil
async function guardarPerfil() {
  const { f, modo, manual } = E.onb;
  const calc = calcularObjetivos(f);
  if (!calc && !manual) { E.error = 'Faltan datos en “Sobre ti” para calcular.'; return render(); }
  const obj = manual
    ? { kcal: num(f.kcal), proteina_g: num(f.proteina_g), hidratos_g: num(f.hidratos_g), grasas_g: num(f.grasas_g) }
    : { kcal: calc.kcal, proteina_g: calc.proteina_g, hidratos_g: calc.hidratos_g, grasas_g: calc.grasas_g };
  E.guardando = true; render();
  try {
    const eraConfigurado = E.perfil.configurado;
    const cambioObjetivos = ['kcal', 'proteina_g', 'hidratos_g', 'grasas_g'].some((k) => obj[k] !== E.perfil[k]);
    const r1 = await sb.from('perfiles').update({
      nombre: f.nombre.trim(), sexo: f.sexo, fecha_nacimiento: f.fecha_nacimiento,
      altura_cm: num(f.altura_cm), grasa_pct: num(f.grasa_pct), actividad: f.actividad,
      dias_entreno: f.dias_entreno, tipos_entreno: f.tipos_entreno, minutos_entreno: f.minutos_entreno,
      objetivo: f.objetivo, ritmo: f.ritmo, peso_objetivo: num(f.peso_objetivo),
      evitar_trazas: f.evitar_trazas, no_me_gusta: f.no_me_gusta, ...obj, configurado: true
    }).eq('id', E.uid);
    if (r1.error) throw r1.error;

    const r2 = await sb.from('alergias_perfil').delete().eq('perfil_id', E.uid);
    if (r2.error) throw r2.error;
    if (f.alergias.length) {
      const r3 = await sb.from('alergias_perfil').insert(f.alergias.map((a) => ({ perfil_id: E.uid, alergeno: a })));
      if (r3.error) throw r3.error;
    }
    const peso = num(f.peso_kg);
    if (peso && peso !== E.peso) {
      const r4 = await sb.from('pesajes').upsert({ perfil_id: E.uid, dia: hoyISO(), peso_kg: peso }, { onConflict: 'perfil_id,dia' });
      if (r4.error) throw r4.error;
    }
    if (E.onb.pasos.includes('casa') && E.hogar) {
      const r5 = await sb.from('hogares').update({
        comidas: f.comidas, minutos_cocina: f.minutos_cocina, batch_cooking: f.batch_cooking, taper: f.taper, supermercados: f.supermercados
      }).eq('id', E.hogar.id);
      if (r5.error) throw r5.error;
    }
    if (cambioObjetivos) {
      const r6 = await sb.from('historial_objetivos').insert({
        perfil_id: E.uid, desde: hoyISO(), ...obj, gasto_estimado: calc ? calc.gasto_estimado : null,
        motivo: eraConfigurado ? 'manual' : 'inicial'
      });
      if (r6.error) throw r6.error;
    }
    E.guardando = false; E.error = '';
    E.vista = modo === 'editar' ? 'perfil' : 'hoy';
    E.onb = null;
    await cargar();
  } catch (e) {
    E.guardando = false;
    E.error = 'No se ha podido guardar: ' + (e.message || e) + '. Revisa la conexión y vuelve a intentarlo.';
    render();
  }
}

// ---------------------------------------------------------------- validación por paso
function validarPaso() {
  const { f } = E.onb; const paso = E.onb.pasos[E.onb.i];
  if (paso === 'sobre') {
    if (!f.nombre.trim()) return 'Escribe tu nombre.';
    if (!f.sexo) return 'Elige el sexo: lo usa la fórmula de gasto.';
    const a = edad(f.fecha_nacimiento);
    if (!a || a < 14 || a > 100) return 'Revisa la fecha de nacimiento.';
    const h = num(f.altura_cm); if (!h || h < 100 || h > 250) return 'La altura va en centímetros (por ejemplo, 172).';
    const p = num(f.peso_kg); if (!p || p < 30 || p > 250) return 'El peso va en kilos (por ejemplo, 68,5).';
    const g = num(f.grasa_pct); if (f.grasa_pct !== '' && f.grasa_pct != null && (!g || g < 3 || g > 60)) return 'El % de grasa debe estar entre 3 y 60, o vacío.';
  }
  if (paso === 'casa' && !f.comidas.length) return 'Elige al menos una comida al día.';
  if (paso === 'resultado' && E.onb.manual) {
    for (const k of ['kcal', 'proteina_g', 'hidratos_g', 'grasas_g']) if (!num(f[k]) && num(f[k]) !== 0) return 'Rellena calorías y los tres macros.';
    if (num(f.kcal) < 1000) return 'Por debajo de 1.000 kcal no es seguro sin supervisión profesional.';
  }
  return '';
}

// ---------------------------------------------------------------- vistas
function vistaLogin() {
  return `<form class="pantalla" data-form="login" style="justify-content:center">
    <div style="text-align:center;margin-bottom:12px">
      <img src="icono-192.png" alt="" width="72" height="72" style="border-radius:18px">
      <h1>Plato</h1>
      <p class="texto">Vuestro plan de comidas, compartido.</p>
    </div>
    <label class="campo"><span>Correo</span><span class="caja"><input name="email" type="email" autocomplete="username" required></span></label>
    <label class="campo"><span>Contraseña</span><span class="caja"><input name="password" type="password" autocomplete="current-password" required></span></label>
    ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
    <button class="boton" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Entrando…' : 'Entrar'}</button>
    <p class="nota" style="text-align:center">Solo pueden entrar las cuentas creadas para vuestro hogar.</p>
  </form>`;
}

function vistaSinHogar() {
  return `<div class="pantalla" style="justify-content:center;text-align:center">
    <h1>Falta un paso</h1>
    ${E.error
      ? `<p class="texto">Has entrado bien, pero la app no puede leer la base de datos.</p><p class="error" role="alert">${esc(E.error)}</p><p class="nota">Pásale este mensaje a Claude para arreglarlo.</p>`
      : '<p class="texto">Has entrado bien, pero tu usuario todavía no está unido a vuestro hogar. Ejecuta el script <b>02_hogar.sql</b> en Supabase con tu correo exacto y vuelve a abrir la app.</p>'}
    <button class="boton" data-a="reintentar">Volver a intentarlo</button>
    <button class="boton sec" data-a="salir">Cerrar sesión</button>
  </div>`;
}

function seg(campo, opciones, valor) {
  return `<div class="segmento" role="group">${opciones.map(([v, t]) => `<button type="button" data-a="set" data-c="${campo}" data-v="${esc(v)}" ${pulsado(String(valor) === String(v))}>${esc(t)}</button>`).join('')}</div>`;
}
function caja(campo, valor, ud, tipo = 'text', extra = '') {
  return `<span class="caja"><input data-c="${campo}" value="${esc(valor)}" type="${tipo}" ${extra}>${ud ? `<span class="ud">${ud}</span>` : ''}</span>`;
}

const PASOS = {
  sobre: (f) => ({
    ante: 'Configuración inicial', titulo: 'Sobre ti', sub: 'Con estos datos la app estima cuántas calorías gastas al día.',
    cuerpo: `
      <label class="campo"><span>Nombre</span>${caja('nombre', f.nombre, '', 'text', 'autocomplete="given-name"')}</label>
      <p class="etiqueta">Sexo (para la fórmula de gasto)</p>
      ${seg('sexo', [['hombre', 'Hombre'], ['mujer', 'Mujer']], f.sexo)}
      <label class="campo"><span>Fecha de nacimiento</span>${caja('fecha_nacimiento', f.fecha_nacimiento, '', 'date')}</label>
      <div class="par">
        <label class="campo"><span>Altura</span>${caja('altura_cm', dec(f.altura_cm), 'cm', 'text', 'inputmode="numeric"')}</label>
        <label class="campo"><span>Peso de hoy</span>${caja('peso_kg', dec(f.peso_kg), 'kg', 'text', 'inputmode="decimal"')}</label>
      </div>
      <label class="campo"><span>% de grasa (opcional)</span>${caja('grasa_pct', dec(f.grasa_pct), '%', 'text', 'inputmode="decimal" placeholder="Si lo sabes"')}</label>
      <p class="nota">Solo lo veis vosotros dos. Podrás cambiarlo cuando quieras en tu Perfil.</p>`
  }),
  actividad: (f) => ({
    ante: 'Configuración inicial', titulo: 'Tu actividad', sub: 'Sé realista: luego se afina con tus pesajes.',
    cuerpo: `
      <p class="etiqueta">Tu trabajo o día a día</p>
      <div class="tarjetas">${ACTIVIDAD.map(([v, t, s]) => `<button type="button" class="opcion" data-a="set" data-c="actividad" data-v="${v}" ${pulsado(f.actividad === v)}><b>${t}</b><span>${s}</span></button>`).join('')}</div>
      <p class="etiqueta">Días de entreno a la semana</p>
      <div class="contador"><button type="button" data-a="mas" data-c="dias_entreno" data-v="-1" aria-label="Un día menos">−</button><output>${f.dias_entreno} ${f.dias_entreno === 1 ? 'día' : 'días'}</output><button type="button" data-a="mas" data-c="dias_entreno" data-v="1" aria-label="Un día más">+</button></div>
      ${f.dias_entreno > 0 ? `
      <p class="etiqueta">Qué entrenas</p>
      <div class="chips">${ENTRENOS.map((t) => `<button type="button" class="chip" data-a="lista" data-c="tipos_entreno" data-v="${t}" ${pulsado(f.tipos_entreno.includes(t))}>${t}</button>`).join('')}</div>
      <p class="etiqueta">Duración habitual</p>
      ${seg('minutos_entreno', [[30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min']], f.minutos_entreno)}` : ''}`
  }),
  objetivo: (f) => ({
    ante: 'Configuración inicial', titulo: 'Tu objetivo', sub: 'Decide si comes por debajo, igual o por encima de lo que gastas.',
    cuerpo: `
      <div class="tarjetas">${OBJETIVOS.map(([v, t, s]) => `<button type="button" class="opcion" data-a="set" data-c="objetivo" data-v="${v}" ${pulsado(f.objetivo === v)}><b>${t}</b><span>${s}</span></button>`).join('')}</div>
      ${f.objetivo !== 'mantener' ? `
      <p class="etiqueta">Ritmo</p>
      ${seg('ritmo', [['suave', 'Suave'], ['moderado', 'Moderado'], ['rapido', 'Rápido']], f.ritmo)}
      <p class="texto">${RITMOS[f.objetivo][['suave', 'moderado', 'rapido'].indexOf(f.ritmo)]}</p>` : ''}
      <label class="campo"><span>Peso objetivo (opcional)</span>${caja('peso_objetivo', dec(f.peso_objetivo), 'kg', 'text', 'inputmode="decimal"')}</label>`
  }),
  alergias: (f) => ({
    ante: 'Configuración inicial', titulo: 'Alergias y gustos', sub: 'Las alergias de cualquiera de los dos se aplican a todo el menú común.',
    cuerpo: `
      <p class="etiqueta">Alergias e intolerancias</p>
      <div class="chips">${ALERGENOS.map(([v, t]) => `<button type="button" class="chip aviso" data-a="lista" data-c="alergias" data-v="${v}" ${pulsado(f.alergias.includes(v))}>${t}</button>`).join('')}</div>
      <div class="lista"><label class="interruptor"><span>Evitar también productos con trazas</span><input type="checkbox" data-a="check" data-c="evitar_trazas" ${f.evitar_trazas ? 'checked' : ''}></label></div>
      <p class="etiqueta">Alimentos que no te gustan</p>
      ${f.no_me_gusta.length ? `<div class="chips">${f.no_me_gusta.map((t) => `<button type="button" class="chip" data-a="quitar" data-c="no_me_gusta" data-v="${esc(t)}" aria-label="Quitar ${esc(t)}">${esc(t)} ✕</button>`).join('')}</div>` : ''}
      <form class="chip-input" data-form="nogusta"><span class="caja"><input data-c="nuevoNoGusta" value="${esc(f.nuevoNoGusta)}" placeholder="Por ejemplo, berenjena" aria-label="Alimento que no te gusta"></span><button class="boton sec" style="width:auto;min-height:40px">Añadir</button></form>
      <p class="nota">La app filtra las recetas, pero revisa siempre la etiqueta de los envasados: los fabricantes pueden cambiar sus ingredientes.</p>`
  }),
  casa: (f) => ({
    ante: 'Común para los dos', titulo: 'Vuestra casa', sub: 'Se comparte: lo que pongas aquí lo verá también tu pareja.',
    cuerpo: `
      <p class="etiqueta">Comidas que hacéis al día</p>
      <div class="chips">${COMIDAS.map(([v, t]) => `<button type="button" class="chip" data-a="lista" data-c="comidas" data-v="${v}" ${pulsado(f.comidas.includes(v))}>${t}</button>`).join('')}</div>
      <p class="etiqueta">Tiempo para cocinar entre semana</p>
      ${seg('minutos_cocina', [[15, '15 min'], [30, '30 min'], [45, '45 min o más']], f.minutos_cocina)}
      <div class="lista">
        <label class="interruptor"><span>Batch cooking el domingo</span><input type="checkbox" data-a="check" data-c="batch_cooking" ${f.batch_cooking ? 'checked' : ''}></label>
        <label class="interruptor"><span>Nos llevamos táper al trabajo</span><input type="checkbox" data-a="check" data-c="taper" ${f.taper ? 'checked' : ''}></label>
      </div>
      <p class="etiqueta">Supermercados (pulsa en orden de preferencia)</p>
      <div class="chips">${SUPERS.map(([v, t]) => { const i = f.supermercados.indexOf(v); return `<button type="button" class="chip" data-a="lista" data-c="supermercados" data-v="${v}" ${pulsado(i >= 0)}>${i >= 0 ? i + 1 + ' · ' : ''}${t}</button>`; }).join('')}</div>`
  }),
  resultado: (f) => {
    const c = calcularObjetivos(f);
    const m = E.onb.manual;
    const v = m ? f : c;
    const kcalMacros = m ? (num(f.proteina_g) || 0) * 4 + (num(f.hidratos_g) || 0) * 4 + (num(f.grasas_g) || 0) * 9 : 0;
    return {
      ante: 'Listo', titulo: 'Tu punto de partida', sub: m ? 'Pon tus propias cifras. Las calculadas te sirven de referencia.' : 'Calculado con tus datos, tu actividad y tu objetivo.',
      cuerpo: !c ? '<p class="error">Faltan datos en “Sobre ti” para poder calcular.</p>' : `
      <div class="tarjeta" style="display:flex;flex-direction:column;gap:12px">
        ${m ? `
          <label class="campo"><span>Calorías al día</span>${caja('kcal', f.kcal ?? c.kcal, 'kcal', 'text', 'inputmode="numeric"')}</label>
          <div class="par">
            <label class="campo"><span>Proteína</span>${caja('proteina_g', f.proteina_g ?? c.proteina_g, 'g', 'text', 'inputmode="numeric"')}</label>
            <label class="campo"><span>Hidratos</span>${caja('hidratos_g', f.hidratos_g ?? c.hidratos_g, 'g', 'text', 'inputmode="numeric"')}</label>
            <label class="campo"><span>Grasas</span>${caja('grasas_g', f.grasas_g ?? c.grasas_g, 'g', 'text', 'inputmode="numeric"')}</label>
          </div>
          <p class="nota">Los macros suman ${miles(kcalMacros)} kcal. Calculado por la app: ${miles(c.kcal)} kcal · ${c.proteina_g} g / ${c.hidratos_g} g / ${c.grasas_g} g.</p>`
        : `
          <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="texto">Tu objetivo diario</span><span class="grande">${miles(v.kcal)} kcal</span></div>
          <div class="desglose">
            <div><span>Gasto estimado</span><b>${miles(c.gasto_estimado)} kcal</b></div>
            <div><span>${f.objetivo === 'mantener' ? 'Sin ajuste' : 'Ajuste por tu objetivo'}</span><b>${c.ajuste > 0 ? '+ ' : c.ajuste < 0 ? '− ' : ''}${miles(Math.abs(c.ajuste))} kcal</b></div>
          </div>
          <div class="macros">
            <div class="macro"><span>Proteína</span><b>${v.proteina_g} g</b><span>${dec((v.proteina_g / num(f.peso_kg)).toFixed(1))} g por kg</span></div>
            <div class="macro"><span>Hidratos</span><b>${v.hidratos_g} g</b><span>el resto</span></div>
            <div class="macro"><span>Grasas</span><b>${v.grasas_g} g</b><span>≈ ${Math.round((v.grasas_g * 9 / v.kcal) * 100)} %</span></div>
          </div>`}
      </div>
      ${c.limitado_por_minimo && !m ? '<div class="aviso-caja naranja">He subido las calorías al mínimo razonable para ti. Bajar más no es recomendable sin supervisión.</div>' : ''}
      <div class="aviso-caja">Es un punto de partida. En 2–3 semanas, con tus pesajes, la app sabrá cuánto gastas de verdad y lo afinará.</div>
      <p class="nota">Si estás embarazada o tienes algún problema de salud que afecte a la dieta, que un dietista-nutricionista revise estos objetivos.</p>
      <button type="button" class="boton texto-btn" data-a="manual">${m ? 'Volver al cálculo automático' : 'Ajustar a mano'}</button>`
    };
  }
};

function vistaOnboarding() {
  const o = E.onb; const paso = o.pasos[o.i]; const p = PASOS[paso](o.f);
  const ultimo = o.i === o.pasos.length - 1;
  const editar = o.modo === 'editar';
  const textoBoton = E.guardando ? 'Guardando…' : editar ? 'Guardar' : ultimo ? 'Empezar' : o.pasos[o.i + 1] === 'resultado' ? 'Calcular mi plan' : 'Siguiente';
  return `<div class="pantalla">
      <div style="display:flex;justify-content:space-between;align-items:center">
        ${o.i > 0 && !editar ? `<button type="button" class="atras" data-a="atras">${icono.atras} Atrás</button>` : editar ? `<button type="button" class="atras" data-a="ir" data-v="perfil">${icono.atras} Perfil</button>` : '<span></span>'}
        ${editar ? '' : `<span class="fecha">Paso ${o.i + 1} de ${o.pasos.length}</span>`}
      </div>
      ${editar ? '' : `<div class="progreso"><div style="width:${Math.round(((o.i + 1) / o.pasos.length) * 100)}%"></div></div>`}
      <p class="antetitulo">${esc(p.ante)}</p>
      <h1>${esc(p.titulo)}</h1>
      <p class="texto">${esc(p.sub)}</p>
      ${p.cuerpo}
      ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
    </div>
    <div class="pie"><button type="button" class="boton" data-a="siguiente" ${E.guardando ? 'disabled' : ''}>${textoBoton}</button></div>`;
}

function anillo(valor, meta, color) {
  const C = 314.2; const pct = meta ? Math.min(valor / meta, 1) : 0;
  return `<div class="anillo"><svg width="116" height="116" viewBox="0 0 116 116" role="img" aria-label="${miles(valor)} de ${miles(meta)} kcal">
    <circle cx="58" cy="58" r="50" fill="none" stroke="var(--pista)" stroke-width="11"/>
    <circle cx="58" cy="58" r="50" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}" transform="rotate(-90 58 58)"/></svg>
    <div class="centro"><b>${miles(valor)}</b><span>de ${miles(meta)} kcal</span></div></div>`;
}

function barraTabs(actual) {
  const t = [['hoy', 'Hoy'], ['plan', 'Plan'], ['recetas', 'Recetas'], ['compra', 'Compra'], ['asistente', 'Asistente']];
  return `<nav class="barra-tabs" aria-label="Secciones">${t.map(([k, n]) => `<button type="button" data-a="ir" data-v="${k}" ${actual === k ? 'aria-current="page"' : ''}>${icono[k]}${n}</button>`).join('')}</nav>`;
}

function vistaHoy() {
  const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const p = E.perfiles.find((x) => x.id === E.verPersona) || E.perfil;
  const color = p.color || 'var(--azul)';
  const yo = E.perfil;
  return `<div class="pantalla con-barra">
    <div class="cabecera">
      <div><p class="fecha">${esc(fecha.charAt(0).toUpperCase() + fecha.slice(1))}</p><h1>Hoy</h1></div>
      <button type="button" class="avatar" data-a="ir" data-v="perfil" aria-label="Perfil" style="background:var(--azul-claro);color:${esc(yo.color)}">${esc(inicial(yo.nombre))}</button>
    </div>
    ${E.perfiles.length > 1 ? `<div class="segmento">${E.perfiles.map((x) => `<button type="button" data-a="persona" data-v="${x.id}" ${pulsado(x.id === E.verPersona)} style="${x.id === E.verPersona ? `color:${esc(x.color)}` : ''}">${esc(x.nombre)}</button>`).join('')}</div>` : ''}
    ${p.configurado ? `
    <div class="tarjeta resumen">
      ${anillo(0, p.kcal, color)}
      <div class="barras">
        <p class="texto">Te quedan <b style="color:var(--tinta)">${miles(p.kcal)} kcal</b> para hoy.</p>
        ${[['Proteína', p.proteina_g], ['Hidratos', p.hidratos_g], ['Grasas', p.grasas_g]].map(([n, g]) => `<div><div class="barra-t"><b>${n}</b><span>0 / ${g} g</span></div><div class="barra"><div style="width:0;background:${color}"></div></div></div>`).join('')}
      </div>
    </div>` : `<div class="tarjeta"><p class="texto"><b>${esc(p.nombre)}</b> todavía no ha hecho su configuración inicial. Cuando entre en la app con su usuario, se la pedirá.</p></div>`}
    <div class="tarjeta"><h2>Lo siguiente: el plan semanal</h2><p class="texto" style="margin-top:6px">En la próxima versión aparecerán aquí vuestras comidas del día, con la ración de cada uno, y podréis ir marcándolas.</p></div>
  </div>${barraTabs('hoy')}`;
}

function vistaPronto(clave, titulo, texto) {
  return `<div class="pantalla con-barra"><h1>${titulo}</h1><div class="tarjeta pronto"><p class="texto">${texto}</p></div></div>${barraTabs(clave)}`;
}

function vistaPerfil() {
  const p = E.perfil; const h = E.hogar || {};
  const pareja = E.perfiles.find((x) => x.id !== E.uid);
  const filas = [
    ['sobre', 'Datos personales', `${dec(p.altura_cm)} cm · ${E.peso ? dec(E.peso) + ' kg' : 'sin peso'} · ${edad(p.fecha_nacimiento)} años`],
    ['actividad', 'Actividad', `${nombreDe(ACTIVIDAD, p.actividad)} · ${p.dias_entreno || 0} días de entreno`],
    ['objetivo', 'Objetivo', `${nombreDe(OBJETIVOS, p.objetivo)}${p.objetivo !== 'mantener' ? ' · ritmo ' + p.ritmo : ''}`],
    ['alergias', 'Alergias y gustos', `${E.alergias.length ? E.alergias.map((a) => nombreDe(ALERGENOS, a)).join(', ') : 'Sin alergias'}${p.no_me_gusta?.length ? ' · no: ' + p.no_me_gusta.join(', ') : ''}`],
    ['casa', 'Vuestra casa (común)', `${(h.comidas || []).length} comidas · ${h.batch_cooking ? 'batch el domingo' : 'sin batch'} · ${(h.supermercados || []).map((s) => nombreDe(SUPERS, s)).join(', ')}`]
  ];
  return `<div class="pantalla con-barra">
    <div><button type="button" class="atras" data-a="ir" data-v="hoy">${icono.atras} Hoy</button></div>
    <div style="display:flex;align-items:center;gap:14px">
      <span class="avatar grande-av" style="background:var(--azul-claro);color:${esc(p.color)}">${esc(inicial(p.nombre))}</span>
      <div><h1 style="font-size:28px">${esc(p.nombre)}</h1><p class="fecha">${pareja ? 'Hogar compartido con ' + esc(pareja.nombre) : 'Tu hogar'}</p></div>
    </div>
    <div class="lista">${filas.map(([k, t, s]) => `<button type="button" class="fila" data-a="editar" data-v="${k}"><span class="t"><b>${t}</b><span>${esc(s)}</span></span>${icono.flecha}</button>`).join('')}</div>
    <div class="lista">
      <label class="interruptor"><span><b style="font-weight:600">Ajuste semanal automático</b><br><span class="nota">Reajusta tus calorías con los pesajes</span></span><input type="checkbox" data-a="auto" ${p.ajuste_auto ? 'checked' : ''}></label>
      <button type="button" class="fila" data-a="editar" data-v="resultado"><span class="t"><b>Calorías y macros</b><span>${miles(p.kcal)} kcal · ${p.proteina_g} g proteína · ${p.hidratos_g} g hidratos · ${p.grasas_g} g grasas</span></span>${icono.flecha}</button>
    </div>
    <div class="aviso-caja">Si cambias algo, el plan se rehará a partir de la semana que viene. La semana en curso no se toca.</div>
    <button type="button" class="boton sec" data-a="salir">Cerrar sesión</button>
  </div>${barraTabs('')}`;
}

function render() {
  const v = E.vista;
  app.innerHTML =
    v === 'login' ? vistaLogin() :
    v === 'sin-hogar' ? vistaSinHogar() :
    v === 'onb' ? vistaOnboarding() :
    v === 'hoy' ? vistaHoy() :
    v === 'perfil' ? vistaPerfil() :
    v === 'plan' ? vistaPronto('plan', 'Plan', 'Aquí irá el plan semanal que genera la app para los dos. Es la siguiente fase.') :
    v === 'recetas' ? vistaPronto('recetas', 'Recetas', 'Aquí podréis guardar vuestras recetas, importarlas desde un enlace y ver sus nutrientes.') :
    v === 'compra' ? vistaPronto('compra', 'Compra', 'La lista de la compra compartida saldrá sola del plan semanal.') :
    v === 'asistente' ? vistaPronto('asistente', 'Asistente', 'El asistente con IA llegará cuando el plan y las recetas estén listos.') :
    '<p class="cargando">Cargando…</p>';
}

// ---------------------------------------------------------------- eventos
app.addEventListener('input', (e) => {
  const c = e.target.dataset.c;
  if (c && E.onb && e.target.type !== 'checkbox') E.onb.f[c] = e.target.value;
});

app.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.a === 'check' && E.onb) { E.onb.f[t.dataset.c] = t.checked; return; }
  if (t.dataset.a === 'auto') {
    const { error } = await sb.from('perfiles').update({ ajuste_auto: t.checked }).eq('id', E.uid);
    if (error) { t.checked = !t.checked; alert('No se ha podido guardar el cambio.'); } else E.perfil.ajuste_auto = t.checked;
  }
  if (t.type === 'date' && E.onb) { E.onb.f[t.dataset.c] = t.value; }
});

app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target.dataset.form;
  if (form === 'login') {
    const d = new FormData(e.target);
    E.guardando = true; E.error = ''; render();
    const { error } = await sb.auth.signInWithPassword({ email: String(d.get('email')).trim(), password: String(d.get('password')) });
    E.guardando = false;
    if (error) { E.error = 'Correo o contraseña incorrectos.'; return render(); }
    E.vista = 'cargando'; await cargar();
  }
  if (form === 'nogusta') {
    const v = (E.onb.f.nuevoNoGusta || '').trim();
    if (v && !E.onb.f.no_me_gusta.includes(v)) E.onb.f.no_me_gusta.push(v);
    E.onb.f.nuevoNoGusta = ''; render();
    app.querySelector('[data-c="nuevoNoGusta"]')?.focus();
  }
});

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-a]'); if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.a, c = el.dataset.c, v = el.dataset.v;
  const f = E.onb?.f;
  if (a === 'set') { f[c] = isNaN(Number(v)) || v === '' ? v : Number(v); return render(); }
  if (a === 'mas') { f[c] = Math.min(7, Math.max(0, f[c] + Number(v))); return render(); }
  if (a === 'lista') { f[c] = f[c].includes(v) ? f[c].filter((x) => x !== v) : [...f[c], v]; return render(); }
  if (a === 'quitar') { f[c] = f[c].filter((x) => x !== v); return render(); }
  if (a === 'manual') {
    E.onb.manual = !E.onb.manual;
    if (E.onb.manual) { const k = calcularObjetivos(f); if (k) Object.assign(f, { kcal: f.kcal ?? k.kcal, proteina_g: f.proteina_g ?? k.proteina_g, hidratos_g: f.hidratos_g ?? k.hidratos_g, grasas_g: f.grasas_g ?? k.grasas_g }); }
    return render();
  }
  if (a === 'atras') { E.onb.i--; E.error = ''; render(); return scrollTo(0, 0); }
  if (a === 'siguiente') {
    const err = validarPaso(); E.error = err;
    if (err) return render();
    const o = E.onb;
    if (o.modo === 'editar' || o.i === o.pasos.length - 1) return guardarPerfil();
    o.i++; render(); return scrollTo(0, 0);
  }
  if (a === 'editar') { empezarOnboarding('editar', v); render(); return scrollTo(0, 0); }
  if (a === 'persona') { E.verPersona = v; return render(); }
  if (a === 'ir') { E.vista = v; E.onb = null; E.error = ''; render(); return scrollTo(0, 0); }
  if (a === 'reintentar') { E.vista = 'cargando'; E.error = ''; render(); return cargar(); }
  if (a === 'salir') { await sb.auth.signOut(); E.vista = 'login'; E.perfil = null; E.onb = null; return render(); }
});

sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') { E.vista = 'login'; render(); } });
cargar();
