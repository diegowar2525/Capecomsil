import { useRouteHash } from '../../app/useLocation.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { crearCatalogoApi } from '../../services/catalogo.api.js';
import { requestJson } from '../../services/http.js';
import { prepararCampos } from '../../domain/catalogo.js';
import { dinero } from '../../domain/dinero.js';
import { seleccion, rangoFechas } from '../../domain/filtrosOperativos.js';

const path = '/api/facturas-proveedor/prestamos';
const api = {
    ...crearCatalogoApi(path),
    periodo: 'fecha',
    opciones: async () => ({}),
    ejecutar: (accion,id,data) => requestJson(path + '/' + id + (accion==='annul'?'/anular':'/devoluciones'),{method:'POST',data})
};
const opciones = nombres => nombres.map(label => ({label,value:label.toUpperCase()}));
const movimiento = [
    {name:'fecha',label:'Fecha',type:'date',required:true},
    {name:'monto',label:'Importe',type:'number',min:0.01,step:0.01,numeric:{money:true},required:true},
    {name:'medio',label:'Medio de pago',type:'select',options:opciones(['Efectivo','Transferencia','Cheque']),required:true},
    {name:'numero_cheque',label:'Número de cheque',type:'text',maxLength:50,required:true,when:{field:'medio',value:'CHEQUE'}},
    {name:'descripcion',label:'Observación',type:'textarea',maxLength:500}
];
export const camposPrestamo = [
    {name:'tipo',label:'Tipo de préstamo',type:'select',options:opciones(['Recibido','Otorgado']),required:true},
    {name:'persona',label:'Persona o entidad',type:'text',required:true,maxLength:150},
    ...movimiento,
    {name:'recibo_mechita',label:'Préstamo financiado por Mechita',type:'checkbox',when:{field:'tipo',value:'OTORGADO'}},
    {name:'numero_recibo',label:'N.º de recibo de Mechita',type:'text',maxLength:100,required:true,when:{field:'recibo_mechita',value:true}},
    {name:'devuelto',label:'Préstamo ya devuelto en su totalidad',type:'checkbox'},
    {name:'devolucion',label:'Devolución completa',type:'group',when:{field:'devuelto',value:true},
        fields:movimiento.filter(campo => campo.name !== 'monto')}
];
const roles = { RECIBIDO: 'Prestamista', OTORGADO: 'Prestatario' };
export const camposSegunTipo = ({tipo}) => camposPrestamo.filter(campo => campo.name !== 'numero_recibo' || tipo === 'OTORGADO').map(campo =>
    campo.name === 'persona' && roles[tipo] ? {...campo, label:roles[tipo]} : campo);
const rowKey = 'id_prestamo';
const pendiente = row => row.estado==='POR VERIFICAR' ? '—' : dinero(row.saldo);
const definition = {
    rowKey, api, fields:camposPrestamo, formFields:camposSegunTipo, permissionResource:'compras',
    page:{title:'Préstamos',subtitle:'Dinero recibido y otorgado. Los saldos históricos por verificar requieren confirmar la devolución.',actionLabel:'Registrar préstamo'},
    columns:[
        {key:'fecha',label:'Fecha',table:true},
        {key:'persona',label:'Persona o entidad',table:true,renderDetail:r=>roles[r.tipo]+' · '+r.persona},
        {key:'tipo',label:'Tipo',table:true},
        {key:'monto',label:'Importe',table:true,render:r=>dinero(r.monto),renderDetail:r=>dinero(r.monto)},
        {key:'saldo',label:'Pendiente',table:true,render:pendiente,renderDetail:pendiente},
        {key:'estado',label:'Estado',table:true}
    ],
    detailFields:row=>[...camposPrestamo.slice(0,7), {name:'numero_recibo',label:'Recibo de Mechita'}, ...(row.fecha_anulacion ? [
        {name:'fecha_anulacion',label:'Fecha de anulación',type:'datetime-local'},
        {name:'motivo_anulacion',label:'Motivo de anulación'}
    ] : [])],
    filters:[seleccion('tipo','Tipo'),seleccion('estado','Estado'),...rangoFechas('fecha')],
    actions:[
        {id:'detail',label:'Ver detalle',readOnly:true,tables:[{name:'devoluciones',rowKey:'id_devolucion',label:'Devoluciones',
            columns:movimiento.map(({name,label})=>({key:name,label}))}]},
        {id:'annul',label:'Anular préstamo',submitLabel:'Confirmar anulación',permission:'compras.anular',
            ocultarSiDeshabilitada:true,available:r=>r?.estado!=='ANULADO',
            message:'Se excluirán el préstamo y todas sus devoluciones del flujo de caja y del registro de cheques. El historial se conservará.',
            fields:[{name:'motivo',label:'Motivo de anulación',type:'textarea',required:true,maxLength:150}]},
        {id:'devolver',placement:'row',icon:'undo',ocultarSiDeshabilitada:true,submitLabel:'Registrar devolución',label:'Registrar devolución',permission:'compras.crear',fields:movimiento,
            available:r=>Number(r?.saldo)>0,initial:r=>({monto:r.saldo}),
            message:'Confirma el importe y la fecha reales. Puedes registrar un abono parcial.'}
    ],
    prepare:values=>prepararCampos(camposSegunTipo(values),values)
};
export function PrestamosPage() {
    const hash = useRouteHash();
    const id = new URLSearchParams(hash.split('?')[1]).get('detalle');
    const openOnLoad = /^[1-9][0-9]*$/.test(id ?? '') ? {action:'detail',id:Number(id)} : undefined;
    return <CatalogoConectado key={hash} definition={{...definition,openOnLoad}} controller={useCatalogo(api,rowKey)} />;
}
