// Genera docs/diagramas/diagrama-de-clases.svg/.png (completo, horizontal) y
// diagrama-de-clases-1 y -2 (dos páginas verticales para pegar en Google Docs).
// Diagrama de clases de GIA - Gestión Integral Automotriz, según backend/src/models.
//
// Uso (desde la raíz del repo):  node docs/diagramas/generarDiagramaClases.js
// Para cambiar el diagrama: editá CLASES (atributos/operaciones), POS (ubicación) o
// RELACIONES (con sus puntos de quiebre) y volvé a ejecutar.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// ---------------------------------------------------------------- modelo
const CLASES = {
  Cliente: {
    attrs: ['documento: String', 'nombre: String', 'apellido: String', 'telefono: String', 'email: String', 'activo: Boolean'],
    ops: ['new()', 'modificar()', 'darDeBaja()'],
  },
  Vehiculo: {
    attrs: ['patente: String', 'marca: String', 'modelo: String', 'anio: Integer', 'color: String', 'activo: Boolean'],
    ops: ['new()', 'modificar()', 'darDeBaja()', 'sosDeCliente()', 'obtenerFicha()'],
  },
  Presupuesto: {
    attrs: ['nro: Integer', 'motivo: String', 'diagnostico: String', 'fechaHoraInicio: DateTime', 'fechaVigencia: DateTime',
      'kilometraje: Integer', 'nivelCombustible: String', 'estadoVisual: String'],
    ops: ['registrarIngreso()', 'registrarRevision()', 'emitir()', 'aprobar()', 'rechazar()', 'verificarVencimiento()',
      'calcularSubtotalServicios()', 'calcularSubtotalRepInsumo()', 'calcularTotal()'],
  },
  DetalleServicio: {
    attrs: ['nroItem: Integer', 'nombre: String', 'cantidad: Integer', 'precioUnitarioHistorico: Decimal', 'recargoDescuento: Decimal', 'subtotal: Decimal'],
    ops: ['new()', 'calcularSubtotal()'],
  },
  DetalleRepInsumo: {
    attrs: ['nroItem: Integer', 'descripcion: String', 'cantidad: Decimal', 'precioUnitarioHistorico: Decimal', 'subtotal: Decimal'],
    ops: ['new()', 'calcularSubtotal()'],
  },
  OrdenDeTrabajo: {
    attrs: ['nro: Integer', 'observaciones: String', 'fechaHoraGeneracion: DateTime', 'fechaHoraInicioTrabajo: DateTime',
      'fechaHoraCierre: DateTime', 'fechaHoraEntrega: DateTime', 'stockDevuelto: Boolean'],
    ops: ['generar()', 'iniciar()', 'ponerEnEspera()', 'reanudar()', 'finalizarYEntregar()', 'cancelar()',
      'agregarServicioAdicional()', 'agregarRepuestoAdicional()', 'calcularTotal()'],
  },
  DetalleOTServicio: {
    attrs: ['nroItem: Integer', 'nombre: String', 'cantidad: Integer', 'precioUnitarioHistorico: Decimal', 'recargoDescuento: Decimal',
      'subtotal: Decimal', 'esAdicional: Boolean'],
    ops: ['new()', 'calcularSubtotal()'],
  },
  DetalleOTRepInsumo: {
    attrs: ['nroItem: Integer', 'descripcion: String', 'cantidad: Decimal', 'precioUnitarioHistorico: Decimal', 'subtotal: Decimal',
      'esAdicional: Boolean', 'stockDescontado: Boolean'],
    ops: ['new()', 'calcularSubtotal()', 'descontarStock()'],
  },
  CEOrdenDeTrabajo: {
    attrs: ['fechaHora: DateTime', 'observacion: String'],
    ops: ['new()'],
  },
  Estado: {
    attrs: ['nombre: String', 'ambito: String', 'descripcion: String'],
    ops: ['new()', 'sosDeOT()', 'sosDePresupuesto()', 'transicionesPermitidas()'],
  },
  Servicio: {
    attrs: ['nombre: String', 'descripcion: String', 'precioBase: Decimal', 'activo: Boolean'],
    ops: ['new()', 'modificar()', 'darDeBaja()'],
  },
  RepuestoGeneral: {
    attrs: ['nombre: String', 'activo: Boolean'],
    ops: ['new()', 'calcularEstadoGeneral()'],
  },
  RepuestoInsumo: {
    attrs: ['codigo: String', 'marca: String', 'descripcion: String', 'esFraccionable: Boolean', 'unidadMedida: String',
      'stockActual: Decimal', 'stockMinimo: Decimal', 'precioCosto: Decimal', 'precioVenta: Decimal',
      'fechaActualizacionPrecios: DateTime', 'activo: Boolean'],
    ops: ['new()', 'modificar()', 'darDeBaja()', 'actualizarPrecios()', 'registrarIngresoStock()', 'calcularEstadoStock()'],
  },
  HistorialPrecioRepuesto: {
    attrs: ['costoAnterior: Decimal', 'costoNuevo: Decimal', 'ventaAnterior: Decimal', 'ventaNueva: Decimal', 'fechaActualizacion: DateTime'],
    ops: ['new()', 'costoVigenteEn(fecha)'],
  },
  ConfiguracionPrecios: {
    attrs: ['porcentajeRecargo: Decimal'],
    ops: ['calcularPrecioSugerido(costo)'],
  },
  Proveedor: {
    attrs: ['CUIT: String', 'razonSocial: String', 'telefono: String', 'email: String', 'direccion: String', 'activo: Boolean'],
    ops: ['new()', 'modificar()', 'darDeBaja()'],
  },
  Usuario: {
    attrs: ['usuario: String', 'nombre: String', 'passwordHash: String', 'rol: String', 'activo: Boolean', 'ultimoAcceso: DateTime'],
    ops: ['iniciarSesion()', 'verificarPassword()', 'cerrarSesion()'],
  },
  // Conceptual: la sesión es un token firmado que no se guarda en la base.
  Sesion: {
    attrs: ['token: String', 'fechaHoraInicio: DateTime', 'fechaHoraVencimiento: DateTime'],
    ops: ['new()', 'estaVigente()', 'cerrar()'],
  },
};

// ---------------------------------------------------------------- medidas
const FUENTE = 12;
const LINEA = 15;
const ANCHO_CARACTER = 6.4; // Arial / Liberation Sans a 12 px (promedio holgado)
const PAD = 8;
const CAB = 24;
const ANCHO_MINIMO = 120;

// En el diagrama se muestra solo el nombre del atributo (sin el tipo).
const nombreAtributo = (a) => a.split(':')[0].trim();

const medir = (nombre, linea = LINEA) => {
  const c = CLASES[nombre];
  const textos = [nombre, ...c.attrs.map((a) => '+' + nombreAtributo(a)), ...c.ops.map((o) => '+' + o)];
  const w = Math.max(ANCHO_MINIMO, Math.ceil(Math.max(...textos.map((t) => t.length)) * ANCHO_CARACTER + PAD * 2));
  const hAttrs = c.attrs.length * linea + PAD;
  const hOps = c.ops.length * linea + PAD;
  return { w, h: CAB + hAttrs + hOps, hAttrs };
};

// ---------------------------------------------------------------- ubicación (esquina sup. izq.)
const POS = {
  DetalleServicio: [30, 40], DetalleRepInsumo: [30, 300],
  Presupuesto: [290, 40],
  Cliente: [590, 40], Vehiculo: [590, 300], Estado: [560, 580],
  OrdenDeTrabajo: [820, 40], CEOrdenDeTrabajo: [855, 420],
  DetalleOTServicio: [1120, 40], DetalleOTRepInsumo: [1120, 300],
  Usuario: [1380, 40], Sesion: [1380, 290],
  Servicio: [30, 820], RepuestoGeneral: [250, 880], RepuestoInsumo: [540, 820], Proveedor: [840, 880],
  HistorialPrecioRepuesto: [420, 1200], ConfiguracionPrecios: [640, 1200],
};

// Puntos sobre el borde de una clase: así las líneas siguen pegadas aunque cambie el tamaño.
const caja = (c) => { const [x, y] = POS[c]; const { w, h } = medir(c); return { x, y, w, h }; };
const izq = (c, y) => [caja(c).x, y];
const der = (c, y) => [caja(c).x + caja(c).w, y];
const arr = (c, x) => [x, caja(c).y];
const abj = (c, x) => [x, caja(c).y + caja(c).h];

// ---------------------------------------------------------------- relaciones
// puntos: recorrido ortogonal desde la clase origen hasta la destino.
// inicio: 'compuesto' (rombo lleno) | 'agregado' (rombo vacío) | null
// fin: 'flecha' (navegabilidad; con inv: true la flecha va en el primer punto).
// m1/m2: multiplicidades. rol: atributo de la clase que guarda la referencia al objeto relacionado.
const RELACIONES = [
  // Presupuesto
  { puntos: [izq('Presupuesto', 90), der('DetalleServicio', 90)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+presupuesto' },
  { puntos: [izq('Presupuesto', 320), der('DetalleRepInsumo', 320)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+presupuesto' },
  { puntos: [der('Presupuesto', 80), izq('Cliente', 80)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+cliente' },
  { puntos: [der('Presupuesto', 318), izq('Vehiculo', 318)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+vehiculo' },
  { puntos: [abj('Presupuesto', 420), [420, 620], izq('Estado', 620)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estado' },
  { puntos: [arr('Presupuesto', 440), [440, 20], [900, 20], arr('OrdenDeTrabajo', 900)], m1: '1', m2: '0..1', rol: '+presupuesto', rolEn: 1 },
  { puntos: [abj('Cliente', 650), arr('Vehiculo', 650)], m1: '1', m2: '0..*', rol: '+cliente' },
  // Orden de trabajo
  { puntos: [izq('OrdenDeTrabajo', 80), der('Cliente', 80)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+cliente' },
  { puntos: [izq('OrdenDeTrabajo', 310), der('Vehiculo', 310)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+vehiculo', rolAbajo: true },
  { puntos: [abj('OrdenDeTrabajo', 840), [840, 600], der('Estado', 600)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estado', rolEn: 1 },
  { puntos: [abj('OrdenDeTrabajo', 915), arr('CEOrdenDeTrabajo', 915)], inicio: 'compuesto', m1: '1', m2: '1..*', rol: '+ordenDeTrabajo' },
  { puntos: [abj('CEOrdenDeTrabajo', 885), [885, 650], der('Estado', 650)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estadoNuevo', rolEn: 1 },
  { puntos: [abj('CEOrdenDeTrabajo', 950), [950, 700], der('Estado', 700)], fin: 'flecha', m1: '0..*', m2: '0..1', rol: '+estadoAnterior', rolEn: 1 },
  { puntos: [der('OrdenDeTrabajo', 90), izq('DetalleOTServicio', 90)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+ordenDeTrabajo' },
  { puntos: [der('OrdenDeTrabajo', 305), izq('DetalleOTRepInsumo', 305)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+ordenDeTrabajo' },
  // Detalles -> catálogo
  { puntos: [izq('DetalleServicio', 120), [14, 120], [14, 880], izq('Servicio', 880)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+servicio', rolEn: 1 },
  { puntos: [der('DetalleOTServicio', 130), [1320, 130], [1320, 770], [90, 770], arr('Servicio', 90)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+servicio', rolEn: 2, rolX: 330 },
  { puntos: [abj('DetalleRepInsumo', 120), [120, 790], [560, 790], arr('RepuestoInsumo', 560)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+repuestoInsumo', rolEn: 1, rolX: 300, rolAbajo: true },
  { puntos: [abj('DetalleOTRepInsumo', 1180), [1180, 750], [670, 750], arr('RepuestoInsumo', 670)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+repuestoInsumo', rolEn: 1 },
  // Catálogo
  { puntos: [der('RepuestoGeneral', 925), izq('RepuestoInsumo', 925)], inicio: 'agregado', m1: '0..1', m2: '0..*', rol: '+repuestoGeneral' },
  { puntos: [der('RepuestoInsumo', 950), izq('Proveedor', 950)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+proveedor' },
  { puntos: [abj('RepuestoInsumo', 560), arr('HistorialPrecioRepuesto', 560)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+repuestoInsumo', rolIzq: true },
  { puntos: [abj('RepuestoInsumo', 680), arr('ConfiguracionPrecios', 680)], fin: 'flecha', punteada: true, rol: '«usa»' },
  // Acceso. Las relaciones con Presupuesto, OT y CE son conceptuales (ver nota).
  { puntos: [abj('Usuario', 1450), arr('Sesion', 1450)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+usuario' },
  { puntos: [arr('Usuario', 1410), [1410, -40], [330, -40], arr('Presupuesto', 330)], fin: 'flecha', inv: true, m1: '1', m2: '0..*', rol: '+usuario', rolEn: 1, rolX: 700 },
  { puntos: [arr('Usuario', 1440), [1440, -16], [980, -16], arr('OrdenDeTrabajo', 980)], fin: 'flecha', inv: true, m1: '1', m2: '0..*', rol: '+usuario', rolEn: 1, rolX: 1210 },
  { puntos: [izq('Usuario', 200), [1345, 200], [1345, 525], [1000, 525], [1000, 470], der('CEOrdenDeTrabajo', 470)], fin: 'flecha', inv: true, m1: '1', m2: '0..*', rol: '+usuario', rolEn: 2, rolX: 1250, rolAbajo: true },
];

// ---------------------------------------------------------------- notas
const NOTAS = [
  { x: 1380, y: 450, w: 215, titulo: 'Usuario / Sesion', texto: 'Solo el rol "administrador" puede iniciar sesión. La contraseña se guarda cifrada (scrypt). La Sesion es un token firmado que vence a las 8 h: no se guarda en la base (clase conceptual). Las relaciones de Usuario con Presupuesto, OrdenDeTrabajo y CEOrdenDeTrabajo (+usuario) también son conceptuales: el sistema todavía no registra qué usuario hizo cada acción.', ancla: [1460, 420] },
  { x: 1380, y: 690, w: 215, titulo: 'Presupuesto', texto: 'El ingreso del vehículo es un Presupuesto Pendiente, sin ítems y sin fechaVigencia. Al emitirlo se cargan los ítems y vence a los 10 días.' },
  { x: 1380, y: 810, w: 215, titulo: 'Detalles (ítems)', texto: 'Guardan una copia del nombre/descripción y del precio del momento en que se emitieron (precioUnitarioHistorico): los cambios del catálogo no alteran presupuestos ni OT ya emitidos.' },
  { x: 1380, y: 960, w: 215, titulo: 'Estado', texto: 'Presupuesto: Pendiente, Aprobado, Rechazado, Vencido. OT: Pendiente, En proceso, En espera, Finalizada, Cancelada.' },
  { x: 150, y: 1215, w: 230, titulo: 'HistorialPrecioRepuesto', texto: 'El reporte de costos valúa cada repuesto de la OT con el costo vigente en la fecha en que se cargó (costoVigenteEn).', ancla: izq('HistorialPrecioRepuesto', 1260), hasta: [380, 1260] },
  { x: 1380, y: 1080, w: 215, titulo: 'Relaciones', texto: 'Cada línea indica el atributo de la clase que guarda la referencia al objeto relacionado (p. ej. Presupuesto.cliente). En la base se implementa con una clave foránea.' },
];


// ---------------------------------------------------------------- dibujo
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const texto = (x, y, t, extra = '') => `<text x="${x}" y="${y}"${extra}>${esc(t)}</text>`;

const dibujarClase = (nombre, pos = POS[nombre], linea = LINEA) => {
  const [x, y] = pos;
  const { w, h, hAttrs } = medir(nombre, linea);
  const c = CLASES[nombre];
  const partes = [
    `<g class="clase" id="${nombre}">`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" />`,
    texto(x + w / 2, y + 16, nombre, ' class="nombre" text-anchor="middle"'),
    `<line x1="${x}" y1="${y + CAB}" x2="${x + w}" y2="${y + CAB}" />`,
    ...c.attrs.map((a, i) => texto(x + PAD, y + CAB + 13 + i * linea, '+' + nombreAtributo(a))),
    `<line x1="${x}" y1="${y + CAB + hAttrs}" x2="${x + w}" y2="${y + CAB + hAttrs}" />`,
    ...c.ops.map((o, i) => texto(x + PAD, y + CAB + hAttrs + 13 + i * linea, '+' + o)),
    '</g>',
  ];
  return partes.join('\n');
};

const dir = ([x1, y1], [x2, y2]) => [Math.sign(x2 - x1), Math.sign(y2 - y1)];

// Multiplicidad junto a un extremo: sobre el segmento si es horizontal, a la derecha si es vertical.
// conRombo: ese extremo lleva rombo (16 px), así que el texto se corre para no pisarlo.
const multiplicidad = (p, q, valor, conRombo = false) => {
  if (!valor) return '';
  const [dx, dy] = dir(p, q);
  if (dy === 0) {
    const x = p[0] + dx * (conRombo ? 20 : 6);
    return texto(x, p[1] - 5, valor, ` class="mult" text-anchor="${dx > 0 ? 'start' : 'end'}"`);
  }
  const y = p[1] + dy * (conRombo ? 20 : 6) + (dy > 0 ? 9 : -2);
  return texto(p[0] + (conRombo ? 8 : 5), y, valor, ' class="mult"');
};

const dibujarRelacion = (r) => {
  const pts = r.puntos;
  const d = 'M ' + pts.map(([x, y]) => `${x} ${y}`).join(' L ');
  const marcas = [
    r.inicio === 'compuesto' ? ' marker-start="url(#rombo-lleno)"' : r.inicio === 'agregado' ? ' marker-start="url(#rombo-vacio)"' : '',
    r.fin === 'flecha' ? (r.inv ? ' marker-start="url(#flecha-inicio)"' : ' marker-end="url(#flecha)"') : '',
    r.punteada ? ' stroke-dasharray="6 4"' : '',
  ].join('');
  const n = pts.length;
  // Rol: en el segmento indicado (o el más largo), sobre la línea o a su derecha.
  let i = r.rolEn;
  if (i === undefined) {
    let max = -1;
    for (let k = 0; k < n - 1; k += 1) {
      const largo = Math.abs(pts[k + 1][0] - pts[k][0]) + Math.abs(pts[k + 1][1] - pts[k][1]);
      if (largo > max) { max = largo; i = k; }
    }
  }
  const [a, b] = [pts[i], pts[i + 1]];
  let rol = '';
  if (r.rol) {
    if (a[1] === b[1]) {
      const x = r.rolX ?? (a[0] + b[0]) / 2;
      // En tramos cortos el rol va debajo de la línea para no pisar las multiplicidades.
      const abajo = r.rolAbajo ?? Math.abs(b[0] - a[0]) < 130;
      rol = texto(x, a[1] + (abajo ? 14 : -5), r.rol, ' class="rol" text-anchor="middle"');
    } else {
      // Vertical: a la derecha de la línea, o a la izquierda con rolIzq.
      rol = r.rolIzq
        ? texto(a[0] - 5, (a[1] + b[1]) / 2 + 4, r.rol, ' class="rol" text-anchor="end"')
        : texto(a[0] + 5, (a[1] + b[1]) / 2 + 4, r.rol, ' class="rol"');
    }
  }
  return [
    `<path class="relacion" d="${d}"${marcas} />`,
    multiplicidad(pts[0], pts[1], r.m1, Boolean(r.inicio)),
    multiplicidad(pts[n - 1], pts[n - 2], r.m2),
    rol,
  ].join('\n');
};

const envolver = (t, maxCar) => {
  const lineas = [];
  let actual = '';
  for (const palabra of t.split(' ')) {
    if ((actual + ' ' + palabra).trim().length > maxCar) { lineas.push(actual.trim()); actual = palabra; } else actual += ' ' + palabra;
  }
  if (actual.trim()) lineas.push(actual.trim());
  return lineas;
};

const dibujarNota = (n) => {
  const lineas = envolver(n.texto, Math.floor((n.w - 16) / 5.9));
  const h = 24 + lineas.length * 14 + 8;
  const pliegue = 10;
  const contorno = `M ${n.x} ${n.y} L ${n.x + n.w - pliegue} ${n.y} L ${n.x + n.w} ${n.y + pliegue} L ${n.x + n.w} ${n.y + h} L ${n.x} ${n.y + h} Z`;
  const esquina = `M ${n.x + n.w - pliegue} ${n.y} L ${n.x + n.w - pliegue} ${n.y + pliegue} L ${n.x + n.w} ${n.y + pliegue}`;
  const [hx, hy] = n.hasta || [n.x + n.w / 2, n.y]; // punto de la nota donde llega la línea punteada
  const ancla = n.ancla ? `<path class="ancla" d="M ${n.ancla[0]} ${n.ancla[1]} L ${hx} ${hy}" />` : '';
  return [
    ancla,
    `<g class="nota"><path d="${contorno}" /><path d="${esquina}" />`,
    texto(n.x + 8, n.y + 17, n.titulo, ' class="nota-titulo"'),
    ...lineas.map((l, i) => texto(n.x + 8, n.y + 34 + i * 14, l, ' class="nota-texto"')),
    '</g>',
  ].join('\n');
};

const DEFS_Y_ESTILOS = `<defs>
  <marker id="flecha" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">
    <path d="M 1 1 L 11 6 L 1 11" fill="none" stroke="#000" stroke-width="1.2" />
  </marker>
  <marker id="flecha-inicio" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
    <path d="M 1 1 L 11 6 L 1 11" fill="none" stroke="#000" stroke-width="1.2" />
  </marker>
  <marker id="rombo-lleno" viewBox="0 0 18 10" refX="17" refY="5" markerWidth="18" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
    <path d="M 1 5 L 9 1 L 17 5 L 9 9 Z" fill="#000" stroke="#000" />
  </marker>
  <marker id="rombo-vacio" viewBox="0 0 18 10" refX="17" refY="5" markerWidth="18" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
    <path d="M 1 5 L 9 1 L 17 5 L 9 9 Z" fill="#fff" stroke="#000" />
  </marker>
</defs>
<style>
  text { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; font-size: ${FUENTE}px; fill: #000; }
  .clase rect { fill: #fff; stroke: #000; stroke-width: 1.2; }
  .clase line { stroke: #000; stroke-width: 1; }
  .nombre { font-weight: bold; }
  .relacion { fill: none; stroke: #000; stroke-width: 1.1; }
  .mult, .rol { font-size: 11px; }
  .rol { font-style: italic; fill: #222; }
  .nota path { fill: #fff; stroke: #000; stroke-width: 1; }
  .nota-titulo { font-weight: bold; font-size: 11px; }
  .nota-texto { font-size: 11px; }
  .ancla { fill: none; stroke: #000; stroke-width: 1; stroke-dasharray: 4 3; }
</style>
`;

const generarSvg = () => {
  const ANCHO = 1625;
  const MARGEN_SUP = 60; // franja superior para las relaciones de Usuario
  const ALTO = 1380 + MARGEN_SUP;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}">
<title>Diagrama de clases - GIA Gestión Integral Automotriz</title>
${DEFS_Y_ESTILOS}
<rect width="100%" height="100%" fill="#fff" />
<g transform="translate(0 ${MARGEN_SUP})">
${RELACIONES.map(dibujarRelacion).join('\n')}
${Object.keys(CLASES).map((c) => dibujarClase(c)).join('\n')}
${NOTAS.map(dibujarNota).join('\n')}
</g>
${texto(30, ALTO - 20, 'GIA - Gestión Integral Automotriz · Diagrama de clases · Modelo implementado al 22/11/2026', ' style="font-size:11px; fill:#555"')}
</svg>
`;
};


// ================================================================ versión para Google Docs
// Dos páginas verticales (una imagen por hoja). Las clases de la página 1 que se relacionan
// con las de la página 2 se repiten ahí como cajas punteadas (solo el nombre).
const LINEA_PAG = 14;
const PROPORCION_HOJA = 1.38; // alto / ancho útil de una hoja Carta con márgenes normales

const medirFantasma = (nombre) => ({ w: Math.max(110, Math.ceil(nombre.length * 7.6 + 20)), h: 38 });

const dibujarFantasma = (nombre, [x, y]) => {
  const { w, h } = medirFantasma(nombre);
  return [
    '<g class="fantasma">',
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" />`,
    texto(x + w / 2, y + 16, nombre, ' class="nombre" text-anchor="middle"'),
    texto(x + w / 2, y + 30, '(ver página 1)', ' class="fantasma-texto" text-anchor="middle"'),
    '</g>',
  ].join('\n');
};

// Puntos sobre los bordes, calculados con la ubicación de la página.
const bordes = (pagina) => {
  const caja = (c) => {
    if (pagina.pos[c]) { const [x, y] = pagina.pos[c]; return { x, y, ...medir(c, LINEA_PAG) }; }
    const [x, y] = pagina.fantasmas[c];
    return { x, y, ...medirFantasma(c) };
  };
  return {
    izq: (c, y) => [caja(c).x, y],
    der: (c, y) => [caja(c).x + caja(c).w, y],
    arr: (c, x) => [x, caja(c).y],
    abj: (c, x) => [x, caja(c).y + caja(c).h],
  };
};

const PAGINAS = [
  {
    archivo: 'diagrama-de-clases-1',
    titulo: 'Diagrama de clases (1/2): presupuestos y órdenes de trabajo',
    pos: {
      DetalleServicio: [20, 50], Presupuesto: [290, 50], DetalleRepInsumo: [566, 50],
      Cliente: [40, 385], Vehiculo: [328, 385],
      DetalleOTServicio: [20, 630], OrdenDeTrabajo: [290, 630], Estado: [566, 630],
      DetalleOTRepInsumo: [20, 826], CEOrdenDeTrabajo: [320, 940],
    },
    fantasmas: {},
    relaciones: ({ izq, der, arr, abj }) => [
      { puntos: [izq('Presupuesto', 110), der('DetalleServicio', 110)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+presupuesto' },
      { puntos: [der('Presupuesto', 110), izq('DetalleRepInsumo', 110)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+presupuesto' },
      { puntos: [abj('Presupuesto', 310), [310, 355], [100, 355], arr('Cliente', 100)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+cliente', rolEn: 1, rolAbajo: true },
      { puntos: [abj('Presupuesto', 390), arr('Vehiculo', 390)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+vehiculo' },
      { puntos: [der('Presupuesto', 300), [720, 300], arr('Estado', 720)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estado', rolEn: 1, rolIzq: true },
      { puntos: [abj('Presupuesto', 465), arr('OrdenDeTrabajo', 465)], m1: '1', m2: '0..1', rol: '+presupuesto' },
      { puntos: [der('Cliente', 470), izq('Vehiculo', 470)], m1: '1', m2: '0..*', rol: '+cliente' },
      { puntos: [arr('OrdenDeTrabajo', 310), [310, 605], [100, 605], abj('Cliente', 100)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+cliente', rolEn: 1 },
      { puntos: [arr('OrdenDeTrabajo', 390), abj('Vehiculo', 390)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+vehiculo' },
      { puntos: [der('OrdenDeTrabajo', 700), izq('Estado', 700)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estado' },
      { puntos: [izq('OrdenDeTrabajo', 680), der('DetalleOTServicio', 680)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+ordenDeTrabajo' },
      { puntos: [izq('OrdenDeTrabajo', 860), der('DetalleOTRepInsumo', 860)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+ordenDeTrabajo' },
      { puntos: [abj('OrdenDeTrabajo', 380), arr('CEOrdenDeTrabajo', 380)], inicio: 'compuesto', m1: '1', m2: '1..*', rol: '+ordenDeTrabajo', rolIzq: true },
      { puntos: [der('CEOrdenDeTrabajo', 965), [620, 965], abj('Estado', 620)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+estadoNuevo', rolEn: 0, rolX: 530 },
      { puntos: [der('CEOrdenDeTrabajo', 1000), [685, 1000], abj('Estado', 685)], fin: 'flecha', m1: '0..*', m2: '0..1', rol: '+estadoAnterior', rolEn: 0, rolX: 560 },
    ],
    pie: 'Servicio, RepuestoInsumo y Usuario, con las notas del diagrama, están en la página 2.',
  },
  {
    archivo: 'diagrama-de-clases-2',
    titulo: 'Diagrama de clases (2/2): catálogo, precios y acceso',
    pos: {
      Servicio: [300, 50], RepuestoInsumo: [300, 230], RepuestoGeneral: [20, 400], Proveedor: [590, 300],
      HistorialPrecioRepuesto: [240, 560], ConfiguracionPrecios: [450, 560],
      Usuario: [330, 740], Sesion: [560, 760],
    },
    fantasmas: {
      DetalleServicio: [20, 60], DetalleOTServicio: [20, 130],
      DetalleRepInsumo: [20, 250], DetalleOTRepInsumo: [20, 320],
      Presupuesto: [20, 745], OrdenDeTrabajo: [20, 805], CEOrdenDeTrabajo: [20, 865],
    },
    relaciones: ({ izq, der, arr, abj }) => [
      { puntos: [der('DetalleServicio', 79), izq('Servicio', 79)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+servicio' },
      { puntos: [der('DetalleOTServicio', 149), izq('Servicio', 149)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+servicio' },
      { puntos: [der('DetalleRepInsumo', 269), izq('RepuestoInsumo', 269)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+repuestoInsumo' },
      { puntos: [der('DetalleOTRepInsumo', 339), izq('RepuestoInsumo', 339)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+repuestoInsumo' },
      { puntos: [der('RepuestoGeneral', 440), izq('RepuestoInsumo', 440)], inicio: 'agregado', m1: '0..1', m2: '0..*', rol: '+repuestoGeneral' },
      { puntos: [der('RepuestoInsumo', 360), izq('Proveedor', 360)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+proveedor' },
      { puntos: [abj('RepuestoInsumo', 330), arr('HistorialPrecioRepuesto', 330)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+repuestoInsumo', rolIzq: true },
      { puntos: [abj('RepuestoInsumo', 470), arr('ConfiguracionPrecios', 470)], fin: 'flecha', punteada: true, rol: '«usa»' },
      { puntos: [der('Presupuesto', 764), izq('Usuario', 764)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+usuario' },
      { puntos: [der('OrdenDeTrabajo', 824), izq('Usuario', 824)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+usuario' },
      { puntos: [der('CEOrdenDeTrabajo', 884), izq('Usuario', 884)], fin: 'flecha', m1: '0..*', m2: '1', rol: '+usuario' },
      { puntos: [der('Usuario', 822), izq('Sesion', 822)], inicio: 'compuesto', m1: '1', m2: '0..*', rol: '+usuario' },
    ],
    referencias: [
      'Cajas punteadas: clases de la página 1 que se relacionan con las de esta página.',
      'Cada línea indica el atributo de la clase que guarda la referencia al objeto relacionado (p. ej. Presupuesto.cliente).',
      'Presupuesto: el ingreso del vehículo es un Presupuesto Pendiente, sin ítems y sin fechaVigencia; al emitirlo se cargan los ítems y vence a los 10 días.',
      'Ítems (detalles): guardan una copia del nombre y del precio del momento (precioUnitarioHistorico); los cambios del catálogo no alteran presupuestos ni OT emitidos.',
      'Estado: Presupuesto (Pendiente, Aprobado, Rechazado, Vencido) y OT (Pendiente, En proceso, En espera, Finalizada, Cancelada).',
      'HistorialPrecioRepuesto: el reporte de costos valúa cada repuesto con el costo vigente cuando se cargó en la OT (costoVigenteEn).',
      'Usuario / Sesion: solo el rol administrador inicia sesión y la contraseña se guarda cifrada. Sesion es conceptual (token firmado de 8 h, no se guarda en la base), igual que las relaciones de Usuario con Presupuesto, OrdenDeTrabajo y CEOrdenDeTrabajo.',
    ],
  },
];

const generarPagina = (pagina) => {
  const relaciones = pagina.relaciones(bordes(pagina));
  // Extremo derecho e inferior del contenido.
  const cajas = [
    ...Object.entries(pagina.pos).map(([c, [x, y]]) => ({ x, y, ...medir(c, LINEA_PAG) })),
    ...Object.entries(pagina.fantasmas).map(([c, [x, y]]) => ({ x, y, ...medirFantasma(c) })),
  ];
  const puntos = relaciones.flatMap((r) => r.puntos);
  let anchoContenido = Math.max(...cajas.map((b) => b.x + b.w), ...puntos.map(([x]) => x)) + 40;
  let alto = Math.max(...cajas.map((b) => b.y + b.h), ...puntos.map(([, y]) => y)) + 20;

  const extras = [];
  if (pagina.referencias) {
    const maxCar = Math.floor((anchoContenido - 40 - 24) / 6.1);
    const lineas = pagina.referencias.flatMap((n) => envolver(n, maxCar).map((l, i) => (i === 0 ? '• ' : '   ') + l));
    const h = 32 + lineas.length * 15;
    extras.push(`<rect x="20" y="${alto}" width="${anchoContenido - 40}" height="${h}" class="referencias" />`);
    extras.push(texto(32, alto + 20, 'Referencias', ' class="nota-titulo"'));
    lineas.forEach((l, i) => extras.push(texto(32, alto + 38 + i * 15, l, ' class="nota-texto"')));
    alto += h + 10;
  }
  if (pagina.pie) { extras.push(texto(20, alto + 4, pagina.pie, ' class="pie"')); alto += 14; }
  extras.push(texto(20, alto + 18, 'GIA - Gestión Integral Automotriz · Modelo implementado al 22/11/2026', ' class="pie"'));
  alto += 32;

  // Si la imagen es más alta que una hoja, se agrega ancho blanco para que Docs no la achique de más.
  const ancho = Math.max(anchoContenido, Math.ceil(alto / PROPORCION_HOJA));
  const dx = Math.round((ancho - anchoContenido) / 2);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">
<title>${esc(pagina.titulo)}</title>
${DEFS_Y_ESTILOS}
<style>
  .fantasma rect { fill: #fff; stroke: #000; stroke-width: 1; stroke-dasharray: 5 3; }
  .fantasma-texto { font-size: 10px; fill: #555; }
  .referencias { fill: #fff; stroke: #000; stroke-width: 1; }
  .titulo { font-size: 15px; font-weight: bold; }
  .pie { font-size: 11px; fill: #555; }
</style>
<rect width="100%" height="100%" fill="#fff" />
<g transform="translate(${dx} 0)">
${texto(20, 28, pagina.titulo, ' class="titulo"')}
${relaciones.map(dibujarRelacion).join('\n')}
${Object.entries(pagina.pos).map(([c, p]) => dibujarClase(c, p, LINEA_PAG)).join('\n')}
${Object.entries(pagina.fantasmas).map(([c, p]) => dibujarFantasma(c, p)).join('\n')}
${extras.join('\n')}
</g>
</svg>
`;
};

const exportar = (base, svg, densidad) => {
  fs.writeFileSync(base + '.svg', svg);
  console.log('Generado ' + path.relative(process.cwd(), base + '.svg'));
  try {
    execFileSync('magick', ['-density', String(densidad), base + '.svg', base + '.png']);
    console.log('Generado ' + path.relative(process.cwd(), base + '.png'));
  } catch {
    console.log('ImageMagick no disponible: abrí el .svg o exportalo a PNG desde el navegador.');
  }
};

if (require.main === module) {
  if (process.argv[2] === '--medidas') {
    for (const n of Object.keys(CLASES)) { const m = medir(n); console.log(n.padEnd(24), m.w, 'x', m.h); }
  } else {
    // Completo (horizontal, para presentaciones) y en dos páginas para Google Docs.
    exportar(path.join(__dirname, 'diagrama-de-clases'), generarSvg(), 144);
    for (const pagina of PAGINAS) exportar(path.join(__dirname, pagina.archivo), generarPagina(pagina), 192);
  }
}

module.exports = { CLASES, POS, RELACIONES, PAGINAS, medir, generarSvg, generarPagina };

// ================================================================ exportación a draw.io
// Genera diagrama-de-clases.drawio: el mismo diagrama completo, con figuras editables,
// para abrir en https://app.diagrams.net y compartirlo con un link.
const xmlAttr = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#xa;');
const htmlLineas = (lineas) => lineas.map((l) => String(l).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')).join('<br>');

const generarDrawio = () => {
  const DY = 60; // misma franja superior que la imagen completa
  const celdas = [];
  let n = 2;
  const id = () => 'c' + (n++);
  const caja = {};

  for (const nombre of Object.keys(CLASES)) {
    const [x, y0] = POS[nombre];
    const y = y0 + DY;
    const { w, h, hAttrs } = medir(nombre);
    const c = CLASES[nombre];
    const cid = id();
    caja[nombre] = { id: cid, x, y, w, h };
    const hOps = h - CAB - hAttrs;
    celdas.push(`<mxCell id="${cid}" value="${xmlAttr(nombre)}" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=${CAB};horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;html=1;fontSize=12;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`);
    const texto = 'text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=4;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontSize=12;';
    celdas.push(`<mxCell id="${id()}" value="${xmlAttr(htmlLineas(c.attrs.map((a) => '+' + nombreAtributo(a))))}" style="${texto}" vertex="1" parent="${cid}"><mxGeometry y="${CAB}" width="${w}" height="${hAttrs - 1}" as="geometry"/></mxCell>`);
    celdas.push(`<mxCell id="${id()}" value="" style="line;strokeWidth=1;fillColor=none;align=left;verticalAlign=middle;spacingTop=-1;spacingLeft=3;spacingRight=3;rotatable=0;labelPosition=right;points=[];portConstraint=eastwest;html=1;" vertex="1" parent="${cid}"><mxGeometry y="${CAB + hAttrs - 1}" width="${w}" height="2" as="geometry"/></mxCell>`);
    celdas.push(`<mxCell id="${id()}" value="${xmlAttr(htmlLineas(c.ops.map((o) => '+' + o)))}" style="${texto}" vertex="1" parent="${cid}"><mxGeometry y="${CAB + hAttrs + 1}" width="${w}" height="${hOps - 1}" as="geometry"/></mxCell>`);
  }

  // Qué clase tiene un punto sobre su borde (los extremos de cada relación).
  const enBorde = ([px, py0]) => {
    const py = py0 + DY;
    for (const [nombre, b] of Object.entries(caja)) {
      const dentroX = px >= b.x - 0.5 && px <= b.x + b.w + 0.5;
      const dentroY = py >= b.y - 0.5 && py <= b.y + b.h + 0.5;
      const sobreH = dentroX && (Math.abs(py - b.y) < 1 || Math.abs(py - (b.y + b.h)) < 1);
      const sobreV = dentroY && (Math.abs(px - b.x) < 1 || Math.abs(px - (b.x + b.w)) < 1);
      if (sobreH || sobreV) return { nombre, fx: +((px - b.x) / b.w).toFixed(4), fy: +((py - b.y) / b.h).toFixed(4) };
    }
    throw new Error('Extremo de relación fuera de una clase: ' + px + ',' + py0);
  };

  for (const r of RELACIONES) {
    const pts = r.puntos;
    const a = enBorde(pts[0]);
    const b = enBorde(pts[pts.length - 1]);
    const estilo = ['edgeStyle=orthogonalEdgeStyle', 'rounded=0', 'html=1', 'fontSize=11', 'fontStyle=2', 'endSize=10', 'startSize=14',
      `exitX=${a.fx}`, `exitY=${a.fy}`, 'exitDx=0', 'exitDy=0', `entryX=${b.fx}`, `entryY=${b.fy}`, 'entryDx=0', 'entryDy=0'];
    if (r.inicio === 'compuesto') estilo.push('startArrow=diamondThin', 'startFill=1');
    else if (r.inicio === 'agregado') estilo.push('startArrow=diamondThin', 'startFill=0');
    else if (r.fin === 'flecha' && r.inv) estilo.push('startArrow=open', 'startFill=0');
    else estilo.push('startArrow=none');
    estilo.push(r.fin === 'flecha' && !r.inv ? 'endArrow=open' : 'endArrow=none', 'endFill=0');
    if (r.punteada) estilo.push('dashed=1');
    const eid = id();
    const intermedios = pts.slice(1, -1).map(([x, y]) => `<mxPoint x="${x}" y="${y + DY}"/>`).join('');
    celdas.push(`<mxCell id="${eid}" value="${xmlAttr(r.rol || '')}" style="${estilo.join(';')};" edge="1" parent="1" source="${caja[a.nombre].id}" target="${caja[b.nombre].id}"><mxGeometry relative="1" as="geometry">${intermedios ? `<Array as="points">${intermedios}</Array>` : ''}</mxGeometry></mxCell>`);
    // Multiplicidades junto a cada extremo.
    const mult = (valor, x, alinear) => valor && celdas.push(`<mxCell id="${id()}" value="${xmlAttr(valor)}" style="edgeLabel;resizable=0;html=1;align=${alinear};verticalAlign=bottom;fontSize=11;" connectable="0" vertex="1" parent="${eid}"><mxGeometry x="${x}" relative="1" as="geometry"><mxPoint x="${x < 0 ? 6 : -6}" y="-2" as="offset"/></mxGeometry></mxCell>`);
    mult(r.m1, -1, 'left');
    mult(r.m2, 1, 'right');
  }

  for (const nota of NOTAS) {
    const lineas = envolver(nota.texto, Math.floor((nota.w - 16) / 5.9));
    const h = 24 + lineas.length * 14 + 8;
    const nid = id();
    celdas.push(`<mxCell id="${nid}" value="${xmlAttr('<b>' + nota.titulo + '</b><br>' + nota.texto)}" style="shape=note;whiteSpace=wrap;html=1;size=12;align=left;verticalAlign=top;spacingLeft=6;spacingRight=6;spacingTop=2;fontSize=11;" vertex="1" parent="1"><mxGeometry x="${nota.x}" y="${nota.y + DY}" width="${nota.w}" height="${h}" as="geometry"/></mxCell>`);
    if (nota.ancla) {
      const [hx, hy] = nota.hasta || [nota.x + nota.w / 2, nota.y];
      celdas.push(`<mxCell id="${id()}" value="" style="endArrow=none;dashed=1;html=1;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="${nota.ancla[0]}" y="${nota.ancla[1] + DY}" as="sourcePoint"/><mxPoint x="${hx}" y="${hy + DY}" as="targetPoint"/></mxGeometry></mxCell>`);
    }
  }
  celdas.push(`<mxCell id="${id()}" value="GIA - Gestión Integral Automotriz · Diagrama de clases · Modelo implementado al 22/11/2026" style="text;html=1;align=left;verticalAlign=middle;fontSize=11;fontColor=#555555;" vertex="1" parent="1"><mxGeometry x="30" y="1405" width="600" height="20" as="geometry"/></mxCell>`);

  return `<mxfile host="app.diagrams.net">
  <diagram id="diagrama-de-clases" name="Diagrama de clases">
    <mxGraphModel dx="1600" dy="1400" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1660" pageHeight="1460" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        ${celdas.join('\n        ')}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
};

if (require.main === module && process.argv[2] !== '--medidas') {
  const destino = path.join(__dirname, 'diagrama-de-clases.drawio');
  fs.writeFileSync(destino, generarDrawio());
  console.log('Generado ' + path.relative(process.cwd(), destino));
}
module.exports.generarDrawio = generarDrawio;
