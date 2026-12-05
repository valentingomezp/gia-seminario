// Carga datos de demostración realistas (~10 meses de actividad del taller) en la base
// configurada en backend/.env. Es determinística (semilla fija) y relativa a la fecha actual,
// de modo que siempre hay trabajos abiertos "de hoy" y presupuestos vigentes.
//
// Uso:
//   node scripts/cargarDatosDemo.js            -> solo carga si la base está vacía
//   node scripts/cargarDatosDemo.js --reset    -> VACÍA todas las tablas del taller y recarga
//
// Respeta las reglas del sistema: transiciones válidas de OT, un ingreso/OT abierto por vehículo,
// kilometraje creciente, stock descontado solo en OT finalizadas e historial de precios coherente.
const crypto = require('node:crypto');
const D = require('./datos/datosDemo');

const SEMILLA = 20261111;
const TABLAS = ['historial_estados_ot', 'detalle_ot_repuestos', 'detalle_ot_servicios', 'ordenes_trabajo',
  'detalle_repuestos_insumos', 'detalle_servicios', 'presupuestos', 'estados', 'solicitudes_incremento_stock',
  'historial_precios_repuestos', 'repuestos_insumos', 'repuestos_generales', 'servicios', 'vehiculos', 'clientes',
  'proveedores', 'configuracion_precios'];

// ---------- utilidades ----------
let estado = SEMILLA;
const rnd = () => { estado = (estado + 0x6D2B79F5) | 0; let t = estado; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const elegir = (lista) => lista[Math.floor(rnd() * lista.length)];
const prob = (p) => rnd() < p;
const ponderado = (lista) => { const total = lista.reduce((s, x) => s + x.peso, 0); let r = rnd() * total; for (const x of lista) { r -= x.peso; if (r <= 0) return x; } return lista[lista.length - 1]; };
const r2 = (n) => Math.round(n * 100) / 100;
const r10 = (n) => Math.round(n / 10) * 10;
const r100 = (n) => Math.round(n / 100) * 100;
const HORA = 3600e3, DIA = 24 * HORA;
const AHORA = new Date();
const sumar = (fecha, ms) => new Date(fecha.getTime() + ms);
const habil = (fecha, hMin = 8, hMax = 18) => { // ubica la fecha en horario de taller (lun-sáb)
  const f = new Date(fecha); if (f.getDay() === 0) f.setDate(f.getDate() + 1);
  f.setHours(entre(hMin, hMax - 1), elegir([0, 10, 15, 20, 30, 40, 45, 50]), 0, 0); return f;
};
const despues = (fecha, minH, maxH) => { // avanza horas de trabajo, respetando el horario
  let f = sumar(fecha, (minH + rnd() * (maxH - minH)) * HORA);
  if (f.getHours() >= 19 || f.getHours() < 8 || f.getDay() === 0) { f = sumar(f, DIA); f = habil(f, 8, 11); }
  return f;
};
const minimo = (a, b) => (a < b ? a : b);

// Actualizaciones de precios (inflación): hace ~8, ~5 y ~2 meses.
const ACTUALIZACIONES = [250, 160, 70].map((d) => habil(sumar(AHORA, -d * DIA), 9, 11));
const FACTORES_SERVICIOS = [1.09, 1.11, 1.07];
const factorServicio = (fecha) => ACTUALIZACIONES.reduce((f, u, i) => (u > fecha ? f * FACTORES_SERVICIOS[i] : f), 1);

// ---------- construcción del dataset ----------
const construir = () => {
  const ts = (fecha) => ({ created_at: fecha, updated_at: fecha });
  const inicioDatos = sumar(AHORA, -320 * DIA);
  const datos = {};

  datos.configuracion_precios = [{ id: 1, porcentaje_recargo: 40 }];
  datos.proveedores = D.proveedores.map((p) => ({ activo: true, ...p, ...ts(inicioDatos) }));

  // Repuestos generales, variantes e historial de precios
  datos.repuestos_generales = [];
  datos.repuestos_insumos = [];
  datos.historial_precios_repuestos = [];
  const porGrupo = new Map();
  const preciosArticulo = new Map(); // codigo -> [{desde, costo, venta}]
  D.grupos.forEach((g, i) => {
    const id = i + 1;
    datos.repuestos_generales.push({ id, nombre: g.nombre, activo: true, ...ts(inicioDatos) });
    porGrupo.set(g.clave, g.variantes);
    for (const a of g.variantes) {
      // Se reconstruye hacia atrás desde el precio vigente: c[3] es el actual, c[k] rige antes de ACTUALIZACIONES[k].
      const factores = ACTUALIZACIONES.map(() => (prob(0.8) ? 1.05 + rnd() * 0.07 : 1));
      const c = [], ve = [];
      c[3] = a.precio_costo_unidad; ve[3] = a.precio_venta_unidad;
      for (let k = 2; k >= 0; k -= 1) {
        c[k] = factores[k] === 1 ? c[k + 1] : r10(c[k + 1] / factores[k]);
        ve[k] = factores[k] === 1 ? ve[k + 1] : Math.max(c[k], r10(ve[k + 1] / factores[k]));
        if (factores[k] !== 1) {
          datos.historial_precios_repuestos.push({ codigo: a.codigo, cuit_proveedor: a.cuit_proveedor, costo_anterior: c[k], costo_nuevo: c[k + 1], venta_anterior: ve[k], venta_nueva: ve[k + 1], fecha_actualizacion: ACTUALIZACIONES[k] });
        }
      }
      preciosArticulo.set(a.codigo, c.map((costo, k) => ({ desde: k === 0 ? new Date(0) : ACTUALIZACIONES[k - 1], costo, venta: ve[k] })));
      const ultima = datos.historial_precios_repuestos.filter((h) => h.codigo === a.codigo).map((h) => h.fecha_actualizacion).sort((x, y) => y - x)[0] || null;
      datos.repuestos_insumos.push({ ...a, repuesto_general_id: id, fecha_actualizacion_precios: ultima, ...ts(inicioDatos), updated_at: ultima || inicioDatos });
    }
  });
  datos.historial_precios_repuestos.sort((x, y) => x.fecha_actualizacion - y.fecha_actualizacion).forEach((h, i) => { h.id = i + 1; });
  const ventaEn = (codigo, fecha) => { let v = null; for (const t of preciosArticulo.get(codigo)) if (t.desde <= fecha) v = t.venta; return v; };
  const articulo = new Map(datos.repuestos_insumos.map((a) => [a.codigo, a]));

  datos.servicios = D.servicios.map((s, i) => ({ id: i + 1, nombre: s.nombre, descripcion: s.descripcion, precio_base: s.precio_base, activo: s.activo !== false, ...ts(inicioDatos), updated_at: ACTUALIZACIONES[2] }));
  const servicio = new Map(D.servicios.map((s, i) => [s.clave, datos.servicios[i]]));

  // Estados
  const nombresEstados = [['Pendiente', 'Presupuesto'], ['Aprobado', 'Presupuesto'], ['Rechazado', 'Presupuesto'], ['Vencido', 'Presupuesto'],
    ['Pendiente', 'OrdenTrabajo'], ['En proceso', 'OrdenTrabajo'], ['En espera', 'OrdenTrabajo'], ['Finalizada', 'OrdenTrabajo'], ['Cancelada', 'OrdenTrabajo']];
  datos.estados = nombresEstados.map(([nombre, ambito], i) => ({ id: i + 1, nombre, ambito, descripcion: nombre, ...ts(inicioDatos) }));
  const E = (nombre, ambito) => datos.estados.find((e) => e.nombre === nombre && e.ambito === ambito).id;
  const EP = (n) => E(n, 'Presupuesto'), EO = (n) => E(n, 'OrdenTrabajo');

  // Clientes
  datos.clientes = [];
  const usados = new Set();
  const dnis = new Set();
  for (let i = 0; i < 46; i += 1) {
    let nombre, apellido;
    do { nombre = elegir(D.nombres); apellido = elegir(D.apellidos); } while (usados.has(nombre + apellido));
    usados.add(nombre + apellido);
    let documento; do { documento = String(entre(14, 44) * 1e6 + entre(0, 999999)); } while (dnis.has(documento)); dnis.add(documento);
    const plano = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const email = elegir([`${plano(nombre)}.${plano(apellido)}`, `${plano(nombre)[0]}${plano(apellido)}${entre(70, 99)}`, `${plano(apellido)}.${plano(nombre)}${entre(1, 9)}`]) + '@example.com';
    // Dominio reservado (RFC 2606): con el envío de correos (SCRUM-158) activo, ningún mensaje de la demo
    // puede llegarle a una persona real. Se sigue sorteando un valor para no alterar el resto de los datos.
    elegir([0, 0, 0, 0, 0]);
    const alta = sumar(inicioDatos, entre(0, 60) * DIA);
    datos.clientes.push({ id: i + 1, nombre, apellido, documento, telefono: `351 ${entre(150, 699)}-${String(entre(0, 9999)).padStart(4, '0')}`, email, activo: true, ...ts(alta) });
  }

  // Vehículos (algunos clientes tienen dos)
  datos.vehiculos = [];
  const patentes = new Set();
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const patente = (anio) => {
    let p;
    do {
      if (anio <= 2016) { const ini = L[Math.min(15, Math.max(5, anio - 2004))]; p = ini + L[entre(0, 25)] + L[entre(0, 25)] + String(entre(100, 999)); }
      else { const seg = L[Math.min(8, Math.max(0, anio - 2017))]; p = 'A' + seg + String(entre(100, 999)) + L[entre(0, 25)] + L[entre(0, 25)]; }
    } while (patentes.has(p));
    patentes.add(p); return p;
  };
  datos.clientes.forEach((c) => {
    const cantidad = prob(0.25) ? 2 : 1;
    for (let k = 0; k < cantidad; k += 1) {
      const [marca, modelo, [a1, a2], diesel] = elegir(D.modelos);
      const anio = entre(a1, a2);
      datos.vehiculos.push({ id: datos.vehiculos.length + 1, patente: patente(anio), marca, modelo, anio, color: elegir(D.colores), activo: true, cliente_id: c.id, ...ts(c.created_at), _diesel: Boolean(diesel), _km: Math.max(3000, (2026 - anio) * entre(9000, 15000) + entre(0, 5000)) });
    }
  });

  // Visitas por vehículo
  const visitas = [];
  const ultimoAbierto = sumar(AHORA, -16 * DIA); // las visitas cerradas terminan antes de hoy
  datos.vehiculos.forEach((veh) => {
    const n = ponderado([{ v: 1, peso: 30 }, { v: 2, peso: 35 }, { v: 3, peso: 22 }, { v: 4, peso: 10 }, { v: 5, peso: 3 }]).v;
    const fechas = Array.from({ length: n }, () => sumar(inicioDatos, rnd() * (ultimoAbierto - inicioDatos))).sort((a, b) => a - b);
    let previa = null;
    for (const f of fechas) {
      if (previa && f - previa < 25 * DIA) continue;
      if (f < sumar(new Date(veh.created_at), DIA)) continue;
      visitas.push({ veh, fecha: habil(f, 8, 12), escenario: 'cerrada' }); previa = f;
    }
  });

  // Trabajos abiertos al día de hoy (uno por vehículo, en vehículos sin visita reciente)
  const escenarios = ['revision', 'revision', 'revision', 'diagnosticado', 'diagnosticado', 'presupuestado', 'presupuestado', 'presupuestado', 'presupuestado',
    'aprobado', 'aprobado', 'otPendiente', 'otPendiente', 'otProceso', 'otProceso', 'otProceso', 'otProceso', 'otEspera', 'otEspera'];
  const candidatos = datos.vehiculos.filter((veh) => !visitas.some((x) => x.veh === veh && x.fecha > sumar(AHORA, -40 * DIA)));
  for (const esc of escenarios) {
    const veh = candidatos.splice(Math.floor(rnd() * candidatos.length), 1)[0];
    const atras = { revision: [0, 1], diagnosticado: [1, 2], presupuestado: [1, 6], aprobado: [1, 3], otPendiente: [2, 4], otProceso: [3, 8], otEspera: [5, 10] }[esc];
    let fecha = habil(sumar(AHORA, -entre(atras[0], atras[1]) * DIA), 8, 11);
    if (fecha > sumar(AHORA, -HORA)) fecha = sumar(AHORA, -2 * HORA);
    visitas.push({ veh, fecha, escenario: esc });
  }
  // Un vehículo vendido y un cliente dado de baja: solo con visitas antiguas y sin trabajos abiertos
  const soloAntiguas = (vehs) => vehs.length && vehs.every((veh) => visitas.some((x) => x.veh === veh) && visitas.filter((x) => x.veh === veh).every((x) => x.escenario === 'cerrada' && x.fecha < sumar(AHORA, -150 * DIA)));
  const clienteBaja = datos.clientes.find((c) => soloAntiguas(datos.vehiculos.filter((veh) => veh.cliente_id === c.id)));
  if (clienteBaja) {
    clienteBaja.activo = false; clienteBaja.updated_at = sumar(AHORA, -90 * DIA);
    datos.vehiculos.filter((veh) => veh.cliente_id === clienteBaja.id).forEach((veh) => { veh.activo = false; veh.updated_at = clienteBaja.updated_at; });
  }
  const baja = datos.vehiculos.find((veh) => veh.activo && soloAntiguas([veh]) && datos.vehiculos.filter((x) => x.cliente_id === veh.cliente_id).length > 1);
  if (baja) { baja.activo = false; baja.updated_at = sumar(AHORA, -100 * DIA); }

  visitas.sort((a, b) => a.fecha - b.fecha);

  datos.presupuestos = []; datos.detalle_servicios = []; datos.detalle_repuestos_insumos = [];
  datos.ordenes_trabajo = []; datos.detalle_ot_servicios = []; datos.detalle_ot_repuestos = []; datos.historial_estados_ot = [];
  const ultimoKm = new Map();
  const pendiente = new Map(); // codigo -> cantidad comprometida en trabajos abiertos

  const elegirVariante = (clave, abierto) => {
    const vs = porGrupo.get(clave).filter((x) => x.activo && (!abierto || x.stock_actual >= x.stock_minimo && x.stock_actual > 0));
    return elegir(vs.length ? vs : porGrupo.get(clave).filter((x) => x.activo));
  };

  for (const vis of visitas) {
    const { veh } = vis;
    const abierto = vis.escenario !== 'cerrada';
    let trabajo; do { trabajo = ponderado(D.trabajos); } while (Boolean(trabajo.diesel) !== veh._diesel && trabajo.diesel);
    if (veh._diesel && (trabajo.servicios.includes('aceite') || trabajo.servicios.includes('serviceCompleto') || trabajo.servicios.includes('sonda'))) trabajo = D.trabajos.find((t) => t.diesel);
    const plan = trabajo.alternativa && prob(0.4) ? { ...trabajo, ...trabajo.alternativa } : trabajo;

    const km = (ultimoKm.get(veh.id) ?? veh._km) + entre(1500, 9000);
    ultimoKm.set(veh.id, km);
    const t0 = vis.fecha;
    const p = {
      id: 0, cliente_id: veh.cliente_id, vehiculo_id: veh.id, estado_id: EP('Pendiente'), motivo: elegir(trabajo.motivos), diagnostico: null,
      fecha_hora_inicio: t0, fecha_vigencia: null, kilometraje: km, nivel_combustible: elegir(['Reserva', '1/4', '1/4', '1/2', '1/2', '3/4', 'Lleno']),
      estado_visual: elegir(D.estadosVisuales), ...ts(t0),
    };
    datos.presupuestos.push(p);
    if (vis.escenario === 'revision') continue;

    const tDiag = minimo(despues(t0, 1, 5), sumar(AHORA, -HORA));
    p.diagnostico = elegir(trabajo.diagnosticos); p.updated_at = tDiag;
    if (vis.escenario === 'diagnosticado') continue;

    // Presupuesto emitido
    p.fecha_vigencia = sumar(tDiag, 10 * DIA);
    const lineasS = plan.servicios.map((clave, i) => {
      const s = servicio.get(clave);
      const precio = r100(s.precio_base / factorServicio(tDiag));
      const recargo = prob(0.1) ? -10 : prob(0.04) ? 10 : 0;
      return { numero_item: i + 1, servicio_id: s.id, nombre: s.nombre, cantidad: 1, precio_unitario_historico: precio, recargo_descuento: recargo, subtotal: r2(precio * (1 + recargo / 100)) };
    });
    if (prob(0.12)) { // a veces se suma una hora de taller
      const s = servicio.get('manoObra'); const precio = r100(s.precio_base / factorServicio(tDiag)); const h = entre(1, 2);
      lineasS.push({ numero_item: lineasS.length + 1, servicio_id: s.id, nombre: s.nombre, cantidad: h, precio_unitario_historico: precio, recargo_descuento: 0, subtotal: r2(precio * h) });
    }
    const lineasR = plan.repuestos.map(([clave, cant], i) => {
      const a = elegirVariante(clave, abierto);
      const precio = ventaEn(a.codigo, tDiag);
      return { numero_item: i + 1, codigo_repuesto: a.codigo, cuit_proveedor: a.cuit_proveedor, descripcion: a.descripcion, cantidad: cant, precio_unitario_historico: precio, subtotal: r2(precio * cant) };
    });
    lineasS.forEach((l) => datos.detalle_servicios.push({ ...l, _p: p, ...ts(tDiag) }));
    lineasR.forEach((l) => datos.detalle_repuestos_insumos.push({ ...l, _p: p, ...ts(tDiag) }));
    if (vis.escenario === 'presupuestado') { lineasR.forEach((l) => pendiente.set(l.codigo_repuesto, (pendiente.get(l.codigo_repuesto) || 0) + l.cantidad)); continue; }

    // Resultado del presupuesto (visitas cerradas)
    if (!abierto) {
      const r = rnd();
      if (r < 0.08) { p.estado_id = EP('Rechazado'); p.updated_at = despues(tDiag, 4, 40); continue; }
      if (r < 0.15) { p.estado_id = EP('Vencido'); p.updated_at = p.fecha_vigencia; continue; }
    }
    p.estado_id = EP('Aprobado');
    const tAprob = minimo(despues(tDiag, 0.5, abierto ? 4 : 30), sumar(AHORA, -HORA));
    p.updated_at = tAprob;
    if (vis.escenario === 'aprobado') { lineasR.forEach((l) => pendiente.set(l.codigo_repuesto, (pendiente.get(l.codigo_repuesto) || 0) + l.cantidad)); continue; }

    // Orden de trabajo
    const tGen = minimo(sumar(tAprob, entre(5, 40) * 60e3), sumar(AHORA, -50 * 60e3));
    const ot = { id: 0, _p: p, cliente_id: p.cliente_id, vehiculo_id: veh.id, estado_id: EO('Pendiente'), observaciones: elegir(D.observacionesOt), fecha_generacion: tGen, fecha_inicio_trabajo: null, fecha_cierre: null, fecha_entrega: null, stock_devuelto: false, ...ts(tGen) };
    datos.ordenes_trabajo.push(ot);
    const hist = [];
    const pasar = (de, a, fecha, observacion = null) => { hist.push({ _ot: ot, estado_anterior_id: de && EO(de), estado_nuevo_id: EO(a), fecha_hora: fecha, observacion, ...ts(fecha) }); ot.estado_id = EO(a); ot.updated_at = fecha; };
    pasar(null, 'Pendiente', tGen, null); // la observación con el número de presupuesto se completa al numerar
    const lineasOtS = lineasS.map((l) => ({ ...l, _ot: ot, es_adicional: false, solicitud_id: null, ...ts(tGen) }));
    const lineasOtR = lineasR.map((l) => ({ ...l, _ot: ot, es_adicional: false, solicitud_id: null, stock_descontado: false, ...ts(tGen) }));

    let cursor = tGen;
    const limite = sumar(AHORA, -20 * 60e3);
    const finalizar = !abierto && prob(0.94);
    if (vis.escenario === 'otPendiente' || (!abierto && !finalizar && prob(0.5))) {
      if (!abierto) pasar('Pendiente', 'Cancelada', despues(cursor, 4, 48), elegir(D.motivosCancelacion));
    } else {
      cursor = minimo(despues(cursor, 0.5, 20), limite); ot.fecha_inicio_trabajo = cursor;
      pasar('Pendiente', 'En proceso', cursor, prob(0.3) ? 'Se ingresa el vehículo al box.' : null);
      const conEspera = vis.escenario === 'otEspera' || (!abierto && prob(0.18));
      // Adicional durante el trabajo
      if (vis.escenario === 'otProceso' ? prob(0.5) : (!abierto && prob(0.2))) {
        const tAd = minimo(despues(cursor, 1, 6), limite);
        if (prob(0.5)) {
          const s = servicio.get(elegir(['alineacion', 'purga', 'correa', 'luces', 'manoObra', 'escobillas']));
          const precio = r100(s.precio_base / factorServicio(tAd));
          lineasOtS.push({ numero_item: lineasOtS.length + 1, servicio_id: s.id, nombre: s.nombre, cantidad: 1, precio_unitario_historico: precio, recargo_descuento: 0, subtotal: precio, _ot: ot, es_adicional: true, solicitud_id: crypto.randomUUID(), ...ts(tAd) });
        } else {
          const [clave, cant] = elegir([['lampara', 2], ['liquidoFrenos', 1], ['escobillas', 1], ['bieleta', 2], ['refrigerante', 2], ['filtroHabitaculo', 1]]);
          const a = elegirVariante(clave, true);
          const precio = ventaEn(a.codigo, tAd);
          lineasOtR.push({ numero_item: lineasOtR.length + 1, codigo_repuesto: a.codigo, cuit_proveedor: a.cuit_proveedor, descripcion: a.descripcion, cantidad: cant, precio_unitario_historico: precio, subtotal: r2(precio * cant), _ot: ot, es_adicional: true, solicitud_id: crypto.randomUUID(), stock_descontado: false, ...ts(tAd) });
        }
      }
      if (conEspera) {
        cursor = minimo(despues(cursor, 1, 6), limite);
        pasar('En proceso', 'En espera', cursor, elegir(D.motivosEspera));
        if (!abierto) {
          if (!finalizar) { pasar('En espera', 'Cancelada', despues(cursor, 24, 96), elegir(D.motivosCancelacion)); }
          else { cursor = despues(cursor, 24, 96); pasar('En espera', 'En proceso', cursor, 'Llegó el repuesto, se retoma el trabajo.'); }
        }
      }
      if (!abierto && finalizar) {
        const [d1, d2] = trabajo.dias;
        cursor = despues(cursor, 2 + entre(d1, d2) * 24, 6 + entre(d1, d2) * 24);
        pasar('En proceso', 'Finalizada', cursor, elegir(D.cierres));
        ot.fecha_entrega = cursor;
        lineasOtR.forEach((l) => { l.stock_descontado = true; });
      } else if (!abierto && !finalizar && ot.estado_id === EO('En proceso')) {
        pasar('En proceso', 'Cancelada', despues(cursor, 4, 48), elegir(D.motivosCancelacion));
      }
    }
    if (ot.estado_id === EO('Finalizada') || ot.estado_id === EO('Cancelada')) ot.fecha_cierre = hist[hist.length - 1].fecha_hora;
    if (abierto) lineasOtR.forEach((l) => pendiente.set(l.codigo_repuesto, (pendiente.get(l.codigo_repuesto) || 0) + l.cantidad));
    datos.detalle_ot_servicios.push(...lineasOtS); datos.detalle_ot_repuestos.push(...lineasOtR); datos.historial_estados_ot.push(...hist);
  }

  // Numeración cronológica
  datos.presupuestos.sort((a, b) => a.fecha_hora_inicio - b.fecha_hora_inicio).forEach((p, i) => { p.id = i + 1; });
  datos.ordenes_trabajo.sort((a, b) => a.fecha_generacion - b.fecha_generacion).forEach((o, i) => { o.id = i + 1; o.presupuesto_id = o._p.id; });
  datos.historial_estados_ot.sort((a, b) => a.fecha_hora - b.fecha_hora || a._ot.id - b._ot.id).forEach((h, i) => {
    h.id = i + 1; h.orden_trabajo_id = h._ot.id;
    if (h.estado_anterior_id === null) h.observacion = `Generada desde el presupuesto #${h._ot._p.id}`;
  });
  for (const tabla of ['detalle_servicios', 'detalle_repuestos_insumos']) datos[tabla].forEach((l, i) => { l.id = i + 1; l.presupuesto_id = l._p.id; });
  for (const tabla of ['detalle_ot_servicios', 'detalle_ot_repuestos']) datos[tabla].forEach((l, i) => { l.id = i + 1; l.orden_trabajo_id = l._ot.id; });

  // Stock: el stock vigente del catálogo debe alcanzar para lo comprometido en trabajos abiertos.
  for (const a of datos.repuestos_insumos) {
    const comprometido = pendiente.get(a.codigo) || 0;
    if (comprometido > 0 && a.stock_actual < comprometido) a.stock_actual = Math.ceil(comprometido + a.stock_minimo);
  }

  // Limpia campos auxiliares
  const limpiar = (fila) => Object.fromEntries(Object.entries(fila).filter(([k]) => !k.startsWith('_')));
  for (const k of Object.keys(datos)) datos[k] = datos[k].map(limpiar);
  return { datos };
};

// ---------- persistencia ----------
const ORDEN_INSERCION = ['configuracion_precios', 'proveedores', 'repuestos_generales', 'repuestos_insumos', 'historial_precios_repuestos', 'servicios',
  'estados', 'clientes', 'vehiculos', 'presupuestos', 'detalle_servicios', 'detalle_repuestos_insumos', 'ordenes_trabajo', 'detalle_ot_servicios',
  'detalle_ot_repuestos', 'historial_estados_ot'];
const CON_SECUENCIA = ['repuestos_generales', 'historial_precios_repuestos', 'servicios', 'estados', 'clientes', 'vehiculos', 'presupuestos',
  'detalle_servicios', 'detalle_repuestos_insumos', 'ordenes_trabajo', 'detalle_ot_servicios', 'detalle_ot_repuestos', 'historial_estados_ot'];

const ejecutar = async (args = process.argv.slice(2)) => {
  const desconocidos = args.filter((a) => a !== '--reset');
  if (desconocidos.length) throw new Error('Argumento desconocido: ' + desconocidos.join(' ') + '. Use --reset para vaciar y recargar.');
  const reset = args.includes('--reset');
  const { sequelize } = require('../src/models');
  const { QueryTypes } = require('sequelize');
  try {
    const base = sequelize.getDatabaseName();
    if (/_test$/.test(base)) throw new Error(`La base ${base} es de pruebas; los datos demo van en la base de desarrollo.`);
    const { datos } = construir();
    await sequelize.transaction(async (transaction) => {
      const q = (sql, opts = {}) => sequelize.query(sql, { transaction, ...opts });
      const existentes = await q('SELECT table_name AS t FROM information_schema.tables WHERE table_schema = \'public\'', { type: QueryTypes.SELECT });
      const nombres = new Set(existentes.map((x) => x.t));
      const faltan = ORDEN_INSERCION.filter((t) => !nombres.has(t));
      if (faltan.length) throw new Error('Faltan tablas: ' + faltan.join(', ') + '. Levante el backend una vez (npm run dev) para crear el esquema.');
      const presentes = TABLAS.filter((t) => nombres.has(t));
      if (reset) {
        await q('TRUNCATE ' + presentes.map((t) => `"${t}"`).join(', ') + ' RESTART IDENTITY CASCADE');
      } else {
        for (const t of ['clientes', 'proveedores', 'servicios', 'presupuestos', 'repuestos_insumos']) {
          const [{ n }] = await q(`SELECT COUNT(*)::int AS n FROM "${t}"`, { type: QueryTypes.SELECT });
          if (n > 0) throw new Error(`La tabla ${t} ya tiene datos. Ejecute con --reset para vaciar la base y recargar la demo.`);
        }
        await q('DELETE FROM configuracion_precios');
      }
      const qi = sequelize.getQueryInterface();
      for (const tabla of ORDEN_INSERCION) {
        const filas = datos[tabla];
        for (let i = 0; i < filas.length; i += 500) await qi.bulkInsert(tabla, filas.slice(i, i + 500), { transaction });
      }
      for (const tabla of CON_SECUENCIA) {
        await q(`SELECT setval(pg_get_serial_sequence('"${tabla}"', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM "${tabla}"), 1), (SELECT COUNT(*) > 0 FROM "${tabla}"))`);
      }
    });
    const resumen = Object.fromEntries(ORDEN_INSERCION.map((t) => [t, datos[t].length]));
    const cuenta = (lista, campo, ids) => Object.fromEntries(ids.map((e) => [e.nombre, lista.filter((x) => x[campo] === e.id).length]));
    return {
      base, modo: reset ? 'reset + carga' : 'carga', filas: resumen,
      presupuestos_por_estado: cuenta(datos.presupuestos, 'estado_id', datos.estados.filter((e) => e.ambito === 'Presupuesto')),
      ot_por_estado: cuenta(datos.ordenes_trabajo, 'estado_id', datos.estados.filter((e) => e.ambito === 'OrdenTrabajo')),
    };
  } finally {
    await sequelize.close();
  }
};

if (require.main === module) {
  ejecutar().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error('No se completó la carga demo: ' + e.message); process.exitCode = 1; });
}
module.exports = { construir, ejecutar };
