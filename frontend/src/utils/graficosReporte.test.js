import { describe, it, expect } from 'vitest';
import { agruparPorMes, etiquetaMes, marcasEje, porcionesTorta, serieDePrecios, variacion } from './graficosReporte';

// SCRUM-159: datos de los gráficos del reporte de costos.
describe('agruparPorMes', () => {
  const orden = (fecha, cobrado, costo) => ({ fecha_cierre: `${fecha}T12:00:00`, total_cobrado: cobrado, costo_repuestos: costo, ganancia: cobrado - costo });

  it('suma por mes de cierre, completa meses vacíos y calcula el margen', () => {
    const meses = agruparPorMes([orden('2026-01-10', 1000, 400), orden('2026-01-20', 500, 100), orden('2026-03-05', 200, 200)]);
    expect(meses.map((m) => m.mes)).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(meses[0]).toMatchObject({ total_cobrado: 1500, costo_repuestos: 500, ganancia: 1000, cantidad_ordenes: 2, margen_porcentaje: 66.7 });
    expect(meses[1]).toMatchObject({ total_cobrado: 0, cantidad_ordenes: 0, margen_porcentaje: null });
    expect(meses[2].margen_porcentaje).toBe(0);
  });

  it('cruza el cambio de año y sin órdenes devuelve vacío', () => {
    expect(agruparPorMes([orden('2025-12-10', 1, 0), orden('2026-01-10', 1, 0)]).map((m) => m.mes)).toEqual(['2025-12', '2026-01']);
    expect(agruparPorMes([])).toEqual([]);
  });

  it('etiqueta los meses con o sin año', () => {
    expect(etiquetaMes('2026-09')).toBe('sep 26');
    expect(etiquetaMes('2026-09', false)).toBe('sep');
  });
});

describe('serieDePrecios', () => {
  const hoy = new Date('2026-11-26T12:00:00');
  const cambio = (fecha, ca, cn, va, vn) => ({ fecha_actualizacion: `${fecha}T10:00:00`, costo_anterior: ca, costo_nuevo: cn, venta_anterior: va, venta_nueva: vn });

  it('arranca antes del primer cambio con el precio anterior y llega hasta hoy con el vigente', () => {
    const puntos = serieDePrecios([cambio('2026-08-01', '120', '150', '170', '210'), cambio('2026-03-01', '100', '120', '140', '170')], {}, hoy);
    expect(puntos.map((p) => [p.costo, p.venta])).toEqual([[100, 140], [120, 170], [150, 210], [150, 210]]);
    expect(puntos[0].fecha < new Date('2026-03-01')).toBe(true);
    expect(puntos[3].fecha).toEqual(hoy);
    expect(puntos.filter((p) => p.cambio)).toHaveLength(2);
  });

  it('sin cambios muestra el precio actual como una línea plana', () => {
    expect(serieDePrecios([], { costo: 50, venta: 80 }, hoy).map((p) => p.costo)).toEqual([50, 50]);
    expect(serieDePrecios([], {}, hoy)).toEqual([]);
  });
});

describe('auxiliares', () => {
  it('variación porcentual con un decimal', () => {
    expect(variacion(100, 129.2)).toBe(29.2);
    expect(variacion(0, 10)).toBeNull();
  });
  it('marcas de eje redondas que cubren el máximo', () => {
    expect(marcasEje(2700000)).toEqual([0, 1000000, 2000000, 3000000]);
    expect(marcasEje(66)).toEqual([0, 20, 40, 60, 80]);
    expect(marcasEje(10, -5)[0]).toBeLessThanOrEqual(-5);
  });
});

describe('porcionesTorta', () => {
  const item = (clave, valor) => ({ clave, nombre: clave, valor });
  it('toma las 5 mayores con colores en orden fijo y suma el resto en "Otros"', () => {
    const porciones = porcionesTorta([item('a', 60), item('b', 50), item('c', 40), item('d', 30), item('e', 20), item('f', 10), item('g', 5)]);
    expect(porciones.map((p) => p.clave)).toEqual(['a', 'b', 'c', 'd', 'e', 'otros']);
    expect(porciones[5]).toMatchObject({ nombre: 'Otros (2)', valor: 15 });
    expect(porciones[0].color).toBe('rgb(var(--grafico-venta))');
    expect(new Set(porciones.map((p) => p.color)).size).toBe(6);
  });
  it('sin resto no agrega "Otros" y descarta valores en cero', () => {
    expect(porcionesTorta([item('a', 10), item('b', 0)]).map((p) => p.clave)).toEqual(['a']);
  });
});
