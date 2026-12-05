// Compatibilidad de nombre: solo muestra el plan de preparación, sin conexión ni DDL.
console.log('Este script ya no modifica testing automáticamente. Use db:plan, db:check y, solo con autorización, db:prepare -- --database taller_palomo_test --apply.');
const { ejecutar } = require('./prepararBase');
ejecutar(['--database', 'taller_palomo_test']).then(r => console.log(JSON.stringify(r, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
