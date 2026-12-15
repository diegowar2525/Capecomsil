const router = require('express').Router();
const planes = require('../models/plan_mantenimiento_vehiculo.model');
const costos = require('../models/costos_operativos.model');

router.get('/', async (req, res, next) => {
    const permisos = req.auth.permisos;
    try {
        const [mantenimientos, pendientes] = await Promise.all([
            permisos.includes('planes_mantenimiento.consultar') ? planes.findAll({ estado: true }) : [],
            permisos.includes('gastos.consultar') ? costos.avisosPendientes() : []
        ]);
        res.json({
            mantenimientos: mantenimientos.filter(plan => ['VENCIDO', 'PROXIMO'].includes(plan.situacion))
                .sort((a, b) => Number(b.kilometros_excedidos) - Number(a.kilometros_excedidos)
                    || Number(a.kilometros_restantes) - Number(b.kilometros_restantes))
                .map(({ id_plan_mantenimiento_vehiculo: id, placa, nombre, situacion, kilometros_restantes, kilometros_excedidos }) =>
                    ({ id, placa, nombre, situacion, kilometros_restantes, kilometros_excedidos })),
            costos: pendientes
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
