import { useEffect, useId } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export function PageHeader({ titulo, descripcion, children }) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="pagina-titulo">{titulo}</h1>
        {descripcion && <p className="pagina-descripcion">{descripcion}</p>}
      </div>
      {children}
    </header>
  );
}

const ICONOS_AVISO = { info: Info, exito: CheckCircle2, error: XCircle, alerta: AlertTriangle };

export function Aviso({ tipo = 'info', children }) {
  const Icono = ICONOS_AVISO[tipo];
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`aviso aviso-${tipo}`}>
      <Icono aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// SCRUM-158: en modo prueba el correo no llega al cliente; se ofrece verlo en Ethereal.
export function VistaPreviaCorreo({ url }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium underline underline-offset-2">
      Ver el correo enviado (modo prueba)
    </a>
  );
}

export function Patente({ valor }) {
  if (!valor) return <span className="text-contenido-secundario">Sin patente</span>;
  return <span className="patente"><span>{valor}</span></span>;
}

export function Dato({ etiqueta, children }) {
  return (
    <div>
      <dt className="dato-etiqueta">{etiqueta}</dt>
      <dd className="dato-valor">{children}</dd>
    </div>
  );
}

const TONOS = {
  peligro: { icono: AlertTriangle, fondo: 'bg-superficie-error-100', color: 'text-contenido-error-700', boton: 'btn-danger' },
  exito: { icono: CheckCircle2, fondo: 'bg-superficie-exito-100', color: 'text-contenido-exito-700', boton: 'btn-success' },
  info: { icono: Info, fondo: 'bg-superficie-suave', color: 'text-contenido', boton: 'btn-primary' },
};

export function ConfirmDialog({ tono = 'peligro', titulo, textoConfirmar, textoCancelar = 'Cancelar', ocupado = false, onConfirmar, onCancelar, children }) {
  const id = useId();
  const { icono: Icono, fondo, color, boton } = TONOS[tono];

  useEffect(() => {
    const teclado = (event) => {
      if (event.key === 'Escape' && !ocupado) onCancelar();
    };
    document.addEventListener('keydown', teclado);
    return () => document.removeEventListener('keydown', teclado);
  }, [ocupado, onCancelar]);

  return (
    <div className="modal-fondo" role="presentation">
      <div role="alertdialog" aria-modal="true" aria-labelledby={`${id}-titulo`} className="modal sm:max-w-md">
        <div className="flex items-start gap-4">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${fondo}`}>
            <Icono aria-hidden="true" className={`h-5 w-5 ${color}`} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id={`${id}-titulo`} className="modal-titulo">{titulo}</h3>
            <div className="mt-2 space-y-2 text-sm text-contenido-apoyo">{children}</div>
          </div>
        </div>
        <div className="form-acciones mt-5">
          <button type="button" autoFocus disabled={ocupado} onClick={onCancelar} className="btn btn-secondary">{textoCancelar}</button>
          <button type="button" disabled={ocupado} onClick={onConfirmar} className={`btn ${boton}`}>{textoConfirmar}</button>
        </div>
      </div>
    </div>
  );
}
