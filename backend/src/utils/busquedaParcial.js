const { Op } = require('sequelize');

// Búsqueda parcial ("contiene") sin distinguir mayúsculas, para filtrar mientras se escribe.
// En MySQL, LIKE no distingue mayúsculas con la intercalación utf8mb4_unicode_ci del esquema.
// Se escapan % y _ para que se busquen literalmente.
const escaparLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

// Patente: se ignoran espacios y guiones ("ab 123" encuentra AB123CD).
const patenteParcial = (patente) => {
  const limpia = String(patente || '').replace(/[\s-]/g, '').toUpperCase();
  return limpia ? { patente: { [Op.like]: `%${escaparLike(limpia)}%` } } : null;
};

// DNI: solo dígitos ("35.123" encuentra 35123456).
const documentoParcial = (documento) => {
  const limpio = String(documento || '').replace(/\D/g, '');
  return limpio ? { documento: { [Op.like]: `%${limpio}%` } } : null;
};

module.exports = { patenteParcial, documentoParcial, escaparLike };
