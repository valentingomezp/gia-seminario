import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Login from './Login';
import { authService } from '../services/sesion';

vi.mock('../services/sesion', () => ({ authService: { iniciarSesion: vi.fn() } }));

const ADMIN = { id: 1, usuario: 'admin', nombre: 'Dueño del taller', rol: 'administrador' };

beforeEach(() => vi.resetAllMocks());

describe('Login (SCRUM-153)', () => {
  it('con credenciales correctas ingresa al sistema', async () => {
    const usuario = userEvent.setup();
    const onLogin = vi.fn();
    authService.iniciarSesion.mockResolvedValue(ADMIN);
    render(<Login onLogin={onLogin} />);

    await usuario.type(screen.getByLabelText('Usuario'), ' admin ');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-segura-1');
    await usuario.click(screen.getByRole('button', { name: /ingresar/i }));

    expect(authService.iniciarSesion).toHaveBeenCalledWith('admin', 'clave-segura-1');
    expect(onLogin).toHaveBeenCalledWith(ADMIN);
  });

  it('con credenciales incorrectas muestra el error y limpia la contraseña', async () => {
    const usuario = userEvent.setup();
    const onLogin = vi.fn();
    authService.iniciarSesion.mockRejectedValue({ response: { status: 401, data: { mensaje: 'Usuario o contraseña incorrectos' } } });
    render(<Login onLogin={onLogin} />);

    await usuario.type(screen.getByLabelText('Usuario'), 'admin');
    await usuario.type(screen.getByLabelText('Contraseña'), 'mala-clave');
    await usuario.click(screen.getByRole('button', { name: /ingresar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos');
    expect(screen.getByLabelText('Contraseña')).toHaveValue('');
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('no consulta al servidor con campos vacíos', async () => {
    const usuario = userEvent.setup();
    render(<Login onLogin={vi.fn()} />);
    await usuario.click(screen.getByRole('button', { name: /ingresar/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresá el usuario y la contraseña.');
    expect(authService.iniciarSesion).not.toHaveBeenCalled();
  });

  it('avisa si el servidor no responde', async () => {
    const usuario = userEvent.setup();
    authService.iniciarSesion.mockRejectedValue(new Error('Network Error'));
    render(<Login onLogin={vi.fn()} />);
    await usuario.type(screen.getByLabelText('Usuario'), 'admin');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-segura-1');
    await usuario.click(screen.getByRole('button', { name: /ingresar/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor');
  });

  it('permite mostrar y ocultar la contraseña', async () => {
    const usuario = userEvent.setup();
    render(<Login onLogin={vi.fn()} />);
    const campo = screen.getByLabelText('Contraseña');
    expect(campo).toHaveAttribute('type', 'password');
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveAttribute('type', 'text');
    await usuario.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(campo).toHaveAttribute('type', 'password');
  });
});
