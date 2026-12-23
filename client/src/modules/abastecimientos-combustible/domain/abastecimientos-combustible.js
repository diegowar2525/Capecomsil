import { prepararCampos } from '../../../domain/catalogo.js';
import { fields } from '../abastecimientos-combustible.fields.js';

export function cambiarAbastecimiento(event, change, proveedores = []) {
    const { name, value } = event.target;
    change(event);
    if (name !== 'id_proveedor') return;
    const proveedor = proveedores.find(opcion => opcion.value === String(value));
    const checked = proveedor?.label.trim().toUpperCase() === 'MECHITA';
    change({ target: { name: 'recibo_mechita', type: 'checkbox', checked } });
}

export function prepare(values, catalogos, registro, action) {
    const data = prepararCampos(action?.fields ?? fields, values);
    return data;
}
