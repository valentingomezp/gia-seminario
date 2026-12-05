import api from './api';
/**
 * Crea un nuevo cliente (SCRUM-36 ).
 * @param {Object} payload - Datos del nuevo cliente (ej: tipoDoc, nroDoc, nombre, apellido, telefono, email, etc.)
 * @returns {Promise<Object>} Datos del cliente recién creado
 * @throws {Error} Error con el mensaje del backend, listo para mostrar en la UI
 */
export const crearCliente = async (payload) => {
  try {
    // Para crear, normalmente se usa POST a la ruta raíz del recurso ('/clientes')
    const { data } = await api.post('/clientes', payload);
    return data;
  } catch (error) {
    const mensaje = 
      error.response?.data?.mensaje || 
      'No se pudo crear el cliente. Intentá nuevamente.';
      
    throw new Error(String(mensaje), { cause: error });
  }
};

/**
 * Actualiza los datos de un cliente (SCRUM-37).
 * @param {string} nroDoc - Número de documento del cliente (PK )
 * @param {Object} payload - Datos a actualizar (ej: { telefono, email })
 * @returns {Promise<Object>} Datos del cliente actualizado
 * @throws {Error} Error con el mensaje del backend, listo para mostrar en la UI
 */
export const actualizarCliente = async (nroDoc, payload) => {
  try {
    const { data } = await api.put(`/clientes/${nroDoc}`, payload);
    return data;
  } catch (error) {
    const mensaje =
      error.response?.data?.mensaje ||
      'No se pudo actualizar el cliente. Intentá nuevamente.';
    throw new Error(String(mensaje), { cause: error });
  }
};

/**
 * Da de baja lógicamente a un cliente (SCRUM-38).
 * @param {string} nroDoc - Número de documento del cliente (pK)
 * @returns {Promise<Object>} Datos del cliente dado de baja
 * @throws {Error} Error con el mensaje del backend, listo para mostrar en la UI
 */
export const darDeBajaCliente = async (nroDoc) => {
  try {
    const { data } = await api.patch(`/clientes/${nroDoc}/baja`);
    return data;
  } catch (error) {
    const mensaje =
      error.response?.data?.mensaje ||
      'No se pudo dar de baja al cliente. Intentá nuevamente.';
    throw new Error(String(mensaje), { cause: error });
  }
};