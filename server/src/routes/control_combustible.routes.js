const router=require('express').Router();
const {exigirPermiso}=require('../middlewares/auth.middleware');
const service=require('../services/control_combustible.service');
router.get('/',exigirPermiso('abastecimientos.consultar'),async(req,res,next)=>{try{res.json(await service.listar());}catch(e){next(e);}});
router.get('/:id/movimientos',exigirPermiso('abastecimientos.consultar'),async(req,res,next)=>{try{res.json(await service.movimientos(req.params.id));}catch(e){next(e);}});
router.post('/:id',exigirPermiso('configuraciones.editar'),async(req,res,next)=>{try{res.json(await service.guardar(req.params.id,req.body,req.auth.usuario.id_usuario));}catch(e){next(e);}});
module.exports=router;
