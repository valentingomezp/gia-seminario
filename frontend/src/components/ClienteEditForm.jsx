import { useState } from 'react';
import { actualizarCliente } from '../services/clienteService';

/**
 * Formulario de edición de cliente.
 * Recibe los datos actuales por props y delega el guardado
 * a la capa de servicios (clienteService), sin conocer detalles
 * de transporte HTTP.
 *
 * @param {Object} props
 * @param {string} props.tipoDoc
 * @param {string} props.nroDoc
 * @param {string} props.telefono
 * @param {string} props.email
 * @param {Function} props.onSuccess - Callback ejecutado con el cliente actualizado
 */
const ClienteEditForm = ({ tipoDoc, nroDoc, telefono, email, onSuccess }) => {
  const [formData, setFormData] = useState({
    telefono: telefono || '',
    email: email || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const clienteActualizado = await actualizarCliente(tipoDoc, nroDoc, formData);
      onSuccess?.(clienteActualizado);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 max-w-md p-4 border border-gray-200 rounded-lg"
      noValidate
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="telefono" className="text-sm font-medium text-gray-700">
          Teléfono
        </label>
        <input
          id="telefono"
          name="telefono"
          type="tel"
          value={formData.telefono}
          onChange={handleChange}
          disabled={loading}
          className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-sm font-medium text-gray-700">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          value={formData.email}
          onChange={handleChange}
          disabled={loading}
          className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="bg-blue-600 text-white text-sm font-medium rounded-md px-4 py-2 hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed"
      >
        {loading ? 'Guardando...' : 'Guardar cambios'}
      </button>
    </form>
  );
};

export default ClienteEditForm;
