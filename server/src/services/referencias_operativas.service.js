const { createHttpError } = require('../utils/errors/http.error');
const validarReferencias = async (client, data) => {
  for (const [campo, tabla] of [['id_vehiculo', 'vehiculo'], ['id_proveedor', 'proveedor']]) {
    if (data[campo] && !(await client.query(`SELECT 1 FROM ${tabla} WHERE ${campo}=$1 FOR SHARE`, [data[campo]])).rowCount)
      throw createHttpError(`No existe la referencia ${campo}`, 400);
  }
};
module.exports = { validarReferencias };
