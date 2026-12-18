export function accionAplicable(action, row) {
    return (!action.states || action.states.includes(row?.estado))
        && (!action.requiresFinished || Boolean(row?.fecha_fin))
        && (!action.requiresOpen || !row?.fecha_fin)
        && (!action.available || action.available(row));
}

export function accionDisponible(action, row, permisos = []) {
    return (!action.permission || permisos.includes(action.permission))
        && accionAplicable(action, row);
}

const iconosPrincipales = { print: 'printer', detail: 'eye', edit: 'pencil', delete: 'trash', annul: 'ban' };

// Mantiene la misma organización en todos los módulos, sin cambiar sus operaciones.
export function organizarAcciones(actions, resource = 'catalogos', single = false) {
    const operaciones = { detail: 'consultar', edit: 'editar', delete: 'eliminar', annul: 'anular' };
    return actions.map(action => ({
        ...action,
        permission: action.permission ?? (single ? undefined : `${resource}.${operaciones[action.id] ?? 'consultar'}`),
        ...(iconosPrincipales[action.id] ? { icon: action.icon ?? iconosPrincipales[action.id] } : {}),
        ...(!action.global && !action.parent && !action.placement && !iconosPrincipales[action.id] ? { parent: 'detail' } : {})
    }));
}

export function accionesDeFila(actions, row, permisos = [], { dentroDelDetalle = false } = {}) {
    const acciones = actions
        .filter(action => !action.global && !action.parent)
        .map(action => ({
            ...action,
            disabled: Boolean(action.disabled) || !accionDisponible(action, row, permisos)
        }))
        .filter(action => !action.ocultarSiDeshabilitada || !action.disabled);

    const annul = acciones.find(action => action.id === 'annul');
    const deleteAction = acciones.find(action => action.id === 'delete');

    const accionDestructiva =
        (annul && accionAplicable(annul, row) ? annul : null) ??
        (deleteAction && accionAplicable(deleteAction, row) ? deleteAction : null) ??
        annul ??
        deleteAction;

    return [
        acciones.find(action => action.id === 'detail'),
        acciones.find(action => action.id === 'edit'),
        acciones.find(action => action.id === 'print'),
        ...acciones.filter(action => action.placement === 'row' || (dentroDelDetalle && action.placement === 'detail')),
        accionDestructiva
    ].filter(Boolean);
}
