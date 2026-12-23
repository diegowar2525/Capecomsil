import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';
import { cargarOpciones, listarPaginas } from '../../../services/consultas.api.js';
const path = '/api/gastos';
export const api = {
    ...crearCatalogoApi(path),
    periodo: 'fecha',
    listar: (signal, filtros = {}) => listarPaginas(path, filtros, signal),
    opciones: async signal => {
        const options = await cargarOpciones({id_vehiculo:['/api/vehiculos','id_vehiculo','placa'],id_proveedor:['/api/proveedores','id_proveedor','nombre'],
            id_categoria_gasto:['/api/categorias-gasto','id_categoria_gasto','nombre']},signal);
        return options;
    },
    ejecutar: (action,id,data) => {
        if(action !== 'annul') throw new Error('Acción no admitida.');
        return requestJson(path+'/'+id+'/anular',{method:'POST',data});
    }
};
export const consultarViaticos = ({fecha},signal) => listarPaginas('/api/informes/viaticos',{fecha_desde:fecha,fecha_hasta:fecha},signal);
