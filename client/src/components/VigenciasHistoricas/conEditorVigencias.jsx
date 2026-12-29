import { compararIniciosVigencia, configurarVigencias } from '../../domain/vigencias.js';
import { crudActions } from '../CatalogoConectado/catalogo.actions.js';
import { DialogoVigenciasCatalogo } from './DialogoVigenciasCatalogo.jsx';

export function conEditorVigencias(definition, { api, titulo, rotulo, campos, comparacion, recursoVigencias,
    configurarCatalogoVigencias = true }) {
    const { permissionResource: recurso, rowKey } = definition;
    const recursoEditor = recursoVigencias ?? recurso;
    const accion = { id: 'vigencias', label: 'Vigencias', icon: 'calendar', placement: 'row',
        withoutModal: true, usarListado: true, permission: `${recursoEditor}.consultar`, ocultarSiDeshabilitada: true };
    const base = { ...definition, actions: [...(definition.actions ?? crudActions), accion] };
    const configurada = configurarCatalogoVigencias ? configurarVigencias(base) : base;
    return {
        ...configurada,
        ...(configurarCatalogoVigencias ? { orderOptions: {
            label: 'Inicio de vigencia',
            compare: (a, b) => compararIniciosVigencia(a.vigente_desde, b.vigente_desde)
                || Number(a[rowKey]) - Number(b[rowKey])
        } } : {}),
        detailActions: (_registro, permisos) => permisos.includes(accion.permission) ? [accion] : [],
        renderDirectAction: ({ registro, onClose, onBack, onSaved }) => (
            <DialogoVigenciasCatalogo {...{ api, titulo, campos, comparacion, onClose, onBack }} recurso={recursoEditor}
                rotulo={registro && rotulo?.(registro)}
                filaInicial={registro && { id: registro[rowKey], desde: registro.vigente_desde }}
                onSaved={resultado => onSaved('vigencias', resultado)} />
        ),
        successMessages: { ...configurada.successMessages, vigencias: 'Vigencia histórica guardada.' }
    };
}
