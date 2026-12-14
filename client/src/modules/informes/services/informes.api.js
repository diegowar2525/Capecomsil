import { cargarOpciones, listarPaginas } from '../../../services/consultas.api.js';
export const crearConsultaInforme = id => ({
    buscar: (params, signal) => listarPaginas(`/api/informes/${id}`, params, signal),
    opciones: signal => cargarOpciones(id === 'viaticos'
        ? { id_chofer: ['/api/choferes', 'id_chofer', 'nombre'] }
        : { id_vehiculo: ['/api/vehiculos', 'id_vehiculo', 'placa'] }, signal)
});
