// Catálogo de datos de demostración para "El Palomo".
// Personas, empresas, CUIT y DNI son ficticios. Las marcas de repuestos y vehículos
// son las habituales del mercado argentino y se usan solo como descripción.

const cuit = (base) => {
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const resto = 11 - [...base].reduce((s, d, i) => s + Number(d) * pesos[i], 0) % 11;
  return base + String(resto === 11 ? 0 : resto === 10 ? 9 : resto);
};

const proveedores = [
  { cuit: cuit('3071234501'), razon_social: 'Lubricantes Mediterránea S.R.L.', telefono: '351 472-1180', email: 'ventas@lubmediterranea.com.ar', direccion: 'Av. Circunvalación 2450, Córdoba' },
  { cuit: cuit('3071234502'), razon_social: 'Distribuidora Repuestos Centro S.A.', telefono: '351 423-9087', email: 'pedidos@repuestoscentro.com.ar', direccion: 'Bv. San Juan 1325, Córdoba' },
  { cuit: cuit('3071234503'), razon_social: 'Autopartes La Docta S.A.', telefono: '351 455-3321', email: 'mostrador@autopartesladocta.com.ar', direccion: 'Av. Colón 3870, Córdoba' },
  { cuit: cuit('3071234504'), razon_social: 'Frenos y Embragues Córdoba S.R.L.', telefono: '351 481-6650', email: 'info@frenosyembragues.com.ar', direccion: 'Av. Sabattini 3210, Córdoba' },
  { cuit: cuit('3071234505'), razon_social: 'Baterías del Interior S.A.', telefono: '351 467-2205', email: 'ventas@bateriasdelinterior.com.ar', direccion: 'Av. Vélez Sarsfield 4120, Córdoba' },
  { cuit: cuit('3071234506'), razon_social: 'Suspensión Sur S.R.L.', telefono: '351 494-7718', email: 'contacto@suspensionsur.com.ar', direccion: 'Av. Armada Argentina 980, Córdoba' },
  { cuit: cuit('3071234507'), razon_social: 'Electricidad Automotor Güemes', telefono: '351 421-0934', email: 'electricidadguemes@gmail.com', direccion: 'Belgrano 845, Córdoba' },
  { cuit: cuit('3071234508'), razon_social: 'Refrigeración Vehicular Norte S.R.L.', telefono: '351 476-5512', email: 'administracion@refrinorte.com.ar', direccion: 'Av. Juan B. Justo 5630, Córdoba', activo: false },
];
const P = proveedores.map((p) => p.cuit);

// v(codigo, marca, descripción, stock, mínimo, costo, venta, unidad, proveedor, fraccionable)
const v = (codigo, marca, descripcion, stock_actual, stock_minimo, precio_costo_unidad, precio_venta_unidad, unidad_medida, prov, es_fraccionable = false, activo = true) =>
  ({ codigo, marca, descripcion, stock_actual, stock_minimo, precio_costo_unidad, precio_venta_unidad, unidad_medida, cuit_proveedor: P[prov], es_fraccionable, activo });

const grupos = [
  { clave: 'aceite', nombre: 'Aceite de motor 10W40', variantes: [
    v('SHL-HX7-10W40', 'Shell', 'Aceite Shell Helix HX7 10W40 semisintético', 64, 20, 11000, 15400, 'Litros', 0, true),
    v('YPF-F30-10W40', 'YPF', 'Aceite YPF Elaion F30 10W40 semisintético', 52, 20, 9800, 13700, 'Litros', 0, true),
    v('TOT-Q7000-10W40', 'Total', 'Aceite Total Quartz 7000 10W40', 12, 16, 10200, 14300, 'Litros', 0, true),
    v('CAS-GTX-15W40', 'Castrol', 'Aceite Castrol GTX 15W40 mineral', 28, 12, 8500, 11900, 'Litros', 0, true),
  ] },
  { clave: 'aceiteSint', nombre: 'Aceite de motor sintético', variantes: [
    v('SHL-ULT-5W30', 'Shell', 'Aceite Shell Helix Ultra 5W30 sintético', 36, 12, 17500, 24500, 'Litros', 0, true),
    v('MOB-S3000-5W30', 'Mobil', 'Aceite Mobil Super 3000 5W30 sintético', 22, 12, 16800, 23500, 'Litros', 0, true),
    v('YPF-F50-5W40', 'YPF', 'Aceite YPF Elaion F50 5W40 sintético', 30, 12, 15000, 21000, 'Litros', 0, true),
  ] },
  { clave: 'aceiteDiesel', nombre: 'Aceite diésel 15W40', variantes: [
    v('SHL-RIM-15W40', 'Shell', 'Aceite Shell Rimula R4 15W40 diésel', 48, 20, 9500, 13300, 'Litros', 0, true),
    v('YPF-EXT-15W40', 'YPF', 'Aceite YPF Extravida 15W40 diésel', 6, 20, 8800, 12300, 'Litros', 0, true),
  ] },
  { clave: 'filtroAceite', nombre: 'Filtro de aceite', variantes: [
    v('FRAM-PH5949', 'Fram', 'Filtro de aceite Fram PH5949', 18, 6, 7200, 10100, 'Unidad', 1),
    v('MANN-W712-75', 'MANN-FILTER', 'Filtro de aceite MANN W 712/75', 14, 6, 8400, 11800, 'Unidad', 1),
    v('WEGA-WO150', 'Wega', 'Filtro de aceite Wega WO-150', 3, 6, 6100, 8500, 'Unidad', 2),
  ] },
  { clave: 'filtroAire', nombre: 'Filtro de aire', variantes: [
    v('FRAM-CA10242', 'Fram', 'Filtro de aire Fram CA10242', 12, 5, 9800, 13700, 'Unidad', 1),
    v('MANN-C27006', 'MANN-FILTER', 'Filtro de aire MANN C 27 006', 9, 5, 11500, 16100, 'Unidad', 1),
    v('WEGA-FAP9019', 'Wega', 'Filtro de aire Wega FAP-9019', 0, 4, 8200, 11500, 'Unidad', 2),
  ] },
  { clave: 'filtroNafta', nombre: 'Filtro de combustible', variantes: [
    v('FRAM-G10230', 'Fram', 'Filtro de nafta Fram G10230', 10, 4, 8900, 12500, 'Unidad', 1),
    v('MANN-WK69', 'MANN-FILTER', 'Filtro de nafta MANN WK 69', 7, 4, 10400, 14600, 'Unidad', 1),
  ] },
  { clave: 'filtroGasoil', nombre: 'Filtro de gasoil', variantes: [
    v('MANN-WK8158', 'MANN-FILTER', 'Filtro de gasoil MANN WK 8158', 6, 3, 21000, 29400, 'Unidad', 1),
    v('FRAM-PS10473', 'Fram', 'Filtro de gasoil Fram PS10473', 2, 3, 18500, 25900, 'Unidad', 1),
  ] },
  { clave: 'filtroHabitaculo', nombre: 'Filtro de habitáculo', variantes: [
    v('FRAM-CF10134', 'Fram', 'Filtro de habitáculo Fram CF10134', 8, 4, 9200, 12900, 'Unidad', 1),
    v('MANN-CU2939', 'MANN-FILTER', 'Filtro de habitáculo MANN CU 2939', 6, 3, 11200, 15700, 'Unidad', 2),
  ] },
  { clave: 'bujia', nombre: 'Bujías', variantes: [
    v('NGK-BKR6E', 'NGK', 'Bujía NGK BKR6E', 48, 16, 4800, 6700, 'Unidad', 2),
    v('BOSCH-FR7DC', 'Bosch', 'Bujía Bosch FR7DC+', 32, 16, 4500, 6300, 'Unidad', 2),
    v('CHAMP-RC9YC', 'Champion', 'Bujía Champion RC9YC', 4, 8, 4200, 5900, 'Unidad', 2),
  ] },
  { clave: 'pastillas', nombre: 'Pastillas de freno delanteras', variantes: [
    v('FRASLE-PD580', 'Fras-le', 'Pastillas de freno Fras-le PD/580', 7, 3, 38000, 53200, 'Juegos', 3),
    v('BOSCH-BP1234', 'Bosch', 'Pastillas de freno Bosch BP1234', 5, 3, 45000, 63000, 'Juegos', 3),
    v('TRW-GDB1450', 'TRW', 'Pastillas de freno TRW GDB1450', 4, 2, 47500, 66500, 'Juegos', 3),
    v('JURID-HQJ2213', 'Jurid', 'Pastillas de freno Jurid HQJ-2213', 1, 2, 41000, 57400, 'Juegos', 3),
  ] },
  { clave: 'discos', nombre: 'Discos de freno', variantes: [
    v('FREMAX-BD5605', 'Fremax', 'Disco de freno ventilado Fremax BD5605', 8, 4, 42000, 58800, 'Unidad', 3),
    v('HIPPER-HF21B', 'Hipper Freios', 'Disco de freno Hipper Freios HF 21B', 6, 4, 39000, 54600, 'Unidad', 3),
  ] },
  { clave: 'zapatas', nombre: 'Zapatas de freno traseras', variantes: [
    v('FRASLE-ZT120', 'Fras-le', 'Zapatas de freno traseras Fras-le', 4, 2, 36000, 50400, 'Juegos', 3),
    v('BOSCH-ZT455', 'Bosch', 'Zapatas de freno traseras Bosch', 3, 2, 41000, 57400, 'Juegos', 3),
  ] },
  { clave: 'liquidoFrenos', nombre: 'Líquido de frenos DOT4', variantes: [
    v('BOSCH-DOT4-500', 'Bosch', 'Líquido de frenos Bosch DOT4 500 ml', 14, 5, 6800, 9500, 'Unidad', 3),
    v('VALV-DOT4-500', 'Valvoline', 'Líquido de frenos Valvoline DOT4 500 ml', 9, 5, 6200, 8700, 'Unidad', 0),
  ] },
  { clave: 'distribucion', nombre: 'Kit de distribución', variantes: [
    v('GATES-K015578XS', 'Gates', 'Kit de distribución Gates K015578XS (correa + tensor)', 3, 1, 165000, 231000, 'Kit', 2),
    v('DAYCO-KTB410', 'Dayco', 'Kit de distribución Dayco KTB410', 2, 1, 152000, 212800, 'Kit', 2),
    v('SKF-VKMA01250', 'SKF', 'Kit de distribución SKF VKMA 01250', 1, 1, 178000, 249200, 'Kit', 2),
  ] },
  { clave: 'bombaAgua', nombre: 'Bomba de agua', variantes: [
    v('SKF-VKPC81230', 'SKF', 'Bomba de agua SKF VKPC 81230', 3, 1, 62000, 86800, 'Unidad', 2),
    v('DOLZ-V146', 'Dolz', 'Bomba de agua Dolz V146', 2, 1, 54000, 75600, 'Unidad', 2),
  ] },
  { clave: 'refrigerante', nombre: 'Líquido refrigerante', variantes: [
    v('PARAFLU-ORG', 'Paraflu', 'Refrigerante Paraflu orgánico listo para usar', 40, 10, 4800, 6700, 'Litros', 0, true),
    v('VALV-ZEREX', 'Valvoline', 'Refrigerante Valvoline Zerex G05', 18, 10, 5900, 8300, 'Litros', 0, true),
  ] },
  { clave: 'embrague', nombre: 'Kit de embrague', variantes: [
    v('SACHS-3000951', 'Sachs', 'Kit de embrague Sachs 3000 951 (placa, disco y ruleman)', 2, 1, 285000, 399000, 'Kit', 3),
    v('VALEO-826818', 'Valeo', 'Kit de embrague Valeo 826818', 1, 1, 270000, 378000, 'Kit', 3),
    v('LUK-620312', 'LuK', 'Kit de embrague LuK 620 3123 00', 1, 1, 298000, 417200, 'Kit', 3),
  ] },
  { clave: 'bateria', nombre: 'Batería 12V', variantes: [
    v('MOURA-M22GD', 'Moura', 'Batería Moura M22GD 12V 65Ah', 4, 2, 158000, 221200, 'Unidad', 4),
    v('WILLARD-UB620', 'Willard', 'Batería Willard UB 620 12V 65Ah', 3, 2, 149000, 208600, 'Unidad', 4),
    v('BOSCH-S4-70', 'Bosch', 'Batería Bosch S4 12V 70Ah', 0, 1, 175000, 245000, 'Unidad', 4),
  ] },
  { clave: 'amortDel', nombre: 'Amortiguador delantero', variantes: [
    v('MONROE-GM-D', 'Monroe', 'Amortiguador delantero Monroe Gas-Matic', 6, 2, 98000, 137200, 'Unidad', 5),
    v('CORVEN-D-HG', 'Corven', 'Amortiguador delantero Corven Hidrogás', 4, 2, 82000, 114800, 'Unidad', 5),
    v('FRICROT-D', 'Fric-Rot', 'Amortiguador delantero Fric-Rot', 2, 2, 76000, 106400, 'Unidad', 5),
  ] },
  { clave: 'amortTras', nombre: 'Amortiguador trasero', variantes: [
    v('MONROE-GM-T', 'Monroe', 'Amortiguador trasero Monroe Gas-Matic', 4, 2, 79000, 110600, 'Unidad', 5),
    v('CORVEN-T-HG', 'Corven', 'Amortiguador trasero Corven Hidrogás', 4, 2, 66000, 92400, 'Unidad', 5),
  ] },
  { clave: 'bieleta', nombre: 'Bieleta de barra estabilizadora', variantes: [
    v('SADAR-BIEL', 'Sadar', 'Bieleta de barra estabilizadora Sadar', 8, 4, 16500, 23100, 'Unidad', 5),
    v('THOMPSON-BIEL', 'Thompson', 'Bieleta de barra estabilizadora Thompson', 6, 4, 18900, 26500, 'Unidad', 5),
  ] },
  { clave: 'rotula', nombre: 'Rótula de suspensión', variantes: [
    v('SADAR-ROT', 'Sadar', 'Rótula de suspensión inferior Sadar', 4, 2, 22000, 30800, 'Unidad', 5),
  ] },
  { clave: 'correa', nombre: 'Correa poly-V de accesorios', variantes: [
    v('GATES-6PK1070', 'Gates', 'Correa poly-V Gates 6PK1070', 5, 2, 18500, 25900, 'Unidad', 2),
    v('DAYCO-6PK1075', 'Dayco', 'Correa poly-V Dayco 6PK1075', 4, 2, 16800, 23500, 'Unidad', 2),
  ] },
  { clave: 'termostato', nombre: 'Termostato', variantes: [
    v('WAHLER-4256', 'Wahler', 'Termostato Wahler 4256.87D', 3, 1, 24500, 34300, 'Unidad', 2),
  ] },
  { clave: 'sonda', nombre: 'Sonda lambda', variantes: [
    v('BOSCH-LSF4', 'Bosch', 'Sonda lambda Bosch LSF 4.2', 2, 1, 92000, 128800, 'Unidad', 6),
    v('NTK-OZA', 'NTK', 'Sonda lambda NTK OZA659', 1, 1, 86000, 120400, 'Unidad', 6),
  ] },
  { clave: 'lampara', nombre: 'Lámparas H4', variantes: [
    v('PHILIPS-H4', 'Philips', 'Lámpara Philips Vision H4 60/55W', 16, 6, 5200, 7300, 'Unidad', 6),
    v('OSRAM-H4', 'Osram', 'Lámpara Osram Original H4 60/55W', 10, 6, 4900, 6900, 'Unidad', 6),
  ] },
  { clave: 'escobillas', nombre: 'Escobillas limpiaparabrisas', variantes: [
    v('BOSCH-AERO', 'Bosch', 'Escobillas Bosch Aerotwin (par)', 5, 2, 21000, 29400, 'Juegos', 6),
    v('VALEO-FIRST', 'Valeo', 'Escobillas Valeo First (par)', 0, 2, 17500, 24500, 'Juegos', 6, false, false),
  ] },
  { clave: 'gasAire', nombre: 'Gas refrigerante R134a', variantes: [
    v('R134A-GENETRON', 'Genetron', 'Gas refrigerante R134a Genetron', 9.5, 3, 28000, 39200, 'Kilogramos', 6, true),
  ] },
];

const servicios = [
  { clave: 'aceite', nombre: 'Cambio de aceite y filtro', descripcion: 'Drenaje de aceite, cambio de filtro y control de niveles.', precio_base: 28000 },
  { clave: 'serviceCompleto', nombre: 'Service completo', descripcion: 'Aceite, filtros de aceite, aire, combustible y habitáculo, bujías y control general.', precio_base: 75000 },
  { clave: 'revision', nombre: 'Revisión general (checklist 30 puntos)', descripcion: 'Inspección de frenos, suspensión, luces, fluidos, neumáticos y correas.', precio_base: 22000 },
  { clave: 'escaner', nombre: 'Diagnóstico computarizado (escáner)', descripcion: 'Lectura y borrado de códigos de falla con escáner OBD2 y prueba de ruta.', precio_base: 35000 },
  { clave: 'pastillas', nombre: 'Cambio de pastillas de freno delanteras', descripcion: 'Reemplazo de pastillas, limpieza de calipers y prueba de frenado.', precio_base: 38000 },
  { clave: 'discos', nombre: 'Cambio de discos de freno', descripcion: 'Reemplazo de discos delanteros (par).', precio_base: 45000 },
  { clave: 'rectificado', nombre: 'Rectificado de discos de freno', descripcion: 'Rectificado de discos delanteros en torno (par).', precio_base: 32000 },
  { clave: 'zapatas', nombre: 'Cambio de zapatas traseras y regulación', descripcion: 'Reemplazo de zapatas, limpieza de campanas y regulación del freno de mano.', precio_base: 42000 },
  { clave: 'purga', nombre: 'Purga y cambio de líquido de frenos', descripcion: 'Reemplazo completo del líquido de frenos y purga del circuito.', precio_base: 25000 },
  { clave: 'distribucion', nombre: 'Cambio de kit de distribución', descripcion: 'Reemplazo de correa y tensor de distribución con puesta a punto.', precio_base: 165000 },
  { clave: 'bombaAgua', nombre: 'Cambio de bomba de agua', descripcion: 'Reemplazo de bomba de agua y purga del sistema de refrigeración.', precio_base: 60000 },
  { clave: 'embrague', nombre: 'Cambio de embrague', descripcion: 'Desmontaje de caja, reemplazo de kit de embrague y regulación.', precio_base: 210000 },
  { clave: 'bateria', nombre: 'Cambio de batería y prueba de carga', descripcion: 'Reemplazo de batería y control de alternador y burro de arranque.', precio_base: 15000 },
  { clave: 'electrico', nombre: 'Diagnóstico de sistema eléctrico', descripcion: 'Medición de consumos, alternador, masas y cableado.', precio_base: 40000 },
  { clave: 'amortDel', nombre: 'Cambio de amortiguadores delanteros', descripcion: 'Reemplazo del par de amortiguadores delanteros con kit de montaje.', precio_base: 85000 },
  { clave: 'amortTras', nombre: 'Cambio de amortiguadores traseros', descripcion: 'Reemplazo del par de amortiguadores traseros.', precio_base: 65000 },
  { clave: 'alineacion', nombre: 'Alineación y balanceo', descripcion: 'Alineación computarizada y balanceo de las cuatro ruedas.', precio_base: 42000 },
  { clave: 'trenDelantero', nombre: 'Cambio de bieletas y rótulas', descripcion: 'Reemplazo de componentes del tren delantero.', precio_base: 35000 },
  { clave: 'refrigeracion', nombre: 'Servicio de sistema de refrigeración', descripcion: 'Limpieza del circuito, cambio de refrigerante y control de pérdidas.', precio_base: 48000 },
  { clave: 'termostato', nombre: 'Cambio de termostato', descripcion: 'Reemplazo de termostato y purga del sistema.', precio_base: 30000 },
  { clave: 'correa', nombre: 'Cambio de correa de accesorios', descripcion: 'Reemplazo de correa poly-V y control de tensores.', precio_base: 28000 },
  { clave: 'aire', nombre: 'Carga de gas de aire acondicionado', descripcion: 'Vacío, control de pérdidas y carga de gas R134a.', precio_base: 55000 },
  { clave: 'sonda', nombre: 'Cambio de sonda lambda', descripcion: 'Reemplazo de sonda lambda y borrado de códigos de falla.', precio_base: 30000 },
  { clave: 'luces', nombre: 'Cambio de lámparas y regulación de faros', descripcion: 'Reemplazo de lámparas y regulación de altura de faros.', precio_base: 12000 },
  { clave: 'manoObra', nombre: 'Mano de obra por hora', descripcion: 'Hora de taller para trabajos no tabulados.', precio_base: 32000 },
  { clave: 'escobillas', nombre: 'Cambio de escobillas', descripcion: 'Reemplazo de escobillas limpiaparabrisas.', precio_base: 6000 },
  { clave: 'inyectores', nombre: 'Limpieza de inyectores por ultrasonido', descripcion: 'Servicio discontinuado: se deriva a taller especializado.', precio_base: 65000, activo: false },
];

// Trabajos típicos: motivo del cliente, diagnóstico del taller, servicios y repuestos.
// repuestos: [grupo, cantidad]. dias: duración del trabajo una vez iniciado.
const trabajos = [
  { peso: 22, motivos: ['Service de los 10.000 km', 'Cambio de aceite', 'Le toca el service, viene por cambio de aceite y filtros'],
    diagnosticos: ['Se realiza service programado. Aceite en nivel mínimo y oscuro. Resto de los fluidos en orden.', 'Service por kilometraje. Sin pérdidas visibles. Se recomienda revisar pastillas en el próximo service.'],
    servicios: ['aceite', 'revision'], repuestos: [['aceite', 4], ['filtroAceite', 1], ['filtroAire', 1]], dias: [0, 0] },
  { peso: 10, motivos: ['Service completo de los 40.000 km', 'Service anual completo', 'Viaja a la costa y quiere hacer service completo'],
    diagnosticos: ['Service completo según plan del fabricante. Bujías con desgaste normal. Filtro de habitáculo saturado.', 'Se cambian filtros y bujías. Se detecta leve juego en bieleta derecha, se informa al cliente.'],
    servicios: ['serviceCompleto'], repuestos: [['aceiteSint', 4], ['filtroAceite', 1], ['filtroAire', 1], ['filtroNafta', 1], ['filtroHabitaculo', 1], ['bujia', 4]], dias: [0, 1] },
  { peso: 5, motivos: ['Service de camioneta diésel', 'Cambio de aceite y filtros a la Hilux'],
    diagnosticos: ['Service de motor diésel. Filtro de gasoil con agua decantada. Se purga el sistema.', 'Service programado diésel. Correa de accesorios con fisuras, se sugiere cambio en próxima visita.'],
    servicios: ['aceite', 'revision'], repuestos: [['aceiteDiesel', 7], ['filtroAceite', 1], ['filtroGasoil', 1], ['filtroAire', 1]], dias: [0, 1], diesel: true },
  { peso: 14, motivos: ['Ruido al frenar', 'Chilla el freno delantero', 'Vibra el volante al frenar en ruta'],
    diagnosticos: ['Pastillas delanteras al límite de desgaste. Discos con espesor dentro de tolerancia, se rectifican.', 'Pastillas cristalizadas y discos alabeados. Se reemplazan discos y pastillas.'],
    servicios: ['pastillas', 'rectificado'], repuestos: [['pastillas', 1], ['liquidoFrenos', 1]], alternativa: { servicios: ['pastillas', 'discos', 'purga'], repuestos: [['pastillas', 1], ['discos', 2], ['liquidoFrenos', 2]] }, dias: [0, 1] },
  { peso: 5, motivos: ['El freno de mano no sostiene', 'Ruido en las ruedas traseras al frenar'],
    diagnosticos: ['Zapatas traseras gastadas y campanas con rebaba. Se reemplazan zapatas y se regula freno de mano.'],
    servicios: ['zapatas'], repuestos: [['zapatas', 1]], dias: [0, 1] },
  { peso: 7, motivos: ['Cambio de distribución por kilometraje', 'Le toca la correa de distribución (60.000 km)'],
    diagnosticos: ['Correa de distribución con fisuras y tensor con juego. Bomba de agua con pérdida leve: se cambia en conjunto.', 'Distribución por kilometraje. Se reemplaza kit completo y bomba de agua preventiva.'],
    servicios: ['distribucion', 'bombaAgua'], repuestos: [['distribucion', 1], ['bombaAgua', 1], ['refrigerante', 5]], dias: [1, 2] },
  { peso: 4, motivos: ['Patina el embrague', 'Cuesta pasar los cambios y el pedal está duro'],
    diagnosticos: ['Disco de embrague al límite y placa con marcas de recalentamiento. Se reemplaza kit completo.', 'Embrague patina en 4ta y 5ta. Ruleman con ruido. Se cambia kit de embrague.'],
    servicios: ['embrague'], repuestos: [['embrague', 1]], dias: [1, 3] },
  { peso: 7, motivos: ['No arranca a la mañana', 'Se quedó sin batería dos veces esta semana'],
    diagnosticos: ['Batería con celda en corto (4 años de uso). Alternador carga correctamente (14,2 V).', 'Batería sulfatada. Se verifica consumo en reposo dentro de lo normal.'],
    servicios: ['bateria', 'electrico'], repuestos: [['bateria', 1]], dias: [0, 0] },
  { peso: 6, motivos: ['Golpea el tren delantero en los pozos', 'Ruido en la suspensión delantera', 'El auto rebota mucho en ruta'],
    diagnosticos: ['Amortiguadores delanteros sin carga y bieletas con juego. Se reemplazan y se alinea.', 'Pérdida de aceite en amortiguador delantero izquierdo. Se cambia el par y se realiza alineación.'],
    servicios: ['amortDel', 'trenDelantero', 'alineacion'], repuestos: [['amortDel', 2], ['bieleta', 2]], dias: [1, 2] },
  { peso: 3, motivos: ['La parte trasera rebota al pasar lomos de burro'],
    diagnosticos: ['Amortiguadores traseros vencidos. Se reemplazan ambos.'],
    servicios: ['amortTras'], repuestos: [['amortTras', 2]], dias: [0, 1] },
  { peso: 6, motivos: ['Se calienta el motor en el tránsito', 'Pierde agua y sube la temperatura'],
    diagnosticos: ['Termostato trabado cerrado. Refrigerante contaminado. Se cambia termostato y se limpia el circuito.', 'Termostato defectuoso y refrigerante degradado. Se reemplazan y se controla electroventilador.'],
    servicios: ['termostato', 'refrigeracion'], repuestos: [['termostato', 1], ['refrigerante', 5]], dias: [0, 1] },
  { peso: 6, motivos: ['Se prendió la luz de check engine', 'Falla el motor en ralentí y consume más nafta'],
    diagnosticos: ['Escáner indica P0134 (sonda lambda sin actividad). Se reemplaza sonda y se borran códigos.', 'Código P0171 por sonda lambda degradada. Se cambia la sonda y se realiza prueba de ruta.'],
    servicios: ['escaner', 'sonda'], repuestos: [['sonda', 1]], dias: [0, 1] },
  { peso: 5, motivos: ['El aire acondicionado no enfría', 'Preparar el aire para el verano'],
    diagnosticos: ['Sistema con baja presión de gas. Sin pérdidas detectadas con tinta UV. Se recarga gas.', 'Carga de gas y cambio de filtro de habitáculo obstruido.'],
    servicios: ['aire'], repuestos: [['gasAire', 0.8], ['filtroHabitaculo', 1]], dias: [0, 0] },
  { peso: 6, motivos: ['El auto tira hacia la derecha', 'Vibra el volante a 100 km/h', 'Cambió las cubiertas y quiere alinear'],
    diagnosticos: ['Convergencia fuera de tolerancia. Se alinea y balancea.', 'Desbalanceo en rueda delantera izquierda. Se alinea y balancea las cuatro ruedas.'],
    servicios: ['alineacion'], repuestos: [], dias: [0, 0] },
  { peso: 4, motivos: ['Chilla la correa al arrancar', 'Ruido en el motor al prender el aire'],
    diagnosticos: ['Correa de accesorios cristalizada y con fisuras. Se reemplaza.'],
    servicios: ['correa'], repuestos: [['correa', 1]], dias: [0, 0] },
  { peso: 3, motivos: ['Luz baja quemada y no pasa la VTV', 'Preparar el auto para la VTV'],
    diagnosticos: ['Lámparas de luz baja quemadas y faros desregulados. Escobillas resecas.', 'Se reemplazan lámparas H4 y se regulan faros para VTV.'],
    servicios: ['luces', 'revision'], repuestos: [['lampara', 2]], dias: [0, 0] },
  { peso: 3, motivos: ['Ruido extraño debajo del auto', 'Golpeteo en la parte delantera al girar'],
    diagnosticos: ['Rótula inferior derecha con juego. Se reemplaza y se alinea.', 'Bieletas de barra estabilizadora rotas. Se cambian ambas.'],
    servicios: ['trenDelantero', 'alineacion'], repuestos: [['rotula', 1], ['bieleta', 2]], dias: [0, 1] },
];

const nombres = ['Juan', 'María', 'Carlos', 'Lucía', 'Martín', 'Sofía', 'Diego', 'Valeria', 'Pablo', 'Florencia', 'Javier', 'Carolina', 'Sebastián', 'Gabriela', 'Nicolás', 'Paula', 'Federico', 'Romina', 'Gustavo', 'Natalia', 'Matías', 'Andrea', 'Hernán', 'Silvina', 'Leandro', 'Mariela', 'Facundo', 'Daniela', 'Rodrigo', 'Verónica', 'Ezequiel', 'Laura', 'Agustín', 'Cecilia', 'Marcelo', 'Julieta', 'Ricardo', 'Analía', 'Emiliano', 'Patricia', 'Ramiro', 'Soledad', 'Fernando', 'Mónica', 'Tomás', 'Graciela', 'Alejandro', 'Belén'];
const apellidos = ['González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'García', 'Pérez', 'Sánchez', 'Romero', 'Sosa', 'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Benítez', 'Acosta', 'Medina', 'Herrera', 'Suárez', 'Aguirre', 'Giménez', 'Gutiérrez', 'Pereyra', 'Molina', 'Castro', 'Ortiz', 'Ríos', 'Bustos', 'Ledesma', 'Vera', 'Ferreyra', 'Moyano', 'Peralta', 'Quiroga', 'Cabrera', 'Luna', 'Ojeda', 'Paz', 'Carranza', 'Videla', 'Bazán', 'Olmedo', 'Heredia', 'Funes', 'Vaca', 'Arce', 'Tissera'];

// [marca, modelo, años posibles, diésel]
const modelos = [
  ['Fiat', 'Cronos', [2019, 2025]], ['Fiat', 'Palio', [2008, 2016]], ['Fiat', 'Siena', [2010, 2017]], ['Fiat', 'Argo', [2018, 2024]], ['Fiat', 'Strada', [2014, 2025]], ['Fiat', 'Uno', [2011, 2020]],
  ['Volkswagen', 'Gol Trend', [2009, 2022]], ['Volkswagen', 'Polo', [2018, 2025]], ['Volkswagen', 'Amarok', [2012, 2024], true], ['Volkswagen', 'Suran', [2008, 2018]], ['Volkswagen', 'Vento', [2010, 2019]],
  ['Peugeot', '208', [2013, 2025]], ['Peugeot', '207 Compact', [2009, 2016]], ['Peugeot', '308', [2012, 2021]], ['Peugeot', 'Partner', [2010, 2023], true],
  ['Renault', 'Sandero', [2010, 2024]], ['Renault', 'Logan', [2011, 2023]], ['Renault', 'Kangoo', [2009, 2024], true], ['Renault', 'Duster', [2012, 2024]], ['Renault', 'Clio', [2007, 2016]],
  ['Chevrolet', 'Onix', [2013, 2025]], ['Chevrolet', 'Corsa Classic', [2007, 2016]], ['Chevrolet', 'Prisma', [2013, 2019]], ['Chevrolet', 'S10', [2012, 2024], true], ['Chevrolet', 'Cruze', [2016, 2023]],
  ['Ford', 'Ka', [2015, 2021]], ['Ford', 'Fiesta', [2011, 2019]], ['Ford', 'EcoSport', [2013, 2022]], ['Ford', 'Ranger', [2012, 2025], true], ['Ford', 'Focus', [2009, 2019]],
  ['Toyota', 'Etios', [2014, 2022]], ['Toyota', 'Corolla', [2010, 2025]], ['Toyota', 'Hilux', [2010, 2025], true], ['Toyota', 'Yaris', [2018, 2025]],
  ['Citroën', 'C3', [2010, 2024]], ['Citroën', 'Berlingo', [2010, 2022], true], ['Nissan', 'Versa', [2016, 2024]], ['Nissan', 'Frontier', [2016, 2024], true], ['Honda', 'Fit', [2009, 2018]],
];
const colores = ['Blanco', 'Gris plata', 'Negro', 'Rojo', 'Gris oscuro', 'Azul', 'Blanco', 'Gris plata', 'Bordó', 'Beige', 'Verde oscuro', 'Champagne'];

const estadosVisuales = [
  'Sin daños visibles.', 'Sin daños visibles.', 'Sin daños visibles.', 'Rayón leve en paragolpes trasero.', 'Bollo pequeño en puerta del acompañante.',
  'Óptica delantera derecha opaca.', 'Parabrisas con piedrazo sin fisura.', 'Llanta delantera izquierda raspada.', 'Pintura del capot con sol.', 'Espejo izquierdo con carcasa rota.',
  'Interior sucio, se deja constancia.', 'Rayones varios en lateral derecho.',
];

const observacionesOt = [
  null, null, null, null, 'Cliente solicita aviso por WhatsApp antes de cambiar piezas no presupuestadas.', 'Retira el vehículo después de las 17 h.',
  'Cliente deja llave de rueda y auxilio en el baúl.', 'Guardar las piezas reemplazadas para mostrar al cliente.', 'Trabajo prioritario: el cliente viaja el fin de semana.',
];

const motivosEspera = ['Esperando repuesto del proveedor.', 'A la espera de autorización del cliente por trabajo adicional.', 'Pieza en rectificadora.', 'Esperando confirmación de pago de seña.'];
const motivosRechazo = ['El cliente considera alto el presupuesto.', 'El cliente decide hacer el trabajo en otro taller.', 'El cliente posterga el trabajo para el mes próximo.'];
const motivosCancelacion = ['El cliente retiró el vehículo sin realizar el trabajo.', 'Repuesto discontinuado y sin reemplazo disponible; se cancela a pedido del cliente.', 'El cliente decidió vender el vehículo.'];
const cierres = ['Trabajo finalizado y vehículo entregado al cliente.', 'Se entrega el vehículo con prueba de ruta realizada.', 'Entregado. Se recomienda volver en 10.000 km.', 'Trabajo terminado, el cliente retira conforme.'];

module.exports = {
  proveedores, grupos, servicios, trabajos, nombres, apellidos, modelos, colores,
  estadosVisuales, observacionesOt, motivosEspera, motivosRechazo, motivosCancelacion, cierres,
};
