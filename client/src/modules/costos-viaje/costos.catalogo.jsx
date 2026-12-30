import { camposResolucionCosto } from './costos.fields.js';
import { mostrarFecha } from '../../domain/fechas.js';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { Fuel, Route, Wallet, Utensils, Calculator } from 'lucide-react';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { FormularioResolucionCostos } from './components/FormularioResolucionCostos.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { presentarCosto, prepararAgrupacionRecibo, prepararResolucion } from './domain/costos-operativos.js';
import { consultarCosto } from './services/costos-operativos.api.js';
import { dinero } from '../../domain/dinero.js';
import { accionesCosto, correctReceiptAction, detailAction, reopenAction } from './costos.actions.js';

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
    ['numero_recibo', 'Recibo de Mechita'],
    ['fecha_recibo', 'Fecha del recibo'],
    ['numero_factura', 'Factura'],
    ['total_factura', 'Total de la factura'],
    ['pagado_factura', 'Pagado de la factura'],
    ['motivo', 'Motivo']
].map(([key, label]) => ({ key, label }));
export function catalogoCosto(dialog, proveedores, permisos) {
    const rows = dialog.rows ?? [],
        puedePagar = permisos.includes('pagos_proveedor.crear');
    const { fields, visibles } = camposResolucionCosto(rows, proveedores, puedePagar, permisos.includes('compras.consultar'));
    const pendientes = rows.filter(r => r.situacion === 'PENDIENTE_RESOLVER');
    const reciboBase = rows.find(r => r.situacion === 'RECIBO_MECHITA' && r.id_recibo_mechita);
    const camposAgrupacion = [
        ...pendientes.map((r, i) => ({
            name: 'importe_' + i,
            label: `${r.concepto === 'PEAJE' ? 'Peaje' : 'Viático'} · ${r.chofer} · Importe real (IVA incluido)`,
            type: 'number', required: true, min: 0.01, step: 0.01, defaultValue: String(r.estimado ?? '')
        })),
        { name: 'motivo', label: 'Motivo de la agrupación', type: 'textarea', required: true, maxLength: 500 }
    ];
    const action =
        dialog.type === 'agrupar'
            ? {
                id: 'agrupar', label: 'Agregar costos al recibo existente', fields: camposAgrupacion,
                initial: () => Object.fromEntries([...pendientes.map((r, i) => ['importe_' + i, String(r.estimado ?? '')]), ['motivo', '']])
            }
            : dialog.type === 'resolver'
            ? { id: 'resolver', label: 'Resolver costos', fields }
            : dialog.type === 'reabrir'
                ? reopenAction
                : dialog.type === 'corregir'
                    ? correctReceiptAction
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
                                { key: 'motivo', label: 'Motivo registrado' },
                                { key: 'estado', label: 'Estado de resolución' },
                                { key: 'fecha_anulacion', label: 'Fecha de corrección' },
                                { key: 'motivo_anulacion', label: 'Motivo de anulación/corrección' },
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
        prepareAction: (a, values) => {
            if (a.id === 'agrupar') return prepararAgrupacionRecibo(rows, values, reciboBase?.id_recibo_mechita, reciboBase?.clave);
            return prepararResolucion(
                a, values, ['reabrir', 'corregir'].includes(a.id) ? a.fields : visibles(values), rows, puedePagar
            );
        },
        renderActionForm: ({ form, action, saving }) => (
            <>
                {action.id === 'agrupar' && reciboBase && (
                    <div className="costo-resumen-list">
                        <div className="costo-resumen">
                            <div className="costo-resumen-header">Recibo de Mechita existente</div>
                            <div className="costo-resumen-grid">
                                <div><span>N.º de recibo</span><strong>{reciboBase.numero_recibo}</strong></div>
                                <div><span>Fecha del recibo</span><strong>{mostrarFecha(reciboBase.fecha_recibo)}</strong></div>
                                <div><span>Costos que se conservan</span><strong>{rows.filter(r => r.situacion === 'RECIBO_MECHITA').length}</strong></div>
                            </div>
                            {rows.filter(r => r.situacion === 'RECIBO_MECHITA').map(r => (
                                <div className="costo-resumen-grid" key={r.clave}>
                                    <div><span>{r.concepto === 'PEAJE' ? 'Peaje' : 'Viático'} ya resuelto · {r.chofer}</span><strong>{dinero(r.importe_real)}</strong></div>
                                </div>
                            ))}
                        </div>
                        <NotasDetalle texto="El costo ya resuelto conservará su resolución. Solo se agregarán los costos pendientes al mismo recibo; no se creará otro recibo ni se duplicará el importe existente. El total respaldado será la suma de los importes conservados y los nuevos." />
                    </div>
                )}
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
                    {action.id === 'resolver' ? <FormularioResolucionCostos fields={visibles(form.values)}
                        form={form} saving={saving} rows={rows} /> : <CatalogoForm fields={action.fields}
                        values={form.values} change={form.change} saving={saving} />}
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
