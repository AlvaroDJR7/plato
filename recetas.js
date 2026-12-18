// Recetas: lista, detalle, edición, importar desde enlace y crear con IA
import {
  sb, E, render, esc, num, miles, dec, icono, barraTabs, pulsado, avisoFlotante, aviso, norm,
  cargarRecetas, cargarAlimentos, nutrReceta, alergenosReceta, motivoNoApta, restriccionesHogar,
  nombreDe, ALERGENOS, buscarLocal, buscarEnvasados, guardarEnvasado, buscarAlimentoPorNombre, crearAlimento, ia, raciones
} from './comun.js';

const MOMENTOS = [['desayuno', 'Desayuno'], ['comida', 'Comida'], ['merienda', 'Merienda'], ['cena', 'Cena']];

// ---------------------------------------------------------------- lista
function vistaLista() {
  const f = E.f; const restr = restriccionesHogar();
  const filtro = f.momento || 'todas'; const t = norm(f.busca || '');
  const lista = [...E.recetas.values()]
    .filter((r) => filtro === 'todas' || (filtro === 'favoritas' ? r.favorita : (r.etiquetas || []).includes(filtro)))
    .filter((r) => !t || norm(r.titulo).includes(t));
  return `<div class="pantalla con-barra">
    <div class="cabecera"><h1>Recetas</h1>
      <button type="button" class="boton peq" data-a="receta-nueva">${icono.mas} Nueva</button></div>
    <div class="par">
      <button type="button" class="boton sec peq" data-a="ir" data-v="receta-importar">Importar de un enlace</button>
      <button type="button" class="boton sec peq" data-a="ir" data-v="receta-ia">${icono.chispa} Crear con IA</button>
    </div>
    <label class="caja"><span class="solo-lectores">Buscar receta</span><input data-f="busca" value="${esc(f.busca || '')}" placeholder="Buscar receta" type="search"></label>
    <div class="chips">${[['todas', 'Todas'], ['favoritas', 'Favoritas'], ...MOMENTOS].map(([v, n]) => `<button type="button" class="chip" data-a="f-set" data-c="momento" data-v="${v}" ${pulsado(filtro === v)}>${n}</button>`).join('')}</div>
    <p class="nota">${lista.length} ${lista.length === 1 ? 'receta' : 'recetas'} · kcal y proteína por ración</p>
    <div class="lista">${lista.map((r) => {
      const n = nutrReceta(r); const no = motivoNoApta(r, restr);
      return `<button type="button" class="fila" data-a="receta-abrir" data-v="${r.id}">
        <span class="t"><b>${r.favorita ? '★ ' : ''}${esc(r.titulo)}</b>
        <span>${miles(n.kcal)} kcal · ${Math.round(n.proteina)} g prot.${r.minutos ? ' · ' + r.minutos + ' min' : ''}${r.apta_batch ? ' · batch' : ''}</span>
        ${no ? `<span class="rojo-txt">${esc(no)}</span>` : ''}</span>${icono.flecha}</button>`;
    }).join('') || '<p class="texto" style="padding:14px 0">No hay recetas con ese filtro.</p>'}</div>
  </div>${barraTabs('recetas')}${avisoFlotante()}`;
}

// ---------------------------------------------------------------- detalle
function vistaDetalle() {
  const r = E.recetas.get(E.f.recetaId);
  if (!r) return '<div class="pantalla"><p class="texto">Receta no encontrada.</p></div>';
  const n = nutrReceta(r); const { alergenos, trazas } = alergenosReceta(r);
  const no = motivoNoApta(r); const tab = E.f.tab || 'ing';
  const ctx = E.f.contexto; // raciones de cada persona si se abre desde el plan
  const totalRac = ctx ? ctx.reduce((s, c) => s + c.factor, 0) : null;
  const factorIng = ctx ? totalRac / Number(r.raciones) : 1;
  const pesoFinal = num(r.peso_final_g);
  return `<div class="pantalla">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <button type="button" class="atras" data-a="volver">${icono.atras} Volver</button>
      <div style="display:flex;gap:8px">
        <button type="button" class="boton sec peq" data-a="receta-fav" aria-label="${r.favorita ? 'Quitar de favoritas' : 'Marcar como favorita'}">${r.favorita ? '★' : '☆'}</button>
        <button type="button" class="boton sec peq" data-a="receta-editar">Editar</button>
      </div>
    </div>
    <div>
      <p class="antetitulo">${r.origen === 'enlace' ? 'Importada de enlace' : r.origen === 'ia' ? 'Creada con IA' : 'Receta'}</p>
      <h1>${esc(r.titulo)}</h1>
      <p class="texto">${[r.minutos ? r.minutos + ' min' : '', dec(r.raciones) + ' raciones', r.se_congela ? 'se congela bien' : '', r.apta_batch ? 'apta para batch' : ''].filter(Boolean).join(' · ')}</p>
    </div>
    ${no ? `<div class="aviso-caja naranja">${esc(no)}</div>` : `<div class="aviso-caja">Sin alérgenos de vuestros perfiles. Revisa siempre la etiqueta de los envasados.</div>`}
    ${ctx ? `<div class="tarjeta"><p class="etiqueta" style="margin:0 0 8px">Raciones de este plato</p>
      ${ctx.map((c) => `<div class="fila-sim"><span style="color:${esc(c.color)};font-weight:600">${esc(c.nombre)}</span><span>${raciones(c.factor)}${pesoFinal ? ` · <b>${miles(pesoFinal / Number(r.raciones) * c.factor)} g</b> en el plato` : ''}</span></div>`).join('')}
      <form class="par" data-form="peso-final" style="margin-top:10px;align-items:flex-end">
        <label class="campo"><span>Peso de la olla al terminar (opcional)</span><span class="caja"><input data-f="pesoFinal" inputmode="numeric" value="${esc(E.f.pesoFinal ?? (pesoFinal || ''))}" placeholder="Para saber cuántos gramos os toca"><span class="ud">g</span></span></label>
        <button class="boton sec peq" style="width:auto">Guardar</button>
      </form>
      <p class="nota" style="margin-top:6px">Pesa todo lo cocinado de la receta entera (sin la olla) y la app os dice cuánto servir a cada uno.</p>
    </div>` : ''}
    <div class="segmento">${[['ing', 'Ingredientes'], ['pasos', 'Pasos'], ['nut', 'Nutrientes']].map(([k, t]) => `<button type="button" data-a="f-set" data-c="tab" data-v="${k}" ${pulsado(tab === k)}>${t}</button>`).join('')}</div>
    ${tab === 'ing' ? `<div class="lista">${r.ingredientes.map((i) => { const a = E.alimentos.get(i.alimento_id); return `<div class="fila-sim"><span>${esc(a?.nombre || '¿?')}${i.nota ? ` <span class="nota">(${esc(i.nota)})</span>` : ''}</span><b>${miles(i.gramos * factorIng)} g</b></div>`; }).join('')}</div>
      <p class="nota">${ctx ? `Cantidades para lo que coméis los dos (${raciones(totalRac)}).` : `Cantidades para la receta entera (${dec(r.raciones)} raciones).`}</p>` : ''}
    ${tab === 'pasos' ? `<div class="tarjeta"><ol class="pasos">${(r.pasos || []).map((p) => `<li>${esc(p)}</li>`).join('') || '<li>Sin pasos escritos.</li>'}</ol></div>` : ''}
    ${tab === 'nut' ? `<div class="tarjeta"><div class="tabla-nut">
      <span class="cab">Por ración</span><span class="cab">${ctx ? esc(ctx[0].nombre) : '1 ración'}</span><span class="cab">${ctx && ctx[1] ? esc(ctx[1].nombre) : ''}</span>
      ${[['Energía', 'kcal', ' kcal'], ['Proteína', 'proteina', ' g'], ['Hidratos', 'hidratos', ' g'], ['Grasas', 'grasas', ' g'], ['Fibra', 'fibra', ' g']].map(([t, k, u]) => `<span>${t}</span><b>${miles(n[k] * (ctx ? ctx[0].factor : 1))}${u}</b><b>${ctx && ctx[1] ? miles(n[k] * ctx[1].factor) + u : ''}</b>`).join('')}
      </div>
      <p class="nota" style="margin-top:10px">Alérgenos: ${alergenos.size ? [...alergenos].map((x) => nombreDe(ALERGENOS, x)).join(', ') : 'ninguno'}${trazas.size ? ` · Puede contener trazas de: ${[...trazas].map((x) => nombreDe(ALERGENOS, x)).join(', ')}` : ''}</p></div>` : ''}
    <button type="button" class="boton texto-btn rojo-txt" data-a="receta-borrar">Borrar receta</button>
  </div>${avisoFlotante()}`;
}

// ---------------------------------------------------------------- edición
function nuevaFormReceta(r) {
  return {
    id: r?.id || null, titulo: r?.titulo || '', raciones: r?.raciones || 2, minutos: r?.minutos || '',
    momentos: [...(r?.etiquetas || [])], apta_batch: !!r?.apta_batch, se_congela: !!r?.se_congela,
    origen: r?.origen || 'propia', url_origen: r?.url_origen || null,
    ingredientes: (r?.ingredientes || []).map((i) => ({ alimento_id: i.alimento_id, nombre: E.alimentos.get(i.alimento_id)?.nombre || '', gramos: i.gramos, nota: i.nota || '' })),
    pasosTexto: (r?.pasos || []).join('\n'), busca: '', resultados: [], envasados: [], volverA: r?.id ? 'receta' : 'recetas'
  };
}

function totalesForm(f) {
  const t = { kcal: 0, proteina: 0 };
  for (const i of f.ingredientes) {
    const g = num(i.gramos) || 0;
    const a = i.alimento_id ? E.alimentos.get(i.alimento_id) : null;
    const k = a ? a.kcal : num(i.est?.kcal100) || 0; const p = a ? a.proteina : num(i.est?.proteina100) || 0;
    t.kcal += k * g / 100; t.proteina += p * g / 100;
  }
  const rac = num(f.raciones) || 1;
  return { kcal: t.kcal / rac, proteina: t.proteina / rac };
}

function vistaEditar() {
  const f = E.f; const tot = totalesForm(f);
  return `<div class="pantalla">
    <div><button type="button" class="atras" data-a="volver">${icono.atras} Cancelar</button></div>
    <h1>${f.id ? 'Editar receta' : 'Nueva receta'}</h1>
    ${f.url_origen ? `<p class="nota">Importada de ${esc(f.url_origen)}. Revisa las cantidades antes de guardar.</p>` : ''}
    <label class="campo"><span>Título</span><span class="caja"><input data-f="titulo" value="${esc(f.titulo)}"></span></label>
    <div class="par">
      <label class="campo"><span>Raciones</span><span class="caja"><input data-f="raciones" inputmode="decimal" value="${esc(dec(f.raciones))}"></span></label>
      <label class="campo"><span>Tiempo</span><span class="caja"><input data-f="minutos" inputmode="numeric" value="${esc(f.minutos)}"><span class="ud">min</span></span></label>
    </div>
    <p class="etiqueta">Para qué comida sirve</p>
    <div class="chips">${MOMENTOS.map(([v, n]) => `<button type="button" class="chip" data-a="f-lista" data-c="momentos" data-v="${v}" ${pulsado(f.momentos.includes(v))}>${n}</button>`).join('')}</div>
    <div class="lista">
      <label class="interruptor"><span>Apta para batch cooking</span><input type="checkbox" data-f="apta_batch" ${f.apta_batch ? 'checked' : ''}></label>
      <label class="interruptor"><span>Se congela bien</span><input type="checkbox" data-f="se_congela" ${f.se_congela ? 'checked' : ''}></label>
    </div>
    <p class="etiqueta">Ingredientes (gramos para la receta entera, en crudo)</p>
    <div class="lista">${f.ingredientes.map((i, k) => `<div class="fila-ing">
        <span class="t">${esc(i.nombre)}${!i.alimento_id ? ' <span class="nota">· valores estimados</span>' : ''}</span>
        <span class="caja mini"><input data-f="ingredientes.${k}.gramos" inputmode="decimal" value="${esc(dec(i.gramos))}" aria-label="Gramos de ${esc(i.nombre)}"><span class="ud">g</span></span>
        <button type="button" class="icono-btn" data-a="ing-quitar" data-v="${k}" aria-label="Quitar ${esc(i.nombre)}">${icono.borrar}</button>
      </div>`).join('') || '<p class="texto" style="padding:12px 0">Añade el primer ingrediente con el buscador.</p>'}</div>
    <form class="chip-input" data-form="buscar-ing"><span class="caja"><input data-f="busca" value="${esc(f.busca)}" placeholder="Buscar alimento para añadir" type="search" aria-label="Buscar alimento"></span><button class="boton sec peq" style="width:auto">Buscar</button></form>
    ${f.resultados.length || f.buscado ? `<div class="lista">${f.resultados.map((a) => `<button type="button" class="fila" data-a="ing-anadir" data-v="${a.id}"><span class="t"><b>${esc(a.nombre)}</b><span>${a.marca ? esc(a.marca) + ' · ' : ''}${miles(a.kcal)} kcal / 100 g</span></span>${icono.mas}</button>`).join('')}
      ${f.envasados.map((a, k) => `<button type="button" class="fila" data-a="ing-envasado" data-v="${k}"><span class="t"><b>${esc(a.nombre)}</b><span>${a.marca ? esc(a.marca) + ' · ' : ''}${miles(a.kcal)} kcal / 100 g · envasado</span></span>${icono.mas}</button>`).join('')}
      <div class="par" style="padding:8px 0">
        <button type="button" class="boton sec peq" data-a="ing-buscar-off">Buscar envasados</button>
        <button type="button" class="boton sec peq" data-a="ing-estimar">${icono.chispa} Estimar con IA</button>
      </div></div>` : ''}
    <p class="nota">Por ración: ${miles(tot.kcal)} kcal · ${Math.round(tot.proteina)} g de proteína</p>
    <label class="campo"><span>Pasos (uno por línea)</span><textarea data-f="pasosTexto" rows="6">${esc(f.pasosTexto)}</textarea></label>
    ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
  </div>
  <div class="pie"><button type="button" class="boton" data-a="receta-guardar" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Guardando…' : 'Guardar receta'}</button></div>${avisoFlotante()}`;
}

// ---------------------------------------------------------------- importar y crear con IA
function vistaImportar() {
  return `<div class="pantalla">
    <div><button type="button" class="atras" data-a="ir" data-v="recetas">${icono.atras} Recetas</button></div>
    <h1>Importar de un enlace</h1>
    <p class="texto">Pega el enlace de una receta de cualquier web. El asistente sacará los ingredientes en gramos y los pasos, y podrás revisarlos antes de guardar.</p>
    <form data-form="importar" style="display:flex;flex-direction:column;gap:12px">
      <label class="campo"><span>Enlace</span><span class="caja"><input data-f="url" type="url" value="${esc(E.f.url || '')}" placeholder="https://…"></span></label>
      ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
      <button class="boton" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Leyendo la receta…' : 'Importar'}</button>
    </form>
  </div>`;
}
function vistaIA() {
  const restr = restriccionesHogar();
  return `<div class="pantalla">
    <div><button type="button" class="atras" data-a="ir" data-v="recetas">${icono.atras} Recetas</button></div>
    <h1>Crear con IA</h1>
    <p class="texto">Describe lo que os apetece. El asistente ya sabe vuestras alergias${restr.alergias.size ? ` (${[...restr.alergias].map((x) => nombreDe(ALERGENOS, x)).join(', ')})` : ''} y lo que no os gusta.</p>
    <form data-form="crear-ia" style="display:flex;flex-direction:column;gap:12px">
      <label class="campo"><span>Petición</span><textarea data-f="peticion" rows="4" placeholder="Por ejemplo: una cena rápida con pescado, alta en proteína y para 2">${esc(E.f.peticion || '')}</textarea></label>
      <div class="chips">${['Cena rápida con mucha proteína', 'Guiso para batch que se congele', 'Desayuno dulce sin azúcar añadido', 'Comida de táper con legumbres'].map((t) => `<button type="button" class="chip" data-a="f-set" data-c="peticion" data-v="${t}">${t}</button>`).join('')}</div>
      ${E.error ? `<p class="error" role="alert">${esc(E.error)}</p>` : ''}
      <button class="boton" ${E.guardando ? 'disabled' : ''}>${E.guardando ? 'Creando la receta…' : 'Crear receta'}</button>
    </form>
  </div>`;
}

// Convierte la respuesta de la IA en un formulario editable
function formDesdeIA(d, origen, url) {
  const f = nuevaFormReceta(null);
  Object.assign(f, {
    titulo: d.titulo || '', raciones: num(d.raciones) || 2, minutos: num(d.minutos) || '',
    momentos: (d.momentos || []).filter((m) => MOMENTOS.some((x) => x[0] === m)),
    apta_batch: !!d.apta_batch, se_congela: !!d.se_congela, pasosTexto: (d.pasos || []).join('\n'),
    origen, url_origen: url || null, volverA: 'recetas'
  });
  f.ingredientes = (d.ingredientes || []).filter((i) => i && i.nombre && num(i.gramos)).map((i) => {
    const a = buscarAlimentoPorNombre(i.nombre);
    return a ? { alimento_id: a.id, nombre: a.nombre, gramos: Math.round(num(i.gramos)) } : { alimento_id: null, nombre: i.nombre, gramos: Math.round(num(i.gramos)), est: i };
  });
  return f;
}

// ---------------------------------------------------------------- acciones
async function guardarReceta() {
  const f = E.f;
  if (!f.titulo.trim()) { E.error = 'Ponle un título.'; return render(); }
  if (!num(f.raciones) || num(f.raciones) <= 0) { E.error = 'Indica cuántas raciones salen.'; return render(); }
  if (!f.ingredientes.length) { E.error = 'Añade al menos un ingrediente.'; return render(); }
  if (f.ingredientes.some((i) => !num(i.gramos) || num(i.gramos) <= 0)) { E.error = 'Revisa los gramos: todos deben ser mayores que cero.'; return render(); }
  E.guardando = true; E.error = ''; render();
  try {
    // Crea los alimentos que solo tenían valores estimados
    for (const i of f.ingredientes) {
      if (!i.alimento_id) { const a = await crearAlimento({ ...(i.est || {}), nombre: i.nombre }, 'ia'); i.alimento_id = a.id; }
    }
    const fila = {
      hogar_id: E.hogar.id, titulo: f.titulo.trim(), raciones: num(f.raciones), minutos: num(f.minutos),
      etiquetas: f.momentos, apta_batch: f.apta_batch, se_congela: f.se_congela,
      pasos: f.pasosTexto.split('\n').map((s) => s.trim()).filter(Boolean), origen: f.origen, url_origen: f.url_origen
    };
    let id = f.id;
    if (id) {
      const { error } = await sb.from('recetas').update(fila).eq('id', id); if (error) throw error;
      const { error: e2 } = await sb.from('ingredientes_receta').delete().eq('receta_id', id); if (e2) throw e2;
    } else {
      const { data, error } = await sb.from('recetas').insert({ ...fila, creada_por: E.uid }).select('id').single(); if (error) throw error;
      id = data.id;
    }
    const { error: e3 } = await sb.from('ingredientes_receta').insert(f.ingredientes.map((i, k) => ({ receta_id: id, alimento_id: i.alimento_id, gramos: num(i.gramos), nota: i.nota || null, orden: k })));
    if (e3) throw e3;
    await cargarRecetas(true);
    E.guardando = false; E.vista = 'receta'; E.f = { recetaId: id, tab: 'ing' };
    aviso('Receta guardada');
  } catch (e) { E.guardando = false; E.error = 'No se ha podido guardar: ' + e.message; render(); }
}

export const vistas = { recetas: vistaLista, receta: vistaDetalle, 'receta-editar': vistaEditar, 'receta-importar': vistaImportar, 'receta-ia': vistaIA };

export const entrar = {
  recetas: async () => { await cargarRecetas(); E.f = { busca: '', momento: 'todas' }; },
  'receta-importar': async () => { await cargarAlimentos(); E.f = { url: '' }; },
  'receta-ia': async () => { await cargarAlimentos(); E.f = { peticion: '' }; }
};

export function abrirReceta(id, contexto) {
  E.f = { recetaId: id, tab: 'ing', contexto, volverA: E.vista };
  E.vista = 'receta'; render(); scrollTo(0, 0);
}

export const acciones = {
  'receta-abrir': (el) => abrirReceta(el.dataset.v, null),
  'receta-nueva': async () => { await cargarRecetas(); E.f = nuevaFormReceta(null); E.vista = 'receta-editar'; render(); },
  'receta-editar': () => { const r = E.recetas.get(E.f.recetaId); E.f = nuevaFormReceta(r); E.vista = 'receta-editar'; render(); scrollTo(0, 0); },
  'receta-fav': async () => {
    const r = E.recetas.get(E.f.recetaId);
    const { error } = await sb.from('recetas').update({ favorita: !r.favorita }).eq('id', r.id);
    if (!error) { r.favorita = !r.favorita; render(); }
  },
  'receta-borrar': async () => {
    const r = E.recetas.get(E.f.recetaId);
    if (!confirm(`¿Borrar «${r.titulo}»? Si está en algún plan, ese plato quedará vacío.`)) return;
    const { error } = await sb.from('recetas').delete().eq('id', r.id);
    if (error) return aviso('No se ha podido borrar: ' + error.message);
    E.recetas.delete(r.id); E.vista = 'recetas'; E.f = { busca: '', momento: 'todas' }; aviso('Receta borrada');
  },
  'receta-guardar': guardarReceta,
  'ing-quitar': (el) => { E.f.ingredientes.splice(Number(el.dataset.v), 1); render(); },
  'ing-anadir': (el) => {
    const a = E.alimentos.get(el.dataset.v);
    E.f.ingredientes.push({ alimento_id: a.id, nombre: a.nombre, gramos: 100 });
    E.f.busca = ''; E.f.resultados = []; E.f.envasados = []; E.f.buscado = false; render();
    const ins = document.querySelectorAll('[data-f$=".gramos"]'); ins[ins.length - 1]?.select();
  },
  'ing-buscar-off': async () => {
    if (!E.f.busca) return;
    aviso('Buscando en productos envasados…');
    try { E.f.envasados = await buscarEnvasados(E.f.busca); if (!E.f.envasados.length) aviso('No he encontrado envasados con ese nombre.'); else render(); }
    catch { aviso('No se ha podido conectar con Open Food Facts.'); }
  },
  'ing-envasado': async (el) => {
    try {
      const a = await guardarEnvasado(E.f.envasados[Number(el.dataset.v)]);
      E.f.ingredientes.push({ alimento_id: a.id, nombre: a.nombre, gramos: 100 });
      E.f.busca = ''; E.f.resultados = []; E.f.envasados = []; E.f.buscado = false; render();
    } catch (e) { aviso('No se ha podido añadir: ' + e.message); }
  },
  'ing-estimar': async () => {
    const nombre = E.f.busca.trim(); if (!nombre) return;
    aviso('Pidiendo los valores al asistente…');
    try {
      const d = await ia('estimar_alimento', { nombre });
      E.f.ingredientes.push({ alimento_id: null, nombre: d.nombre || nombre, gramos: 100, est: d });
      E.f.busca = ''; E.f.resultados = []; E.f.envasados = []; E.f.buscado = false; E.aviso = ''; render();
    } catch (e) { aviso('El asistente no ha respondido: ' + e.message); }
  }
};

export const formularios = {
  'buscar-ing': () => { E.f.resultados = buscarLocal(E.f.busca, 12); E.f.envasados = []; E.f.buscado = true; render(); },
  'peso-final': async () => {
    const r = E.recetas.get(E.f.recetaId); const g = num(E.f.pesoFinal);
    const { error } = await sb.from('recetas').update({ peso_final_g: g }).eq('id', r.id);
    if (error) return aviso('No se ha podido guardar.');
    r.peso_final_g = g; aviso(g ? 'Peso guardado: ya veis los gramos de cada uno' : 'Peso borrado');
  },
  importar: async () => {
    const url = (E.f.url || '').trim();
    if (!/^https?:\/\//.test(url)) { E.error = 'Pega un enlace que empiece por https://'; return render(); }
    E.guardando = true; E.error = ''; render();
    try { const d = await ia('receta_url', { url }); E.guardando = false; E.f = formDesdeIA(d, 'enlace', url); E.vista = 'receta-editar'; render(); scrollTo(0, 0); }
    catch (e) { E.guardando = false; E.error = 'No se ha podido importar: ' + e.message; render(); }
  },
  'crear-ia': async () => {
    const peticion = (E.f.peticion || '').trim(); if (!peticion) { E.error = 'Escribe qué receta quieres.'; return render(); }
    const restr = restriccionesHogar();
    E.guardando = true; E.error = ''; render();
    try { const d = await ia('receta_ia', { peticion, alergias: [...restr.alergias].map((x) => nombreDe(ALERGENOS, x)), noGusta: restr.noGusta }); E.guardando = false; E.f = formDesdeIA(d, 'ia'); E.vista = 'receta-editar'; render(); scrollTo(0, 0); }
    catch (e) { E.guardando = false; E.error = 'El asistente no ha podido crearla: ' + e.message; render(); }
  }
};
