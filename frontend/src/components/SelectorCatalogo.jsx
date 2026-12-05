import { useEffect, useId, useRef, useState } from 'react';

const normalizar = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function SelectorCatalogo({ etiqueta, opciones, value, onChange, placeholder, ayudaId }) {
  const id = useId();
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(null);
  const opcionActiva = useRef(null);
  const seleccionado = opciones.find((opcion) => opcion.value === value);
  const terminos = normalizar(busqueda).trim().split(/\s+/).filter(Boolean);
  const coincidencias = opciones.filter((opcion) =>
    terminos.every((termino) => normalizar(opcion.texto).includes(termino))
  );
  const indiceActivo = coincidencias.some((opcion) => opcion.value === activo)
    ? coincidencias.findIndex((opcion) => opcion.value === activo) : -1;

  useEffect(() => {
    if (abierto) opcionActiva.current?.scrollIntoView?.({ block: 'nearest' });
  }, [abierto, indiceActivo]);

  const elegir = (opcion) => {
    onChange(opcion.value);
    setBusqueda('');
    setAbierto(false);
    setActivo(null);
  };

  const teclado = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const siguiente = indiceActivo < 0
        ? (event.key === 'ArrowDown' ? 0 : coincidencias.length - 1)
        : Math.max(0, Math.min(coincidencias.length - 1, indiceActivo + (event.key === 'ArrowDown' ? 1 : -1)));
      setActivo(coincidencias[siguiente]?.value ?? null);
      setAbierto(true);
    } else if (event.key === 'Enter' && abierto) {
      event.preventDefault();
      if (indiceActivo >= 0) elegir(coincidencias[indiceActivo]);
      else if (coincidencias.length === 1) elegir(coincidencias[0]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setAbierto(false);
      setActivo(null);
    } else if (event.key === 'Tab') {
      setAbierto(false);
      setActivo(null);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="label">{etiqueta}</label>
      <input id={id} type="text" role="combobox" autoComplete="off" className="field"
        value={seleccionado?.texto ?? busqueda} placeholder={placeholder}
        aria-autocomplete="list" aria-expanded={abierto} aria-controls={`${id}-lista`}
        aria-activedescendant={abierto && indiceActivo >= 0 ? `${id}-opcion-${indiceActivo}` : undefined}
        aria-describedby={ayudaId}
        onChange={(event) => {
          setBusqueda(event.target.value);
          onChange('');
          setActivo(null);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)} onClick={() => setAbierto(true)}
        onBlur={() => { setAbierto(false); setActivo(null); }} onKeyDown={teclado} />
      {abierto && (
        <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-borde-control bg-superficie p-1 shadow-lg">
          <ul id={`${id}-lista`} role="listbox" aria-label={etiqueta}>
            {coincidencias.map((opcion, indice) => (
              <li key={opcion.value} id={`${id}-opcion-${indice}`} role="option"
                aria-selected={seleccionado?.value === opcion.value}
                ref={indice === indiceActivo ? opcionActiva : null}
                className={`cursor-pointer rounded-md px-3 py-2 text-sm ${indice === indiceActivo ? 'bg-superficie-lateral' : 'hover:bg-superficie-suave'}`}
                onMouseDown={(event) => event.preventDefault()} onClick={() => elegir(opcion)}>
                {opcion.texto}
              </li>
            ))}
          </ul>
          {coincidencias.length === 0 && <p role="status" className="px-3 py-2 text-sm text-contenido-secundario">No hay coincidencias.</p>}
        </div>
      )}
    </div>
  );
}
