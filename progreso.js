// Progreso: pesajes, tendencia y ajuste semanal de calorías
import {
  sb, E, render, esc, num, miles, dec, icono, pulsado, avisoFlotante, aviso, hoyISO, sumaDias, redondea
} from './comun.js';

const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const AJUSTE = { perder_grasa: { suave: -250, moderado: -500, rapido: -750 }, ganar_musculo: { suave: 150, moderado: 250, rapido: 400 }, recomposicion: { suave: -150, moderado: -250, rapido: -350 }, mantener: { suave: 0, moderado: 0, rapido: 0 } };

async function cargarProgreso() {
  const desde = sumaDias(hoyISO(), -120);
  const [{ data: pes, error }, { data: regs, error: e2 }, { data: hist, error: e3 }] = await Promise.all([
    sb.from('pesajes').select('*').gte('dia', desde).order('dia'),
    sb.from('registros').select('perfil_id,dia,kcal').gte('dia', sumaDias(hoyISO(), -28)),
    sb.from('historial_objetivos').select('*').order('creado', { ascending: false }).limit(20)
  ]);
  if (error || e2 || e3) throw error || e2 || e3;
  E.pesajes = pes; E.f.regs = regs; E.f.hist = hist;
}

// Tendencia suavizada del peso (media móvil exponencial por días)
function tendencia(pesajes) {
  const res = []; let t = null; let prev = null;
  for (const p of pesajes) {
    const w = Number(p.peso_kg);
    if (t == null) t = w;
    else { const dias = Math.max(1, (new Date(p.dia) - new Date(prev)) / 864e5); const a = 1 - Math.pow(0.9, dias); t = t + a * (w - t); }
    res.push({ dia: p.dia, peso: w, t }); prev = p.dia;
  }
  return res;
}
function pendiente(puntos) { // kg por día, regresión lineal sobre la tendencia
  if (puntos.length < 2) return null;
  const x0 = new Date(puntos[0].dia).getTime();
  const xs = puntos.map((p) => (new Date(p.dia).getTime() - x0) / 864e5), ys = puntos.map((p) => p.t);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const num_ = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0), den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return den ? num_ / den : null;
}

export function estimar(perfilId) {
  const hoy = hoyISO();
  const pes = tendencia(E.pesajes.filter((p) => p.perfil_id === perfilId));
  const ult = pes.filter((p) => p.dia >= sumaDias(hoy, -21));
  const porDia = new Map();
  for (const r of (E.f.regs || []).filter((r) => r.perfil_id === perfilId && r.dia >= sumaDias(hoy, -21) && r.dia < hoy)) porDia.set(r.dia, (porDia.get(r.dia) || 0) + Number(r.kcal));
  const completos = [...porDia.values()].filter((k) => k >= 800); // días con registro razonablemente completo
  const media = completos.length ? completos.reduce((a, b) => a + b) / completos.length : null;
  const pend = ult.length >= 2 ? pendiente(ult) : null;
  const span = ult.length ? (new Date(ult[ult.length - 1].dia) - new Date(ult[0].dia)) / 864e5 : 0;
  const fiable = completos.length >= 10 && ult.length >= 5 && span >= 10;
  const gasto = fiable && pend != null ? media - pend * 7700 : null;
  return { pes, ult, media, pend, gasto, completos: completos.length, pesajes: ult.length, fiable };
}

function grafica(pes, color) {
  if (pes.length < 2) return '<p class="texto" style="padding:20px 0;text-align:center">Con dos pesajes empezarás a ver la gráfica.</p>';
  const W = 320, H = 150; const ws = pes.flatMap((p) => [p.peso, p.t]);
  const lo = Math.min(...ws) - 0.3, hi = Math.max(...ws) + 0.3;
  const t0 = new Date(pes[0].dia).getTime(), t1 = Math.max(new Date(pes[pes.length - 1].dia).getTime(), t0 + 864e5);
  const X = (d) => (6 + (new Date(d).getTime() - t0) / (t1 - t0) * (W - 12)).toFixed(1), Y = (w) => (10 + (hi - w) / (hi - lo) * (H - 20)).toFixed(1);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Peso de ${dec(pes[0].peso)} a ${dec(pes[pes.length - 1].peso)} kilos">
    ${[0.25, 0.5, 0.75].map((k) => `<line x1="0" x2="${W}" y1="${(10 + k * (H - 20)).toFixed(1)}" y2="${(10 + k * (H - 20)).toFixed(1)}" stroke="var(--linea2)"/>`).join('')}
    <path d="${pes.map((p) => `M${X(p.dia)} ${Y(p.peso)}h0`).join(' ')}" stroke="var(--gris)" stroke-opacity=".5" stroke-width="5.5" stroke-linecap="round"/>
    <polyline points="${pes.map((p) => `${X(p.dia)},${Y(p.t)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function propuesta(p, est) {
  if (!est.gasto) return null;
  const peso = est.ult[est.ult.length - 1].t;
  const minimo = p.sexo === 'hombre' ? 1500 : 1200;
  const nuevo = Math.max(minimo, redondea(est.gasto + ((AJUSTE[p.objetivo] || AJUSTE.mantener)[p.ritmo || 'moderado']), 50));
  if (Math.abs(nuevo - p.kcal) < 75) return null;
  const grasas = redondea(Math.max(nuevo * 0.28 / 9, peso * 0.7), 5);
  const hidratos = redondea(Math.max((nuevo - p.proteina_g * 4 - grasas * 9) / 4, 0), 5);
  return { kcal: nuevo, proteina_g: p.proteina_g, grasas_g: grasas, hidratos_g: hidratos, gasto: redondea(est.gasto, 50) };
}

function vistaProgreso() {
  const quien = E.f.quien || E.uid;
  const p = quien === E.uid ? E.perfil : E.perfiles.find((x) => x.id === quien);
  const est = estimar(quien); const yo = quien === E.uid;
  const ultimo = est.pes[est.pes.length - 1];
  const prop = yo && E.perfil.ajuste_auto ? propuesta(E.perfil, est) : null;
  const descartada = leer('plato-ajuste-descartado') === `${hoyISO().slice(0, 8)}${Math.floor(new Date().getDate() / 7)}`;
  return `<div class="pantalla">
    <div><button type="button" class="atras" data-a="ir" data-v="hoy">${icono.atras} Hoy</button></div>
    <h1>Progreso</h1>
    ${E.perfiles.length > 1 ? `<div class="segmento">${E.perfiles.map((x) => `<button type="button" data-a="f-set" data-c="quien" data-v="${x.id}" ${pulsado(x.id === quien)} style="${x.id === quien ? `color:${esc(x.color)}` : ''}">${esc(x.nombre)}</button>`).join('')}</div>` : ''}
    ${yo ? `<form class="chip-input" data-form="pesaje"><label class="caja"><span class="solo-lectores">Peso de hoy</span><input data-f="peso" inputmode="decimal" value="${esc(E.f.peso || '')}" placeholder="Peso de hoy"><span class="ud">kg</span></label><button class="boton peq" style="width:auto">Guardar</button></form>
      <p class="nota">Pésate por la mañana, en ayunas y después de ir al baño. Con 3–4 pesajes a la semana basta.</p>` : ''}
    <div class="tarjeta">
      <div style="display:flex;justify-content:space-between;align-items:baseline"><b>Peso</b>${ultimo ? `<span class="nota">tendencia: <b style="color:${esc(p.color)}">${dec(Math.round(ultimo.t * 10) / 10)} kg</b></span>` : ''}</div>
      ${grafica(est.pes.slice(-60), p.color || 'var(--azul)')}
      <p class="nota">Puntos: pesajes · línea: tendencia (quita el ruido del agua y la sal).</p>
    </div>
    <div class="macros" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="macro tarjeta"><span>Ritmo actual</span><b>${est.pend != null ? (est.pend * 7 > 0 ? '+' : '') + dec(Math.round(est.pend * 7 * 100) / 100, 2) + ' kg/sem' : '—'}</b><span>últimas 3 semanas</span></div>
      <div class="macro tarjeta"><span>Gasto real estimado</span><b>${est.gasto ? miles(redondea(est.gasto, 50)) + ' kcal' : '—'}</b><span>${est.fiable ? 'al día' : `faltan datos (${est.completos}/10 días, ${est.pesajes}/5 pesajes)`}</span></div>
    </div>
    ${prop && !descartada ? `<div class="tarjeta oscura" style="display:flex;flex-direction:column;gap:10px">
      <p class="antetitulo" style="color:inherit;opacity:.8">Revisión semanal</p>
      <p style="margin:0;line-height:1.45">Con tus registros y pesajes, gastas unas ${miles(prop.gasto)} kcal al día. Para tu objetivo te propongo pasar de ${miles(E.perfil.kcal)} a <b>${miles(prop.kcal)} kcal</b> (${prop.proteina_g} g proteína · ${prop.hidratos_g} g hidratos · ${prop.grasas_g} g grasas).</p>
      <div class="par"><button type="button" class="boton claro peq" data-a="ajuste-aplicar">Aplicar</button><button type="button" class="boton contorno peq" data-a="ajuste-mantener">Mantener</button></div>
      <p class="nota" style="color:inherit;opacity:.8">Se aplica al plan cuando rehagáis la semana.</p>
    </div>` : ''}
    ${!est.fiable ? `<div class="aviso-caja">Para calcular tu gasto real hacen falta al menos 10 días bien registrados y 5 pesajes en las últimas 3 semanas. Marca las comidas en Hoy y apunta lo que comas fuera del plan.</div>` : ''}
    ${(E.f.hist || []).filter((h) => h.perfil_id === quien).length ? `<p class="etiqueta">Cambios de objetivo</p><div class="lista">${E.f.hist.filter((h) => h.perfil_id === quien).slice(0, 6).map((h) => `<div class="fila-sim"><span>${new Date(h.desde + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · ${h.motivo === 'inicial' ? 'inicial' : h.motivo === 'manual' ? 'a mano' : 'ajuste semanal'}</span><b>${miles(h.kcal)} kcal</b></div>`).join('')}</div>` : ''}
  </div>${avisoFlotante()}`;
}

export const vistas = { progreso: vistaProgreso };
export const entrar = { progreso: async () => { E.f = { quien: E.uid }; await cargarProgreso(); } };
export const acciones = {
  'ajuste-aplicar': async () => {
    const prop = propuesta(E.perfil, estimar(E.uid)); if (!prop) return;
    const { kcal, proteina_g, hidratos_g, grasas_g, gasto } = prop;
    const { error } = await sb.from('perfiles').update({ kcal, proteina_g, hidratos_g, grasas_g }).eq('id', E.uid);
    if (error) return aviso('No se ha podido aplicar.');
    await sb.from('historial_objetivos').insert({ perfil_id: E.uid, desde: hoyISO(), kcal, proteina_g, hidratos_g, grasas_g, gasto_estimado: gasto, motivo: 'ajuste_semanal' });
    Object.assign(E.perfil, { kcal, proteina_g, hidratos_g, grasas_g });
    const yo = E.perfiles.find((x) => x.id === E.uid); if (yo) Object.assign(yo, { kcal, proteina_g, hidratos_g, grasas_g });
    await cargarProgreso(); aviso('Objetivo actualizado: ' + miles(kcal) + ' kcal');
  },
  'ajuste-mantener': () => { guardar('plato-ajuste-descartado', `${hoyISO().slice(0, 8)}${Math.floor(new Date().getDate() / 7)}`); render(); }
};
export const formularios = {
  pesaje: async () => {
    const w = num(E.f.peso);
    if (!w || w < 30 || w > 250) return aviso('Escribe el peso en kilos, por ejemplo 72,4');
    const { error } = await sb.from('pesajes').upsert({ perfil_id: E.uid, dia: hoyISO(), peso_kg: w }, { onConflict: 'perfil_id,dia' });
    if (error) return aviso('No se ha podido guardar el peso.');
    E.peso = w; E.f.peso = ''; await cargarProgreso(); aviso('Peso guardado');
  }
};
