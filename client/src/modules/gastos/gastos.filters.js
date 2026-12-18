import { seleccion, rangoFechas, rangoImporte, estadoOperacion } from '../../domain/filtrosOperativos.js';
export const filtroCategoria = {
    ...seleccion('id_categoria_gasto', 'Categoría', 'nombre_categoria_gasto'),
    matches: (gasto, categoria) => categoria === 'sin-categoria'
        ? gasto.id_categoria_gasto == null
        : String(gasto.id_categoria_gasto) === categoria
};
export const filters = [estadoOperacion(), ...rangoFechas('fecha'), filtroCategoria,
    { ...seleccion('con_comprobante', 'Comprobante'), field: 'numero_comprobante', operator: 'presence',
        options: [{ value: 'true', label: 'Con comprobante' }, { value: 'false', label: 'Sin comprobante' }] },
    seleccion('id_vehiculo','Vehículo','placa'), seleccion('id_proveedor','Proveedor','nombre_proveedor'), ...rangoImporte('monto')];
