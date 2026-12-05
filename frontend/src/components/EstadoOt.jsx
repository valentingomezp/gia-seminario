const CLASES = {
  Pendiente: 'border-borde-alerta-200 bg-superficie-alerta-50 text-contenido-alerta-800',
  'En proceso': 'border-borde-info-200 bg-superficie-info-50 text-contenido-info-800',
  'En espera': 'border-borde-control bg-superficie-suave text-contenido',
  'Lista para retirar': 'border-borde-exito-200 bg-superficie-exito-100 text-contenido-exito-800 font-semibold',
  Finalizada: 'border-borde-exito-200 bg-superficie-exito-50 text-contenido-exito-700',
  Cancelada: 'border-borde-error-200 bg-superficie-error-50 text-contenido-error-700',
};

function EstadoOt({ estado }) {
  return <span className={`badge ${CLASES[estado] || ''}`}>{estado}</span>;
}

export default EstadoOt;
