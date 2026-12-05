import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, DollarSign, Trash2, Ellipsis, Pencil, Tag } from 'lucide-react';

const base = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 ring-offset-superficie disabled:opacity-50 disabled:cursor-not-allowed';
const item = 'flex w-full items-center gap-2 rounded px-3 py-2.5 text-left text-sm text-contenido hover:bg-lienzo focus:bg-superficie-suave focus:text-contenido-titulo focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foco';

export default function AccionesRepuesto({ repuesto, disabled = false, onIngreso, onPrecios, onBaja, onEditar, onClasificar }) {
  const [abierto, setAbierto] = useState(false);
  const disparador = useRef(null);
  const menu = useRef(null);
  const indiceInicial = useRef(0);
  const id = useId();
  const contexto = 'Acciones de '+repuesto.codigo+' proveedor '+repuesto.cuit_proveedor;
  const cerrar = (devolverFoco = false) => {
    setAbierto(false);
    if (devolverFoco) disparador.current?.focus();
  };
  useLayoutEffect(() => {
    if (!abierto) return;
    const colocar = () => {
      const ancla = disparador.current?.getBoundingClientRect();
      const panel = menu.current;
      if (!ancla || !panel) return;
      const ancho = Math.min(224, window.innerWidth - 16);
      panel.style.width = ancho+'px';
      panel.style.maxHeight = Math.max(40, window.innerHeight - 16)+'px';
      const alto = panel.getBoundingClientRect().height;
      panel.style.left = Math.max(8, Math.min(ancla.right-ancho, window.innerWidth-ancho-8))+'px';
      panel.style.top = Math.max(8, Math.min(ancla.bottom+4+alto <= window.innerHeight-8 ? ancla.bottom+4 : ancla.top-alto-4, window.innerHeight-alto-8))+'px';
      panel.style.visibility = 'visible';
    };
    colocar();
    menu.current?.querySelectorAll('[role="menuitem"]')[indiceInicial.current]?.focus();
    window.addEventListener('resize', colocar);
    window.addEventListener('scroll', colocar, true);
    return () => {window.removeEventListener('resize', colocar);window.removeEventListener('scroll', colocar, true);};
  }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = event => {
      if (!menu.current?.contains(event.target) && !disparador.current?.contains(event.target)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('focusin', fuera);
    return () => {document.removeEventListener('pointerdown', fuera);document.removeEventListener('focusin', fuera);};
  }, [abierto]);
  const elegir = handler => {cerrar(true);handler(repuesto);};
  const tecladoMenu = event => {
    const opciones = [...menu.current.querySelectorAll('[role="menuitem"]')];
    const indice = opciones.indexOf(document.activeElement);
    if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      const siguiente = event.key==='Home'?0:event.key==='End'?opciones.length-1:(indice+(event.key==='ArrowDown'?1:-1)+opciones.length)%opciones.length;
      opciones[siguiente]?.focus();
    } else if (event.key==='Escape') {event.preventDefault();event.stopPropagation();cerrar(true);}
    else if (event.key==='Tab') cerrar(true);
  };
  return <div role="group" aria-label={contexto} className="flex flex-nowrap items-center justify-center gap-1.5 w-max mx-auto">
    <button type="button" disabled={disabled} title="Ingresar stock" aria-label="Ingresar stock" className={base+' bg-superficie-exito-50 text-contenido-exito-700 hover:bg-superficie-exito-100'} onClick={()=>onIngreso(repuesto)}><Plus aria-hidden="true" size={18}/></button>
    <button type="button" disabled={disabled} title="Actualizar precios" aria-label="Actualizar precios" className={base+' bg-superficie-info-50 text-contenido-info-700 hover:bg-superficie-info-100'} onClick={()=>onPrecios(repuesto)}><DollarSign aria-hidden="true" size={18}/></button>
    <button type="button" disabled={disabled} title="Dar de baja" aria-label="Dar de baja" className={base+' bg-superficie-error-50 text-contenido-error-700 hover:bg-superficie-error-100'} onClick={()=>onBaja(repuesto)}><Trash2 aria-hidden="true" size={18}/></button>
    <button ref={disparador} id={id+'-boton'} type="button" disabled={disabled} title="Más acciones" aria-label="Más acciones" aria-haspopup="menu" aria-expanded={abierto} aria-controls={abierto?id+'-menu':undefined} className={base+' bg-superficie-suave text-contenido-apoyo hover:bg-superficie-lateral'} onClick={()=>{indiceInicial.current=0;setAbierto(x=>!x);}} onKeyDown={event=>{
      if (['ArrowDown','ArrowUp'].includes(event.key)) {event.preventDefault();indiceInicial.current=event.key==='ArrowUp'?1:0;setAbierto(true);}
    }}><Ellipsis aria-hidden="true" size={18}/></button>
    {abierto && createPortal(<div ref={menu} id={id+'-menu'} role="menu" aria-labelledby={id+'-boton'} onKeyDown={tecladoMenu} style={{position:'fixed',visibility:'hidden'}} className="z-50 overflow-y-auto rounded-lg border border-borde bg-superficie p-1 shadow-lg">
      <button type="button" role="menuitem" className={item} onClick={()=>elegir(onEditar)}><Pencil aria-hidden="true" size={16}/>Modificar repuesto</button>
      <button type="button" role="menuitem" className={item} onClick={()=>elegir(onClasificar)}><Tag aria-hidden="true" size={16}/>Grupo y marca</button>
    </div>, document.body)}
  </div>;
}
