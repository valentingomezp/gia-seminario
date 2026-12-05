const servicio = require('../services/repuestoGeneralService');
const listar = async (_req,res,next) => {
  try { return res.status(200).json({success:true,data:await servicio.listar()}); } catch(error) { return next(error); }
};
const crear = async (req,res,next) => {
  try { return res.status(201).json({success:true,mensaje:'Repuesto general registrado.',data:await servicio.crear(req.body)}); } catch(error) { return next(error); }
};
const editar = async (req,res,next) => {
  try { return res.status(200).json({success:true,mensaje:'Repuesto general actualizado.',data:await servicio.editar(req.params.id,req.body)}); } catch(error) { return next(error); }
};
const catalogo = async (_req,res,next) => {
  try { return res.status(200).json({success:true,...await servicio.consultarCatalogo()}); } catch(error) { return next(error); }
};
const clasificar = async (req,res,next) => {
  try { return res.status(200).json({success:true,mensaje:'Clasificacion actualizada.',data:await servicio.clasificar(req.params,req.body)}); } catch(error) { return next(error); }
};
module.exports = {listar,crear,editar,catalogo,clasificar};
