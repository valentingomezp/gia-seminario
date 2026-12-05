const { leerPlan, validarNombre, prepararEsquema } = require('../src/database/prepararEsquema');
const { verificarBase } = require('../src/database/verificarEsquema');
const parsear = (args) => {
  const opciones = { apply: false, check: false, plan: false };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--database') { if (opciones.database) throw new Error('--database repetido.'); opciones.database = args[++i]; }
    else if (args[i] === '--apply') opciones.apply = true;
    else if (args[i] === '--check') opciones.check = true;
    else if (args[i] === '--plan') opciones.plan = true;
    else throw new Error('Argumento desconocido: ' + args[i]);
  }
  validarNombre(opciones.database);
  if ([opciones.apply, opciones.check, opciones.plan].filter(Boolean).length > 1) throw new Error('Use solo uno de --apply, --check o --plan.');
  return opciones;
};
const ejecutar = async (args = process.argv.slice(2), dependencias = {}) => {
  const opciones = parsear(args);
  if (!opciones.apply && !opciones.check) {
    // Plan sin conexión, sin importar modelos ni cargar credenciales.
    return { base: opciones.database, modo: 'plan; no se abrió conexión ni se aplicó SQL', migraciones: leerPlan().map(({ nombre, sha256 }) => ({ nombre, sha256 })) };
  }
  const db = dependencias.db || require('../src/config/database');
  try {
    if (db.getDatabaseName() !== opciones.database) throw new Error('DB_NAME no coincide con --database; revise el entorno seleccionado.');
    // El indicador CLI `plan` es booleano; el ejecutor reserva `plan` para las migraciones.
    return opciones.check ? await verificarBase(db, opciones.database) : await prepararEsquema(db, { database: opciones.database, apply: opciones.apply });
  } finally { await db.close(); }
};
if (require.main === module) ejecutar().then(r => console.log(JSON.stringify(r, null, 2))).catch(error => { console.error('No se completó la preparación: ' + error.message); process.exitCode = 1; });
module.exports = { parsear, ejecutar };
