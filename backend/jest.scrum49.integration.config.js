const base = require('./jest.config');
module.exports = {
  ...base,
  testMatch: ['**/integration/preciosRepuesto.postgres.integration.js'],
  testTimeout: 20000,
};
