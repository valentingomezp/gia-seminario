const base = require('./jest.config');
module.exports = { ...base, testMatch: ['**/integration/entornoSoloLectura.postgres.integration.js'] };
