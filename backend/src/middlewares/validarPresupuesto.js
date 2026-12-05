const { DIAS_VIGENCIA_MAXIMO } = require('../constants/presupuestoConstants');

/**
 * Valida el body de POST /api/presupuestos
 * {
 *   documento: 'DNI del cliente', patente: 'AB123CD', motivo: '...', diagnostico?: '...',
 *   servicios: [{ servicio_id, cantidad, recargo_descuento? }],
 *   repuestos: [{ codigo, cuit_proveedor, cantidad }],
 *   dias_vigencia?: number
 * }
 */
const validarPresupuesto = (req, res, next) => {
  const {
    documento, patente, motivo, diagnostico,
    servicios = [], repuestos = [], dias_vigencia
  } = req.body || {};

  const errores = [];

  if (!documento || !String(documento).trim()) {
    errores.push('El DNI del cliente es obligatorio');
  }

  if (!patente || !String(patente).trim()) {
    errores.push('La patente del vehículo es obligatoria');
  } else if (!/^[A-Za-z0-9]+$/.test(String(patente).trim())) {
    errores.push('La patente no puede contener caracteres especiales');
  }

  if (!motivo || !String(motivo).trim()) {
    errores.push('El motivo del ingreso es obligatorio');
  }

  if (diagnostico !== undefined && diagnostico !== null && typeof diagnostico !== 'string') {
    errores.push('El diagnóstico debe ser un texto');
  }

  if (!Array.isArray(servicios) || !Array.isArray(repuestos)) {
    return res.status(400).json({
      success: false,
      mensaje: "Los campos 'servicios' y 'repuestos' deben ser listas"
    });
  }

  if (servicios.length === 0 && repuestos.length === 0) {
    errores.push('El presupuesto debe incluir al menos un servicio o un repuesto/insumo');
  }

  const idsServicios = new Set();
  servicios.forEach((s, i) => {
    const etiqueta = `Servicio #${i + 1}`;
    if (!s || typeof s !== 'object') {
      errores.push(`${etiqueta}: formato inválido`);
      return;
    }
    const servicioId = Number(s.servicio_id);
    if (!Number.isInteger(servicioId) || servicioId <= 0) {
      errores.push(`${etiqueta}: el servicio es inválido`);
    } else if (idsServicios.has(servicioId)) {
      errores.push(`${etiqueta}: el servicio está repetido`);
    } else {
      idsServicios.add(servicioId);
    }

    const cantidad = Number(s.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      errores.push(`${etiqueta}: la cantidad debe ser un entero mayor a 0`);
    }

    if (s.recargo_descuento !== undefined && s.recargo_descuento !== null && s.recargo_descuento !== '') {
      const recargo = Number(s.recargo_descuento);
      if (!Number.isFinite(recargo) || recargo < -100 || recargo > 100) {
        errores.push(`${etiqueta}: el recargo/descuento debe estar entre -100 y 100`);
      }
    }
  });

  const clavesRepuestos = new Set();
  repuestos.forEach((r, i) => {
    const etiqueta = `Repuesto #${i + 1}`;
    if (!r || typeof r !== 'object') {
      errores.push(`${etiqueta}: formato inválido`);
      return;
    }
    const codigo = String(r.codigo ?? '').trim();
    const cuit = String(r.cuit_proveedor ?? '').trim();
    if (!codigo || !cuit) {
      errores.push(`${etiqueta}: el código y el CUIT del proveedor son obligatorios`);
    } else {
      const clave = `${codigo}|${cuit}`;
      if (clavesRepuestos.has(clave)) errores.push(`${etiqueta}: el repuesto está repetido`);
      clavesRepuestos.add(clave);
    }

    const cantidad = Number(r.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      errores.push(`${etiqueta}: la cantidad debe ser mayor a 0`);
    }
  });

  if (dias_vigencia !== undefined && dias_vigencia !== null && dias_vigencia !== '') {
    const dias = Number(dias_vigencia);
    if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_VIGENCIA_MAXIMO) {
      errores.push(`Los días de vigencia deben ser un entero entre 1 y ${DIAS_VIGENCIA_MAXIMO}`);
    }
  }

  if (errores.length > 0) {
    return res.status(400).json({
      success: false,
      mensaje: 'Datos inválidos para generar el presupuesto',
      errores
    });
  }

  next();
};

module.exports = validarPresupuesto;
