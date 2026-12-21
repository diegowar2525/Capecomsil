const pool = require("../config/database");

const buscarCuenta = async (client, nombre) => (await client.query(
    "SELECT id_usuario, correo, activo, correo_recuperacion_habilitado FROM usuario WHERE nombre_usuario=$1 FOR UPDATE", [nombre])).rows[0];
const guardarCodigo = async (client, id, hash) => client.query(`
    INSERT INTO usuario_recuperacion(id_usuario,codigo_hash,expira) VALUES ($1,$2,clock_timestamp()+interval '10 minutes')
    ON CONFLICT (id_usuario) DO UPDATE SET codigo_hash=EXCLUDED.codigo_hash, expira=EXCLUDED.expira, intentos=0`, [id,hash]);
const consultarCodigo = async (client, id) => (await client.query(
    "SELECT codigo_hash,intentos FROM usuario_recuperacion WHERE id_usuario=$1 AND expira>clock_timestamp() FOR UPDATE", [id])).rows[0];
const fallarCodigo = async (client, id) => client.query("UPDATE usuario_recuperacion SET intentos=intentos+1 WHERE id_usuario=$1 AND intentos<5", [id]);
const eliminarCodigo = async (client, id) => client.query("DELETE FROM usuario_recuperacion WHERE id_usuario=$1", [id]);

const consultaInvitaciones = `
    SELECT i.id_invitacion, i.correo, i.id_rol, r.codigo AS rol, i.fecha_creacion, i.expira, i.correo_enviado,
    CASE WHEN i.estado='PENDIENTE' AND i.expira<=clock_timestamp() THEN 'VENCIDA' ELSE i.estado END AS estado
    FROM usuario_invitacion i JOIN rol r USING(id_rol)`;
const listarInvitaciones = async () => (await pool.query(`${consultaInvitaciones} ORDER BY i.id_invitacion DESC`)).rows;
const consultarInvitacion = async (id) => (await pool.query(
    `${consultaInvitaciones} WHERE i.id_invitacion=$1`, [id])).rows[0] ?? null;
const buscarInvitacion = async (client, id) => (await client.query(
    "SELECT * FROM usuario_invitacion WHERE id_invitacion=$1 FOR UPDATE", [id])).rows[0];
const buscarToken = async (client, tokenHash) => (await client.query(`
    SELECT i.* FROM usuario_invitacion i JOIN usuario u ON u.id_usuario=i.id_actor JOIN rol r ON r.id_rol=u.id_rol
    WHERE i.token_hash=$1 AND i.estado='PENDIENTE' AND i.expira>clock_timestamp() AND u.activo
    AND NOT u.requiere_cambio_password AND r.codigo='JEFE' FOR UPDATE OF i`, [tokenHash])).rows[0];
const correoOcupado = async (client, correo) => (await client.query(
    "SELECT EXISTS(SELECT 1 FROM usuario WHERE lower(correo)=lower($1)) AS existe", [correo])).rows[0].existe;
const crearInvitacion = async (client, correo, rol, actor, hash) => {
    await client.query("UPDATE usuario_invitacion SET estado='REVOCADA' WHERE lower(correo)=lower($1) AND estado='PENDIENTE'", [correo]);
    return (await client.query(`
        INSERT INTO usuario_invitacion(correo,id_rol,id_actor,token_hash,expira)
        VALUES ($1,$2,$3,$4,clock_timestamp()+interval '48 hours') RETURNING id_invitacion`, [correo,rol,actor,hash])).rows[0];
};
const revocarInvitacion = async (client, id) => client.query("UPDATE usuario_invitacion SET estado='REVOCADA' WHERE id_invitacion=$1 AND estado='PENDIENTE'", [id]);
const marcarEnviada = async (id) => pool.query("UPDATE usuario_invitacion SET correo_enviado=true WHERE id_invitacion=$1", [id]);
const aceptarInvitacion = async (client, id, usuario) => client.query(
    "UPDATE usuario_invitacion SET estado='ACEPTADA',id_usuario=$2 WHERE id_invitacion=$1", [id,usuario]);
const habilitarCuenta = async (client, id) => client.query(
    "UPDATE usuario SET requiere_cambio_password=false,correo_recuperacion_habilitado=true WHERE id_usuario=$1", [id]);

module.exports = { buscarCuenta, guardarCodigo, consultarCodigo, fallarCodigo, eliminarCodigo, listarInvitaciones, consultarInvitacion,
    buscarInvitacion, buscarToken, correoOcupado, crearInvitacion, revocarInvitacion, marcarEnviada, aceptarInvitacion, habilitarCuenta };
