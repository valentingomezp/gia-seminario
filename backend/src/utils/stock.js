const errorStock = (mensaje, statusCode = 400, codigo = 'DATOS_INVALIDOS') => Object.assign(new Error(mensaje), { statusCode, codigo });
const MAXIMO_CENTESIMAS = 9999999999n;
const centesimas = (valor) => {
  const [entero, decimal = ''] = String(valor).split('.');
  return BigInt(entero) * 100n + BigInt(decimal.padEnd(2, '0'));
};
const decimal = (valor) => (valor / 100n).toString() + '.' + (valor % 100n).toString().padStart(2, '0');
const validarCantidad = (cantidad, fraccionable = true, permitirCero = false) => {
  if (typeof cantidad !== 'number' || !Number.isFinite(cantidad) || (permitirCero ? cantidad < 0 : cantidad <= 0) || cantidad > 99999999.99 || !/^\d+(\.\d{1,2})?$/.test(String(cantidad))) {
    throw errorStock('La cantidad debe ser un número ' + (permitirCero ? 'mayor o igual a cero' : 'mayor que cero') + ', con hasta dos decimales y un máximo de 99999999.99.');
  }
  if (!fraccionable && !Number.isInteger(cantidad)) throw errorStock('El artículo no es fraccionable: ingrese una cantidad entera.');
  return centesimas(cantidad);
};
module.exports = { errorStock, MAXIMO_CENTESIMAS, centesimas, decimal, validarCantidad };
