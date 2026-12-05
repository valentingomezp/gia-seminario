import { describe, it, expect } from 'vitest';
import { describirPeriodo, generarCsv, nombreArchivo } from './exportarReporte';

const REPORTE = {
  resumen: { cantidad_ordenes: 2, cobrado_servicios: 1100, cobrado_repuestos: 300.5, total_cobrado: 1400.5, costo_repuestos: 200, ganancia: 1200.5, margen_porcentaje: 85.7, repuestos_sin_costo: 0 },
  ordenes: [
    { id: 7, fecha_cierre: '2026-11-05T15:00:00', motivo: 'Ruido al frenar; chilla "fuerte"', vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' }, cliente: { apellido: 'Paz', nombre: 'Ana' }, cobrado_servicios: 1000, cobrado_repuestos: 300.5, total_cobrado: 1300.5, costo_repuestos: 200, ganancia: 1100.5, margen_porcentaje: 84.6 },
    { id: 8, fecha_cierre: '2026-11-06T10:00:00', motivo: 'Alineación', vehiculo: { patente: 'AC456EF', marca: 'Ford', modelo: 'Ka' }, cliente: { apellido: 'Luna', nombre: 'Juan' }, cobrado_servicios: 100, cobrado_repuestos: 0, total_cobrado: 100, costo_repuestos: 0, ganancia: 100, margen_porcentaje: 100 },
  ],
};

describe('Exportación del reporte de costos (SCRUM-27)', () => {
  const csv = generarCsv(REPORTE, { desde: '2026-11-01', hasta: '2026-11-30' }, new Date('2026-11-21T12:00:00'));
  const lineas = csv.replace('﻿', '').split('\r\n');

  it('empieza con BOM (acentos en Excel) y un encabezado con el período', () => {
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lineas[0]).toBe('Taller El Palomo - Reporte de costos de órdenes de trabajo');
    expect(lineas[1]).toBe('Período;Del 01/11/2026 al 30/11/2026');
    expect(lineas[2]).toBe('Generado;21/11/2026 12:00 h');
  });

  it('una fila por OT con coma decimal, y escapa ";" y comillas', () => {
    const encabezado = lineas.indexOf(lineas.find((l) => l.startsWith('OT;')));
    expect(lineas[encabezado]).toBe('OT;Fecha de cierre;Patente;Vehículo;Cliente;Motivo;Cobrado servicios;Cobrado repuestos;Total cobrado;Costo repuestos;Ganancia;Margen %');
    const ot7 = lineas[encabezado + 1];
    expect(ot7).toContain('7;05/11/2026;AB123CD;Fiat Cronos;Paz, Ana;"Ruido al frenar; chilla ""fuerte""";1000,00;300,50;1300,50;200,00;1100,50;84,6');
    expect(lineas[encabezado + 2].startsWith('8;')).toBe(true);
  });

  it('cierra con la fila de totales', () => {
    expect(lineas.find((l) => l.startsWith('TOTAL'))).toBe('TOTAL (2 órdenes);;;;;;1100,00;300,50;1400,50;200,00;1200,50;85,7');
  });

  it('avisa si hubo repuestos sin costo', () => {
    const conFaltantes = generarCsv({ ...REPORTE, resumen: { ...REPORTE.resumen, repuestos_sin_costo: 1 } }, {});
    expect(conFaltantes).toContain('Atención: 1 repuesto(s) sin costo conocido');
  });

  it('describe el período y arma el nombre del archivo', () => {
    expect(describirPeriodo({})).toBe('Todas las órdenes finalizadas');
    expect(describirPeriodo({ desde: '2026-11-01' })).toBe('Desde el 01/11/2026');
    expect(describirPeriodo({ hasta: '2026-11-30' })).toBe('Hasta el 30/11/2026');
    const hoy = new Date('2026-11-21T12:00:00');
    expect(nombreArchivo({ desde: '2026-11-01', hasta: '2026-11-30' }, hoy)).toBe('reporte-costos-ot_2026-11-01_a_2026-11-30.csv');
    expect(nombreArchivo({}, hoy)).toBe('reporte-costos-ot_al_2026-11-21.csv');
  });
});
