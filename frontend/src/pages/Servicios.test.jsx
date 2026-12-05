import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Servicios from './Servicios';
import {
  getServicios,
  createServicio,
  updateServicio,
  deleteServicio,
} from '../services/servicioService';

// Mock total del servicio: ningún test toca la red ni el backend
vi.mock('../services/servicioService', () => ({
  getServicios: vi.fn(),
  getServicioById: vi.fn(),
  createServicio: vi.fn(),
  updateServicio: vi.fn(),
  deleteServicio: vi.fn(),
}));

const SERVICIOS = [
  { id: 1, nombre: 'Alineación', descripcion: 'Alineación 3D', precio_base: '12000.00', activo: true },
  { id: 2, nombre: 'Balanceo', descripcion: 'Balanceo de ruedas', precio_base: '9000.00', activo: true },
];

// Los <label> del componente no están asociados a sus inputs (sin htmlFor/id),
// por eso los campos del formulario de registro se buscan por placeholder.
const PH_NOMBRE = 'Ej. Cambio de Pastillas de Freno';
const PH_PRECIO = '0.00';
const PH_DESCRIPCION = 'Detalle o alcance del servicio...';

beforeEach(() => {
  vi.resetAllMocks();
  getServicios.mockResolvedValue({ success: true, data: SERVICIOS });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Servicios (frontend)', () => {
  // ----------------------------------------------------------
  // SCRUM-31: Consultar lista de precios
  // ----------------------------------------------------------
  describe('Lista y consulta de tarifas (SCRUM-31)', () => {
    it('llama a getServicios al montar y muestra el catálogo', async () => {
      render(<Servicios />);

      expect(await screen.findByText('Alineación')).toBeInTheDocument();
      expect(screen.getByText('Balanceo')).toBeInTheDocument();
      expect(screen.getByText('Alineación 3D')).toBeInTheDocument();
      expect(screen.getByText('#1')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Catálogo completo' })).toBeInTheDocument();
      expect(getServicios).toHaveBeenCalledTimes(1);
    });

    it('muestra el título del módulo', async () => {
      render(<Servicios />);

      expect(
        screen.getByRole('heading', { name: /Servicios y tarifas/i })
      ).toBeInTheDocument();
      await screen.findByText('Alineación');
    });

    it('muestra "Cargando servicios..." mientras espera la respuesta', () => {
      getServicios.mockReturnValue(new Promise(() => {})); // nunca resuelve

      render(<Servicios />);

      expect(screen.getByText('Cargando servicios...')).toBeInTheDocument();
    });

    it('muestra un mensaje cuando el backend devuelve lista vacía', async () => {
      getServicios.mockResolvedValue({ success: true, data: [] });

      render(<Servicios />);

      expect(await screen.findByText('No se encontraron servicios activos.')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('deja de cargar y no se rompe si getServicios falla', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      getServicios.mockRejectedValue(new Error('Network Error'));

      render(<Servicios />);

      expect(await screen.findByText('No se encontraron servicios activos.')).toBeInTheDocument();
      expect(screen.queryByText('Cargando servicios...')).not.toBeInTheDocument();
    });

    it('muestra el precio base formateado en la tabla', async () => {
      getServicios.mockResolvedValue({
        success: true,
        data: [{ id: 7, nombre: 'Lavado', descripcion: null, precio_base: '850.00', activo: true }],
      });

      render(<Servicios />);

      // Tolerante al separador decimal según el locale del entorno ("850,00" o "850.00")
      expect(await screen.findByText(/850[.,]00/)).toBeInTheDocument();
      // Sin descripción, la tabla muestra un guion
      expect(screen.getByText('-')).toBeInTheDocument();
    });

    it('"Actualizar catálogo" vuelve a pedir la lista y la refleja', async () => {
      const user = userEvent.setup();
      getServicios
        .mockResolvedValueOnce({ success: true, data: SERVICIOS })
        .mockResolvedValueOnce({
          success: true,
          data: [
            ...SERVICIOS,
            { id: 3, nombre: 'Cambio de aceite', descripcion: null, precio_base: '15000.00', activo: true },
          ],
        });
      render(<Servicios />);
      await screen.findByText('Alineación');
      expect(screen.queryByText('Cambio de aceite')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Actualizar catálogo' }));

      expect(await screen.findByText('Cambio de aceite')).toBeInTheDocument();
      expect(getServicios).toHaveBeenCalledTimes(2);
    });

    describe('Consulta rápida de servicio', () => {
      it('lista los servicios activos como opciones del selector', async () => {
        render(<Servicios />);
        await screen.findByText('Alineación');

        const selector = screen.getByRole('combobox');
        const opciones = within(selector).getAllByRole('option');

        // 1 opción placeholder + 2 servicios
        expect(opciones).toHaveLength(3);
        expect(opciones[0]).toHaveTextContent('Seleccioná un servicio del listado...');
      });

      it('al elegir un servicio muestra su ficha con ID y nombre', async () => {
        const user = userEvent.setup();
        render(<Servicios />);
        await screen.findByText('Alineación');

        expect(screen.queryByText('ID #1')).not.toBeInTheDocument();
        // Antes de elegir, "Precio base" solo está en el encabezado de la tabla
        expect(screen.getAllByText('Precio base')).toHaveLength(1);

        await user.selectOptions(screen.getByRole('combobox'), '1');

        expect(screen.getByText('ID #1')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Alineación' })).toBeInTheDocument();
        // Al elegir, la ficha agrega su propio "Precio base": encabezado + ficha
        expect(screen.getAllByText('Precio base')).toHaveLength(2);
      });

      it('muestra "Sin descripción detallada." y el precio cuando no hay descripción', async () => {
        const user = userEvent.setup();
        getServicios.mockResolvedValue({
          success: true,
          data: [{ id: 5, nombre: 'Lavado', descripcion: null, precio_base: '850.00', activo: true }],
        });
        render(<Servicios />);
        await screen.findByText('Lavado');

        await user.selectOptions(screen.getByRole('combobox'), '5');

        expect(screen.getByText('Sin descripción detallada.')).toBeInTheDocument();
        // El precio aparece dos veces: en la tabla y en la ficha
        expect(screen.getAllByText(/850[.,]00/)).toHaveLength(2);
      });
    });

    describe('Filtro del catálogo', () => {
      it('filtra por nombre sin distinguir mayúsculas', async () => {
        const user = userEvent.setup();
        render(<Servicios />);
        await screen.findByText('Alineación');

        await user.type(screen.getByPlaceholderText('Filtrar por texto...'), 'balan');

        expect(screen.getByText('Balanceo')).toBeInTheDocument();
        expect(screen.queryByText('Alineación')).not.toBeInTheDocument();
      });

      it('filtra también por descripción', async () => {
        const user = userEvent.setup();
        render(<Servicios />);
        await screen.findByText('Alineación');

        await user.type(screen.getByPlaceholderText('Filtrar por texto...'), 'ruedas');

        expect(screen.getByText('Balanceo')).toBeInTheDocument();
        expect(screen.queryByText('Alineación')).not.toBeInTheDocument();
      });

      it('muestra un mensaje si ningún servicio coincide', async () => {
        const user = userEvent.setup();
        render(<Servicios />);
        await screen.findByText('Alineación');

        await user.type(screen.getByPlaceholderText('Filtrar por texto...'), 'zzzz');

        expect(screen.getByText('No se encontraron servicios activos.')).toBeInTheDocument();
        expect(screen.queryByText('Balanceo')).not.toBeInTheDocument();
      });
    });
  });

  // ----------------------------------------------------------
  // SCRUM-28: Registrar tipo de servicio
  // ----------------------------------------------------------
  describe('Registro (SCRUM-28)', () => {
    const irAPestañaRegistro = async (user) => {
      await screen.findByText('Alineación');
      await user.click(screen.getByRole('button', { name: 'Nuevo servicio' }));
      return screen.findByPlaceholderText(PH_NOMBRE);
    };

    it('cambia a la pestaña de registro y muestra el formulario', async () => {
      const user = userEvent.setup();
      render(<Servicios />);

      const inputNombre = await irAPestañaRegistro(user);

      expect(inputNombre).toBeInTheDocument();
      expect(screen.getByPlaceholderText(PH_PRECIO)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(PH_DESCRIPCION)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Registrar servicio' })).toBeInTheDocument();
      // La lista ya no se muestra
      expect(screen.queryByRole('heading', { name: 'Catálogo completo' })).not.toBeInTheDocument();
    });

    it('envía el formulario y llama a createServicio con los datos cargados', async () => {
      const user = userEvent.setup();
      createServicio.mockResolvedValue({
        success: true,
        mensaje: 'Servicio registrado exitosamente',
        data: { id: 3, nombre: 'Cambio de aceite', precio_base: '15000.00' },
      });
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.type(screen.getByPlaceholderText(PH_NOMBRE), 'Cambio de aceite');
      await user.type(screen.getByPlaceholderText(PH_PRECIO), '15000');
      await user.type(screen.getByPlaceholderText(PH_DESCRIPCION), 'Aceite y filtro');
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      await waitFor(() => expect(createServicio).toHaveBeenCalledTimes(1));
      // El precio viaja como número (parseFloat), no como string
      expect(createServicio).toHaveBeenCalledWith({
        nombre: 'Cambio de aceite',
        descripcion: 'Aceite y filtro',
        precio_base: 15000,
      });
    });

    it('la descripción es opcional: se envía vacía si no se completa', async () => {
      const user = userEvent.setup();
      createServicio.mockResolvedValue({ success: true, mensaje: 'ok' });
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.type(screen.getByPlaceholderText(PH_NOMBRE), 'Lavado');
      await user.type(screen.getByPlaceholderText(PH_PRECIO), '850.50');
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      await waitFor(() =>
        expect(createServicio).toHaveBeenCalledWith({
          nombre: 'Lavado',
          descripcion: '',
          precio_base: 850.5,
        })
      );
    });

    it('tras registrar muestra el mensaje de éxito y vuelve a la lista', async () => {
      const user = userEvent.setup();
      createServicio.mockResolvedValue({
        success: true,
        mensaje: 'Servicio registrado exitosamente',
      });
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.type(screen.getByPlaceholderText(PH_NOMBRE), 'Cambio de aceite');
      await user.type(screen.getByPlaceholderText(PH_PRECIO), '15000');
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      expect(await screen.findByText('Servicio registrado exitosamente')).toBeInTheDocument();
      expect(await screen.findByRole('heading', { name: 'Catálogo completo' })).toBeInTheDocument();
      expect(screen.queryByPlaceholderText(PH_NOMBRE)).not.toBeInTheDocument();
    });

    it('muestra el mensaje del backend si el registro falla (ej. duplicado)', async () => {
      const user = userEvent.setup();
      createServicio.mockRejectedValue({
        response: { data: { mensaje: 'Ya existe un servicio activo con este nombre' } },
      });
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.type(screen.getByPlaceholderText(PH_NOMBRE), 'Alineación');
      await user.type(screen.getByPlaceholderText(PH_PRECIO), '12000');
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      expect(
        await screen.findByText('Ya existe un servicio activo con este nombre')
      ).toBeInTheDocument();
      // Sigue en el formulario, con los datos cargados, para poder corregir
      expect(screen.getByPlaceholderText(PH_NOMBRE)).toHaveValue('Alineación');
    });

    it('usa un mensaje genérico si el error no trae mensaje del backend', async () => {
      const user = userEvent.setup();
      createServicio.mockRejectedValue(new Error('Network Error'));
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.type(screen.getByPlaceholderText(PH_NOMBRE), 'Cambio de aceite');
      await user.type(screen.getByPlaceholderText(PH_PRECIO), '15000');
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      expect(await screen.findByText('Error al registrar el servicio')).toBeInTheDocument();
    });

    it('no llama a createServicio si el formulario está vacío (campos required)', async () => {
      const user = userEvent.setup();
      render(<Servicios />);

      await irAPestañaRegistro(user);
      await user.click(screen.getByRole('button', { name: 'Registrar servicio' }));

      expect(createServicio).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // SCRUM-29: Modificar tipo de servicio
  // ----------------------------------------------------------
  describe('Modificación (SCRUM-29)', () => {
    const abrirModificar = async (user, indice = 0) => {
      await screen.findByText('Alineación');
      const botones = screen.getAllByRole('button', { name: 'Modificar servicio' });
      await user.click(botones[indice]);
    };

    it('abre el modal con los datos actuales del servicio', async () => {
      const user = userEvent.setup();
      render(<Servicios />);

      await abrirModificar(user);

      expect(screen.getByRole('heading', { name: 'Modificar servicio' })).toBeInTheDocument();
      // Los inputs del modal no tienen placeholder ni label asociado: se buscan por su valor
      expect(screen.getByDisplayValue('Alineación')).toBeInTheDocument();
      expect(screen.getByDisplayValue('12000.00')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Alineación 3D')).toBeInTheDocument();
      expect(updateServicio).not.toHaveBeenCalled();
    });

    it('guarda los cambios: llama a updateServicio con el id y los datos nuevos', async () => {
      const user = userEvent.setup();
      updateServicio.mockResolvedValue({
        success: true,
        mensaje: 'Servicio actualizado exitosamente',
      });
      render(<Servicios />);
      await abrirModificar(user); // Alineación (id 1)

      const inputNombre = screen.getByDisplayValue('Alineación');
      const inputPrecio = screen.getByDisplayValue('12000.00');
      await user.clear(inputNombre);
      await user.type(inputNombre, 'Alineación y balanceo');
      await user.clear(inputPrecio);
      await user.type(inputPrecio, '13000');
      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      await waitFor(() => expect(updateServicio).toHaveBeenCalledTimes(1));
      expect(updateServicio).toHaveBeenCalledWith(1, {
        nombre: 'Alineación y balanceo',
        descripcion: 'Alineación 3D',
        precio_base: 13000,
      });
    });

    it('tras guardar cierra el modal, muestra el mensaje y refresca la lista', async () => {
      const user = userEvent.setup();
      updateServicio.mockResolvedValue({
        success: true,
        mensaje: 'Servicio actualizado exitosamente',
      });
      getServicios
        .mockResolvedValueOnce({ success: true, data: SERVICIOS })
        .mockResolvedValueOnce({
          success: true,
          data: [{ ...SERVICIOS[0], nombre: 'Alineación y balanceo', precio_base: '13000.00' }, SERVICIOS[1]],
        });
      render(<Servicios />);
      await abrirModificar(user);

      const inputNombre = screen.getByDisplayValue('Alineación');
      await user.clear(inputNombre);
      await user.type(inputNombre, 'Alineación y balanceo');
      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      expect(await screen.findByText('Servicio actualizado exitosamente')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Modificar servicio' })).not.toBeInTheDocument();
      expect(await screen.findByText('Alineación y balanceo')).toBeInTheDocument();
    });

    it('muestra el error del backend (ej. nombre duplicado) y deja el modal abierto', async () => {
      const user = userEvent.setup();
      updateServicio.mockRejectedValue({
        response: { data: { mensaje: 'Ya existe otro servicio activo con este nombre' } },
      });
      render(<Servicios />);
      await abrirModificar(user, 1); // Balanceo (id 2)

      const inputNombre = screen.getByDisplayValue('Balanceo');
      await user.clear(inputNombre);
      await user.type(inputNombre, 'Alineación');
      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      expect(
        await screen.findByText('Ya existe otro servicio activo con este nombre')
      ).toBeInTheDocument();
      // El componente no cierra el modal ante un error: el usuario puede corregir
      expect(screen.getByRole('heading', { name: 'Modificar servicio' })).toBeInTheDocument();
    });

    it('usa un mensaje genérico si el error no trae mensaje del backend', async () => {
      const user = userEvent.setup();
      updateServicio.mockRejectedValue(new Error('Network Error'));
      render(<Servicios />);
      await abrirModificar(user);

      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      expect(await screen.findByText('Error al modificar el servicio')).toBeInTheDocument();
    });

    it('no llama a updateServicio si se deja el nombre vacío (campo required)', async () => {
      const user = userEvent.setup();
      render(<Servicios />);
      await abrirModificar(user);

      await user.clear(screen.getByDisplayValue('Alineación'));
      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      expect(updateServicio).not.toHaveBeenCalled();
    });

    it('"Cancelar" cierra el modal sin llamar a updateServicio', async () => {
      const user = userEvent.setup();
      render(<Servicios />);
      await abrirModificar(user);

      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('heading', { name: 'Modificar servicio' })).not.toBeInTheDocument();
      expect(updateServicio).not.toHaveBeenCalled();
    });

    it('la cruz (✕) cierra el modal sin llamar a updateServicio', async () => {
      const user = userEvent.setup();
      render(<Servicios />);
      await abrirModificar(user);

      await user.click(screen.getByRole('button', { name: 'Cerrar' }));

      expect(screen.queryByRole('heading', { name: 'Modificar servicio' })).not.toBeInTheDocument();
      expect(updateServicio).not.toHaveBeenCalled();
    });

    it('si el servicio estaba en la consulta rápida, la ficha se limpia al modificarlo', async () => {
      const user = userEvent.setup();
      updateServicio.mockResolvedValue({ success: true, mensaje: 'Servicio actualizado exitosamente' });
      render(<Servicios />);
      await screen.findByText('Alineación');
      await user.selectOptions(screen.getByRole('combobox'), '1');
      expect(screen.getByText('ID #1')).toBeInTheDocument();

      await user.click(screen.getAllByRole('button', { name: 'Modificar servicio' })[0]);
      await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      await waitFor(() => expect(screen.queryByText('ID #1')).not.toBeInTheDocument());
    });
  });

  // ----------------------------------------------------------
  // SCRUM-30: Baja de tipo de servicio
  // ----------------------------------------------------------
  describe('Baja lógica (SCRUM-30)', () => {
    const abrirBaja = async (user, indice = 0) => {
      await screen.findByText('Alineación');
      const botones = screen.getAllByRole('button', { name: 'Dar de baja servicio' });
      await user.click(botones[indice]);
    };

    it('abre el modal de confirmación mencionando el servicio elegido', async () => {
      const user = userEvent.setup();
      render(<Servicios />);
      await screen.findByText('Alineación');

      expect(screen.queryByRole('heading', { name: 'Confirmar baja' })).not.toBeInTheDocument();

      await user.click(screen.getAllByRole('button', { name: 'Dar de baja servicio' })[0]);

      expect(screen.getByRole('heading', { name: 'Confirmar baja' })).toBeInTheDocument();
      const pregunta = screen.getByText(/dar de baja el servicio/);
      expect(within(pregunta).getByText('Alineación')).toBeInTheDocument();
      // Abrir el modal todavía no da de baja nada
      expect(deleteServicio).not.toHaveBeenCalled();
    });

    it('al confirmar llama a deleteServicio con el id correcto', async () => {
      const user = userEvent.setup();
      deleteServicio.mockResolvedValue({
        success: true,
        mensaje: 'Baja de servicio registrada correctamente',
      });
      render(<Servicios />);

      await abrirBaja(user, 1); // segunda fila: Balanceo (id 2)
      await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));

      await waitFor(() => expect(deleteServicio).toHaveBeenCalledTimes(1));
      expect(deleteServicio).toHaveBeenCalledWith(2);
    });

    it('tras la baja cierra el modal, muestra el mensaje y refresca la lista', async () => {
      const user = userEvent.setup();
      deleteServicio.mockResolvedValue({
        success: true,
        mensaje: 'Baja de servicio registrada correctamente',
      });
      // 1ra llamada (montaje): lista completa. 2da (refresco): sin Alineación
      getServicios
        .mockResolvedValueOnce({ success: true, data: SERVICIOS })
        .mockResolvedValueOnce({ success: true, data: [SERVICIOS[1]] });
      render(<Servicios />);

      await abrirBaja(user);
      await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));

      expect(
        await screen.findByText('Baja de servicio registrada correctamente')
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Confirmar baja' })).not.toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Alineación')).not.toBeInTheDocument());
      expect(screen.getByText('Balanceo')).toBeInTheDocument();
    });

    it('al cancelar cierra el modal y no llama a deleteServicio', async () => {
      const user = userEvent.setup();
      render(<Servicios />);

      await abrirBaja(user);
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('heading', { name: 'Confirmar baja' })).not.toBeInTheDocument();
      expect(deleteServicio).not.toHaveBeenCalled();
      expect(screen.getByText('Alineación')).toBeInTheDocument();
    });

    it('si la baja falla muestra el error, cierra el modal y conserva la fila', async () => {
      const user = userEvent.setup();
      deleteServicio.mockRejectedValue({
        response: { data: { mensaje: 'Servicio no encontrado o ya dado de baja' } },
      });
      render(<Servicios />);

      await abrirBaja(user);
      await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));

      expect(
        await screen.findByText('Servicio no encontrado o ya dado de baja')
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Confirmar baja' })).not.toBeInTheDocument();
      expect(screen.getByText('Alineación')).toBeInTheDocument();
    });

    it('usa un mensaje genérico si el error de baja no trae mensaje del backend', async () => {
      const user = userEvent.setup();
      deleteServicio.mockRejectedValue(new Error('Network Error'));
      render(<Servicios />);

      await abrirBaja(user);
      await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));

      expect(await screen.findByText('Error al dar de baja')).toBeInTheDocument();
    });

    it('si el servicio estaba en la consulta rápida, la ficha se limpia al darlo de baja', async () => {
      const user = userEvent.setup();
      deleteServicio.mockResolvedValue({ success: true, mensaje: 'Baja de servicio registrada correctamente' });
      render(<Servicios />);
      await screen.findByText('Alineación');
      await user.selectOptions(screen.getByRole('combobox'), '1');
      expect(screen.getByText('ID #1')).toBeInTheDocument();

      await user.click(screen.getAllByRole('button', { name: 'Dar de baja servicio' })[0]);
      await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));

      await waitFor(() => expect(screen.queryByText('ID #1')).not.toBeInTheDocument());
    });
  });
});
