import { seleccion, rangoFechas, rangoImporte, estadoOperacion } from '../../domain/filtrosOperativos.js';
export const filters = [estadoOperacion(false), seleccion('id_empresa','Empresa','nombre_empresa'), seleccion('id_factura','Factura','numero_factura'), seleccion('forma_pago','Forma de pago'), seleccion('banco','Banco'), ...rangoFechas('fecha_pago'), ...rangoImporte('monto')];
