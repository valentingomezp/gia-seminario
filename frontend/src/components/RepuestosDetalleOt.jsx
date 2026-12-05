const moneda = (valor) => Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const cantidad = (valor) => Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const aCentesimas = (valor) => {
  const texto = String(valor);
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
  const [entero, fraccion = ''] = texto.split('.');
  return BigInt(entero) * 100n + BigInt(fraccion.padEnd(2, '0'));
};
const cantidadCentesimas = (valor) => {
  const fraccion = String(valor % 100n).padStart(2, '0').replace(/0+$/, '');
  return `${(valor / 100n).toLocaleString('es-AR')}${fraccion ? `,${fraccion}` : ''}`;
};
const monedaCentesimas = (valor) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).formatToParts(0)
  .map((parte) => parte.type === 'integer' ? (valor / 100n).toLocaleString('es-AR') : parte.type === 'fraction' ? String(valor % 100n).padStart(2, '0') : parte.value).join('');

// SCRUM-164: situación de la línea respecto del stock.
const ESTADOS_STOCK = {
  reservado: { texto: 'Reservado', clase: 'bg-superficie-info-100 text-contenido-info-800', ayuda: 'Apartado para esta OT; se descuenta del stock al cerrarla.' },
  descontado: { texto: 'Descontado', clase: 'bg-superficie-exito-100 text-contenido-exito-800', ayuda: 'Ya se descontó del stock.' },
  liberado: { texto: 'Reserva liberada', clase: 'bg-superficie-suave text-contenido-apoyo', ayuda: 'La OT se canceló: el repuesto volvió a estar disponible.' },
};

// Proyección solo visual. Sumar subtotales persistidos, nunca recalcular cantidad × precio.
const agrupar = (lineas) => {
  const grupos = new Map();
  lineas.forEach((linea, indice) => {
    const precio = aCentesimas(linea.precio_unitario_historico);
    const unidades = aCentesimas(linea.cantidad);
    const importe = aCentesimas(linea.subtotal);
    const agrupable = typeof linea.codigo_repuesto === 'string' && typeof linea.cuit_proveedor === 'string' && precio !== null && unidades !== null && importe !== null;
    // Mantener originales y adicionales en grupos separados. Datos incompletos no se fusionan.
    const clave = agrupable ? JSON.stringify([linea.codigo_repuesto, linea.cuit_proveedor, String(precio), Boolean(linea.es_adicional), linea.estado_stock ?? null]) : `individual:${indice}`;
    let grupo = grupos.get(clave);
    if (!grupo) {
      grupo = { clave, linea, consumos: [], unidades: 0n, importe: 0n, agrupable };
      grupos.set(clave, grupo);
    }
    grupo.consumos.push(linea);
    if (agrupable) { grupo.unidades += unidades; grupo.importe += importe; }
  });
  return [...grupos.values()];
};

export default function RepuestosDetalleOt({ repuestos }) {
  return <table className="tabla" aria-label="Repuestos e insumos de la OT">
    <thead><tr><th>Repuesto / insumo</th><th className="text-right">Cant.</th><th className="text-right">Subtotal</th></tr></thead>
    <tbody>
      {agrupar(repuestos).map((grupo) => {
        const r = grupo.linea;
        return <tr key={grupo.clave}>
            <td>
              <span>{r.codigo_repuesto} · {r.descripcion}</span>
              <span className={`ml-1 badge ${r.es_adicional ? 'bg-superficie-alerta-100 text-contenido-alerta-800' : 'bg-superficie-suave text-contenido-apoyo'}`}>{r.es_adicional ? 'Adicional' : 'Original'}</span>
              {ESTADOS_STOCK[r.estado_stock] && <span className={`ml-1 badge ${ESTADOS_STOCK[r.estado_stock].clase}`} title={ESTADOS_STOCK[r.estado_stock].ayuda}>{ESTADOS_STOCK[r.estado_stock].texto}</span>}
              {r.cuit_proveedor && <span className="block text-xs text-contenido-secundario">CUIT {r.cuit_proveedor}</span>}
              {aCentesimas(r.precio_unitario_historico) !== null && <span className="block text-xs text-contenido-secundario">Precio unitario histórico: {moneda(r.precio_unitario_historico)}</span>}
              {grupo.consumos.length > 1 && <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-contenido" aria-label={`Ver ${grupo.consumos.length} consumos de ${r.codigo_repuesto}, CUIT ${r.cuit_proveedor}, ${r.es_adicional ? 'adicionales' : 'originales'}, precio ${moneda(r.precio_unitario_historico)}`}>Ver {grupo.consumos.length} consumos de {r.codigo_repuesto}</summary>
                <ul aria-label={`Consumos de ${r.codigo_repuesto}, CUIT ${r.cuit_proveedor}`} className="mt-2 space-y-2">
                  {grupo.consumos.map((consumo, indice) => <li key={consumo.id ?? indice} className="rounded-md bg-lienzo p-2 text-xs text-contenido-apoyo">
                    <p>Ítem {consumo.numero_item ?? consumo.id} · {consumo.es_adicional ? 'Adicional' : 'Original'} · {consumo.descripcion}</p>
                    <p>Cantidad: {cantidad(consumo.cantidad)} · Subtotal: {moneda(consumo.subtotal)}</p>
                    {(consumo.createdAt || consumo.created_at) && <p>Registrado: {new Date(consumo.createdAt || consumo.created_at).toLocaleString('es-AR')}</p>}
                  </li>)}
                </ul>
              </details>}
            </td>
            <td className="text-right">{grupo.agrupable ? cantidadCentesimas(grupo.unidades) : cantidad(r.cantidad)}</td>
            <td className="text-right font-medium">{grupo.agrupable ? monedaCentesimas(grupo.importe) : moneda(r.subtotal)}</td>
          </tr>;
      })}
    </tbody>
  </table>;
}
