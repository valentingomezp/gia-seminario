const { createHash } = require('crypto');

// Reemplazo de pg_advisory_xact_lock para MySQL/MariaDB.
// Bloquea una fila de `bloqueos_solicitud` hasta que termina la transacción (COMMIT o ROLLBACK),
// así dos pedidos con la misma clave se procesan uno después del otro.
// INSERT ... ON DUPLICATE KEY UPDATE toma el bloqueo exclusivo tanto si la fila es nueva como si ya existía.
// La clave se reparte en un número fijo de filas: una colisión solo hace esperar a otra solicitud, nunca las confunde.
const CANTIDAD_FILAS = 65536;

const filaDeBloqueo = (clave) => createHash('sha256').update(String(clave)).digest().readUInt32BE(0) % CANTIDAD_FILAS;

const SQL_BLOQUEO = 'INSERT INTO bloqueos_solicitud (id, usos) VALUES (:id, 1) ON DUPLICATE KEY UPDATE usos = usos + 1';

const bloquearSolicitud = (db, clave, transaction) => {
  if (!transaction) throw new Error('El bloqueo por solicitud requiere una transacción.');
  return db.query(SQL_BLOQUEO, { replacements: { id: filaDeBloqueo(clave) }, transaction });
};

module.exports = { bloquearSolicitud, filaDeBloqueo, SQL_BLOQUEO, CANTIDAD_FILAS };
