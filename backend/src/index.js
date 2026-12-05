const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { sequelize } = require('./models');
const apiRoutes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ruta base informativa
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    mensaje: 'API Gestión de Taller Mecánico - El Palomo',
    version: '1.0.0',
  });
});

// Enrutador de la API
app.use('/api', apiRoutes);

// Manejador de rutas no encontradas (404)
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    mensaje: `Ruta no encontrada: ${req.method} ${req.originalUrl}`
  });
});

// Middleware de manejo centralizado de errores
app.use(errorHandler);

// Inicialización de base de datos y servidor
const iniciarServidor = async () => {
  try {
    // Verificar conexión a la base de datos
    await sequelize.authenticate();
    console.log('✅ Conexión a PostgreSQL establecida con éxito.');

    // Sincronizar modelos con la base de datos (crea tablas si no existen)
    await sequelize.sync();
    await sequelize.query(
      'ALTER TABLE "vehiculos" ADD COLUMN IF NOT EXISTS "activo" BOOLEAN NOT NULL DEFAULT TRUE'
    );
    await sequelize.query('ALTER TABLE "presupuestos" ADD COLUMN IF NOT EXISTS "kilometraje" INTEGER');
    await sequelize.query('ALTER TABLE "presupuestos" ADD COLUMN IF NOT EXISTS "nivel_combustible" VARCHAR(10)');
    await sequelize.query('ALTER TABLE "presupuestos" ADD COLUMN IF NOT EXISTS "estado_visual" TEXT');
    console.log('✅ Modelos de Sequelize sincronizados correctamente.');

    app.listen(PORT, () => {
      console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
      console.log(`📋 Documentación base: http://localhost:${PORT}/api`);
    });
  } catch (error) {
    console.error('❌ Error al conectar con la base de datos:', error.message);
    // En caso de que la BD aún no esté configurada o encendida, se permite levantar la app para inspección
    app.listen(PORT, () => {
      console.log(`⚠️ Servidor corriendo en http://localhost:${PORT} (sin conexión a base de datos)`);
    });
  }
};

// Iniciar servidor solo si no es requerido como módulo de test
if (process.env.NODE_ENV !== 'test') {
  iniciarServidor();
}

module.exports = app;

