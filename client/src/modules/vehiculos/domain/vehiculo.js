// Lista explícita: nunca reenviar IDs ni campos calculados recibidos del servidor.
export function prepararVehiculo(values) {
    const text = (name) => String(values[name] ?? '').trim();
    const kilometraje = text('kilometraje_base');
    const fecha = text('fecha_inicio_control_km');
    if (Boolean(kilometraje) !== Boolean(fecha)) {
        throw new Error('Indica juntos el kilometraje base y la fecha de inicio del control, o deja ambos vacíos.');
    }
    return {
        id_chofer_habitual: text('id_chofer_habitual') || null,
        placa: text('placa').toUpperCase(),
        id_marca: text('id_marca'),
        id_modelo: text('id_modelo'),
        anio: Number(text('anio')),
        capacidad_transporte: text('capacidad_transporte'),
        capacidad_combustible: text('capacidad_combustible'),
        kilometraje_base: kilometraje || null,
        fecha_inicio_control_km: fecha || null,
        imagen_url: text('imagen_url') || null,
        estado: values.estado === true
    };
}
