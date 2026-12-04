import { mostrarFecha } from '../../domain/fechas.js';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { Fuel, Route, Wallet, Utensils, Calculator } from 'lucide-react';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { presentarCosto, prepararResolucion } from './domain/costos-operativos.js';
import { consultarCosto } from './services/costos-operativos.api.js';
import { dinero } from '../resumen/domain/resumen.js';
import { accionesCosto, detailAction, reopenAction } from './costos.actions.js';

const conceptosCosto = {
    COMBUSTIBLE: { label: 'Combustible', icon: Fuel },
    PEAJE: { label: 'Peaje', icon: Route },
    REMUNERACION: { label: 'Remuneración', icon: Wallet },
    VIATICO: { label: 'Viático', icon: Utensils }
};

const detailColumns = [
    ['fecha', 'Fecha'],
    ['concepto', 'Concepto'],
    ['estado_viaje', 'Estado del viaje'],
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
            label: rows.length === 1
                ? 'Importe real (IVA incluido)'
                : `Costo ${i + 1} · Importe real (IVA incluido)`,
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
                ['fecha_pago', 'forma_pago', 'comprobante_pago', 'numero_cheque'].includes(f.name) &&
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
                                { key: 'estado', label: 'Estado de resolución' },
                                { key: 'motivo_reapertura', label: 'Motivo de reapertura' },
                                { key: 'usuario_reapertura', label: 'Reabierto por' }
                            ]
                        }
                    ]
                };
    const definition = {
        rowKey: 'clave',
        detailActions: (r, permissions) => accionesCosto({ ...r, situacion: r.situacion_original }, permissions),
        fields: [],
        columns: detailColumns,
        api: {
            consultar: async (id, signal) => {
                const costo = await consultarCosto(id, signal);
                return { ...presentarCosto(costo), situacion_original: costo.situacion, costoOriginal: costo };
            }
        },
        initial: (r) => ({ ...r, fecha: rows[0]?.fecha ?? r.fecha ?? '' }),
        prepareAction: (a, values) =>
            prepararResolucion(
                a,
                values,
                a.id === 'reabrir' ? a.fields : visibles(values),
                rows,
                puedePagar
            ),
        renderActionForm: ({ form, action, saving }) => (
            <>
                {action.id === 'resolver' && (
                    <div className="costo-resumen-list">
                        {rows.map((r, i) => {
                            const concepto = conceptosCosto[r.concepto];
                            const Icon = concepto?.icon ?? Calculator;

                            return (
                                <div className="costo-resumen" key={r.clave ?? i}>
                                    <div className="costo-resumen-header">
                                        <Icon size={22} aria-hidden="true" />
                                        <span>
                                            {rows.length > 1 && `Costo ${i + 1} · `}
                                            {concepto?.label ?? r.concepto}
                                        </span>
                                    </div>
                                    <div className="costo-resumen-grid">
                                        <div>
                                            <span>Fecha</span>
                                            <strong>{mostrarFecha(r.fecha)}</strong>
                                        </div>
                                        {r.placa && r.placa !== '—' && (
                                            <div>
                                                <span>Vehículo</span>
                                                <strong>{r.placa}</strong>
                                            </div>
                                        )}
                                        {r.chofer && r.chofer !== '—' && (
                                            <div>
                                                <span>Chofer</span>
                                                <strong>{r.chofer}</strong>
                                            </div>
                                        )}
                                        <div>
                                            <span>Importe estimado</span>
                                            <strong>{dinero(r.estimado)}</strong>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
                <CatalogoPanel enabled>
                    <CatalogoForm
                        fields={action.id === 'resolver' ? visibles(form.values) : action.fields}
                        values={form.values}
                        change={form.change}
                        saving={saving}
                    />
                </CatalogoPanel>
            </>
        ),
        renderReadOnly: ({ registro: r }) => (
            <>
                {r.factura && permisos.includes('compras.consultar') && (
                    <button
                        className="btn btn-outline"
                        onClick={() => {
                            window.location.hash = '/facturas-proveedores?detalle=' + r.factura;
                        }}
                    >
                        Ver factura y pagos
                    </button>
                )}
                {r.id_mantenimiento && permisos.includes('mantenimientos.consultar') && (
                    <button
                        className="btn btn-outline"
                        onClick={() => {
                            window.location.hash = '/mantenimiento?detalle=' + r.id_mantenimiento;
                        }}
                    >
                        Ver mantenimiento
                    </button>
                )}
                {r.concepto === 'COMBUSTIBLE' && (
                    <NotasDetalle texto="Real aplica el costo estimado automáticamente. El resumen económico utiliza los abastecimientos." />
                )}
            </>
        )
    };
    return { action, definition };
}
