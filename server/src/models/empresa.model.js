const pool = require("../config/database");
const findAll = async (client = pool) => (await client.query(`SELECT * FROM empresa ORDER BY id_empresa`)).rows;
const findById = async (id, client = pool) => (await client.query(`SELECT * FROM empresa WHERE id_empresa = $1`, [id])).rows[0] ?? null;
const create = async ({ nombre, ruc, estado, representante_legal = null }, client = pool) => (await client.query(
    `INSERT INTO empresa (nombre, ruc, estado, representante_legal) VALUES ($1, $2, $3, $4) RETURNING *`,
    [nombre, ruc, estado, representante_legal]
)).rows[0] ?? null;
const update = async (id, { nombre, ruc, estado, representante_legal }, client = pool) => (await client.query(
    `UPDATE empresa SET nombre = $1, ruc = $2, estado = $3,
        representante_legal = CASE WHEN $5 THEN $6 ELSE representante_legal END
        WHERE id_empresa = $4 RETURNING *`,
    [nombre, ruc, estado, id, representante_legal !== undefined, representante_legal ?? null]
)).rows[0] ?? null;
const remove = async (id, client = pool) => (await client.query(`DELETE FROM empresa WHERE id_empresa = $1 RETURNING *`, [id])).rows[0] ?? null;
module.exports = { findAll, findById, create, update, remove };
