// Genera docs/diagramas/diagrama-estructura-bd-1 y -2 (.svg y .png si hay ImageMagick).
// Estructura de la base de datos de GIA - Gestión Integral Automotriz (PostgreSQL),
// según backend/migrations y los modelos de Sequelize.
//
// Uso (desde la raíz del repo):  node docs/diagramas/generarDiagramaBD.js
//
// En el diagrama solo se muestran las claves PK y FK (las marcas U y N y la tabla
// referenciada quedan acá como documentación). No se muestran created_at / updated_at.
// Genera dos páginas verticales para pegar en Google Docs.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// [columna, claves, tabla referenciada]
const TABLAS = {
  clientes: [
    ['id', 'PK'], ['nombre'], ['apellido'], ['documento', 'U,N'], ['telefono', 'N'], ['email', 'N'], ['activo', 'N'],
  ],
  vehiculos: [
    ['id', 'PK'], ['patente', 'U'], ['marca'], ['modelo'], ['anio', 'N'], ['color', 'N'], ['activo'],
    ['cliente_id', 'FK', 'clientes'],
  ],
  usuarios: [
    ['id', 'PK'], ['usuario', 'U'], ['nombre'], ['password_hash'], ['rol'], ['activo'], ['ultimo_acceso', 'N'],
  ],
  estados: [
    ['id', 'PK'], ['nombre'], ['ambito'], ['descripcion', 'N'],
  ],
  presupuestos: [
    ['id', 'PK'], ['cliente_id', 'FK', 'clientes'], ['vehiculo_id', 'FK', 'vehiculos'], ['estado_id', 'FK', 'estados'],
    ['motivo'], ['diagnostico', 'N'], ['fecha_hora_inicio'], ['fecha_vigencia', 'N'], ['kilometraje', 'N'],
    ['nivel_combustible', 'N'], ['estado_visual', 'N'],
  ],
  detalle_servicios: [
    ['id', 'PK'], ['presupuesto_id', 'FK', 'presupuestos'], ['servicio_id', 'FK', 'servicios'], ['numero_item'],
    ['nombre'], ['cantidad'], ['precio_unitario_historico'], ['recargo_descuento'], ['subtotal'],
  ],
  detalle_repuestos_insumos: [
    ['id', 'PK'], ['presupuesto_id', 'FK', 'presupuestos'], ['codigo_repuesto', '', 'repuestos_insumos*'],
    ['cuit_proveedor', '', 'repuestos_insumos*'], ['numero_item'], ['descripcion'], ['cantidad'],
    ['precio_unitario_historico'], ['subtotal'],
  ],
  ordenes_trabajo: [
    ['id', 'PK'], ['presupuesto_id', 'FK,U', 'presupuestos'], ['cliente_id', 'FK', 'clientes'], ['vehiculo_id', 'FK', 'vehiculos'],
    ['estado_id', 'FK', 'estados'], ['observaciones', 'N'], ['fecha_generacion'], ['fecha_inicio_trabajo', 'N'],
    ['fecha_cierre', 'N'], ['fecha_entrega', 'N'], ['stock_devuelto'],
  ],
  detalle_ot_servicios: [
    ['id', 'PK'], ['orden_trabajo_id', 'FK', 'ordenes_trabajo'], ['servicio_id', 'FK', 'servicios'], ['numero_item'],
    ['nombre'], ['cantidad'], ['es_adicional'], ['solicitud_id', 'U,N'], ['precio_unitario_historico'],
    ['recargo_descuento'], ['subtotal'],
  ],
  detalle_ot_repuestos: [
    ['id', 'PK'], ['orden_trabajo_id', 'FK', 'ordenes_trabajo'], ['codigo_repuesto', '', 'repuestos_insumos*'],
    ['cuit_proveedor', '', 'repuestos_insumos*'], ['numero_item'], ['descripcion'], ['cantidad'], ['stock_descontado'],
    ['es_adicional'], ['solicitud_id', 'U,N'], ['precio_unitario_historico'], ['subtotal'],
  ],
  historial_estados_ot: [
    ['id', 'PK'], ['orden_trabajo_id', 'FK', 'ordenes_trabajo'], ['estado_anterior_id', 'FK,N', 'estados'],
    ['estado_nuevo_id', 'FK', 'estados'], ['fecha_hora'], ['observacion', 'N'],
  ],
  servicios: [
    ['id', 'PK'], ['nombre', 'U'], ['descripcion', 'N'], ['precio_base'], ['activo'],
  ],
  proveedores: [
    ['cuit', 'PK'], ['razon_social'], ['telefono', 'N'], ['email', 'N'], ['direccion', 'N'], ['activo', 'N'],
  ],
  repuestos_generales: [
    ['id', 'PK'], ['nombre'], ['activo'],
  ],
  repuestos_insumos: [
    ['codigo', 'PK'], ['cuit_proveedor', 'PK,FK', 'proveedores'], ['repuesto_general_id', 'FK,N', 'repuestos_generales'],
    ['marca', 'N'], ['descripcion', 'N'], ['es_fraccionable'], ['unidad_medida'], ['stock_actual'], ['stock_minimo'],
    ['precio_costo_unidad'], ['precio_venta_unidad'], ['fecha_actualizacion_precios', 'N'], ['activo'],
  ],
  historial_precios_repuestos: [
    ['id', 'PK'], ['codigo', 'FK', 'repuestos_insumos'], ['cuit_proveedor', 'FK', 'repuestos_insumos'],
    ['costo_anterior'], ['costo_nuevo'], ['venta_anterior'], ['venta_nueva'], ['fecha_actualizacion'],
  ],
  solicitudes_incremento_stock: [
    ['solicitud_id', 'PK'], ['codigo', 'FK', 'repuestos_insumos'], ['cuit_proveedor', 'FK', 'repuestos_insumos'],
    ['cantidad'], ['stock_resultante'],
  ],
  configuracion_precios: [
    ['id', 'PK'], ['porcentaje_recargo'],
  ],
};

// Dos páginas verticales, pensadas para pegar en Google Docs (una imagen por página).
// Cada página tiene 3 columnas; cada columna, un área con sus tablas.
const PAGINAS = [
  {
    titulo: 'Estructura de la base de datos (1/2): clientes, presupuestos y órdenes de trabajo',
    columnas: [
      { titulo: 'Clientes, acceso y estados', tablas: ['clientes', 'vehiculos', 'usuarios', 'estados', 'historial_estados_ot'] },
      { titulo: 'Presupuestos', tablas: ['presupuestos', 'detalle_servicios', 'detalle_repuestos_insumos'] },
      { titulo: 'Órdenes de trabajo', tablas: ['ordenes_trabajo', 'detalle_ot_servicios', 'detalle_ot_repuestos'] },
    ],
  },
  {
    titulo: 'Estructura de la base de datos (2/2): catálogo, stock y precios',
    columnas: [
      { titulo: 'Repuestos e insumos', tablas: ['repuestos_insumos', 'repuestos_generales'] },
      { titulo: 'Proveedores y servicios', tablas: ['proveedores', 'servicios'] },
      { titulo: 'Precios y stock', tablas: ['historial_precios_repuestos', 'solicitudes_incremento_stock', 'configuracion_precios'] },
    ],
    notas: true,
  },
];

const NOTAS = [
  'PK = clave primaria · FK = clave foránea.',
  'Todas las tablas tienen además created_at y updated_at, salvo historial_precios_repuestos, solicitudes_incremento_stock y configuracion_precios.',
  'detalle_repuestos_insumos y detalle_ot_repuestos guardan codigo_repuesto y cuit_proveedor sin FK: son una copia del artículo, para que el presupuesto o la OT no cambien si el artículo se modifica.',
  'repuestos_insumos tiene clave primaria compuesta (codigo, cuit_proveedor); historial_precios_repuestos y solicitudes_incremento_stock la referencian con una FK compuesta.',
  'configuracion_precios tiene una sola fila (id = 1). La sesión de usuario no se guarda en la base (token firmado).',
];

// ---------------------------------------------------------------- medidas y dibujo
const FUENTE = 13; // algo más grande: la imagen se achica al ancho de la hoja
const CAR = 7.0;
const FILA = 18;
const CAB = 26;
const COL_CLAVE = 50;
const PAD = 9;
const SEP_X = 22;
const SEP_Y = 22;
const MARGEN = 24;

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const texto = (x, y, t, extra = '') => `<text x="${x}" y="${y}"${extra}>${esc(t)}</text>`;

// Solo se muestran PK y FK.
const clavesVisibles = (claves = '') => claves.split(',').map((c) => c.trim()).filter((c) => c === 'PK' || c === 'FK').join(', ');

const medirTabla = (nombre) => {
  const filas = TABLAS[nombre];
  const anchoNombre = Math.max(...filas.map(([c]) => c.length)) * CAR + PAD * 2;
  const anchoCab = nombre.length * (CAR + 0.7) + PAD * 2;
  return { w: Math.ceil(Math.max(COL_CLAVE + anchoNombre, anchoCab)), h: CAB + filas.length * FILA + 8 };
};

const dibujarTabla = (nombre, x, y, w) => {
  const filas = TABLAS[nombre];
  const { h } = medirTabla(nombre);
  const xNombre = x + COL_CLAVE;
  const partes = [
    `<g class="tabla">`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" />`,
    texto(x + w / 2, y + 18, nombre, ' class="nombre" text-anchor="middle"'),
    `<line x1="${x}" y1="${y + CAB}" x2="${x + w}" y2="${y + CAB}" />`,
    `<line x1="${xNombre}" y1="${y + CAB}" x2="${xNombre}" y2="${y + h}" />`,
  ];
  filas.forEach(([col, claves], i) => {
    const yy = y + CAB + 16 + i * FILA;
    const visibles = clavesVisibles(claves);
    partes.push(texto(x + 7, yy, visibles, ' class="clave"'));
    partes.push(texto(xNombre + PAD, yy, col, visibles.includes('PK') ? ' class="pk"' : ''));
  });
  partes.push('</g>');
  return { svg: partes.join('\n'), h };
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

// Ancho común a las dos páginas, así en el documento quedan iguales.
const anchoColumna = (col) => Math.max(...col.tablas.map((t) => medirTabla(t).w));
const ANCHO = Math.max(...PAGINAS.map((p) => p.columnas.reduce((a, c) => a + anchoColumna(c), 0) + SEP_X * 2)) + MARGEN * 2;

const generarPagina = (pagina) => {
  const piezas = [texto(MARGEN, MARGEN + 12, pagina.titulo, ' class="titulo"')];
  const yAreas = MARGEN + 44;
  const yInicio = yAreas + 14;
  // Las columnas se reparten el ancho total para que la página quede pareja.
  const anchos = pagina.columnas.map(anchoColumna);
  const extra = (ANCHO - MARGEN * 2 - SEP_X * 2 - anchos.reduce((a, b) => a + b, 0)) / pagina.columnas.length;
  let x = MARGEN;
  let alto = 0;
  pagina.columnas.forEach((col, i) => {
    const w = Math.floor(anchos[i] + extra);
    piezas.push(texto(x, yAreas, col.titulo, ' class="area"'));
    let y = yInicio;
    for (const t of col.tablas) {
      const { svg, h } = dibujarTabla(t, x, y, w);
      piezas.push(svg);
      y += h + SEP_Y;
    }
    alto = Math.max(alto, y);
    x += w + SEP_X;
  });

  let altoTotal = alto + 10;
  if (pagina.notas) {
    const maxCar = Math.floor((ANCHO - MARGEN * 2 - 24) / 6.4);
    const lineas = NOTAS.flatMap((n) => envolver(n, maxCar).map((l, i) => (i === 0 ? '• ' : '   ') + l));
    const h = 34 + lineas.length * 17;
    piezas.push(`<rect x="${MARGEN}" y="${alto}" width="${ANCHO - MARGEN * 2}" height="${h}" class="notas" />`);
    piezas.push(texto(MARGEN + 12, alto + 21, 'Referencias', ' class="nota-titulo"'));
    lineas.forEach((l, i) => piezas.push(texto(MARGEN + 12, alto + 41 + i * 17, l, ' class="nota"')));
    altoTotal = alto + h + 20;
  }
  altoTotal += 22;
  piezas.push(texto(MARGEN, altoTotal - 12, 'GIA - Gestión Integral Automotriz · PostgreSQL · Según backend/migrations al 22/11/2026', ' class="pie"'));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${altoTotal}" viewBox="0 0 ${ANCHO} ${altoTotal}">
<title>${esc(pagina.titulo)}</title>
<style>
  text { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; font-size: ${FUENTE}px; fill: #000; }
  .tabla rect { fill: #fff; stroke: #000; stroke-width: 1.2; }
  .tabla line { stroke: #000; stroke-width: 1; }
  .nombre, .pk { font-weight: bold; }
  .clave { font-size: 12px; }
  .titulo { font-size: 16px; font-weight: bold; }
  .area { font-size: 13px; font-weight: bold; fill: #555; }
  .notas { fill: #fff; stroke: #000; stroke-width: 1; }
  .nota-titulo { font-weight: bold; }
  .nota { font-size: 12px; }
  .pie { font-size: 11px; fill: #555; }
</style>
<rect width="100%" height="100%" fill="#fff" />
${piezas.join('\n')}
</svg>
`;
};

if (require.main === module) {
  PAGINAS.forEach((pagina, i) => {
    const base = path.join(__dirname, `diagrama-estructura-bd-${i + 1}`);
    fs.writeFileSync(base + '.svg', generarPagina(pagina));
    console.log('Generado ' + path.relative(process.cwd(), base + '.svg'));
    try {
      // 2x para que se vea nítido al achicarse en el documento.
      execFileSync('magick', ['-density', '192', base + '.svg', base + '.png']);
      console.log('Generado ' + path.relative(process.cwd(), base + '.png'));
    } catch {
      console.log('ImageMagick no disponible: abrí el .svg o exportalo a PNG desde el navegador.');
    }
  });
}

module.exports = { TABLAS, PAGINAS, generarPagina };
