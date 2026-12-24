import { prepararCampos, campoVisible } from '../../../domain/catalogo.js';
import { fields } from '../gastos.fields.js';
export function prepare(values, catalogos, registro, action) {
    const data = prepararCampos(action?.fields ?? fields, {
        ...values, recibo_mechita: values.pagado_por === 'MECHITA' && values.recibo_mechita
    });
    return data;
}

// El detalle ya muestra descripción, vehículo y proveedor mediante columns.
// La pregunta "origen" sirve para elegir el formulario, no para repetir el tipo registrado.
export function detailFields(registro) {
    const soloFormulario = new Set(['descripcion', 'origen', 'id_vehiculo', 'id_proveedor', 'id_categoria_gasto', 'recibo_mechita']);
    return fields.filter(field => !soloFormulario.has(field.name) && campoVisible(field, registro));
}
