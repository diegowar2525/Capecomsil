import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import {
    InformeImpresion,
    TablaInforme
} from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { columns, combustibleColumns } from '../costos-operativos.columns.js';
import { estadosCosto } from '../domain/costos-operativos.js';
export function CostosImpresion({
    consulta,
    catalogos,
    rows,
    totals,
    combustible,
    fuelTotals,
    disabled
}) {
    const vehiculo = catalogos.vehiculos.find(
        (r) => String(r.id_vehiculo) === String(consulta.id_vehiculo)
    );
    const chofer = catalogos.choferes.find(
        (r) => String(r.id_chofer) === String(consulta.id_chofer)
    );
    const criterios = [
        consulta.desde + ' — ' + consulta.hasta,
        consulta.situacion &&
        (estadosCosto[consulta.situacion] ?? consulta.situacion),
        consulta.concepto,
        consulta.id_vehiculo &&
        `Vehículo: ${vehiculo?.placa ?? consulta.id_vehiculo}`,
        consulta.id_chofer && `Chofer: ${chofer?.nombre ?? consulta.id_chofer}`
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <InformeImpresion
            title="Costos operativos"
            subtitle={criterios}
            disabled={disabled}
            generatedAt={new Date().toLocaleString('sv-SE', {
                timeZone: 'America/Guayaquil'
            })}
        >
            <TablaInforme columns={columns} rows={rows} totals={totals} />
            <NotasDetalle texto="El total real suma únicamente importes conocidos. Sin costo = real $0. Pendiente de resolver = importe real todavía desconocido. La diferencia total solo se muestra cuando todos los registros tienen estimado y real. Los peajes y viáticos calculados en $0 quedan automáticamente sin costo cuando no tienen un importe real registrado." />
            <NotasDetalle texto="Las remuneraciones son automáticas y el combustible se calcula con el estimado del viaje; no requieren resolución. El resumen económico utiliza los abastecimientos. Los viáticos son diarios por chofer y se distribuyen entre sus viajes." />
            <h2>Estimado de viajes vs. combustible adquirido</h2>
            <NotasDetalle texto="La diferencia incluye combustible que queda en el tanque o fue comprado en otro período; no mide por sí sola un exceso de consumo." />
            <TablaInforme
                columns={combustibleColumns}
                rows={combustible}
                totals={fuelTotals}
            />
        </InformeImpresion>
    );
}
