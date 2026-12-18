import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { prepararCampos, valoresIniciales } from '../../domain/catalogo.js';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { actions } from './recepciones-compra.actions.js';
import { columns, columnasProductosRecibidos } from './recepciones-compra.columns.js';
import { fields } from './recepciones-compra.fields.js';
import { api } from './services/recepciones-compra.api.js';

function RecepcionFormulario({ form, catalogos, saving }) {
    const factura = form.values.id_factura_proveedor;
    const opcionesFactura = catalogos.id_factura_proveedor ?? [];
    if (!opcionesFactura.length) return <NotasDetalle texto="No hay facturas con productos pendientes de recepción." />;

    const cambiar = event => {
        if (event.target.name === 'id_factura_proveedor' && event.target.value !== factura) {
            form.change({ target: { name: 'detalles', value: valoresIniciales(fields).detalles } });
        }
        form.change(event);
    };
    const opcionesDetalle = catalogos.detallesPorFactura[factura] ?? [];
    return <CatalogoForm
        fields={factura ? fields : fields.filter(field => field.name !== 'detalles')}
        values={form.values}
        change={cambiar}
        saving={saving}
        catalogos={{ ...catalogos, id_detalle_factura_proveedor: opcionesDetalle }}
    />;
}

const rowKey = 'id_recepcion_compra';
const definition = {
    api,
    rowKey,
    fields,
    columns,
    permissionResource: 'recepciones',
    page: {
        title: 'Recepciones de compra',
        subtitle: 'Registra las entradas de productos y consulta las recepciones por factura',
        actionLabel: 'Registrar recepción'
    },
    actions: [
        {
            id: 'detail', label: 'Ver detalle', readOnly: true,
            tables: [{ name: 'detalles', label: 'Productos recibidos', rowKey: 'id_detalle_recepcion_compra', columns: columnasProductosRecibidos }]
        },
        ...actions
    ],
    detailFields: [{ name: 'observacion', label: 'Observación' }, { name: 'motivo_anulacion', label: 'Motivo de anulación' }],
    renderForm: RecepcionFormulario,
    prepare: values => prepararCampos(fields, values),
    successMessages: { create: 'Recepción registrada.', annul: 'Recepción anulada.' }
};

export function RecepcionesCompraPage() {
    const id = new URLSearchParams(window.location.hash.split('?')[1]).get('detalle');
    const openOnLoad = /^[1-9][0-9]*$/.test(id ?? '') ? { action: 'detail', id: Number(id) } : undefined;
    return <CatalogoConectado definition={{ ...definition, openOnLoad }} controller={useCatalogo(api, rowKey)} />;
}
