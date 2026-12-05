// backend/tests/setupEnv.js
require('dotenv').config({ path: '.env.test' });
process.env.NODE_ENV = 'test';

if (!process.env.DB_NAME || !process.env.DB_NAME.endsWith('_test')) {
  throw new Error(
    `Los tests deben usar una base que termine en "_test". DB_NAME actual: "${process.env.DB_NAME}". ¿Existe backend/.env.test?`
  );
}