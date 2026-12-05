import { describe, it, expect } from 'vitest';
import { normalizarPatente, validarDatosVehiculo } from './vehiculos';

describe('normalizarPatente', () => {
  it('quita espacios y guiones y pasa a mayúsculas', () => {
    expect(normalizarPatente(' ab 123-cd ')).toBe('AB123CD');
    expect(normalizarPatente(null)).toBe('');
  });
});

describe('validarDatosVehiculo', () => {
  const valido = { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos', anio: '2020', documento: '35123456' };

  it('sin errores con datos correctos', () => {
    expect(validarDatosVehiculo(valido)).toEqual({});
  });

  it('indica qué campo está mal en el alta', () => {
    const errores = validarDatosVehiculo({ patente: 'A1', marca: ' ', modelo: '', anio: '1800', documento: '' });
    expect(Object.keys(errores).sort()).toEqual(['anio', 'documento', 'marca', 'modelo', 'patente']);
    expect(errores.patente).toMatch(/entre 5 y 10/);
    expect(errores.anio).toMatch(/entre 1900 y/);
    expect(errores.documento).toMatch(/cliente/);
  });

  it('rechaza símbolos en la patente', () => {
    expect(validarDatosVehiculo({ ...valido, patente: 'AB#123' }).patente).toMatch(/letras y números/);
  });

  it('al modificar no exige marca/modelo pero valida el DNI si se carga', () => {
    expect(validarDatosVehiculo({ patente: 'ABC123', documento: '' }, { alta: false })).toEqual({});
    expect(validarDatosVehiculo({ patente: 'ABC123', documento: '12' }, { alta: false }).documento).toMatch(/7 y 9/);
  });
});
