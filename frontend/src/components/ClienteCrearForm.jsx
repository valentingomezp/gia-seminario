import { useState } from 'react';
// IMPORTANTE: Importamos la función de crear que hicimos en el primer paso
import { crearCliente } from '../services/clienteService'; 

const ClienteCreateForm = ({ onSuccess }) => {
  // 1. Agregamos TODOS los campos necesarios para crear un cliente
  const [formData, setFormData] = useState({
    nroDoc: '',
    nombre: '',
    apellido: '',
    telefono: '',
    email: '',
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
      // 2. Usamos el servicio de crear pasándole el formData completo
      const clienteCreado = await crearCliente(formData);
      onSuccess?.(clienteCreado);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 max-w-md p-4 border border-gray-200 rounded-lg">

      <div className="flex flex-col gap-1">
        <label htmlFor="nroDoc" className="text-sm font-medium text-gray-700">Nro. Documento</label>
        <input id="nroDoc" name="nroDoc" type="text" value={formData.nroDoc} onChange={handleChange} disabled={loading} className="..." />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="nombre" className="text-sm font-medium text-gray-700">Nombre</label>
        <input id="nombre" name="nombre" type="text" value={formData.nombre} onChange={handleChange} disabled={loading} className="..." />
      </div>s

      <div className="flex flex-col gap-1">
        <label htmlFor="apellido" className="text-sm font-medium text-gray-700">Apellido</label>
        <input id="apellido" name="apellido" type="text" value={formData.apellido} onChange={handleChange} disabled={loading} className="..." />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="telefono" className="text-sm font-medium text-gray-700">Teléfono</label>
        <input id="telefono" name="telefono" type="tel" value={formData.telefono} onChange={handleChange} disabled={loading} className="..." />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-sm font-medium text-gray-700">Email</label>
        <input id="email" name="email" type="email" value={formData.email} onChange={handleChange} disabled={loading} className="..." />
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={loading} className="...">
        {loading ? 'Creando...' : 'Crear cliente'}
      </button>
    </form>
  );
}

export default ClienteCreateForm;