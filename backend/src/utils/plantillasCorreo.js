// SCRUM-158: contenido de los correos a clientes (HTML con estilos en línea, apto para
// clientes de correo, y versión en texto plano).

const TALLER = () => ({
  nombre: process.env.TALLER_NOMBRE || 'Taller El Palomo',
  telefono: process.env.TALLER_TELEFONO || '',
  direccion: process.env.TALLER_DIRECCION || ''
});

// El logo va adjunto dentro del correo (no como link externo) para que se vea aunque
// el cliente de correo bloquee las imágenes remotas. Los correos no muestran SVG: es un PNG.
const CID_LOGO = 'logo-gia';

const escapar = (valor) => String(valor ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const moneda = (valor) => Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const fecha = (valor) => (valor ? new Date(valor).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const cantidad = (valor) => Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const vehiculoTexto = (v = {}) => [v.marca, v.modelo].filter(Boolean).join(' ') + (v.patente ? ` (${v.patente})` : '');

const contacto = () => {
  const { telefono, direccion } = TALLER();
  return [direccion, telefono && `Tel. ${telefono}`].filter(Boolean).join(' · ');
};

const marco = (titulo, cuerpo) => {
  const { nombre } = TALLER();
  return `<!doctype html><html lang="es"><body style="margin:0;padding:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:#272724">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #dcdcd8">
<tr><td align="center" style="background:#ffffff;padding:20px 24px 12px"><img src="cid:${CID_LOGO}" width="180" alt="GIA - Gestión Integral Automotriz" style="display:block;width:180px;max-width:60%;height:auto;border:0"></td></tr>
<tr><td style="background:#c4202c;height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 16px;font-size:20px;color:#191917">${escapar(titulo)}</h1>
${cuerpo}
</td></tr>
<tr><td style="padding:16px 24px;background:#f4f4f2;font-size:12px;color:#65655f">${escapar(nombre)}${contacto() ? ` · ${escapar(contacto())}` : ''}<br>Este es un mensaje automático del sistema de gestión del taller.</td></tr>
</table></td></tr></table></body></html>`;
};

const filaTabla = (celdas, encabezado = false) => `<tr>${celdas.map((c, i) => {
  const estilo = `padding:8px;border-bottom:1px solid #eaeae7;font-size:14px;${i ? 'text-align:right;white-space:nowrap;' : ''}${encabezado ? 'color:#65655f;font-weight:bold;font-size:12px;' : ''}`;
  return `<td style="${estilo}">${c}</td>`;
}).join('')}</tr>`;

/** Correo con el presupuesto emitido. */
const correoPresupuesto = (p) => {
  const lineas = [
    ...(p.detalleServicios || []).map((s) => ({ concepto: s.nombre, cantidad: s.cantidad, subtotal: s.subtotal })),
    ...(p.detalleRepuestos || []).map((r) => ({ concepto: r.descripcion, cantidad: r.cantidad, subtotal: r.subtotal }))
  ];
  const vehiculo = vehiculoTexto(p.vehiculo);
  const saludo = `Hola ${p.cliente?.nombre || ''}:`;
  const intro = `Te enviamos el presupuesto #${p.id} para tu ${vehiculo}.`;
  const vigencia = p.fecha_vigencia ? `El presupuesto es válido hasta el ${fecha(p.fecha_vigencia)}.` : '';
  const cierre = 'Para aprobarlo o hacernos cualquier consulta, respondé este correo o comunicate con el taller.';

  const html = marco(`Presupuesto #${p.id}`, `
<p style="margin:0 0 8px;font-size:15px">${escapar(saludo)}</p>
<p style="margin:0 0 16px;font-size:15px">${escapar(intro)}</p>
${p.motivo ? `<p style="margin:0 0 4px;font-size:13px;color:#65655f">Motivo del ingreso</p><p style="margin:0 0 12px;font-size:15px">${escapar(p.motivo)}</p>` : ''}
${p.diagnostico ? `<p style="margin:0 0 4px;font-size:13px;color:#65655f">Diagnóstico</p><p style="margin:0 0 16px;font-size:15px">${escapar(p.diagnostico)}</p>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px">
${filaTabla(['Concepto', 'Cant.', 'Subtotal'], true)}
${lineas.map((l) => filaTabla([escapar(l.concepto), escapar(cantidad(l.cantidad)), escapar(moneda(l.subtotal))])).join('')}
<tr><td colspan="2" style="padding:12px 8px;font-size:16px;font-weight:bold">Total</td><td style="padding:12px 8px;font-size:18px;font-weight:bold;text-align:right;white-space:nowrap">${escapar(moneda(p.totales?.total))}</td></tr>
</table>
${vigencia ? `<p style="margin:0 0 12px;font-size:14px;color:#65655f">${escapar(vigencia)}</p>` : ''}
<p style="margin:0;font-size:15px">${escapar(cierre)}</p>`);

  const texto = [
    saludo, '', intro, '',
    p.motivo ? `Motivo: ${p.motivo}` : null,
    p.diagnostico ? `Diagnóstico: ${p.diagnostico}` : null,
    '',
    ...lineas.map((l) => `- ${l.concepto} x ${cantidad(l.cantidad)}: ${moneda(l.subtotal)}`),
    `TOTAL: ${moneda(p.totales?.total)}`, '',
    vigencia, cierre, '', TALLER().nombre, contacto()
  ].filter((l) => l !== null).join('\n');

  return { asunto: `Presupuesto #${p.id} - ${vehiculo} - ${TALLER().nombre}`, html, texto };
};

/** Correo avisando que el vehículo está listo para retirar. */
const correoListoParaRetirar = (orden) => {
  const vehiculo = vehiculoTexto(orden.vehiculo);
  const saludo = `Hola ${orden.cliente?.nombre || ''}:`;
  const intro = `Te avisamos que terminamos el trabajo en tu ${vehiculo} y ya podés pasar a retirarlo.`;
  const trabajos = (orden.servicios || []).map((s) => s.nombre);
  const total = `Total a abonar: ${moneda(orden.totales?.total)}`;
  const cierre = 'Ante cualquier consulta, respondé este correo o comunicate con el taller.';

  const html = marco('Tu vehículo está listo para retirar', `
<p style="margin:0 0 8px;font-size:15px">${escapar(saludo)}</p>
<p style="margin:0 0 16px;font-size:15px">${escapar(intro)}</p>
${trabajos.length ? `<p style="margin:0 0 4px;font-size:13px;color:#65655f">Trabajos realizados</p><ul style="margin:0 0 16px;padding-left:20px;font-size:15px">${trabajos.map((t) => `<li>${escapar(t)}</li>`).join('')}</ul>` : ''}
<p style="margin:0 0 16px;font-size:16px;font-weight:bold">${escapar(total)}</p>
<p style="margin:0 0 4px;font-size:13px;color:#65655f">Orden de trabajo</p>
<p style="margin:0 0 16px;font-size:15px">#${escapar(orden.id)}</p>
<p style="margin:0;font-size:15px">${escapar(cierre)}</p>`);

  const texto = [
    saludo, '', intro, '',
    trabajos.length ? `Trabajos realizados:\n${trabajos.map((t) => `- ${t}`).join('\n')}` : null,
    total, `Orden de trabajo #${orden.id}`, '', cierre, '', TALLER().nombre, contacto()
  ].filter((l) => l !== null).join('\n');

  return { asunto: `Tu ${vehiculo} está listo para retirar - ${TALLER().nombre}`, html, texto };
};

module.exports = { correoPresupuesto, correoListoParaRetirar, escapar, CID_LOGO };
