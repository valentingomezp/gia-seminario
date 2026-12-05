import {beforeEach,expect,it,vi} from 'vitest';
import {render,screen,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccionesRepuesto from './AccionesRepuesto';
const articulo={codigo:'REP /1',cuit_proveedor:'20000000002'};
let handlers;
beforeEach(()=>{handlers={onIngreso:vi.fn(),onPrecios:vi.fn(),onBaja:vi.fn(),onEditar:vi.fn(),onClasificar:vi.fn()};});
it('muestra cuatro controles uniformes en el orden solicitado con tooltip y nombre accesible',()=>{
 render(<AccionesRepuesto repuesto={articulo} {...handlers}/>);
 const grupo=screen.getByRole('group',{name:'Acciones de REP /1 proveedor 20000000002'});
 const botones=within(grupo).getAllByRole('button');
 expect(botones.map(b=>b.getAttribute('aria-label'))).toEqual(['Ingresar stock','Actualizar precios','Dar de baja','Más acciones']);
 for(const b of botones){expect(b).toHaveAttribute('title',b.getAttribute('aria-label'));expect(b).toHaveClass('h-9','w-9','focus-visible:ring-2');}
 expect(grupo).toHaveClass('flex-nowrap');expect(botones[0]).toHaveClass('text-contenido-exito-700');expect(botones[1]).toHaveClass('text-contenido-info-700');expect(botones[2]).toHaveClass('text-contenido-error-700');
});
it('los controles principales llaman a los handlers con la identidad completa',async()=>{
 const user=userEvent.setup();render(<AccionesRepuesto repuesto={articulo} {...handlers}/>);
 for(const [nombre,handler] of [['Ingresar stock','onIngreso'],['Actualizar precios','onPrecios'],['Dar de baja','onBaja']]){await user.click(screen.getByRole('button',{name:nombre,exact:true}));expect(handlers[handler]).toHaveBeenCalledExactlyOnceWith(articulo);}
 expect(handlers.onEditar).not.toHaveBeenCalled();
});
it('el menu se renderiza en un portal fuera de la tabla y cierra al elegir',async()=>{
 const user=userEvent.setup();const {container}=render(<div className="overflow-hidden"><table><tbody><tr><td><AccionesRepuesto repuesto={articulo} {...handlers}/></td></tr></tbody></table></div>);
 const boton=screen.getByRole('button',{name:'Más acciones'});await user.click(boton);
 const menu=screen.getByRole('menu');expect(menu.parentElement).toBe(document.body);expect(container).not.toContainElement(menu);expect(menu).toHaveStyle({position:'fixed',visibility:'visible'});expect(boton).toHaveAttribute('aria-expanded','true');
 expect(within(menu).getAllByRole('menuitem').map(b=>b.textContent)).toEqual(['Modificar repuesto','Grupo y marca']);
 await user.click(within(menu).getByRole('menuitem',{name:'Grupo y marca'}));expect(handlers.onClasificar).toHaveBeenCalledExactlyOnceWith(articulo);expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(boton).toHaveFocus();
});
it('permite flechas, Home, End y Escape con devolucion del foco',async()=>{
 const user=userEvent.setup();render(<AccionesRepuesto repuesto={articulo} {...handlers}/>);const boton=screen.getByRole('button',{name:'Más acciones'});boton.focus();
 await user.keyboard('{ArrowDown}');expect(screen.getByRole('menuitem',{name:'Modificar repuesto'})).toHaveFocus();
 await user.keyboard('{ArrowDown}');expect(screen.getByRole('menuitem',{name:'Grupo y marca'})).toHaveFocus();
 await user.keyboard('{ArrowDown}');expect(screen.getByRole('menuitem',{name:'Modificar repuesto'})).toHaveFocus();
 await user.keyboard('{End}');expect(screen.getByRole('menuitem',{name:'Grupo y marca'})).toHaveFocus();
 await user.keyboard('{Home}');expect(screen.getByRole('menuitem',{name:'Modificar repuesto'})).toHaveFocus();
 await user.keyboard('{Escape}');expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(boton).toHaveFocus();expect(boton).toHaveAttribute('aria-expanded','false');
});
it('ArrowUp abre en la ultima opcion y Enter ejecuta modificar',async()=>{
 const user=userEvent.setup();render(<AccionesRepuesto repuesto={articulo} {...handlers}/>);screen.getByRole('button',{name:'Más acciones'}).focus();await user.keyboard('{ArrowUp}');expect(screen.getByRole('menuitem',{name:'Grupo y marca'})).toHaveFocus();await user.keyboard('{ArrowUp}{Enter}');expect(handlers.onEditar).toHaveBeenCalledExactlyOnceWith(articulo);expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
it('cierra al hacer clic fuera y al salir con Tab',async()=>{
 const user=userEvent.setup();render(<><AccionesRepuesto repuesto={articulo} {...handlers}/><button>Fuera</button></>);
 await user.click(screen.getByRole('button',{name:'Más acciones'}));await user.click(screen.getByRole('button',{name:'Fuera'}));expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Fuera'})).toHaveFocus();
 await user.click(screen.getByRole('button',{name:'Más acciones'}));await user.tab();expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Fuera'})).toHaveFocus();
});
it('respeta el bloqueo existente de operaciones',()=>{
 render(<AccionesRepuesto repuesto={articulo} disabled {...handlers}/>);for(const b of screen.getAllByRole('button'))expect(b).toBeDisabled();
});
