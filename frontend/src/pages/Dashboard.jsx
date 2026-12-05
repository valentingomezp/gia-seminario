import { useEffect, useRef, useState } from 'react';
import { Menu, X, Home, Car, Wrench, Users, Building2, Package, FileText, ClipboardList, Hammer, Calculator, Sun, Moon, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Inicio from './Inicio';
import Vehiculos from './Vehiculos';
import Clientes from './Clientes';
import Proveedores from './Proveedor';
import Servicios from './Servicios';
import RepuestosInsumos from './RepuestoInsumo';
import Presupuestos from './Presupuestos';
import Ingresos from './Ingresos';
import OrdenesTrabajo from './OrdenesTrabajo';
import ReporteCostos from './ReporteCostos';
import Logo from '../components/Logo';

const GRUPOS_MENU = [
  {
    titulo: 'General',
    items: [{ id: 'inicio', nombre: 'Inicio', icono: Home }],
  },
  {
    titulo: 'Trabajo diario',
    items: [
      { id: 'ingresos', nombre: 'Ingresos', icono: ClipboardList },
      { id: 'presupuestos', nombre: 'Presupuestos', icono: FileText },
      { id: 'ordenes', nombre: 'Órdenes de trabajo', icono: Hammer },
    ],
  },
  {
    titulo: 'Reportes',
    items: [{ id: 'reporte-costos', nombre: 'Reporte de costos', icono: Calculator }],
  },
  {
    titulo: 'Registros',
    items: [
      { id: 'clientes', nombre: 'Clientes', icono: Users },
      { id: 'vehiculos', nombre: 'Vehículos', icono: Car },
    ],
  },
  {
    titulo: 'Catálogo',
    items: [
      { id: 'servicios', nombre: 'Servicios', icono: Wrench },
      { id: 'repuestos', nombre: 'Repuestos e insumos', icono: Package },
      { id: 'proveedores', nombre: 'Proveedores', icono: Building2 },
    ],
  },
];

// El menú lateral se puede acoplar (solo íconos) en pantallas grandes; se recuerda la elección.
const CLAVE_MENU = 'elpalomo:menu-colapsado';
const leerColapsado = () => {
  try { return localStorage.getItem(CLAVE_MENU) === '1'; } catch { return false; }
};

const NOMBRES = Object.fromEntries(GRUPOS_MENU.flatMap((g) => g.items).map((i) => [i.id, i.nombre]));

function Dashboard({ tema = 'light', onAlternarTema, usuario = null, onCerrarSesion }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [colapsado, setColapsado] = useState(leerColapsado);
  const alternarMenu = () => setColapsado((actual) => {
    try { localStorage.setItem(CLAVE_MENU, actual ? '0' : '1'); } catch { /* sin almacenamiento */ }
    return !actual;
  });
  // En mobile el menú siempre se ve completo; el modo acoplado es solo de escritorio.
  const soloIconos = colapsado ? 'lg:sr-only' : '';
  const [activeSection, setActiveSection] = useState('inicio');
  // Navegación entre módulos: con qué pestaña/filtros se abre Presupuestos
  const [navPresupuestos, setNavPresupuestos] = useState({ clave: 0, inicial: null });
  const [navIngresos, setNavIngresos] = useState({ clave: 0, tab: 'registrar' });
  const [navOrdenes, setNavOrdenes] = useState({ clave: 0, inicial: null });
  const contenedor = useRef(null);

  const irA = (seccion) => {
    setActiveSection(seccion);
    setIsSidebarOpen(false);
  };

  const abrirPresupuestos = (inicial = { tab: 'pendientes' }) => {
    setNavPresupuestos((actual) => ({ clave: actual.clave + 1, inicial }));
    irA('presupuestos');
  };

  const abrirIngresos = (tab = 'registrar') => {
    setNavIngresos((actual) => ({ clave: actual.clave + 1, tab }));
    irA('ingresos');
  };

  const abrirOrdenes = (inicial = null) => {
    setNavOrdenes((actual) => ({ clave: actual.clave + 1, inicial }));
    irA('ordenes');
  };

  const abrirSeccion = (seccion) => {
    if (seccion === 'presupuestos') abrirPresupuestos();
    else if (seccion === 'ingresos') abrirIngresos();
    else if (seccion === 'ordenes') abrirOrdenes();
    else irA(seccion);
  };

  // Al terminar la revisión técnica se pasa a los ingresos pendientes de presupuesto
  const handleRevisionRegistrada = (mensaje) => {
    abrirPresupuestos({
      tab: 'pendientes',
      filtros: { situacion: 'PENDIENTE_PRESUPUESTO', patente: '', documento: '' },
      mensaje: `${mensaje}. Usá "Generar presupuesto" para continuar.`
    });
  };

  const verEtapa = (situacion) => {
    if (situacion === 'PENDIENTE_REVISION') return abrirIngresos('revision');
    abrirPresupuestos({ tab: 'pendientes', filtros: { situacion, patente: '', documento: '' } });
  };

  const abrirIngresoDelTablero = (situacion, ingreso) => {
    if (situacion === 'PENDIENTE_PRESUPUESTO') {
      abrirPresupuestos({ tab: 'nuevo', dni: String(ingreso.cliente?.documento || ''), patente: ingreso.vehiculo?.patente || '' });
    } else if (situacion === 'PRESUPUESTADO') {
      abrirPresupuestos({
        tab: 'pendientes',
        filtros: { situacion, patente: ingreso.vehiculo?.patente || '', documento: '' },
      });
    } else {
      verEtapa(situacion);
    }
  };

  useEffect(() => {
    contenedor.current?.scrollTo(0, 0);
  }, [activeSection, navPresupuestos.clave, navIngresos.clave, navOrdenes.clave]);

  useEffect(() => {
    if (!isSidebarOpen) return undefined;
    const teclado = (event) => {
      if (event.key === 'Escape') setIsSidebarOpen(false);
    };
    document.addEventListener('keydown', teclado);
    return () => document.removeEventListener('keydown', teclado);
  }, [isSidebarOpen]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-lienzo print:block print:h-auto print:overflow-visible print:bg-white">
      {/* Fondo oscuro en mobile cuando el menú está abierto */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-superposicion/50 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        ></div>
      )}

      {/* Barra lateral */}
      <aside
        aria-label="Menú lateral"
        className={`print:hidden fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-borde-control bg-superficie-lateral text-contenido-fuerte transition-[transform,width] duration-200 lg:relative lg:translate-x-0 ${
          colapsado ? 'lg:w-[4.5rem]' : ''
        } ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full invisible lg:visible'}`}
      >
        <div className={`flex shrink-0 items-center gap-2 border-b border-borde-control pb-4 pl-6 pr-3 pt-5 lg:pr-6 ${colapsado ? 'lg:px-3' : ''}`}>
          <div className="flex min-w-0 flex-1 justify-center">
            <Logo className={`h-auto w-full max-w-[12.5rem] ${colapsado ? 'lg:hidden' : ''}`} />
            {colapsado && <Logo variante="isotipo" titulo="" className="hidden h-9 w-auto lg:block" />}
          </div>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setIsSidebarOpen(false)}
            className="shrink-0 rounded-lg p-2 text-contenido hover:bg-superficie/60 lg:hidden"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Principal" className={`flex flex-col gap-5 px-3 py-3 ${colapsado ? 'lg:gap-2' : ''}`}>
          {GRUPOS_MENU.map((grupo, indice) => (
            <div key={grupo.titulo ?? indice} className={colapsado && indice > 0 ? 'lg:border-t lg:border-borde-control lg:pt-2' : ''}>
              {grupo.titulo && <p className={`mb-1 px-3 text-sm text-contenido-apoyo ${soloIconos}`}>{grupo.titulo}</p>}
              <ul className="space-y-0.5">
                {grupo.items.map(({ id, nombre, icono: Icono }) => {
                  const activo = activeSection === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={activo ? 'page' : undefined}
                        onClick={() => abrirSeccion(id)}
                        title={colapsado ? nombre : undefined}
                        className={`relative flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left font-medium transition-colors lg:min-h-10 ${
                          colapsado ? 'lg:justify-center lg:px-0' : ''
                        } ${activo ? 'bg-superficie text-contenido-marca-700' : 'hover:bg-superficie/60 hover:text-contenido-titulo'}`}
                      >
                        {activo && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-full bg-superficie-marca-600"></span>}
                        <Icono aria-hidden="true" className="h-5 w-5 shrink-0" />
                        <span className={soloIconos}>{nombre}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Sesión del administrador (SCRUM-153): al pie de la barra lateral */}
        {(usuario || onCerrarSesion) && (
          <div className="mt-auto border-t border-borde-control px-3 pb-4 pt-3">
            {usuario && (
              <p className={`min-w-0 truncate px-3 py-2 text-sm ${colapsado ? 'lg:hidden' : ''}`} title={`${usuario.nombre} · ${usuario.rol} (${usuario.usuario})`}>
                <span className="font-semibold text-contenido-titulo">{usuario.nombre}</span>
                <span className="capitalize text-contenido-apoyo"> · {usuario.rol}</span>
              </p>
            )}
            {onCerrarSesion && (
              <button
                type="button"
                onClick={onCerrarSesion}
                title={colapsado ? 'Cerrar sesión' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left font-medium transition-colors hover:bg-superficie/60 hover:text-contenido-titulo lg:min-h-10 ${colapsado ? 'lg:justify-center lg:px-0' : ''}`}
              >
                <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className={soloIconos}>Cerrar sesión</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Contenedor principal */}
      <div ref={contenedor} className="flex min-w-0 flex-1 flex-col overflow-y-auto print:block print:overflow-visible">
        {/* Cabecera compartida: el botón de navegación sigue siendo solo móvil. */}
        <header className="print:hidden sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-borde bg-superficie px-2 lg:px-4 lg:pr-8">
          <button
            type="button"
            onClick={alternarMenu}
            aria-label={colapsado ? 'Desplegar menú lateral' : 'Acoplar menú lateral'}
            aria-expanded={!colapsado}
            title={colapsado ? 'Desplegar menú' : 'Acoplar menú'}
            className="hidden rounded-lg p-2 text-contenido hover:bg-superficie-suave lg:inline-flex"
          >
            {colapsado ? <PanelLeftOpen aria-hidden="true" className="h-5 w-5" /> : <PanelLeftClose aria-hidden="true" className="h-5 w-5" />}
          </button>
          <span aria-hidden="true" className="hidden flex-1 lg:block" />
          <button
            type="button"
            aria-label="Abrir menú"
            aria-expanded={isSidebarOpen}
            onClick={() => setIsSidebarOpen(true)}
            className="rounded-lg p-2.5 text-contenido hover:bg-superficie-suave lg:hidden"
          >
            <Menu aria-hidden="true" className="h-6 w-6" />
          </button>
          <p className="min-w-0 flex-1 truncate font-semibold text-contenido-titulo lg:hidden">{NOMBRES[activeSection]}</p>
          <Logo variante="isotipo" titulo="" className="mr-2 h-8 w-auto shrink-0 lg:hidden" />
          <button
            type="button"
            onClick={onAlternarTema}
            aria-label="Modo oscuro"
            aria-pressed={tema === 'dark'}
            title={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="btn btn-secondary shrink-0 px-3"
          >
            {tema === 'dark' ? <Sun aria-hidden="true" className="h-5 w-5" /> : <Moon aria-hidden="true" className="h-5 w-5" />}
            <span className="hidden sm:inline">{tema === 'dark' ? 'Oscuro' : 'Claro'}</span>
          </button>
        </header>

        {/* Área de contenido */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          {activeSection === 'inicio' && (
            <Inicio
              onRegistrarIngreso={() => abrirIngresos('registrar')}
              onAbrirIngreso={abrirIngresoDelTablero}
              onVerEtapa={verEtapa}
              onVerStock={() => irA('repuestos')}
              onVerOrdenes={abrirOrdenes}
            />
          )}
          {activeSection === 'vehiculos' && <Vehiculos onVerOrden={(otId) => abrirOrdenes({ tab: 'ordenes', otId })} />}
          {activeSection === 'clientes' && <Clientes />}
          {activeSection === 'proveedores' && <Proveedores />}
          {activeSection === 'servicios' && <Servicios />}
          {activeSection === 'repuestos' && <RepuestosInsumos />}
          {activeSection === 'ingresos' && (
            <Ingresos key={navIngresos.clave} tabInicial={navIngresos.tab} onRevisionRegistrada={handleRevisionRegistrada} />
          )}
          {activeSection === 'presupuestos' && (
            <Presupuestos key={navPresupuestos.clave} inicial={navPresupuestos.inicial} onVerOrdenes={abrirOrdenes} />
          )}
          {activeSection === 'ordenes' && (
            <OrdenesTrabajo key={navOrdenes.clave} inicial={navOrdenes.inicial} />
          )}
          {activeSection === 'reporte-costos' && (
            <ReporteCostos onVerOrden={(otId) => abrirOrdenes({ tab: 'ordenes', otId })} />
          )}
        </main>
      </div>
    </div>
  );
}

export default Dashboard;
