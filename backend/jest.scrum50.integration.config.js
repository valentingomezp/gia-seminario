const base = require('./jest.config');
module.exports = { ...base, testMatch: ['**/integration/ingresoStock.postgres.integration.js'], testTimeout: 20000 };
