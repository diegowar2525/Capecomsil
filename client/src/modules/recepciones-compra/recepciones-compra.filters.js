import { seleccion, rangoFechas, estadoOperacion } from '../../domain/filtrosOperativos.js';

export const filters = [seleccion('numero_factura', 'Factura'), estadoOperacion(true), seleccion('numero_comprobante','Comprobante'), ...rangoFechas('fecha_recepcion')];
