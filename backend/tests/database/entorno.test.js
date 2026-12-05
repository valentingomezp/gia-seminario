const { EventEmitter } = require('events');
const fs = require('fs');
const { opcionesBase, cargarEntorno } = require('../../src/config/databaseOptions');
const { obtenerContrato } = require('../../src/database/schemaContract');
const { verificarBase, verificarEsquema, evaluarCatalogo, COLUMNAS, CLAVES, INDICES, CHECKS, CONFIGURACION } = require('../../src/database/verificarEsquema');
const { prepararEsquema, leerPlan, sentencias, validarNombre } = require('../../src/database/prepararEsquema');
const { filaDeBloqueo, CANTIDAD_FILAS } = require('../../src/database/bloqueos');
const { parsear, ejecutar } = require('../../scripts/prepararBase');
const { iniciarServidor } = require('../../src/server');

let contrato, catalogo, db;

// Lo que information_schema de MySQL devolvería para una base preparada con 001_esquema_mysql.sql.
const catalogoValido = (contrato) => {
  const columnas = [], claves = [], indices = [], checks = [];
  for (const [table_name, tabla] of Object.entries(contrato)) {
    for (const [column_name, campo] of Object.entries(tabla.columnas)) {
      const defecto = typeof campo.defecto === 'boolean' ? (campo.defecto ? '1' : '0') : campo.defecto === 0 ? '0.00' : null;
      columnas.push({ table_name, column_name, data_type: campo.tipo, character_maximum_length: campo.largo ?? null, numeric_precision: campo.precision ?? null, numeric_scale: campo.escala ?? null,
        is_nullable: campo.obligatorio ? 'NO' : 'YES', column_default: defecto, extra: campo.auto ? 'auto_increment' : '' });
    }
    tabla.primaria.forEach((column_name, i) => claves.push({ table_name, constraint_name: 'PRIMARY', tipo: 'PRIMARY KEY', column_name, posicion: i + 1 }));
    tabla.unicas.forEach((unica, n) => unica.forEach((column_name, i) => claves.push({ table_name, constraint_name: 'uq' + n, tipo: 'UNIQUE', column_name, posicion: i + 1 })));
    tabla.referencias.forEach((fk, n) => fk.columnas.forEach((column_name, i) => claves.push({ table_name, constraint_name: table_name + '_fk' + n, tipo: 'FOREIGN KEY', column_name, posicion: i + 1,
      tabla_referida: fk.tabla, clave_referida: fk.claves[i], delete_rule: fk.restringir ? 'RESTRICT' : 'CASCADE', update_rule: fk.restringir ? 'RESTRICT' : 'CASCADE' })));
    for (const check of tabla.checks) checks.push({ nombre: check.nombre, definicion: '(' + check.expresion.replace(/(\w+_\w+|\bid\b)/g, '`$1`') + ')' });
  }
  ['codigo', 'cuit_proveedor', 'fecha_actualizacion', 'id'].forEach((column_name, i) => indices.push({ table_name: 'historial_precios_repuestos', index_name: 'historial_precios_repuesto_fecha_idx', non_unique: 1, posicion: i + 1, column_name }));
  return { columnas, claves, indices, checks, configuracion: { porcentaje_recargo: '0.00' } };
};

beforeEach(() => {
  contrato = obtenerContrato(); catalogo = catalogoValido(contrato);
  db = { getDatabaseName: () => 'taller_palomo_dev', getDialect: () => 'mysql', authenticate: jest.fn(), close: jest.fn(), sync: jest.fn(), query: jest.fn(), transaction: jest.fn() };
  db.query.mockImplementation(async (sql) => {
    if (sql === COLUMNAS) return catalogo.columnas;
    if (sql === CLAVES) return catalogo.claves;
    if (sql === INDICES) return catalogo.indices;
    if (sql === CHECKS) return catalogo.checks;
    if (sql === CONFIGURACION) return catalogo.configuracion ? [catalogo.configuracion] : [];
    if (sql.includes('DATABASE()')) return [{ base: 'taller_palomo_dev' }];
    return [];
  });
});

test('configuración requiere nombre/usuario explícitos, MySQL y puerto válido', () => {
  expect(() => opcionesBase({})).toThrow(/DB_NAME/);
  expect(() => opcionesBase({ DB_NAME: 'taller_palomo_dev' })).toThrow(/DB_USER/);
  expect(() => opcionesBase({ DB_NAME: 'x', DB_USER: 'u', DB_PORT: 'no' })).toThrow(/DB_PORT/);
  expect(() => opcionesBase({ DB_NAME: 'x', DB_USER: 'u', DB_DIALECT: 'postgres' })).toThrow(/MySQL/);
  const o = opcionesBase({ DB_NAME: 'taller_palomo_dev', DB_USER: 'u' });
  expect(o).toMatchObject({ dialect: 'mysql', port: 3306, password: '', timezone: '+00:00' });
  expect(o.dialectOptions).toMatchObject({ charset: 'utf8mb4', decimalNumbers: false });
});
test('cargar entorno no sobrescribe variables explícitas ni archivos', () => {
  const env = { DB_NAME: 'elegida', DB_USER: 'explicito', DB_ENV_FILE: '.env.example' };
  const antes = fs.readFileSync('.env.example', 'utf8'); cargarEntorno(env);
  expect(env.DB_NAME).toBe('elegida'); expect(env.DB_USER).toBe('explicito'); expect(fs.readFileSync('.env.example', 'utf8')).toBe(antes);
});
test('un archivo de entorno explícito inexistente no permite conectar con valores accidentales', () => {
  expect(() => cargarEntorno({ DB_NAME: 'taller_palomo_dev', DB_USER: 'u', DB_ENV_FILE: 'archivo-inexistente-entorno' })).toThrow(/DB_ENV_FILE/);
});

test('plan explícito no abre la conexión', async () => {
  expect(leerPlan().map((m) => m.nombre)).toEqual(['001_esquema_mysql.sql']);
  const r = await ejecutar(['--database', 'taller_palomo_dev'], { db });
  expect(r.modo).toMatch(/no se abrió/); expect(db.query).not.toHaveBeenCalled();
});
test.each([[], ['--apply'], ['--database', 'mysql'], ['--database', 'information_schema'], ['--database', 'otro;sql'], ['--database', 'x', '--apply', '--check'], ['--database', 'x', '--otra'], ['--database', 'x', '--plan', '--apply']].map((a) => [a]))('rechaza CLI peligrosa o ambigua %p', (args) => expect(() => parsear(args)).toThrow());
test('acepta los nombres con prefijo que asigna Hostinger', () => {
  expect(validarNombre('u123456789_taller')).toBe('u123456789_taller');
});

test('el esquema cubre todas las tablas y columnas de los modelos', () => {
  const sql = leerPlan()[0].sql;
  for (const [tabla, t] of Object.entries(contrato)) {
    const bloque = sql.match(new RegExp('CREATE TABLE IF NOT EXISTS `' + tabla + '` \\(([\\s\\S]*?)\\) ENGINE=InnoDB'));
    expect(bloque).not.toBeNull();
    for (const campo of Object.keys(t.columnas)) expect(bloque[1]).toMatch(new RegExp('^\\s*`' + campo + '` ', 'm'));
  }
  expect(sql).toMatch(/INSERT IGNORE INTO `configuracion_precios`/);
});
test('el esquema es aditivo y se separa en sentencias sin transacciones propias', () => {
  const lista = sentencias(leerPlan()[0].sql);
  expect(lista.filter((s) => s.startsWith('CREATE TABLE IF NOT EXISTS'))).toHaveLength(Object.keys(contrato).length);
  for (const s of lista) expect(s).not.toMatch(/^\s*(?:DROP|TRUNCATE|DELETE|UPDATE|ALTER)\b/i);
  expect(() => sentencias('DROP TABLE clientes;')).toThrow(/no aditiva/);
  expect(() => sentencias('DELETE FROM clientes;')).toThrow(/no aditiva/);
  expect(() => sentencias('START TRANSACTION;')).toThrow(/transacciones/);
  expect(() => sentencias('CREATE TABLE a (b INT, FOREIGN KEY (b) REFERENCES c (d) ON DELETE CASCADE ON UPDATE CASCADE);')).not.toThrow();
});

test('CLI --apply ejecuta todas las sentencias del plan y verifica al final', async () => {
  const resultado = await ejecutar(['--database', 'taller_palomo_dev', '--apply'], { db });
  const ejecutadas = db.query.mock.calls.map(([sql]) => sql);
  for (const s of sentencias(leerPlan()[0].sql)) expect(ejecutadas).toContain(s);
  expect(ejecutadas).toContain(COLUMNAS);
  expect(resultado.migraciones).toHaveLength(1);
  expect(db.close).toHaveBeenCalledTimes(1);
  expect(db.sync).not.toHaveBeenCalled();
});
test.each([false, true, null, {}])('rechaza un plan incompatible (%p) antes de ejecutar SQL', async (plan) => {
  await expect(prepararEsquema(db, { database: 'taller_palomo_dev', apply: true, plan })).rejects.toThrow(/El plan debe ser un arreglo/);
  expect(db.query).not.toHaveBeenCalled();
});
test('sin apply o con nombre distinto no realiza SQL', async () => {
  await expect(prepararEsquema(db, { database: 'taller_palomo_dev' })).rejects.toThrow(/--apply/);
  await expect(prepararEsquema(db, { database: 'otra_base', apply: true })).rejects.toThrow(/no coincide/);
  expect(db.query).not.toHaveBeenCalled();
});
test('base efectiva distinta aborta antes de crear tablas', async () => {
  db.query.mockResolvedValue([{ base: 'otra' }]);
  await expect(prepararEsquema(db, { database: 'taller_palomo_dev', apply: true })).rejects.toThrow(/Base efectiva/);
  expect(db.query).toHaveBeenCalledTimes(1);
});
test('un fallo de SQL detiene la preparación sin seguir con las tablas siguientes', async () => {
  const original = db.query.getMockImplementation();
  db.query.mockImplementation(async (q, o) => { if (q.includes('CREATE TABLE IF NOT EXISTS `configuracion_precios`')) throw new Error('fallo SQL'); return original(q, o); });
  await expect(prepararEsquema(db, { database: 'taller_palomo_dev', apply: true })).rejects.toThrow('fallo SQL');
  expect(db.query.mock.calls.some(([q]) => q.includes('CREATE TABLE IF NOT EXISTS `solicitudes_incremento_stock`'))).toBe(false);
});

test('verificación completa solo hace SELECT y no sincroniza', async () => {
  const r = await verificarBase(db);
  expect(r.tablas).toEqual(expect.arrayContaining(['presupuestos', 'ordenes_trabajo', 'usuarios', 'envios_correo', 'solicitudes_incremento_stock', 'bloqueos_solicitud']));
  for (const [q] of db.query.mock.calls) expect(q.trim()).toMatch(/^SELECT/);
  expect(db.sync).not.toHaveBeenCalled(); expect(db.transaction).not.toHaveBeenCalled();
});
test('rechaza una conexión que no es MySQL', async () => {
  db.getDialect = () => 'postgres';
  await expect(verificarBase(db)).rejects.toThrow(/MySQL/);
});
test('base vacía enumera faltantes claramente, sin consultar una tabla inexistente', async () => {
  catalogo.columnas = [];
  await expect(verificarBase(db)).rejects.toMatchObject({ codigo: 'ESQUEMA_INCOMPLETO', errores: expect.arrayContaining(['Falta tabla repuestos_insumos', 'Falta tabla presupuestos', 'Falta tabla solicitudes_incremento_stock']) });
  expect(db.query.mock.calls.some(([q]) => q === CONFIGURACION)).toBe(false);
});
test('un servidor sin CHECK_CONSTRAINTS (MySQL antiguo) se informa con claridad', async () => {
  const original = db.query.getMockImplementation();
  db.query.mockImplementation(async (q, o) => { if (q === CHECKS) throw new Error("Unknown table 'CHECK_CONSTRAINTS'"); return original(q, o); });
  await expect(verificarBase(db)).rejects.toThrow(/MySQL 8\.0\.16\+ o MariaDB 10\.2\+/);
});
test.each(['activo', 'fecha_actualizacion_precios', 'stock_actual'])('detecta columna faltante %s', async (columna) => {
  catalogo.columnas = catalogo.columnas.filter((c) => !(c.table_name === 'repuestos_insumos' && c.column_name === columna));
  await expect(verificarEsquema(db, { contrato })).rejects.toThrow('repuestos_insumos.' + columna);
});
test.each([['PRIMARY KEY', 'repuestos_insumos'], ['FOREIGN KEY', 'historial_precios_repuestos']])('detecta %s compuesta faltante en %s', async (tipo, tabla) => {
  catalogo.claves = catalogo.claves.filter((c) => !(c.table_name === tabla && c.tipo === tipo));
  await expect(verificarEsquema(db, { contrato })).rejects.toThrow(tabla);
});
test('detecta precisión monetaria y nulabilidad incompatibles', async () => {
  const c = catalogo.columnas.find((x) => x.table_name === 'repuestos_insumos' && x.column_name === 'stock_actual'); c.numeric_scale = 3; c.is_nullable = 'YES';
  await expect(verificarEsquema(db, { contrato })).rejects.toThrow(/precisión/);
});
test('detecta AUTO_INCREMENT y defaults faltantes', () => {
  catalogo.columnas.find((x) => x.table_name === 'presupuestos' && x.column_name === 'id').extra = '';
  catalogo.columnas.find((x) => x.table_name === 'servicios' && x.column_name === 'activo').column_default = null;
  const e = evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion);
  expect(e).toContain('Falta AUTO_INCREMENT en presupuestos.id'); expect(e).toContain('Default incompatible en servicios.activo');
});
test('detecta unicidad, índice y configuración inicial faltantes', () => {
  catalogo.claves = catalogo.claves.filter((c) => c.tipo !== 'UNIQUE'); catalogo.indices = [];
  const errores = evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, null);
  expect(errores).toContain('Falta unicidad en vehiculos(patente)');
  expect(errores.some((e) => e.includes('índice'))).toBe(true); expect(errores.some((e) => e.includes('id=1'))).toBe(true);
});
test('no acepta un CHECK debilitado ni ausente', () => {
  catalogo.checks.find((c) => c.nombre === 'solicitud_stock_cantidad_check').definicion = '((`cantidad` > 0) or true)';
  catalogo.checks = catalogo.checks.filter((c) => c.nombre !== 'historial_precios_costo_check');
  const e = evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion);
  expect(e).toContain('Falta CHECK en solicitudes_incremento_stock: cantidad > 0');
  expect(e).toContain('Falta CHECK en historial_precios_repuestos: costo_nuevo > 0');
});
test('acepta CHECK como los muestra MariaDB (sin paréntesis externos)', () => {
  for (const c of catalogo.checks) c.definicion = c.definicion.replace(/^\((.*)\)$/, '$1');
  expect(evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion)).toEqual([]);
});
test.each(['CASCADE', 'SET NULL'])('rechaza borrado de grupo no restrictivo %s', (accion) => {
  catalogo.claves.find((c) => c.table_name === 'repuestos_insumos' && c.tipo === 'FOREIGN KEY' && c.column_name === 'repuesto_general_id').delete_rule = accion;
  expect(evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion)).toContain('Falta FK válida en repuestos_insumos(repuesto_general_id)');
});
test('NO ACTION cuenta como restrictiva (es lo mismo en InnoDB)', () => {
  for (const c of catalogo.claves) if (c.delete_rule === 'RESTRICT') { c.delete_rule = 'NO ACTION'; c.update_rule = 'NO ACTION'; }
  expect(evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion)).toEqual([]);
});
test.each(['marca', 'repuesto_general_id'])('rechaza NOT NULL en %s', (campo) => {
  catalogo.columnas.find((c) => c.table_name === 'repuestos_insumos' && c.column_name === campo).is_nullable = 'NO';
  expect(evaluarCatalogo(contrato, catalogo.columnas, catalogo.claves, catalogo.indices, catalogo.checks, catalogo.configuracion)).toContain('Debe admitir NULL en repuestos_insumos.' + campo);
});

test('el servidor no escucha si falta la base o el esquema; nunca sincroniza', async () => {
  const app = { listen: jest.fn() }, verificar = jest.fn().mockRejectedValue(new Error('Falta tabla presupuestos'));
  await expect(iniciarServidor({ app, sequelize: db, verificar })).rejects.toThrow('Falta tabla presupuestos');
  expect(app.listen).not.toHaveBeenCalled(); expect(db.sync).not.toHaveBeenCalled();
});
test('el servidor escucha solamente después de una verificación exitosa', async () => {
  const emisor = new EventEmitter(); const app = { listen: jest.fn(() => { queueMicrotask(() => emisor.emit('listening')); return emisor; }) }, logger = { log: jest.fn() };
  await iniciarServidor({ app, sequelize: db, logger });
  expect(app.listen).toHaveBeenCalledWith(3000); expect(logger.log).toHaveBeenCalledWith(expect.stringMatching(/MySQL verificado/)); expect(db.sync).not.toHaveBeenCalled();
});
test('un puerto ocupado no anuncia una API funcional', async () => {
  const emisor = new EventEmitter(), logger = { log: jest.fn() }, app = { listen: jest.fn(() => { queueMicrotask(() => emisor.emit('error', new Error('puerto ocupado'))); return emisor; }) };
  await expect(iniciarServidor({ app, sequelize: db, logger })).rejects.toThrow('puerto ocupado'); expect(logger.log).not.toHaveBeenCalled();
});

test('bloqueo por solicitud: misma clave misma fila, dentro del rango', () => {
  const uuid = '9b2f3c1e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
  expect(filaDeBloqueo(uuid)).toBe(filaDeBloqueo(uuid));
  for (const k of ['a', 'b', uuid]) { expect(filaDeBloqueo(k)).toBeGreaterThanOrEqual(0); expect(filaDeBloqueo(k)).toBeLessThan(CANTIDAD_FILAS); }
});

test('agrupación opcional conserva PK compuesta y relación restrictiva', async () => {
  expect(contrato.repuestos_insumos.primaria).toEqual(['codigo', 'cuit_proveedor']);
  for (const campo of ['marca', 'repuesto_general_id']) expect(contrato.repuestos_insumos.columnas[campo]).toMatchObject({ obligatorio: false, nullable: true });
  expect(contrato.repuestos_insumos.referencias).toContainEqual({ columnas: ['repuesto_general_id'], tabla: 'repuestos_generales', claves: ['id'], restringir: true });
  const { RepuestoInsumo, RepuestoGeneral } = require('../../src/models');
  const articulo = RepuestoInsumo.build({ codigo: 'LEGACY', cuit_proveedor: '20123456789', unidad_medida: 'Unidad', precio_costo_unidad: 10, precio_venta_unidad: 15 });
  await expect(articulo.validate()).resolves.toBe(articulo);
  for (const a of [RepuestoGeneral.associations.variantes, RepuestoInsumo.associations.repuesto_general]) {
    expect(a.foreignKey).toBe('repuesto_general_id'); expect(a.options.onDelete).toBe('RESTRICT'); expect(a.options.onUpdate).toBe('RESTRICT');
  }
});
