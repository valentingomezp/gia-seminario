import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { alExpirarSesion, authService, leerSesion } from './services/sesion';

vi.mock('./services/sesion', () => ({
  leerSesion: vi.fn(),
  alExpirarSesion: vi.fn(),
  authService: { iniciarSesion: vi.fn(), verificarSesion: vi.fn(), cerrarSesion: vi.fn() },
}));
vi.mock('./pages/Dashboard', () => ({
  default: ({ usuario, onCerrarSesion }) => (
    <div>
      <p>Sistema de {usuario.nombre}</p>
      <button type="button" onClick={onCerrarSesion}>Cerrar sesión</button>
    </div>
  ),
}));

const ADMIN = { id: 1, usuario: 'admin', nombre: 'Dueño del taller', rol: 'administrador' };

beforeEach(() => vi.resetAllMocks());

describe('Acceso al sistema (SCRUM-153)', () => {
  it('sin sesión muestra el inicio de sesión y al ingresar redirige al sistema', async () => {
    const usuario = userEvent.setup();
    leerSesion.mockReturnValue(null);
    authService.iniciarSesion.mockResolvedValue(ADMIN);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByText(/Sistema de/)).not.toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Usuario'), 'admin');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-segura-1');
    await usuario.click(screen.getByRole('button', { name: /ingresar/i }));

    expect(await screen.findByText('Sistema de Dueño del taller')).toBeInTheDocument();
  });

  it('con una sesión guardada y vigente entra directo, y cerrar sesión vuelve al ingreso', async () => {
    const usuario = userEvent.setup();
    leerSesion.mockReturnValue({ token: 't' });
    authService.verificarSesion.mockResolvedValue(ADMIN);
    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Verificando sesión');
    expect(await screen.findByText('Sistema de Dueño del taller')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(authService.cerrarSesion).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('si la sesión vence mientras se usa el sistema vuelve al ingreso con un aviso', async () => {
    leerSesion.mockReturnValue({ token: 't' });
    authService.verificarSesion.mockResolvedValue(ADMIN);
    render(<App />);
    await screen.findByText('Sistema de Dueño del taller');

    const expirar = alExpirarSesion.mock.calls[0][0];
    const { act } = await import('react');
    act(() => expirar());

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByText('Tu sesión venció. Iniciá sesión nuevamente.')).toBeInTheDocument();
  });
});
