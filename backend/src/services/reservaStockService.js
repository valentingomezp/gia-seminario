const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');
const { AMBITO_ORDEN_TRABAJO, ESTADOS_ABIERTOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { centesimas, decimal } = require('../utils/stock');

// SCRUM-164: reserva de repuestos en Órdenes de Trabajo.
// Cuando se genera una OT (o se le agrega un repuesto adicional) sus repuestos quedan RESERVADOS:
// siguen en el stock físico pero ya no están disponibles para otra OT. Recién se descuentan del
// stock al cerrar y entregar la OT (Finalizada); si la OT se cancela, la reserva se libera sola.
//
// La reserva no se guarda en una columna aparte: se calcula a partir de las líneas de OT abiertas
// que todavía no se descontaron. Así nunca puede quedar desincronizada con las OT.
//   reservado  = suma de cantidades de esas líneas
//   disponible = stock_actual - reservado

const clave = (codigo, cuit) => `${codigo}|${cuit}`;

const SQL_RESERVAS = `
  SELECT d.codigo_repuesto AS codigo, d.cuit_proveedor, CAST(SUM(d.cantidad) AS CHAR) AS reservado
  FROM detalle_ot_repuestos d
  JOIN ordenes_trabajo o ON o.id = d.orden_trabajo_id
  JOIN estados e ON e.id = o.estado_id
  WHERE d.stock_descontado = false
    AND e.ambito = :ambito
    AND e.nombre IN (:abiertos)`;

/**
 * Cantidad reservada por artículo, en centésimas (BigInt).
 * - articulos: [{ codigo | codigo_repuesto, cuit_proveedor }] para limitar la consulta, o null para todos.
 * - excluirOt: id de una OT cuyas líneas no se cuentan (por ejemplo, la que se está cerrando).
 */
const reservasPorArticulo = async (articulos = null, { transaction, excluirOt } = {}) => {
  const codigos = articulos ? [...new Set(articulos.map((a) => a.codigo ?? a.codigo_repuesto))] : null;
  if (codigos && codigos.length === 0) return new Map();

  let sql = SQL_RESERVAS;
  const replacements = { ambito: AMBITO_ORDEN_TRABAJO, abiertos: [...ESTADOS_ABIERTOS_ORDEN_TRABAJO] };
  if (codigos) { sql += ' AND d.codigo_repuesto IN (:codigos)'; replacements.codigos = codigos; }
  if (excluirOt) { sql += ' AND d.orden_trabajo_id <> :excluirOt'; replacements.excluirOt = excluirOt; }
  sql += ' GROUP BY d.codigo_repuesto, d.cuit_proveedor';

  const filas = await sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
  return new Map(filas.map((f) => [clave(f.codigo, f.cuit_proveedor), centesimas(f.reservado)]));
};

const reservadoDe = (reservas, codigo, cuit) => reservas.get(clave(codigo, cuit)) || 0n;

// Disponible en centésimas; nunca negativo (datos anteriores a la reserva podrían dejarlo así).
const disponibleDe = (articulo, reservas) => {
  const libre = centesimas(articulo.stock_actual) - reservadoDe(reservas, articulo.codigo, articulo.cuit_proveedor);
  return libre > 0n ? libre : 0n;
};

// Agrega stock_reservado y stock_disponible a un artículo (objeto plano o instancia).
const conDisponibilidad = (articulo, reservas) => {
  const plano = typeof articulo.toJSON === 'function' ? articulo.toJSON() : articulo;
  return {
    ...plano,
    stock_reservado: decimal(reservadoDe(reservas, plano.codigo, plano.cuit_proveedor)),
    stock_disponible: decimal(disponibleDe(plano, reservas))
  };
};

// Para la pantalla de repuestos: qué OT abiertas tienen reservado un artículo.
const SQL_DETALLE = `
  SELECT o.id AS orden_trabajo_id, e.nombre AS estado, o.fecha_generacion,
         v.patente, v.marca, v.modelo, c.apellido, c.nombre,
         CAST(SUM(d.cantidad) AS CHAR) AS cantidad
  FROM detalle_ot_repuestos d
  JOIN ordenes_trabajo o ON o.id = d.orden_trabajo_id
  JOIN estados e ON e.id = o.estado_id
  LEFT JOIN vehiculos v ON v.id = o.vehiculo_id
  LEFT JOIN clientes c ON c.id = o.cliente_id
  WHERE d.stock_descontado = false
    AND e.ambito = :ambito
    AND e.nombre IN (:abiertos)
    AND d.codigo_repuesto = :codigo
    AND d.cuit_proveedor = :cuit
  GROUP BY o.id, e.nombre, o.fecha_generacion, v.patente, v.marca, v.modelo, c.apellido, c.nombre
  ORDER BY o.fecha_generacion ASC, o.id ASC`;

const listarReservas = async ({ codigo, cuit_proveedor }) => {
  const filas = await sequelize.query(SQL_DETALLE, {
    replacements: { ambito: AMBITO_ORDEN_TRABAJO, abiertos: [...ESTADOS_ABIERTOS_ORDEN_TRABAJO], codigo, cuit: cuit_proveedor },
    type: QueryTypes.SELECT
  });
  return filas.map((f) => ({
    orden_trabajo_id: Number(f.orden_trabajo_id),
    estado: f.estado,
    fecha_generacion: f.fecha_generacion,
    cantidad: Number(f.cantidad),
    vehiculo: { patente: f.patente, marca: f.marca, modelo: f.modelo },
    cliente: { apellido: f.apellido, nombre: f.nombre }
  }));
};

module.exports = { reservasPorArticulo, reservadoDe, disponibleDe, conDisponibilidad, listarReservas, clave };
