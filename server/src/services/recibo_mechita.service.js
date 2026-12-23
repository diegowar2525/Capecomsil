const { validateDate, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

async function registrar(client, numero, fecha, usuario, data) {
    numero = validateOptionalText(numero, 'número del recibo', 100);
    if (!numero || data.pagado || data.id_factura_proveedor)
        throw createHttpError('Indique el número del recibo sin asociar factura ni pago', 400);
    const [recibo] = (await client.query(`
        INSERT INTO recibo_mechita(numero,fecha,id_usuario) VALUES ($1,$2,$3)
        ON CONFLICT DO NOTHING RETURNING id_recibo_mechita`,
        [numero, validateDate(fecha), usuario])).rows;
    if (!recibo) throw createHttpError('Ese recibo de Mechita ya se registró en esa fecha', 409);
    return recibo.id_recibo_mechita;
}
module.exports = { registrar };
