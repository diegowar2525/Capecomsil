import { TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero } from '../../domain/dinero.js';
import { nombreMes } from '../../domain/fechas.js';

const importe = (key,label) => ({key,label,numeric:true,format:v=>v==null?'—':dinero(v)});
const mes = {key:'mes',label:'Mes',format:nombreMes};
const suma = (rows,key) => rows.reduce((n,x)=>n+Math.round(Number(x[key]??0)*100),0)/100;

export function Choferes({filas}) {
    const grupos = new Map();
    for (const x of filas) {
        if (!['REMUNERACION','VIATICO','EXTRA','ANTICIPO'].includes(x.concepto)) continue;
        const grupo = grupos.get(x.id_chofer) ?? {nombre:x.chofer || 'Sin asignar',dias:0,viajes:0,
            base:0,extra:0,anticipo:0,viatico:0,pendientes:0};
        if (x.concepto==='REMUNERACION') {
            grupo.dias += Number(x.trabajo_realizado ?? false);
            grupo.viajes += Number(x.viajes_dia ?? 0);
            grupo.base += Number(x.estimado);
        } else if (x.importe_real==null) grupo.pendientes++;
        else grupo[x.concepto.toLowerCase()] += Number(x.importe_real);
        grupos.set(x.id_chofer,grupo);
    }
    const rows = [...grupos.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    const columns = [{key:'nombre',label:'Chofer'},{key:'dias',label:'Días trabajados'}, {key:'viajes',label:'Viajes'},
        importe('viatico','Viáticos resueltos'),importe('base','Base generada'),importe('extra','Extras'),
        importe('anticipo','Anticipos'),{key:'pendientes',label:'Pendientes'}];
    return <section className="resumen-panel">
        <h2>Costos diarios por chofer</h2>
        <TablaInforme columns={columns} rows={rows} totals={Object.fromEntries(columns.slice(1).map(({key})=>[key,suma(rows,key)]))}/>
    </section>;
}

export function ConciliacionCostos({meses,soloSueldos}) {
    if (!meses.length) return null;
    const salarios = meses.map(m=>{
        const facturado=m.sueldos.length?suma(m.sueldos,'total'):null;
        return {...m,facturado,pagos:m.sueldos.length?suma(m.sueldos,'pagado'):null,
            diferencia:facturado==null?null:facturado-Number(m.generado)};
    });
    const pagos=meses.flatMap(m=>m.sueldos.map(p=>({...p,mes:m.mes})));
    return <div className="resumen-tablas-mes consulta-costos-tablas conciliacion-costos">
        <section className="resumen-panel">
            <h2>Remuneraciones del período</h2>
            <TablaInforme rows={salarios} columns={[mes,importe('generado','Base generada'),importe('facturado','Facturado'),
                importe('pagos','Pagado a la fecha'),importe('diferencia','Facturado − base')]}/>
            <p>La base excluye extras. Un guion indica que no hay facturas identificadas. Un mes puede tener solo una quincena registrada.</p>
        </section>
        <section className="resumen-panel">
            <h2>Facturas y pagos de sueldos</h2>
            <TablaInforme rows={pagos} columns={[mes,{key:'proveedor',label:'Proveedor'},{key:'numero_factura',label:'Factura'},
                importe('total','Importe'),importe('pagado','Pagado'),{key:'pagos',label:'Cheque y fecha',format:v=>v||'—'}]}
                empty="Sin facturas de sueldos vinculadas al período."/>
        </section>
        {!soloSueldos && <section className="resumen-panel consulta-costos-vehiculos">
            <h2>Conciliación mensual con Mechita</h2>
            <TablaInforme rows={meses.map(m=>({...m,financiacion:m.financiados.map(f=>f.concepto+' '+dinero(f.monto)).join(' · ')||'—'}))}
                columns={[mes,{key:'financiacion',label:'Otros importes incluidos'},importe('documentado','Documentado'),
                    importe('provisional','Provisional'),importe('registrado','Total'),importe('facturado','Facturado'),
                    importe('pendiente_facturar','Por facturar'),importe('saldo','Saldo actual')]}/>
        </section>}
    </div>;
}
