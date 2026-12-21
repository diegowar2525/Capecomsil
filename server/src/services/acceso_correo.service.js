const pool = require("../config/database");
const model = require("../models/acceso_correo.model");
const usuarios = require("../models/usuario.model");
const roles = require("../models/rol.model");
const permisos = require("../models/rol_permiso.model");
const intentos = require("../models/autenticacion_intento.model");
const sesiones = require("../models/sesion.model");
const auth = require("../models/auth.model");
const historial = require("../models/usuario_historial.model");
const mail = require("./correo.service");
const { hashPassword } = require("../utils/password");
const { validateNombreUsuario, validatePassword, validatePrimerJefe } = require("../utils/validators/auth.validators");
const { validateId } = require("../utils/validators/common.validators");
const { digest, generarCodigo, generarToken, hashCodigo, coincide, correoValido } = require("../utils/credenciales-correo");
const { createHttpError } = require("../utils/errors/http.error");

const transaccion = async (fn) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        if (error.code === "23505") throw createHttpError("El nombre de usuario ya está registrado", 409);
        throw error;
    } finally { client.release(); }
};
const limitar = async (key, max, silencioso = false) => {
    const hash = digest(key);
    if (await intentos.registrar(hash) <= max) return true;
    if (silencioso) return false;
    const error = createHttpError("Demasiados intentos. Espera antes de volver a intentar.", 429);
    error.retryAfter = await intentos.consultarEspera(hash);
    throw error;
};
const respuesta = { message: "Si la cuenta tiene un correo de recuperación habilitado, recibirás un código." };
const solicitarCodigo = async (data, ip) => {
    const nombre = validateNombreUsuario(data?.nombre_usuario);
    await intentos.limpiarVencidos();
    await limitar(`recuperacion:solicitar:ip:${ip}`, 30);
    if (!await limitar(`recuperacion:solicitar:cuenta:${nombre}`, 3, true)) return respuesta;
    if (!mail.configurado() || (process.env.AUTH_RECOVERY_SECRET || "").length < 32) return respuesta;
    const codigo = generarCodigo();
    const correo = await transaccion(async client => {
        const usuario = await model.buscarCuenta(client, nombre);
        if (!usuario?.activo || !usuario.correo_recuperacion_habilitado || !correoValido(usuario.correo)) return null;
        await model.guardarCodigo(client, usuario.id_usuario, hashCodigo(usuario.id_usuario, codigo));
        return usuario.correo;
    });
    // La respuesta no revela si existe la cuenta ni si Gmail aceptó el envío.
    if (correo) void mail.enviarCodigo(correo, codigo).catch(() => console.error("No se pudo enviar un código de recuperación"));
    return respuesta;
};
const recuperar = async (data, ip) => {
    const nombre = validateNombreUsuario(data?.nombre_usuario);
    const password = validatePassword(data?.password_nueva, true);
    if (typeof data?.codigo !== "string" || !/^\d{6}$/.test(data.codigo)) throw createHttpError("Introduce un código de seis dígitos", 400);
    await intentos.limpiarVencidos();
    await limitar(`recuperacion:confirmar:ip:${ip}`, 30);
    await limitar(`recuperacion:confirmar:cuenta:${nombre}`, 10);
    if ((process.env.AUTH_RECOVERY_SECRET || "").length < 32) throw createHttpError("Código inválido o vencido", 400);
    const ok = await transaccion(async client => {
        const usuario = await model.buscarCuenta(client, nombre);
        if (!usuario?.activo || !usuario.correo_recuperacion_habilitado) return false;
        const codigo = await model.consultarCodigo(client, usuario.id_usuario);
        if (!codigo || codigo.intentos >= 5) return false;
        if (!coincide(codigo.codigo_hash, hashCodigo(usuario.id_usuario, data.codigo))) {
            await model.fallarCodigo(client, usuario.id_usuario);
            return false;
        }
        await model.eliminarCodigo(client, usuario.id_usuario);
        await auth.updatePassword(client, usuario.id_usuario, await hashPassword(password));
        await sesiones.revocarByUsuario(client, usuario.id_usuario);
        await historial.create(client, { id_usuario: usuario.id_usuario, id_actor: usuario.id_usuario,
            accion: "RESTABLECER_PASSWORD", motivo: "Recuperación por correo", anterior: null, posterior: { requiere_cambio_password: false } });
        return true;
    });
    if (!ok) throw createHttpError("Código inválido o vencido. Solicita uno nuevo.", 400);
    return { message: "Contraseña actualizada. Inicia sesión nuevamente." };
};
const verificarJefe = async (client, idActor, permiso) => {
    await usuarios.lockAdministracion(client);
    const actor = await usuarios.findByIdForUpdate(client, idActor);
    const lista = actor ? await permisos.findByRol(actor.id_rol, client) : [];
    if (!actor?.activo || actor.rol !== "JEFE" || actor.requiere_cambio_password || !lista.some(p => p.codigo === permiso)) {
        throw createHttpError("Solo el jefe puede administrar invitaciones", 403);
    }
};
const invitar = async (data, idActor, idReenvio = null) => {
    if (!mail.configurado()) throw createHttpError("Configura el servicio de correo antes de invitar usuarios", 503);
    mail.enlaceInvitacion("prueba");
    const token = generarToken();
    const resultado = await transaccion(async client => {
        await verificarJefe(client, idActor, "usuarios.crear");
        if (idReenvio !== null) {
            const anterior = await model.buscarInvitacion(client, validateId(idReenvio));
            if (!anterior || anterior.estado !== "PENDIENTE") throw createHttpError("La invitación ya no está pendiente", 409);
            data = anterior;
        }
        const correo = typeof data?.correo === "string" ? data.correo.trim().toLowerCase() : "";
        if (!correoValido(correo)) throw createHttpError("Correo electrónico inválido", 400);
        const idRol = validateId(data?.id_rol);
        if (!await roles.findById(idRol, client)) throw createHttpError("Rol no encontrado", 404);
        if (await model.correoOcupado(client, correo)) throw createHttpError("El correo ya pertenece a un usuario", 409);
        return { ...await model.crearInvitacion(client, correo, idRol, idActor, digest(token)), correo };
    });
    try {
        await mail.enviarInvitacion(resultado.correo, token);
        await model.marcarEnviada(resultado.id_invitacion);
        return { ...resultado, correo_enviado: true };
    } catch {
        console.error("No se pudo confirmar el envío de una invitación");
        return { ...resultado, correo_enviado: false };
    }
};
const revocar = async (id, idActor) => transaccion(async client => {
    await verificarJefe(client, idActor, "usuarios.crear");
    const anterior = await model.buscarInvitacion(client, validateId(id));
    if (!anterior || anterior.estado !== "PENDIENTE") throw createHttpError("La invitación ya no está pendiente", 409);
    await model.revocarInvitacion(client, anterior.id_invitacion);
    return { message: "Invitación revocada" };
});
const registrar = async (data, ip) => {
    const perfil = validatePrimerJefe(data);
    if (typeof data?.token !== "string" || !/^[a-f0-9]{64}$/.test(data.token)) throw createHttpError("Invitación inválida o vencida", 400);
    await intentos.limpiarVencidos();
    await limitar(`invitacion:registro:ip:${ip}`, 30);
    return transaccion(async client => {
        await usuarios.lockAdministracion(client);
        const invitacion = await model.buscarToken(client, digest(data.token));
        if (!invitacion) throw createHttpError("Invitación inválida o vencida", 400);
        if (await model.correoOcupado(client, invitacion.correo)) throw createHttpError("El correo ya pertenece a un usuario", 409);
        const creado = await usuarios.create(client, { ...perfil, correo: invitacion.correo, id_rol: invitacion.id_rol,
            password_hash: await hashPassword(perfil.password) });
        await model.habilitarCuenta(client, creado.id_usuario);
        await model.aceptarInvitacion(client, invitacion.id_invitacion, creado.id_usuario);
        await historial.create(client, { id_usuario: creado.id_usuario, id_actor: invitacion.id_actor, accion: "CREAR",
            motivo: "Registro por invitación", anterior: null, posterior: { nombre_usuario: perfil.nombre_usuario, nombre: perfil.nombre,
                correo: invitacion.correo, id_rol: invitacion.id_rol, activo: true, requiere_cambio_password: false, correo_recuperacion_habilitado: true } });
        return { message: "Cuenta creada. Ya puedes iniciar sesión." };
    });
};
const consultar = async (id) => {
    const invitacion = await model.consultarInvitacion(validateId(id));
    if (!invitacion) throw createHttpError("Invitación no encontrada", 404);
    return invitacion;
};

module.exports = { solicitarCodigo, recuperar, invitar, revocar, registrar, consultar, listar: model.listarInvitaciones };
