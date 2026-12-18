import { seleccion, rangoFechas, rangoImporte, estadoOperacion } from '../../domain/filtrosOperativos.js';

export function opcionesPorViaje(viajes, campo) {
    const opciones = new Map(viajes.flatMap(viaje => Object.entries(viaje[campo] ?? {})));
    return [...opciones].map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

export const filters = [
    estadoOperacion(),
    ...rangoFechas('fecha_inicio'),
    seleccion('id_vehiculo', 'Vehículo', 'placa'),
    seleccion('id_chofer', 'Chofer', 'nombre_chofer'),
    seleccion('id_terminal_partida', 'Terminal de partida', 'nombre_terminal_partida'),
    { ...seleccion('id_gasolinera_destino', 'Gasolinera incluída'),
        matches: (viaje, id) => Object.hasOwn(viaje.gasolineras_destino ?? {}, id) },
    { ...seleccion('estado_liquidacion', 'Estado de liquidación'), options: [
        { value: 'PENDIENTE', label: 'Pendiente' },
        { value: 'PARCIAL', label: 'Parcialmente liquidado' },
        { value: 'LIQUIDADO', label: 'Liquidado' },
        { value: 'NO_APLICA', label: 'No aplica' }
    ] },
    seleccion('cantidad_entregas', 'Cantidad de entregas'),
    { ...seleccion('combustible', 'Combustible transportado'),
        primary: true,
        matches: (viaje, id) => Object.hasOwn(viaje.combustibles_transportados ?? {}, id) },
    ...rangoImporte('total_galones', 'Galones', { money: false, unit: 'gal' }),
    ...rangoImporte('valor_transporte', 'Valor del transporte')
];
