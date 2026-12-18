import { prepararCampos } from '../../../domain/catalogo.js';
import { fields } from '../facturacion.fields.js';
export function prepare(values, catalogos, registro, action) {
    if (!values.renglones || (action?.id && action.id !== 'create')) return prepararCampos(action?.fields ?? fields, values);
    const encabezado = prepararCampos(fields.filter(field => field.name !== 'id_liquidaciones'), values);
    const decimal = value => String(value ?? '').trim().replace(',', '.');
    return { ...encabezado, total_declarado: decimal(values.total_declarado),
        renglones: values.renglones.map(row => ({
            ...row, id_liquidacion: row.id_liquidacion ? Number(row.id_liquidacion) : null,
            mes_desde: row.mes_desde && row.mes_desde + '-01',
            mes_hasta: row.mes_hasta && row.mes_hasta + '-01',
            importe: decimal(row.importe), galones: decimal(row.galones), tarifa: decimal(row.tarifa)
        })) };
}
