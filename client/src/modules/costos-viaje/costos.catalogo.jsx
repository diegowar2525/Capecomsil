import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import {
    presentarCosto,
    prepararResolucion
} from './domain/costos-operativos.js';
import { consultarCosto } from './services/costos-operativos.api.js';
import { dinero } from '../resumen/domain/resumen.js';
import { detailAction, reopenAction } from './costos.actions.js';

const detailColumns = [
    ['fecha', 'Fecha'],
    ['concepto', 'Concepto'],
    ['placa', 'Vehículo'],
    ['chofer', 'Chofer'],
    ['estimado', 'Estimado'],
    ['importe_real', 'Real'],
    ['situacion', 'Situación'],
    ['viajes', 'Viajes asociados'],
    ['numero_factura', 'Factura'],
    ['total_factura', 'Total de la factura'],
    ['pagado_factura', 'Pagado de la factura'],
    ['motivo', 'Motivo']
].map(([key, label]) => ({ key, label }));
const fechaCampo = {
    name: 'fecha',
    label: 'Fecha de emisión',
    type: 'date',
    required: true
};
export function catalogoCosto(dialog, proveedores, permisos) {
    const rows = dialog.rows ?? [],
        puedePagar = permisos.includes('pagos_proveedor.crear');
    const fields = [
        {
            name: 'resolucion',
            label: 'Resolución',
            type: 'select',
            required: true,
            defaultValue: 'FACTURA',
            options: [
                { value: 'FACTURA', label: 'Registrar factura' },
                { value: 'SIN_COSTO', label: 'Sin costo' }
            ]
        },
        ...rows.map((r, i) => ({
            name: 'importe_' + i,
            label: `${r.fecha} · ${r.concepto} · ${r.chofer || r.placa} · Importe real (IVA incluido)`,
            type: 'number',
            required: true,
            min: 0.01,
            step: 0.01,
            defaultValue: String(r.estimado ?? '')
        })),
        {
            name: 'id_proveedor',
            label: 'Proveedor',
            type: 'select',
            required: true,
            options: proveedores.map((p) => ({
                value: p.id_proveedor,
                label: p.nombre
            }))
        },
        { name: 'numero_factura', label: 'N.º factura', required: true },
        fechaCampo,
        { name: 'fecha_vencimiento', label: 'Vencimiento', type: 'date' },
        {
            name: 'pagado',
            label: 'Pagado',
            type: 'checkbox',
            defaultChecked: puedePagar,
            disabled: !puedePagar
        },
        {
            name: 'fecha_pago',
            label: 'Fecha del pago (vacío: fecha de emisión)',
            type: 'date'
        },
        {
            name: 'forma_pago',
            label: 'Forma de pago',
            type: 'select',
            required: true,
            defaultValue: 'EFECTIVO',
            options: ['EFECTIVO', 'TRANSFERENCIA', 'CHEQUE', 'OTRO'].map(
                (value) => ({ value, label: value })
            )
        },
        {
            name: 'comprobante_pago',
            label: 'Comprobante del pago',
            required: true
        },
        { name: 'numero_cheque', label: 'Número de cheque', required: true },
        {
            name: 'motivo',
            label: 'Motivo',
            type: 'textarea',
            required: true,
            maxLength: 500
        }
    ];
    const visibles = (values) =>
        fields.filter((f) => {
            if (f.name === 'resolucion') return true;
            if (values.resolucion === 'SIN_COSTO') return f.name === 'motivo';
            if (f.name === 'motivo') return false;
            if (
                [
                    'fecha_pago',
                    'forma_pago',
                    'comprobante_pago',
                    'numero_cheque'
                ].includes(f.name) &&
                !values.pagado
            )
                return false;
            if (f.name === 'comprobante_pago')
                return values.forma_pago === 'TRANSFERENCIA';
            if (f.name === 'numero_cheque')
                return values.forma_pago === 'CHEQUE';
            return true;
        });
    const action =
        dialog.type === 'resolver'
            ? { id: 'resolver', label: 'Resolver costos', fields }
            : dialog.type === 'reabrir'
              ? reopenAction
              : {
                    ...detailAction,
                    tables: [
                        {
                            name: 'historial',
                            label: 'Historial de resoluciones',
                            columns: [
                                { key: 'fecha_creacion', label: 'Registro' },
                                {
                                    key: 'importe_real',
                                    label: 'Importe',
                                    render: (r) => dinero(r.importe_real)
                                },
                                { key: 'motivo', label: 'Motivo' },
                                {
                                    key: 'estado',
                                    label: 'Estado de resolución'
                                },
                                {
                                    key: 'motivo_reapertura',
                                    label: 'Motivo de reapertura'
                                },
                                {
                                    key: 'usuario_reapertura',
                                    label: 'Reabierto por'
                                }
                            ]
                        }
                    ]
                };
    const definition = {
        fields: [],
        columns: detailColumns,
        api: {
            consultar: async (id, signal) =>
                presentarCosto(await consultarCosto(id, signal))
        },
        initial: (r) => ({ ...r, fecha: rows[0]?.fecha ?? '' }),
        prepareAction: (a, values) =>
            prepararResolucion(
                a,
                values,
                a.id === 'reabrir' ? a.fields : visibles(values),
                rows,
                puedePagar
            ),
        renderActionForm: ({ form, action, saving }) => (
            <CatalogoPanel enabled>
                <CatalogoForm
                    fields={
                        action.id === 'resolver'
                            ? visibles(form.values)
                            : action.fields
                    }
                    values={form.values}
                    change={form.change}
                    saving={saving}
                />
            </CatalogoPanel>
        ),
        renderReadOnly: ({ registro: r }) => (
            <>
                {r.factura && permisos.includes('compras.consultar') && (
                    <button
                        className="btn btn-outline"
                        onClick={() => {
                            window.location.hash =
                                '/facturas-proveedores?detalle=' + r.factura;
                        }}
                    >
                        Ver factura y pagos
                    </button>
                )}
                {r.id_mantenimiento &&
                    permisos.includes('mantenimientos.consultar') && (
                        <button
                            className="btn btn-outline"
                            onClick={() => {
                                window.location.hash =
                                    '/mantenimiento?detalle=' +
                                    r.id_mantenimiento;
                            }}
                        >
                            Ver mantenimiento
                        </button>
                    )}
                {r.concepto === 'COMBUSTIBLE' && (
                    <p>
                        Real aplica el costo estimado automáticamente. El
                        resumen económico utiliza los abastecimientos.
                    </p>
                )}
            </>
        )
    };
    return { action, definition };
}
