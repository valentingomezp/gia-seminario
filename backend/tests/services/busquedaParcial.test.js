// Búsqueda parcial de presupuestos por patente y DNI (filtrar mientras se escribe).
const { Op } = require('sequelize');
const { patenteParcial, documentoParcial } = require('../../src/utils/busquedaParcial');

describe('busqueda parcial', () => {
  it('patente: contiene, sin distinguir mayúsculas e ignorando espacios y guiones', () => {
    expect(patenteParcial(' ab 1-2 ')).toEqual({ patente: { [Op.iLike]: '%AB12%' } });
  });

  it('DNI: contiene, solo con los dígitos', () => {
    expect(documentoParcial('35.12')).toEqual({ documento: { [Op.like]: '%3512%' } });
  });

  it('escapa los comodines de LIKE para buscarlos literalmente', () => {
    expect(patenteParcial('a%b_')).toEqual({ patente: { [Op.iLike]: '%A\\%B\\_%' } });
  });

  it('sin texto no filtra', () => {
    expect(patenteParcial('  ')).toBeNull();
    expect(documentoParcial('')).toBeNull();
    expect(documentoParcial(undefined)).toBeNull();
  });
});
