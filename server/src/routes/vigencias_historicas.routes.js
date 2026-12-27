const { exigirPermiso, exigirJefe } = require('../middlewares/auth.middleware');

function registrarVigenciasHistoricas(router, ruta, recurso, servicio) {
    const consultar = exigirPermiso(`${recurso}.consultar`);
    const crear = exigirPermiso(`${recurso}.crear`);
    const editar = exigirPermiso(`${recurso}.editar`);
    router.get(ruta, consultar, async (req, res, next) => {
        try {
            res.json(await servicio.listar(req.params.id));
        } catch (error) {
            next(error);
        }
    });
    const revisar = confirma => async (req, res, next) => {
        try {
            const usuario = confirma ? req.auth.usuario.id_usuario : null;
            const resultado = await servicio.revisar(req.params.id, req.body, usuario);
            res.status(confirma ? 201 : 200).json(resultado);
        } catch (error) {
            next(error);
        }
    };
    const permisos = [consultar, crear, exigirJefe,
        (req, res, next) => req.body?.operacion === 'completar' ? next() : editar(req, res, next)];
    router.post(`${ruta}/vista-previa`, ...permisos, revisar(false));
    router.post(ruta, ...permisos, revisar(true));
}

module.exports = { registrarVigenciasHistoricas };
