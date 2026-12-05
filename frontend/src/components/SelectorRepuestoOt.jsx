import { useEffect, useId, useRef, useState } from 'react';

const cantidad = (valor) => Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const moneda = (valor) => Number(valor).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const identidad = (r) => `${r.codigo} · ${r.descripcion || r.codigo} · CUIT ${r.cuit_proveedor}`;

// Combobox editable: el texto busca; solo elegir una opción confirma código + CUIT.
export default function SelectorRepuestoOt({ repuestos, value, onChange }) {
  const id = useId();
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(null);
  const opcionActiva = useRef(null);
  const seleccionado = value === '' ? null : repuestos[Number(value)];
  const terminos = busqueda.trim().toLocaleLowerCase('es-AR').split(/\s+/).filter(Boolean);
  // Índices del catálogo completo: dos proveedores del mismo código nunca se confunden.
  const opciones = repuestos.map((r, indice) => ({ r, indice })).filter(({ r }) => terminos.every((t) =>
    [r.codigo, r.descripcion, r.cuit_proveedor, r.unidad_medida].some((v) => String(v ?? '').toLocaleLowerCase('es-AR').includes(t))));
  const indiceActivo = opciones.some((o) => o.indice === activo) ? activo : null;

  useEffect(() => {
    if (abierto) opcionActiva.current?.scrollIntoView?.({ block: 'nearest' });
  }, [abierto, indiceActivo]);

  const elegir = (indice) => {
    onChange(String(indice)); setBusqueda(''); setAbierto(false); setActivo(null);
  };
  const teclado = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const posicion = opciones.findIndex((o) => o.indice === indiceActivo);
      const siguiente = !abierto && seleccionado ? opciones.findIndex((o) => String(o.indice) === value) :
        posicion < 0 ? (event.key === 'ArrowDown' ? 0 : opciones.length - 1) :
          Math.max(0, Math.min(opciones.length - 1, posicion + (event.key === 'ArrowDown' ? 1 : -1)));
      setAbierto(true); setActivo(opciones[siguiente]?.indice ?? null);
    } else if (abierto && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault(); setActivo(opciones[event.key === 'Home' ? 0 : opciones.length - 1]?.indice ?? null);
    } else if (event.key === 'Enter' && abierto) {
      event.preventDefault();
      if (indiceActivo !== null) elegir(indiceActivo);
    } else if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); setAbierto(false); setActivo(null);
    } else if (event.key === 'Tab') {
      setAbierto(false); setActivo(null);
    }
  };

  return <div className="relative">
    <label htmlFor={id} className="label">Repuesto</label>
    <input id={id} type="text" role="combobox" className="field" autoComplete="off"
      aria-autocomplete="list" aria-expanded={abierto} aria-controls={`${id}-lista`}
      aria-activedescendant={abierto && indiceActivo !== null ? `${id}-opcion-${indiceActivo}` : undefined}
      aria-describedby={`${id}-ayuda ${id}-estado`} placeholder="Buscar por código, descripción, CUIT o unidad"
      value={seleccionado ? identidad(seleccionado) : busqueda}
      onChange={(event) => { setBusqueda(event.target.value); onChange(''); setActivo(null); setAbierto(true); }}
      onFocus={() => setAbierto(true)} onClick={() => setAbierto(true)}
      onBlur={() => { setAbierto(false); setActivo(null); }} onKeyDown={teclado} />
    {abierto && <ul id={`${id}-lista`} role="listbox" aria-label="Repuestos disponibles"
      className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-borde-control bg-superficie p-1 shadow-lg">
      {opciones.map(({ r, indice }) => <li key={indice} id={`${id}-opcion-${indice}`} role="option"
        aria-selected={indice === indiceActivo} ref={indice === indiceActivo ? opcionActiva : null}
        className={`cursor-pointer rounded-md px-3 py-2 text-sm ${indice === indiceActivo ? 'bg-superficie-lateral' : 'hover:bg-superficie-suave'}`}
        onMouseDown={(event) => event.preventDefault()} onClick={() => elegir(indice)}>
        <span className="block font-medium text-contenido-titulo">{r.codigo} · {r.descripcion || r.codigo}</span>
        <span className="block text-xs text-contenido-apoyo">CUIT {r.cuit_proveedor} · {r.unidad_medida}</span>
        <span className="block text-xs text-contenido-apoyo">Disponible {(r.stock_disponible ?? r.stock_actual) !== null && (r.stock_disponible ?? r.stock_actual) !== undefined && Number.isFinite(Number(r.stock_disponible ?? r.stock_actual)) ? cantidad(r.stock_disponible ?? r.stock_actual) : 'sin datos'} · Venta {moneda(r.precio_venta_unidad)}</span>
      </li>)}
    </ul>}
    <p id={`${id}-ayuda`} className="mt-1 text-xs text-contenido-secundario">Escribí para buscar. Usá las flechas y Enter para elegir; Escape cierra las opciones.</p>
    <p id={`${id}-estado`} role="status" aria-live="polite" className="mt-1 text-xs text-contenido-secundario">
      {abierto ? opciones.length ? `${opciones.length} repuesto${opciones.length === 1 ? '' : 's'} disponible${opciones.length === 1 ? '' : 's'}.` : 'No hay repuestos que coincidan con la búsqueda.' :
        seleccionado ? `Seleccionado: ${seleccionado.codigo} · CUIT ${seleccionado.cuit_proveedor}` : 'Seleccioná un repuesto de la lista.'}
    </p>
  </div>;
}
