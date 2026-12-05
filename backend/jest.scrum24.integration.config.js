const base = require('./jest.config');
module.exports = {
  ...base,
  testMatch: ['**/integration/ordenTrabajo.postgres.integration.js', '**/integration/adicionalOt.postgres.integration.js'],
  testTimeout: 20000
};
