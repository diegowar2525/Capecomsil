
const router=require('express').Router();
const {exigirPermiso}=require('../middlewares/auth.middleware');
const service=require('../services/costos_operativos.service');
router.get('/',exigirPermiso('gastos.consultar'),async(req,res,next)=>{
 try{res.json(await service.listar(req.query));}catch(e){next(e);}
});
router.get('/facturas-rendicion',exigirPermiso('gastos.consultar'),exigirPermiso('compras.consultar'),async(req,res,next)=>{
 try{res.json(await service.facturasParaRendicion());}catch(e){next(e);}
});
router.post('/recibos-mechita',exigirPermiso('gastos.crear'),exigirPermiso('compras.crear'),async(req,res,next)=>{
 try {
  res.status(201).json(await require('../services/financiacion_mechita.service').documentar(req.body,req.auth.usuario.id_usuario));
 } catch(e){next(e);}
});
router.post('/resolver',exigirPermiso('gastos.crear'),exigirPermiso('compras.crear'),async(req,res,next)=>{
 try{
 if(req.body?.pagado && !req.auth.permisos.includes('pagos_proveedor.crear'))
   return res.status(403).json({message:'No tiene permiso para registrar pagos'});
 if(req.body?.resolucion==='FACTURA_EXISTENTE' && !req.auth.permisos.includes('compras.consultar'))
   return res.status(403).json({message:'No tiene permiso para consultar facturas'});
 res.status(201).json(await service.resolver(req.body,req.auth.usuario.id_usuario));
 }catch(e){next(e);}
});
router.get('/:clave',exigirPermiso('gastos.consultar'),async(req,res,next)=>{
 try{res.json(await service.consultar(req.params.clave));}catch(e){next(e);}
});
router.post('/:clave/reabrir',exigirPermiso('gastos.crear'),async(req,res,next)=>{
 try{res.json(await service.reabrir(req.params.clave,req.body,req.auth.usuario.id_usuario));}catch(e){next(e);}
});
router.post('/:clave/corregir-recibo',exigirPermiso('gastos.crear'),async(req,res,next)=>{
 try{res.json(await service.corregirRecibo(req.params.clave,req.body,req.auth.usuario.id_usuario));}catch(e){next(e);}
});
router.post('/agrupar-recibo',exigirPermiso('gastos.crear'),exigirPermiso('compras.crear'),async(req,res,next)=>{
 try{res.json(await service.agruparConRecibo(req.body,req.auth.usuario.id_usuario));}catch(e){next(e);}
});
module.exports=router;
