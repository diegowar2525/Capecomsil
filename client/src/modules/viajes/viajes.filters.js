import { seleccion, rangoFechas, rangoImporte, estadoOperacion } from '../../domain/filtrosOperativos.js';

export function opcionesCombustibles(viajes) {
    const opciones = new Map(viajes.flatMap(viaje => Object.entries(viaje.combustibles_transportados ?? {})));
    return [...opciones].map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

export const filters = [
    estadoOperacion(),
    ...rangoFechas('fecha_inicio'),
    seleccion('id_vehiculo', 'Vehículo', 'placa'),
    seleccion('id_chofer', 'Chofer', 'nombre_chofer'),
    seleccion('cantidad_entregas', 'Cantidad de entregas'),
    { ...seleccion('combustible', 'Combustible transportado'),
        matches: (viaje, id) => Object.hasOwn(viaje.combustibles_transportados ?? {}, id) },
    ...rangoImporte('total_galones', 'Galones', { money: false, unit: 'gal' }),
    ...rangoImporte('valor_transporte', 'Valor del transporte')
];
