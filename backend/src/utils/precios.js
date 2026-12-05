const errorDeNegocio = (mensaje, statusCode = 400) => Object.assign(new Error(mensaje), { statusCode });

// Los valores de la API son números; DECIMAL de PostgreSQL se lee como texto.
// Operar con centavos evita redondeos binarios en el recargo.
const esDecimalValido = (valor, { cero = false, maximo = 99999999.99 } = {}) =>
  typeof valor === 'number' && Number.isFinite(valor) &&
  (cero ? valor >= 0 : valor > 0) && valor <= maximo && /^\d+(\.\d{1,2})?$/.test(String(valor));

const centavos = (valor) => {
  const [entero, decimal = ''] = String(valor).split('.');
  return BigInt(entero) * 100n + BigInt(decimal.padEnd(2, '0'));
};

const validarPrecios = (costo, venta) => {
  if (!esDecimalValido(costo) || !esDecimalValido(venta)) {
    throw errorDeNegocio('Los precios deben ser números finitos mayores que cero, con hasta dos decimales y un máximo de 99999999.99.');
  }
  if (venta < costo) throw errorDeNegocio('El precio de venta no puede ser inferior al costo.');
};

const validarRecargo = (valor) => {
  if (!esDecimalValido(valor, { cero: true, maximo: 999999.99 })) {
    throw errorDeNegocio('El recargo debe ser un número entre 0 y 999999.99, con hasta dos decimales.');
  }
};

const calcularSugerido = (costo, recargo) => {
  if (!esDecimalValido(costo)) throw errorDeNegocio('El costo debe ser positivo y tener hasta dos decimales.');
  validarRecargo(recargo);
  // Redondeo decimal half-up al centavo.
  return Number((centavos(costo) * (10000n + centavos(recargo)) + 5000n) / 10000n) / 100;
};

module.exports = { errorDeNegocio, esDecimalValido, centavos, validarPrecios, validarRecargo, calcularSugerido };
