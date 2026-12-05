import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from './Dashboard';

// jsdom no implementa scrollTo, que el Dashboard usa al cambiar de sección.
Element.prototype.scrollTo = vi.fn();

vi.mock('./Inicio', () => ({ default: () => <p>Inicio</p> }));

const ADMIN = { id: 1, usuario: 'admin', nombre: 'Dueño del taller', rol: 'administrador' };

describe('Barra lateral: sesión del administrador (SCRUM-153)', () => {
  it('muestra el usuario y "Cerrar sesión" dentro de la navegación lateral', async () => {
    const usuario = userEvent.setup();
    const onCerrarSesion = vi.fn();
    const { container } = render(<Dashboard usuario={ADMIN} onCerrarSesion={onCerrarSesion} />);

    const lateral = within(container.querySelector('aside'));
    const linea = lateral.getByText('Dueño del taller').closest('p');
    expect(linea).toHaveTextContent('Dueño del taller · administrador'); // nombre y rol en una sola línea

    const header = within(container.querySelector('header'));
    expect(header.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();

    await usuario.click(lateral.getByRole('button', { name: 'Cerrar sesión' }));
    expect(onCerrarSesion).toHaveBeenCalledTimes(1);
  });

  it('sin sesión no muestra el pie de usuario', () => {
    render(<Dashboard />);
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();
  });
});
