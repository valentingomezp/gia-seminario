const AMBITO_ORDEN_TRABAJO = 'OrdenTrabajo';

const ESTADOS_ORDEN_TRABAJO = Object.freeze({
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  EN_ESPERA: 'En espera',
  // SCRUM-158: el trabajo terminó y el cliente puede retirar el vehículo (se le avisa por correo).
  LISTA_PARA_RETIRAR: 'Lista para retirar',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada'
});

const { PENDIENTE, EN_PROCESO, EN_ESPERA, LISTA_PARA_RETIRAR, FINALIZADA, CANCELADA } = ESTADOS_ORDEN_TRABAJO;

// DTE de la OT (SCRUM-22). Finalizada y Cancelada son estados finales.
// SCRUM-158: En proceso -> Lista para retirar (aviso al cliente) -> Finalizada (entrega).
// Se conserva En proceso -> Finalizada para cuando el cliente espera en el taller.
const TRANSICIONES_ORDEN_TRABAJO = Object.freeze({
  [PENDIENTE]: Object.freeze([EN_PROCESO, CANCELADA]),
  [EN_PROCESO]: Object.freeze([EN_ESPERA, LISTA_PARA_RETIRAR, FINALIZADA, CANCELADA]),
  [EN_ESPERA]: Object.freeze([EN_PROCESO, CANCELADA]),
  // Si al revisar algo hay que seguir trabajando, vuelve a En proceso.
  [LISTA_PARA_RETIRAR]: Object.freeze([FINALIZADA, EN_PROCESO]),
  [FINALIZADA]: Object.freeze([]),
  [CANCELADA]: Object.freeze([])
});

// Una OT abierta significa que el vehículo está siendo atendido en el taller.
// Lista para retirar sigue abierta: el vehículo todavía está en el taller.
const ESTADOS_ABIERTOS_ORDEN_TRABAJO = Object.freeze([PENDIENTE, EN_PROCESO, EN_ESPERA, LISTA_PARA_RETIRAR]);

// SCRUM-26: una OT cerrada ya no cambia y pasa al historial.
const ESTADOS_FINALES_ORDEN_TRABAJO = Object.freeze([FINALIZADA, CANCELADA]);

module.exports = {
  AMBITO_ORDEN_TRABAJO,
  ESTADOS_ORDEN_TRABAJO,
  TRANSICIONES_ORDEN_TRABAJO,
  ESTADOS_ABIERTOS_ORDEN_TRABAJO,
  ESTADOS_FINALES_ORDEN_TRABAJO
};
