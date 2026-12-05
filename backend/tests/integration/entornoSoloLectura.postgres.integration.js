// Auditoría real sin fixtures, DDL ni DML. No importa el arranque del servidor.
if (process.env.NODE_ENV !== 'test' || process.env.DB_NAME !== 'taller_palomo_test' || process.env.SPRINT3_READONLY !== '1') throw new Error('Esta auditoría requiere opt-in y exclusivamente taller_palomo_test.');
const { QueryTypes } = require('sequelize');
const db = require('../../src/config/database');
const { verificarBase } = require('../../src/database/verificarEsquema');
let inspeccion;
afterAll(async () => { inspeccion?.mockRestore(); await db.close(); });
test('PostgreSQL valida el esquema completo con transacción de solo lectura', async () => {
  if (db.getDatabaseName() !== 'taller_palomo_test' || db.getDialect() !== 'postgres') throw new Error('Conexión no autorizada.');
  const original = db.query.bind(db);
  let modoReal;
  inspeccion = jest.spyOn(db, 'query').mockImplementation(async (statement, options) => {
    const sql = typeof statement === 'string' ? statement : statement.query;
    // Defensa adicional del test: un cambio accidental del verificador no envía escrituras.
    if (!/^(SELECT\b|SET TRANSACTION READ ONLY\b|START TRANSACTION\b|COMMIT\b|ROLLBACK\b)/i.test(sql.trim())) throw new Error('Sentencia fuera de la auditoría de lectura; no se envió a PostgreSQL.');
    const resultado = await original(statement, options);
    if (sql === 'SET TRANSACTION READ ONLY') {
      const [fila] = await original("SELECT current_setting('transaction_read_only') AS modo", { transaction: options.transaction, type: QueryTypes.SELECT });
      modoReal = fila.modo;
    }
    return resultado;
  });
  const r = await verificarBase(db, 'taller_palomo_test');
  expect(modoReal).toBe('on');
  expect(r.base).toBe('taller_palomo_test');
  expect(r.tablas).toEqual(expect.arrayContaining(['clientes','proveedores','servicios','vehiculos','repuestos_insumos','configuracion_precios','historial_precios_repuestos','solicitudes_incremento_stock','repuestos_generales']));
  expect(r.tablas).toHaveLength(9);
});
