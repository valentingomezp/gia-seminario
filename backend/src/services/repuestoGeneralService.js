const { errorDeNegocio } = require('../utils/precios');
const { estadoDeStock } = require('./consultaStockService');
const modelos = () => require('../models');
const validarId = id => {
  if (!['string','number'].includes(typeof id) || !/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id)) || Number(id) > 2147483647) throw errorDeNegocio('Identificador de grupo invalido.');
  return Number(id);
};
const validarObjeto = datos => {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw errorDeNegocio('El cuerpo debe ser un objeto.');
};
const validarCampos = (datos, permitidos) => {
  validarObjeto(datos);
  if (!Object.keys(datos).length || Object.keys(datos).some(c => !permitidos.includes(c))) throw errorDeNegocio('Campos vacios o no permitidos.');
};
const nombreValido = valor => {
  if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > 255) throw errorDeNegocio('El nombre es obligatorio y admite hasta 255 caracteres.');
  return valor.trim();
};
const listar = () => modelos().RepuestoGeneral.findAll({ order: [['nombre','ASC'],['id','ASC']] });
const crear = async datos => {
  validarCampos(datos, ['nombre']);
  return modelos().RepuestoGeneral.create({ nombre: nombreValido(datos.nombre), activo: true });
};
const editar = async (id, datos) => {
  id = validarId(id); validarCampos(datos, ['nombre','activo']);
  const cambios = {};
  if (Object.hasOwn(datos,'nombre')) cambios.nombre = nombreValido(datos.nombre);
  if (Object.hasOwn(datos,'activo')) {
    if (typeof datos.activo !== 'boolean') throw errorDeNegocio('activo debe ser booleano.');
    cambios.activo = datos.activo;
  }
  const { sequelize, RepuestoGeneral } = modelos();
  return sequelize.transaction(async transaction => {
    const grupo = await RepuestoGeneral.findOne({where:{id},transaction,lock:transaction.LOCK.UPDATE});
    if (!grupo) throw errorDeNegocio('Repuesto general no encontrado.',404);
    await grupo.update(cambios,{transaction});
    return grupo;
  });
};
// Compartido por clasificacion y alta: valida tipos y normaliza sin inferir datos.
const normalizarClasificacion = datos => {
  const cambios = {};
  if (Object.hasOwn(datos,'repuesto_general_id')) cambios.repuesto_general_id = datos.repuesto_general_id === null ? null : validarId(datos.repuesto_general_id);
  if (Object.hasOwn(datos,'marca')) {
    if (datos.marca !== null && (typeof datos.marca !== 'string' || !datos.marca.trim() || datos.marca.trim().length > 255)) throw errorDeNegocio('La marca debe ser null o texto de hasta 255 caracteres.');
    cambios.marca = datos.marca === null ? null : datos.marca.trim();
  }
  return cambios;
};
const validarGrupoActivo = async (id, transaction) => {
  if (id == null) return;
  const grupo = await modelos().RepuestoGeneral.findOne({where:{id,activo:true},transaction,lock:transaction.LOCK.UPDATE});
  if (!grupo) throw errorDeNegocio('El grupo no existe o esta inactivo.',400);
};
const clasificar = async (clave, datos) => {
  validarCampos(datos,['repuesto_general_id','marca']);
  const cambios = normalizarClasificacion(datos);
  const {sequelize, RepuestoInsumo} = modelos();
  return sequelize.transaction(async transaction => {
    // Comparte el bloqueo con editar: no puede desactivarse entre validar y asignar.
    await validarGrupoActivo(cambios.repuesto_general_id, transaction);
    const articulo = await RepuestoInsumo.findOne({where:{codigo:clave.codigo,cuit_proveedor:clave.cuit_proveedor,activo:true},transaction,lock:transaction.LOCK.UPDATE});
    if (!articulo) throw errorDeNegocio('Repuesto o insumo activo no encontrado.',404);
    await articulo.update(cambios,{transaction});
    return articulo;
  });
};
const consultarCatalogo = async () => {
  const {RepuestoGeneral, RepuestoInsumo, Proveedor} = modelos();
  // Dos consultas independientemente de la cantidad de variantes; proveedor por LEFT JOIN.
  const grupos = await RepuestoGeneral.findAll({attributes:['id','nombre','activo'],raw:true,order:[['nombre','ASC'],['id','ASC']]});
  const articulos = await RepuestoInsumo.findAll({
    where:{activo:true}, attributes:['codigo','cuit_proveedor','repuesto_general_id','marca','descripcion','unidad_medida','stock_actual','stock_minimo','precio_venta_unidad'],
    include:[{model:Proveedor,as:'proveedor',attributes:['cuit','razon_social'],required:false}],
    order:[['descripcion','ASC'],['codigo','ASC'],['cuit_proveedor','ASC']],
  });
  // SCRUM-164: stock reservado por OT abiertas y disponible de cada variante.
  const { reservasPorArticulo, conDisponibilidad } = require('./reservaStockService');
  const reservas = await reservasPorArticulo();
  const data = grupos.map(g=>({...g,variantes:[]}));
  const porId = new Map(data.map(g=>[g.id,g]));
  const sin_clasificar = {id:null,nombre:'Sin clasificar',variantes:[]};
  for (const instancia of articulos) {
    const a = conDisponibilidad(instancia.get({plain:true}), reservas);
    const variante = {...a,proveedor:{cuit:a.cuit_proveedor,razon_social:a.proveedor?.razon_social ?? null},estado_stock:estadoDeStock(a)};
    const grupo = a.repuesto_general_id === null ? sin_clasificar : porId.get(a.repuesto_general_id);
    if (!grupo) throw errorDeNegocio('El catalogo cambio durante la consulta. Reintente.',409);
    grupo.variantes.push(variante);
  }
  return {data,sin_clasificar};
};
module.exports = {listar,crear,editar,clasificar,consultarCatalogo,normalizarClasificacion,validarGrupoActivo};
