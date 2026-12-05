import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

// SCRUM-159: buscador del repuesto a graficar. Se escribe parte del código o de la descripción
// y se elige de la lista filtrada; mientras tanto el gráfico sigue mostrando el repuesto anterior.

const etiqueta = (r) => `${r.codigo} · ${r.descripcion || r.codigo}`;
const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-AR');
const moneda = (v) => Number(v || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

export default function BuscadorRepuesto({ repuestos, clave, claveDe, onElegir }) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const lista = useRef(null);
  const seleccionado = repuestos.find((r) => claveDe(r) === clave);

  // Todas las palabras escritas tienen que aparecer (en cualquier orden), sin importar acentos.
  const terminos = normalizar(texto).split(/\s+/).filter(Boolean);
  const opciones = repuestos.filter((r) => terminos.every((t) => normalizar(`${r.codigo} ${r.descripcion}`).includes(t)));

  useEffect(() => {
    if (abierto) lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [abierto, activo]);

  const cerrar = () => { setAbierto(false); setTexto(''); setActivo(0); };
  const elegir = (r) => { onElegir(claveDe(r)); cerrar(); };

  const teclado = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAbierto(true);
      setActivo((a) => Math.max(0, Math.min(opciones.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && abierto) {
      e.preventDefault();
      if (opciones[activo]) elegir(opciones[activo]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cerrar();
    }
  };

  return (
    <div className="relative mb-3 print:hidden">
      <label htmlFor={id} className="label">Repuesto</label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-contenido-secundario" />
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={abierto}
          aria-controls={`${id}-lista`}
          aria-activedescendant={abierto && opciones[activo] ? `${id}-${activo}` : undefined}
          placeholder={seleccionado ? etiqueta(seleccionado) : 'Buscar por código o descripción'}
          value={abierto ? texto : (seleccionado ? etiqueta(seleccionado) : '')}
          onChange={(e) => { setTexto(e.target.value); setActivo(0); setAbierto(true); }}
          onFocus={() => { setAbierto(true); setTexto(''); }}
          onBlur={cerrar}
          onKeyDown={teclado}
          className="field pl-9 pr-9"
        />
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-contenido-secundario" />
      </div>
      {abierto && (
        <ul id={`${id}-lista`} ref={lista} role="listbox" aria-label="Repuestos usados en el período"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-borde-control bg-superficie p-1 shadow-lg">
          {opciones.length === 0 && <li className="px-3 py-2 text-sm text-contenido-secundario">No hay repuestos que coincidan con “{texto}”.</li>}
          {opciones.map((r, i) => (
            <li
              key={claveDe(r)}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === activo}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActivo(i)}
              onClick={() => elegir(r)}
              className={`cursor-pointer rounded-md px-3 py-2 text-sm ${i === activo ? 'bg-superficie-lateral' : ''}`}
            >
              <span className={`block ${claveDe(r) === clave ? 'font-semibold text-contenido-titulo' : 'text-contenido'}`}>{etiqueta(r)}</span>
              <span className="block text-xs text-contenido-secundario">{r.cantidad.toLocaleString('es-AR')} usados · costo {moneda(r.costo)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
