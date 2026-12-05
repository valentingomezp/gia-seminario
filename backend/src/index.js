const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
// Se lee backend/.env aunque el proceso se inicie desde otra carpeta (por ejemplo, la raíz en Hostinger).
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });

const { sequelize } = require('./models');
const apiRoutes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');
const { iniciarServidor } = require('./server');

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

// Frontend compilado (frontend/dist): en producción, la página y la API se sirven desde el mismo
// dominio, así el frontend usa "/api" sin configurar CORS. Si no se compiló, solo se sirve la API.
const FRONTEND = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(path.join(FRONTEND, 'index.html'))) {
  app.use(express.static(FRONTEND, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(FRONTEND, 'index.html'));
  });
}

// Manejador de rutas no encontradas (404)
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    mensaje: `Ruta no encontrada: ${req.method} ${req.originalUrl}`
  });
});

// Middleware de manejo centralizado de errores
app.use(errorHandler);

// Inicialización: se verifica que el esquema MySQL esté completo antes de escuchar.
// El servidor nunca crea ni modifica tablas: el esquema se prepara con
// backend/migrations/001_esquema_mysql.sql (phpMyAdmin) o con npm run db:prepare.
const arrancar = async () => {
  try {
    await iniciarServidor({ app, sequelize, port: PORT });
  } catch (error) {
    console.error('❌ No se inició la API: ' + error.message);
    await sequelize.close().catch(() => {});
    process.exitCode = 1;
  }
};

// Iniciar servidor solo si no es requerido como módulo de test
if (process.env.NODE_ENV !== 'test') {
  arrancar();
}

module.exports = app;

