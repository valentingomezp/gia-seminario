import { useState } from 'react';
import { darDeBajaCliente } from '../services/clienteService';

/**
 * Acciones administrativas sobre un cliente.
 * Actualmente expone la baja lógica, con confirmación nativa
 * antes de ejecutar la petición.
 *
 * @param {Object} props
 * @param {string} props.tipoDoc
 * @param {string} props.nroDoc
 * @param {Function} props.onSuccess - Callback ejecutado tras la baja exitosa
 */
const ClienteAcciones = ({  nroDoc, onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleDarDeBaja = async () => {
    const confirmado = window.confirm(
      `¿Confirmás dar de baja al cliente ${nroDoc}? Esta acción se puede revertir solo desde la base de datos.`
    );

    if (!confirmado) return;

    setError(null);
    setLoading(true);

    try {
      const resultado = await darDeBajaCliente(nroDoc);
      onSuccess?.(resultado);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={handleDarDeBaja}
        disabled={loading}
        className="bg-red-600 text-white text-sm font-medium rounded-md px-4 py-2 hover:bg-red-700 disabled:bg-red-300 disabled:cursor-not-allowed"
      >
        {loading ? 'Procesando...' : 'Dar de baja'}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
};

export default ClienteAcciones;
