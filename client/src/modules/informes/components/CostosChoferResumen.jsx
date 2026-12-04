import '../../../styles/modules/consulta-costos.css';
import { Calculator, ClipboardList, Receipt, CircleAlert, Wallet } from 'lucide-react';
import { Kpis } from '../../resumen/components/ResumenContenido.jsx';
import { dinero } from '../../resumen/domain/resumen.js';
import { InformeImpresion, TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { mostrarFecha } from '../../../domain/fechas.js';
import { excesoVisual } from '../../../domain/importeVisual.js';
import { consolidarCostosChofer } from '../domain/costos-chofer-consolidados.js';

const formato = cell => cell?.valor == null ? '—' : dinero(cell.valor) + (cell.parcial ? ' *' : '');
const monto = (key, label) => ({ key, label, numeric: true, format: formato });
const comunes = [{ key: 'nombre', label: 'Chofer' }, { key: 'dias', label: 'Días registrados', numeric: true }];
const columnas = {
    remuneraciones: [...comunes, monto('total', 'Remuneración total'), monto('costo_asignado', 'Distribuido en viajes'), monto('costo_sin_asignar', 'Sin distribuir en viajes')],
    viaticos: [...comunes, monto('estimado', 'Estimado'), monto('real', 'Real conocido'),
        { key: 'diferencia', label: 'Diferencia', numeric: true, format: excesoVisual },
        { key: 'pendientes', label: 'Pendientes', numeric: true }]
};

export function CostosChoferResumen({ tipo, params, options, data = [], loading, error, avisos, printDisabled = false }) {
    if (loading) return <p role="status">Cargando…</p>;
    if (error) return <p role="alert">{error}</p>;
    const viaticos = tipo === 'viaticos';
    const title = viaticos ? 'Consulta de viáticos' : 'Remuneraciones de choferes';
    const periodo = `Del ${mostrarFecha(params.fecha_desde)} al ${mostrarFecha(params.fecha_hasta)}`;
    const chofer = options?.id_chofer?.find(item => String(item.value) === String(params.id_chofer))?.label
        ?? data[0]?.nombre_chofer ?? data[0]?.nombre ?? 'No disponible';
    const criterios = params.id_chofer ? 'Chofer: ' + chofer : 'Todos los choferes';
    const resumen = consolidarCostosChofer(tipo, data);
    const t = resumen.totals;
    const items = viaticos ? [
        ['Días registrados', t.dias], ['Estimado', formato(t.estimado)], ['Real conocido', formato(t.real)],
        ['Diferencia', excesoVisual(t.diferencia)], ['Pendientes', t.pendientes]
    ] : [
        ['Días registrados', t.dias], ['Remuneración total', formato(t.total)],
        ['Distribuido en viajes', formato(t.costo_asignado)], ['Sin distribuir en viajes', formato(t.costo_sin_asignar)]
    ];
    const configuracion = {
        'Días registrados': { icon: ClipboardList, color: 'azul' },
        'Estimado': { icon: Calculator, color: 'violeta' },
        'Real conocido': { icon: Receipt, color: 'naranja' },
        'Diferencia': { icon: Calculator, color: t.diferencia == null || t.diferencia === 0 ? 'violeta' : t.diferencia > 0 ? 'rojo' : 'verde' },
        'Pendientes': { icon: CircleAlert, color: t.pendientes ? 'naranja' : 'verde' },
        'Remuneración total': { icon: Receipt, color: 'naranja' },
        'Distribuido en viajes': { icon: Wallet, color: 'azul' },
        'Sin distribuir en viajes': { icon: Calculator, color: 'violeta' }
    };
    const notas = [
        'Los días registrados se cuentan por chofer; el total no representa días calendario del período.',
        '— indica importe desconocido; * indica subtotal parcial de importes conocidos.',
        ...(viaticos ? [
            'El desembolso se atribuye al día del viático, aunque se registre después.',
            'Pendiente de resolver no equivale a cero. La diferencia solo se calcula cuando todos los importes son conocidos.'
        ] : [
            'La remuneración total incluye los importes distribuidos en viajes y los que aún no se han distribuido.',
            'La remuneración calculada no representa un pago efectuado.'
        ])
    ];
    const contenido = print => <section className={`consulta-costos-resumen consulta-costos-chofer ${!viaticos ? 'consulta-costos-cuatro' : ''} ${print ? 'resumen-periodo-print' : 'resumen-page resumen-panel'}`}>
        {print ? <h2 className="resumen-mes-titulo">{criterios}</h2> : <header className="consulta-costos-periodo"><strong>{periodo}</strong><span>{criterios}</span></header>}
        <div className="resumen-mes-contenido">
            <Kpis items={items} configuracion={configuracion} />
            <section className="resumen-panel">
                <h2>{viaticos ? 'Viáticos por chofer' : 'Remuneraciones por chofer'}</h2>
                <TablaInforme columns={columnas[tipo]} {...resumen} />
            </section>
            <NotasDetalle items={notas} />
            {avisos}
        </div>
    </section>;
    return <>
        <InformeImpresion title={title} subtitle={periodo} orientation="landscape" inlineHeading
            generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })} disabled={printDisabled}>
            {contenido(true)}
        </InformeImpresion>
        {contenido(false)}
    </>;
}
