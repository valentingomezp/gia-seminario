const path = require('path');
const nodemailer = require('nodemailer');
const { CID_LOGO } = require('../utils/plantillasCorreo');

const LOGO = path.join(__dirname, '../assets/logo-gia-correo.png');

// SCRUM-158: envío de correos a los clientes.
//
// Casilla real: se configura en backend/.env
//   SMTP_HOST=smtp.gmail.com
//   SMTP_PORT=465
//   SMTP_SECURE=true
//   SMTP_USER=taller@gmail.com
//   SMTP_PASS=<contraseña de aplicación de Gmail>
//   CORREO_REMITENTE="Taller El Palomo <taller@gmail.com>"   (opcional)
//
// Sin SMTP_HOST se usa una casilla de PRUEBA de Ethereal: el correo no le llega al cliente,
// pero queda un link para verlo tal como se vería (sirve para la demo y el desarrollo).
// En los tests no se envía nada (el correo se arma y se descarta).

let transportePrueba = null;

const modo = () => {
  if (process.env.NODE_ENV === 'test') return 'test';
  return process.env.SMTP_HOST ? 'real' : 'prueba';
};

const crearTransporte = async () => {
  const actual = modo();
  if (actual === 'test') return { transporte: nodemailer.createTransport({ jsonTransport: true }), remitente: 'taller@test.local' };
  if (actual === 'real') {
    const puerto = Number(process.env.SMTP_PORT || 587);
    return {
      transporte: nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: puerto,
        secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
      }),
      remitente: process.env.CORREO_REMITENTE || process.env.SMTP_USER
    };
  }
  // La cuenta de prueba se crea una vez por proceso.
  if (!transportePrueba) {
    const cuenta = await nodemailer.createTestAccount();
    transportePrueba = nodemailer.createTransport({
      host: cuenta.smtp.host, port: cuenta.smtp.port, secure: cuenta.smtp.secure,
      auth: { user: cuenta.user, pass: cuenta.pass }
    });
    console.warn('📧 Correo en MODO PRUEBA (Ethereal): los correos no llegan a los clientes. Configurá SMTP_HOST en el .env para enviarlos de verdad.');
  }
  return { transporte: transportePrueba, remitente: 'Taller El Palomo <taller@ethereal.email>' };
};

/**
 * Envía un correo. Nunca lanza: devuelve el resultado para informarlo en pantalla,
 * así un problema con el correo no impide registrar el presupuesto o el cambio de estado.
 * => { enviado, destinatario, modo, vista_previa?, motivo? }
 */
const enviarCorreo = async ({ para, asunto, html, texto }) => {
  const actual = modo();
  if (!para) return { enviado: false, destinatario: null, modo: actual, motivo: 'El cliente no tiene un email registrado' };
  try {
    const { transporte, remitente } = await crearTransporte();
    // Si el HTML usa el logo, se adjunta como imagen interna (cid).
    const attachments = html?.includes(`cid:${CID_LOGO}`)
      ? [{ filename: 'gia.png', path: LOGO, cid: CID_LOGO, contentType: 'image/png' }] : [];
    const info = await transporte.sendMail({ from: remitente, to: para, subject: asunto, html, text: texto, attachments });
    const vistaPrevia = actual === 'prueba' ? nodemailer.getTestMessageUrl(info) || null : null;
    return { enviado: true, destinatario: para, modo: actual, ...(vistaPrevia && { vista_previa: vistaPrevia }) };
  } catch (error) {
    console.error('No se pudo enviar el correo:', error.message);
    return { enviado: false, destinatario: para, modo: actual, motivo: 'No se pudo enviar el correo. Revisá la configuración de la casilla o la conexión.' };
  }
};

module.exports = { enviarCorreo, modo };
