import { seleccion, rangoFechas, rangoImporte, estadoOperacion } from '../../domain/filtrosOperativos.js';
export const filters = [estadoOperacion(true), ...rangoFechas('fecha_emision'), seleccion('id_proveedor','Proveedor','nombre_proveedor'),
    seleccion('categoria','Categoría'), seleccion('numero_factura','Número de factura'), seleccion('estado_pago','Estado de pago'),
    { ...seleccion('estado_recepcion', 'Estado de recepción'), options: [
        { value: 'PENDIENTE', label: 'Pendiente' }, { value: 'PARCIAL', label: 'Parcial' },
        { value: 'COMPLETA', label: 'Completa' }, { value: 'NO_APLICA', label: 'No aplica' }
    ] },
    {name:'vencida',label:'Vencida',type:'select',options:[{value:'true',label:'Sí'},{value:'false',label:'No'}]},
    ...rangoImporte('total'), ...rangoImporte('saldo_pendiente','Saldo pendiente')];
