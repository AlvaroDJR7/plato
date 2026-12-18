// Cálculo de objetivos diarios a partir del perfil.
// Fórmula de Mifflin-St Jeor para el metabolismo basal, más actividad diaria y entreno.

export function edad(fechaNacimiento, hoy = new Date()) {
  if (!fechaNacimiento) return null;
  const f = new Date(fechaNacimiento);
  let e = hoy.getFullYear() - f.getFullYear();
  const m = hoy.getMonth() - f.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < f.getDate())) e--;
  return e;
}

const FACTOR_DIA = { sentado: 1.2, de_pie: 1.375, fisico: 1.55 };
const AJUSTE = {
  perder_grasa:  { suave: -250, moderado: -500, rapido: -750 },
  ganar_musculo: { suave: 150, moderado: 250, rapido: 400 },
  recomposicion: { suave: -150, moderado: -250, rapido: -350 },
  mantener:      { suave: 0, moderado: 0, rapido: 0 }
};
const PROTEINA_KG = { perder_grasa: 2.0, ganar_musculo: 1.8, recomposicion: 2.0, mantener: 1.6 };

const redondea = (n, a) => Math.round(n / a) * a;
const aNum = (v) => Number(String(v ?? '').replace(',', '.'));

export function calcularObjetivos(p) {
  const anios = edad(p.fecha_nacimiento);
  const peso = aNum(p.peso_kg);
  const altura = aNum(p.altura_cm);
  if (!anios || !peso || !altura || !p.sexo) return null;

  const basal = 10 * peso + 6.25 * altura - 5 * anios + (p.sexo === 'hombre' ? 5 : -161);
  const diario = basal * (FACTOR_DIA[p.actividad] || 1.2);
  // Entreno: ~5 kcal por kg y hora por encima del reposo, repartido en la semana
  const entreno = ((p.dias_entreno || 0) * 5 * peso * ((p.minutos_entreno || 0) / 60)) / 7;
  const gasto = diario + entreno;

  let ajuste = (AJUSTE[p.objetivo] || AJUSTE.mantener)[p.ritmo || 'moderado'];
  // Nunca más de un 25 % por debajo del gasto
  ajuste = Math.max(ajuste, -0.25 * gasto);
  const minimo = Math.max(basal, p.sexo === 'hombre' ? 1500 : 1200);
  const kcal = redondea(Math.max(gasto + ajuste, minimo), 50);

  const proteina = redondea(peso * (PROTEINA_KG[p.objetivo] || 1.6), 5);
  const grasas = redondea(Math.max((kcal * 0.28) / 9, peso * 0.7), 5);
  const hidratos = redondea(Math.max((kcal - proteina * 4 - grasas * 9) / 4, 0), 5);

  return {
    kcal,
    proteina_g: proteina,
    grasas_g: grasas,
    hidratos_g: hidratos,
    gasto_estimado: redondea(gasto, 50),
    basal: Math.round(basal),
    ajuste: Math.round(Math.max(gasto + ajuste, minimo) - gasto),
    limitado_por_minimo: gasto + ajuste < minimo
  };
}
