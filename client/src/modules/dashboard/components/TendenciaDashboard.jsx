import { useState } from 'react';
import { enlaceMes } from '../../../domain/atajosResumen.js';
import { dinero } from '../../../domain/dinero.js';
import { nombreMes } from '../../../domain/fechas.js';
import { promedioFlujoCerrado } from '../domain/tendencia.js';

const metricas = [
    ['flujo_registrado', 'Flujo neto'],
    ['resultado', 'Resultado'],
    ['ingresos_viajes', 'Ingresos'],
    ['total_costos', 'Costos y gastos']
];

const mesCorto = new Intl.DateTimeFormat('es-EC', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const eje = new Intl.NumberFormat('es-EC', { notation: 'compact', maximumFractionDigits: 1 });

export function TendenciaDashboard({ meses, mesEnCurso }) {
    const [campo, seleccionarCampo] = useState(metricas[0][0]);
    const [mesActivo, seleccionarMes] = useState(null);
    if (!meses.length) return <p>Sin datos para mostrar la evolución.</p>;

    const valores = meses.map(mes => Number(mes[campo] ?? 0));
    const promedio = campo === 'flujo_registrado' ? promedioFlujoCerrado(meses, mesEnCurso) : null;
    const referencia = promedio == null ? null : promedio / 100;
    const minimo = Math.min(0, referencia ?? 0, ...valores);
    const maximo = Math.max(0, referencia ?? 0, ...valores);
    const pasoBase = (maximo - minimo || 4) / 4;
    const magnitud = 10 ** Math.floor(Math.log10(pasoBase));
    const paso = ([1, 2, 2.5, 5, 10].find(factor => factor * magnitud >= pasoBase) ?? 10) * magnitud;
    const inferior = Math.floor(minimo / paso) * paso;
    const superior = Math.ceil(maximo / paso) * paso || (minimo === 0 ? 4 * paso : 0);
    const posicion = valor => 100 * (superior - valor) / (superior - inferior);
    const marcas = Array.from({ length: Math.round((superior - inferior) / paso) + 1 }, (_, i) => superior - i * paso);
    const indice = meses.findIndex(mes => mes.mes === mesActivo);
    const activo = indice < 0 ? meses.length - 1 : indice;
    const ultimo = meses.length - 1;
    const etiqueta = metricas.find(([clave]) => clave === campo)[1];

    return <>
        <div className="dashboard-tendencia-controles" role="group" aria-label="Indicador del gráfico">
            {metricas.map(([clave, nombre]) =>
                <button key={clave} type="button" aria-pressed={campo === clave} onClick={() => seleccionarCampo(clave)}>
                    {nombre}
                </button>
            )}
        </div>
        <div className="dashboard-tendencia-lectura">
            <div><span>{etiqueta}</span><strong>{dinero(valores[activo])}</strong></div>
            <span>{nombreMes(meses[activo].mes)}{meses[activo].mes === mesEnCurso ? ' · en curso' : ''}</span>
        </div>
        <div className="dashboard-trazado-scroll">
        <div className="dashboard-trazado" style={{ minWidth: meses.length * 34 }}>
            {marcas.map(valor => <div key={valor} aria-hidden="true" className="dashboard-eje"
                data-cero={valor === 0} style={{ top: posicion(valor) + '%' }}>
                <span>{eje.format(valor)}</span>
            </div>)}
            {referencia != null && <div className="dashboard-referencia" aria-hidden="true" style={{ top: posicion(referencia) + '%' }} />}
            <div className="dashboard-columnas" style={{ '--meses': meses.length }}>
                {meses.map((mes, i) => {
                    const punto = posicion(valores[i]);
                    const siguiente = posicion(valores[i + 1]);
                    const etiquetaMes = nombreMes(mes.mes);
                    return <a key={mes.mes} href={enlaceMes('/resumen-periodo', mes.mes)}
                        aria-label={etiquetaMes + (mes.mes === mesEnCurso ? ', en curso' : '') + ', ' + etiqueta + ': ' + dinero(valores[i])}
                        title={etiquetaMes + ' · ' + dinero(valores[i])}
                        onFocus={() => seleccionarMes(mes.mes)} onMouseEnter={() => seleccionarMes(mes.mes)}
                        data-activo={i === activo} data-parcial={mes.mes === mesEnCurso}>
                        {i < ultimo && <span className="dashboard-segmento" aria-hidden="true"
                            data-parcial={meses[i + 1].mes === mesEnCurso}
                            style={{ '--desde': punto + '%', '--hasta': siguiente + '%' }} />}
                        <span className="dashboard-punto" aria-hidden="true" style={{ top: punto + '%' }} />
                        <span className="dashboard-mes">{mesCorto.format(new Date(mes.mes + '-01T00:00:00Z'))}</span>
                    </a>;
                })}
            </div>
        </div>
        </div>
        <ul className="dashboard-leyenda dashboard-tendencia-leyenda">
            <li><i /> Mes cerrado</li>
            {meses.at(-1).mes === mesEnCurso && <li><i className="dashboard-marca-parcial" /> Mes en curso</li>}
            {referencia != null && <li><i className="dashboard-marca-referencia" /> Promedio de 3 meses cerrados · {dinero(referencia)}</li>}
        </ul>
    </>;
}
