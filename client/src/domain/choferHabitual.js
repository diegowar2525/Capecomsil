// Solo se ejecuta al cambiar la placa: nunca reescribe un registro al abrirlo.
export function choferHabitual(idVehiculo, vehiculos = [], choferes = []) {
    const vehiculo = vehiculos.find(r => String(r.id_vehiculo) === String(idVehiculo));
    const id = vehiculo?.id_chofer_habitual;
    if (!id || vehiculo.chofer_habitual_activo === false) return '';
    const chofer = choferes.find(r => String(r.id_chofer) === String(id));
    return chofer && chofer.estado !== false ? String(id) : '';
}

export function cambiarVehiculoChofer(actual, campo, value, vehiculos, choferes) {
    return {...actual, [campo]: value,
        ...(campo === 'id_vehiculo' ? {id_chofer: choferHabitual(value, vehiculos, choferes)} : {})};
}
