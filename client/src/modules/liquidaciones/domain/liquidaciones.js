import { prepararCampos } from '../../../domain/catalogo.js';
import { limitesMes } from '../../../domain/atajosResumen.js';
import { fields } from '../liquidaciones.fields.js';
export function prepare(values, catalogos, registro, action) {
 const data = prepararCampos(action.fields ?? fields, values);
 delete data.seleccion_entregas;
 return registro ? { ...data, version: registro.version } : data;
}
export function prepareAction(action, values, registro) {
 const data = prepararCampos(action.fields ?? [], values);
 if (action.id === 'available') {
     const inicio = limitesMes(data.periodo_inicio);
     const fin = limitesMes(data.periodo_fin);
     if (!inicio || !fin || inicio.fecha_desde > fin.fecha_hasta) throw new Error('Selecciona un rango de meses válido.');
     return { ...data, periodo_inicio: inicio.fecha_desde, periodo_fin: fin.fecha_hasta };
 }
 if (action.id === 'invoice') return { ...data, id_empresa: registro.id_empresa, id_liquidaciones: [registro.id_liquidacion] };
 return registro && action.id !== 'invoice' ? { ...data, version: registro.version } : data;
}
