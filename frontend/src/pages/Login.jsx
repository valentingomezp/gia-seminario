import { useState } from 'react';
import { Eye, EyeOff, LogIn, Moon, Sun } from 'lucide-react';
import { Aviso } from '../components/ui';
import Logo from '../components/Logo';
import fondoTaller from '../assets/fondo-login.jpg';
import { authService } from '../services/sesion';

const mensajeDeError = (error) => {
  if (!error.response) return 'No se pudo conectar con el servidor. Verificá que el backend esté en funcionamiento.';
  return error.response.data?.mensaje || 'No se pudo iniciar sesión.';
};

// SCRUM-153: inicio de sesión del administrador.
function Login({ onLogin, aviso = '', tema = 'light', onAlternarTema }) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState('');
  const [ingresando, setIngresando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (ingresando) return;
    if (!usuario.trim() || !password) {
      setError('Ingresá el usuario y la contraseña.');
      return;
    }
    setError('');
    setIngresando(true);
    try {
      const datos = await authService.iniciarSesion(usuario.trim(), password);
      onLogin(datos);
    } catch (err) {
      setError(mensajeDeError(err));
      setPassword('');
      setIngresando(false);
    }
  };

  return (
    <div className="relative isolate flex min-h-dvh w-full items-center justify-center overflow-hidden bg-superficie-lateral p-4">
      {/* Fondo: fachada del taller, oscurecida para que la tarjeta se lea bien */}
      <img src={fondoTaller} alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full object-cover object-center" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-superposicion/45" />
      {onAlternarTema && (
        <button
          type="button"
          onClick={onAlternarTema}
          aria-label="Modo oscuro"
          aria-pressed={tema === 'dark'}
          title={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="btn btn-secondary absolute right-4 top-4 px-3"
        >
          {tema === 'dark' ? <Sun aria-hidden="true" className="h-5 w-5" /> : <Moon aria-hidden="true" className="h-5 w-5" />}
        </button>
      )}
      <main className="w-full max-w-sm rounded-2xl border border-borde bg-superficie p-6 shadow-2xl sm:p-8">
        <Logo className="mx-auto mb-6 h-auto w-full max-w-[17rem]" />
        <h1 className="pagina-titulo">Iniciar sesión</h1>
        <p className="mb-6 mt-1 text-contenido-secundario">Acceso del administrador del taller</p>

        {aviso && !error && <Aviso tipo="alerta">{aviso}</Aviso>}
        {error && <Aviso tipo="error">{error}</Aviso>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <fieldset disabled={ingresando} className="space-y-4">
            <div>
              <label htmlFor="login-usuario" className="label">Usuario</label>
              <input
                id="login-usuario"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                autoFocus
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="label">Contraseña</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={verPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setVerPassword((v) => !v)}
                  aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={verPassword}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-contenido-secundario hover:text-contenido-titulo"
                >
                  {verPassword ? <EyeOff aria-hidden="true" className="h-5 w-5" /> : <Eye aria-hidden="true" className="h-5 w-5" />}
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary w-full">
              <LogIn aria-hidden="true" className="h-4 w-4" />
              {ingresando ? 'Ingresando...' : 'Ingresar'}
            </button>
          </fieldset>
        </form>
      </main>
    </div>
  );
}

export default Login;
