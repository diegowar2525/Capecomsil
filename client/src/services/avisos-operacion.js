export const eventoAvisoOperacion = 'aviso-operacion';

const mensajes = {
    create: 'Registro creado.',
    edit: 'Cambios guardados correctamente.',
    delete: 'Registro eliminado.',
    annul: 'Registro anulado.',
    'ajuste-cierre': 'Factura liquidada por ajuste.'
};

export function avisarOperacion(accion, mensaje = mensajes[accion] ?? 'Cambios guardados.') {
    if (typeof window === 'undefined' || !mensaje) return;
    window.dispatchEvent(new CustomEvent(eventoAvisoOperacion, { detail: { accion, mensaje } }));
}
