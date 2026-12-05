import { useEffect, useRef, useState } from 'react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { alExpirarSesion, authService, leerSesion } from './services/sesion';

function App() {
  const [tema, setTema] = useState(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  );
  const transicionTema = useRef(null);

  useEffect(() => () => {
    window.clearTimeout(transicionTema.current);
    document.documentElement.removeAttribute('data-theme-transition');
  }, []);

  const alternarTema = () => {
    const siguiente = tema === 'light' ? 'dark' : 'light';
    const raiz = document.documentElement;
    window.clearTimeout(transicionTema.current);
    raiz.setAttribute('data-theme-transition', '');
    // Aplicar las transiciones antes de cambiar las variables, solo ante una acción del usuario.
    window.getComputedStyle(document.body).backgroundColor;
    document.documentElement.dataset.theme = siguiente;
    transicionTema.current = window.setTimeout(() => {
      raiz.removeAttribute('data-theme-transition');
      transicionTema.current = null;
    }, 300);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', siguiente === 'dark' ? '#191917' : '#FFFFFF');
    try {
      localStorage.setItem('elpalomo:tema', siguiente);
    } catch { /* El tema sigue funcionando si el almacenamiento no está disponible. */ }
    setTema(siguiente);
  };

  // SCRUM-153: con una sesión guardada se confirma con el servidor antes de mostrar el sistema.
  const [usuario, setUsuario] = useState(null);
  const [verificando, setVerificando] = useState(() => Boolean(leerSesion()));
  const [avisoLogin, setAvisoLogin] = useState('');

  useEffect(() => {
    alExpirarSesion(() => {
      setUsuario(null);
      setAvisoLogin('Tu sesión venció. Iniciá sesión nuevamente.');
    });
    if (!leerSesion()) return () => alExpirarSesion(null);
    let vigente = true;
    authService.verificarSesion()
      .then((datos) => { if (vigente) setUsuario(datos); })
      .catch(() => {
        // Si la sesión fue rechazada, el interceptor ya la borró y avisó; si no, el servidor no respondió.
        if (vigente && leerSesion()) setAvisoLogin('No se pudo verificar la sesión con el servidor. Volvé a ingresar.');
      })
      .finally(() => { if (vigente) setVerificando(false); });
    return () => { vigente = false; alExpirarSesion(null); };
  }, []);

  const cerrarSesion = () => {
    authService.cerrarSesion();
    setAvisoLogin('');
    setUsuario(null);
  };

  if (verificando) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-superficie-lateral">
        <p role="status" className="text-contenido-secundario">Verificando sesión...</p>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Login
        aviso={avisoLogin}
        tema={tema}
        onAlternarTema={alternarTema}
        onLogin={(datos) => { setAvisoLogin(''); setUsuario(datos); }}
      />
    );
  }

  return <Dashboard tema={tema} onAlternarTema={alternarTema} usuario={usuario} onCerrarSesion={cerrarSesion} />;
}

export default App;
