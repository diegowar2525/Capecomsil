import { PanelInforme } from '../../../components/PanelInforme/PanelInforme.jsx';
import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { Calculator, ClipboardList, Receipt, CircleAlert, Wallet } from 'lucide-react';
import { Kpis } from '../../../components/Kpis/Kpis.jsx';
import { dinero } from '../../../domain/dinero.js';
import { TablaInforme } from '../../../components/TablaInforme/TablaInforme.jsx';
import { InformeConsulta } from '../../../components/InformeConsulta/InformeConsulta.jsx';
import { mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { diferenciaCostoVisual } from '../domain/diferencia-costo-visual.js';
import { consolidarCostosChofer } from '../domain/costos-chofer-consolidados.js';

const formato = cell => cell?.valor == null ? '—' : dinero(cell.valor) + (cell.parcial ? ' *' : '');
const monto = (key, label) => ({ key, label, numeric: true, format: formato });
const comunes = [{ key: 'nombre', label: 'Chofer' }, { key: 'dias', label: 'Días registrados', numeric: true }];
const columnas = {
    remuneraciones: [...comunes, monto('total', 'Remuneración total'), monto('costo_asignado', 'Distribuido en viajes'), monto('costo_sin_asignar', 'Sin distribuir en viajes')],
    viaticos: [...comunes, monto('estimado', 'Estimado'), monto('real', 'Real conocido'),
        { key: 'diferencia', label: 'Diferencia', numeric: true, format: diferenciaCostoVisual },
        { key: 'pendientes', label: 'Pendientes', numeric: true }]
};

export function CostosChoferResumen({ tipo, params, options, data = [], loading, error, avisos, printDisabled = false }) {
    if (loading) return <IndicadorCarga etiqueta="Cargando…" />;
    if (error) return <p role="alert">{error}</p>;
    const viaticos = tipo === 'viaticos';
    const title = viaticos ? 'Consulta de viáticos' : 'Remuneraciones de choferes';
    const periodo = mostrarPeriodoMensual(params.fecha_desde, params.fecha_hasta);
    const chofer = options?.id_chofer?.find(item => String(item.value) === String(params.id_chofer))?.label
        ?? data[0]?.nombre_chofer ?? data[0]?.nombre ?? 'No disponible';
    const criterios = params.id_chofer ? 'Chofer: ' + chofer : 'Todos los choferes';
    const resumen = consolidarCostosChofer(tipo, data);
    const t = resumen.totals;
    const items = viaticos ? [
        ['Días registrados', t.dias], ['Estimado', formato(t.estimado)], ['Real conocido', formato(t.real)],
        ['Diferencia', diferenciaCostoVisual(t.diferencia, t)], ['Pendientes', t.pendientes]
    ] : [
        ['Días registrados', t.dias], ['Remuneración total', formato(t.total)],
        ['Distribuido en viajes', formato(t.costo_asignado)], ['Sin distribuir en viajes', formato(t.costo_sin_asignar)]
    ];
    const configuracion = {
        'Días registrados': { icon: ClipboardList, color: 'azul' },
        'Estimado': { icon: Calculator, color: 'violeta' },
        'Real conocido': { icon: Receipt, color: 'rojo' },
        'Diferencia': { icon: Calculator, color: t.diferencia == null || t.diferencia === 0 ? 'violeta' : t.diferencia > 0 ? 'rojo' : 'verde' },
        'Pendientes': { icon: CircleAlert, color: t.pendientes ? 'rojo' : 'verde' },
        'Remuneración total': { icon: Receipt, color: 'rojo' },
        'Distribuido en viajes': { icon: Wallet, color: 'azul' },
        'Sin distribuir en viajes': { icon: Calculator, color: 'violeta' }
    };
    return (
        <InformeConsulta title={title} periodo={periodo} criterios={criterios} className={viaticos ? 'consulta-costos-chofer' : 'consulta-costos-chofer consulta-costos-cuatro'} printDisabled={printDisabled}>
            <Kpis items={items} configuracion={configuracion} />
            <PanelInforme title={viaticos ? 'Viáticos por chofer' : 'Remuneraciones por chofer'}>
                <TablaInforme columns={columnas[tipo]} {...resumen} />
            </PanelInforme>
            {avisos}
        </InformeConsulta>
    );
}
