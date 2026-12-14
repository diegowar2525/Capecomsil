import { seleccion, rangoFechas, rangoImporte } from '../../domain/filtrosOperativos.js';

export const filters = [
    ...rangoFechas('fecha_inicio'),
    seleccion('id_trayecto', 'Trayecto', 'nombre_trayecto'),
    ...rangoImporte('importe')
];
