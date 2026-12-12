import { seleccion, rangoFechas, rangoImporte } from '../../domain/filtrosOperativos.js';

export const filters = [
    ...rangoFechas('fecha_inicio').map(filter => ({ ...filter, type: 'month', label: `${filter.label} el mes` })),
    seleccion('id_trayecto', 'Trayecto', 'nombre_trayecto'),
    ...rangoImporte('importe')
];
