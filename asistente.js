// Asistente con IA: conoce vuestros objetivos, alergias, el plan y lo comido hoy
import {
  sb, E, render, esc, miles, icono, barraTabs, avisoFlotante, aviso,
  cargarRecetas, nutrReceta, restriccionesHogar, nombreDe, ALERGENOS, OBJETIVOS, COMIDAS, hoyISO, lunesDe, diaLargo, ia
} from './comun.js';
import { cargarPlan } from './plan.js';
import { cargarHoy } from './hoy.js';

async function cargarChat() {
  await cargarRecetas();
  await cargarHoy();
  const { data, error } = await sb.from('mensajes_asistente').select('*').order('creado', { ascending: false }).limit(40);
  if (error) throw error;
  E.chat = data.reverse();
}

function contexto() {
  const restr = restriccionesHogar(); const hoy = hoyISO();
  const lineas = [`Hoy es ${diaLargo(hoy)}. Habla con: ${E.perfil.nombre}.`];
  for (const p of E.perfiles) {
    const full = p.id === E.uid ? E.perfil : p;
    lineas.push(`- ${p.nombre}: objetivo ${nombreDe(OBJETIVOS, full.objetivo || '') || 'sin definir'}; ${p.kcal || '?'} kcal, ${p.proteina_g || '?'} g proteína, ${p.hidratos_g || '?'} g hidratos, ${p.grasas_g || '?'} g grasas al día.`);
    const comido = E.registrosHoy.filter((r) => r.perfil_id === p.id).reduce((s, r) => s + Number(r.kcal), 0);
    lineas.push(`  Hoy lleva registradas ${miles(comido)} kcal.`);
  }
  lineas.push(`Alérgenos que NO pueden aparecer: ${[...restr.alergias].map((x) => nombreDe(ALERGENOS, x)).join(', ') || 'ninguno'}${restr.trazas ? ' (tampoco trazas)' : ''}.`);
  if (restr.noGusta.length) lineas.push(`No les gusta: ${restr.noGusta.join(', ')}.`);
  if (E.hogar) lineas.push(`Cocinan unos ${E.hogar.minutos_cocina} min entre semana; batch cooking: ${E.hogar.batch_cooking ? 'sí, el domingo' : 'no'}; táper: ${E.hogar.taper ? 'sí' : 'no'}.`);
  if (E.plan) {
    lineas.push('Plan de esta semana:');
    for (const c of E.plan.comidas.filter((x) => x.dia >= hoy).slice(0, 20)) {
      const r = c.receta_id ? E.recetas.get(c.receta_id) : null;
      lineas.push(`  ${c.dia} ${nombreDe(COMIDAS, c.momento)}: ${r ? r.titulo + ` (${miles(nutrReceta(r).kcal)} kcal/ración)` : c.fuera ? 'comen fuera' : 'sin receta'}`);
    }
  }
  return lineas.join('\n');
}

const SUGERENCIAS = ['¿Qué ceno hoy para cuadrar el día?', 'Ideas de meriendas con mucha proteína', '¿Cómo organizo el batch del domingo?', 'Sustituye un ingrediente de una receta'];

function vistaAsistente() {
  return `<div class="pantalla con-barra chat-pantalla">
    <div class="cabecera"><div><h1>Asistente</h1><p class="fecha">Conoce vuestro plan, objetivos y alergias</p></div>
      ${E.chat.length ? '<button type="button" class="boton sec peq" data-a="chat-borrar">Borrar</button>' : ''}</div>
    <div class="burbujas" id="burbujas">
      ${!E.chat.length ? `<div class="burbuja ia">Hola, ${esc(E.perfil.nombre)}. Pregúntame lo que quieras sobre vuestras comidas: qué cenar, cómo sustituir algo, ideas para el batch… Si quieres una receta nueva para guardarla, usa «Crear con IA» en Recetas.</div>` : ''}
      ${E.chat.map((m) => `<div class="burbuja ${m.rol === 'asistente' ? 'ia' : 'yo'}">${esc(m.texto).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</div>`).join('')}
      ${E.f.pensando ? '<div class="burbuja ia escribiendo">Pensando…</div>' : ''}
    </div>
    <div class="chips desliza">${SUGERENCIAS.map((s) => `<button type="button" class="chip" data-a="chat-sugerencia" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <form class="chip-input" data-form="chat"><label class="caja"><span class="solo-lectores">Mensaje</span><input data-f="mensaje" value="${esc(E.f.mensaje || '')}" placeholder="Pregunta o pide algo…" autocomplete="off"></label>
      <button class="boton peq" style="width:auto" ${E.f.pensando ? 'disabled' : ''}>Enviar</button></form>
    <p class="nota">Orientación general: no sustituye a un dietista-nutricionista.</p>
  </div>${barraTabs('asistente')}${avisoFlotante()}`;
}

async function enviar(texto) {
  texto = texto.trim(); if (!texto || E.f.pensando) return;
  E.f.mensaje = ''; E.f.pensando = true;
  E.chat.push({ rol: 'usuario', texto }); render(); bajar();
  await sb.from('mensajes_asistente').insert({ hogar_id: E.hogar.id, perfil_id: E.uid, rol: 'usuario', texto });
  try {
    const d = await ia('chat', { mensajes: E.chat.slice(-12), contexto: contexto() });
    E.chat.push({ rol: 'asistente', texto: d.texto });
    await sb.from('mensajes_asistente').insert({ hogar_id: E.hogar.id, perfil_id: E.uid, rol: 'asistente', texto: d.texto });
  } catch (e) { aviso('El asistente no ha respondido: ' + e.message); }
  E.f.pensando = false; render(); bajar();
}
const bajar = () => requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));

export const vistas = { asistente: vistaAsistente };
export const entrar = { asistente: async () => { E.f = {}; await cargarChat(); } };
export const despues = { asistente: () => bajar() };
export const acciones = {
  'chat-sugerencia': (el) => enviar(el.dataset.v),
  'chat-borrar': async () => {
    if (!confirm('¿Borrar toda tu conversación con el asistente?')) return;
    const { error } = await sb.from('mensajes_asistente').delete().eq('perfil_id', E.uid);
    if (error) return aviso('No se ha podido borrar.');
    E.chat = []; render();
  }
};
export const formularios = { chat: () => enviar(E.f.mensaje || '') };
