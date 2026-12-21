const { test } = require("node:test");
const assert = require("node:assert/strict");
const { generarCodigo, generarToken, digest, hashCodigo, coincide, correoValido } = require("../src/utils/credenciales-correo");
const pool = require("../src/config/database");
const model = require("../src/models/acceso_correo.model");
const intentos = require("../src/models/autenticacion_intento.model");
const auth = require("../src/models/auth.model");
const sesion = require("../src/models/sesion.model");
const historial = require("../src/models/usuario_historial.model");
const service = require("../src/services/acceso_correo.service");
const mail = require("../src/services/correo.service");
const { exigirJefe } = require("../src/middlewares/auth.middleware");

test("Códigos y tokens: formato, HMAC contextual, comparación y correo sin inyección", () => {
    for (let i = 0; i < 50; i++) assert.match(generarCodigo(), /^\d{6}$/);
    assert.match(generarToken(), /^[a-f0-9]{64}$/);
    assert.equal(digest(generarToken()).length, 32);
    const secret = "a".repeat(32);
    assert.equal(coincide(hashCodigo(1, "012345",secret), hashCodigo(1, "012345",secret)), true);
    assert.equal(coincide(hashCodigo(1, "012345",secret), hashCodigo(2, "012345",secret)), false);
    assert.throws(() => hashCodigo(1,"012345","corto"));
    assert.equal(correoValido("operador@example.com"), true);
    assert.equal(correoValido("a@example.com\r\nBcc: b@example.com"), false);
});

test("Solo JEFE administra incluso si otro rol tiene un permiso por error", () => {
    let error;
    exigirJefe({ auth: { usuario: { rol: "OPERADOR" }, permisos: ["usuarios.consultar"] } }, {}, e => { error = e; });
    assert.equal(error.status,403);
    exigirJefe({ auth: { usuario: { rol:"JEFE" } } }, {}, e => assert.equal(e,undefined));
});

test("Recuperación: respuesta genérica, cinco fallos, código único y revocación de sesiones", async t => {
    const anterior = process.env.AUTH_RECOVERY_SECRET;
    process.env.AUTH_RECOVERY_SECRET = "s".repeat(32);
    t.after(() => { if (anterior === undefined) delete process.env.AUTH_RECOVERY_SECRET; else process.env.AUTH_RECOVERY_SECRET = anterior; });
    const client = { query: async () => {}, release() {} };
    t.mock.method(pool, "connect", async () => client);
    t.mock.method(intentos,"registrar", async () => 1);
    t.mock.method(intentos,"limpiarVencidos", async () => {});
    t.mock.method(mail,"configurado", () => true);
    let cuenta = null;
    let registro;
    let codigo;
    t.mock.method(model,"buscarCuenta", async () => cuenta);
    t.mock.method(model,"guardarCodigo", async (_,id,hash) => { registro = { codigo_hash:hash, intentos:0 }; });
    t.mock.method(mail,"enviarCodigo", async (_,value) => { codigo=value; });
    t.mock.method(model,"consultarCodigo", async () => registro);
    t.mock.method(model,"fallarCodigo", async () => { registro.intentos++; });
    t.mock.method(model,"eliminarCodigo", async () => { registro=null; });
    const update = t.mock.method(auth,"updatePassword", async () => {});
    const revoke = t.mock.method(sesion,"revocarByUsuario", async () => {});
    t.mock.method(historial,"create", async () => {});
    const inexistente = await service.solicitarCodigo({ nombre_usuario:"operador" },"ip");
    cuenta = { id_usuario:1, correo:"operador@example.com", activo:true, correo_recuperacion_habilitado:true };
    assert.deepEqual(await service.solicitarCodigo({ nombre_usuario:"operador" },"ip"), inexistente);
    const data = { nombre_usuario:"operador", password_nueva:"Contraseña nueva segura", codigo };
    const incorrecto = codigo === "000000" ? "111111" : "000000";
    for (let i=0;i<5;i++) await assert.rejects(service.recuperar({ ...data,codigo:incorrecto },"ip"),{ status:400 });
    await assert.rejects(service.recuperar(data,"ip"),{ status:400 });
    assert.equal(update.mock.callCount(),0);
    await service.solicitarCodigo({ nombre_usuario:"operador" },"ip");
    const nuevo = { ...data,codigo };
    await service.recuperar(nuevo,"ip");
    assert.equal(update.mock.callCount(),1);
    assert.equal(revoke.mock.callCount(),1);
    await assert.rejects(service.recuperar(nuevo,"ip"),{ status:400 });
});

test("Gmail: mensaje MIME con imagen existente y sin credenciales en el cuerpo", async t => {
    const variables = { GMAIL_FROM:"test@example.com", GMAIL_CLIENT_ID:"client-test", GMAIL_CLIENT_SECRET:"secret-test", GMAIL_REFRESH_TOKEN:"refresh-test" };
    const antes = Object.fromEntries(Object.keys(variables).map(k => [k,process.env[k]]));
    Object.assign(process.env,variables);
    t.after(() => { for (const [k,v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k]=v; } });
    const llamada = t.mock.method(globalThis,"fetch", async (url, options) => {
        if (url.includes("oauth2")) return { ok:true,json:async () => ({ access_token:"access-test" }) };
        const mime = Buffer.from(JSON.parse(options.body).raw,"base64url").toString();
        assert.match(mime,/To: operador@example.com/);
        assert.match(mime,/Content-ID: <marca-capecomsil>/);
        assert.ok(!mime.includes("secret-test"));
        assert.ok(!mime.includes("refresh-test"));
        return { ok:true };
    });
    await mail.enviarCodigo("operador@example.com","012345");
    assert.equal(llamada.mock.callCount(),2);
});

test("Invitación: el jefe fija el correo y rol; token de un solo uso y registro sin contraseña temporal", async t => {
    const actor = { id_usuario: 1, id_rol:1, rol:"JEFE", activo:true, requiere_cambio_password:false };
    const usuario = require("../src/models/usuario.model");
    const roles = require("../src/models/rol.model");
    const permisos = require("../src/models/rol_permiso.model");
    const client = { query:async () => {}, release() {} };
    t.mock.method(pool,"connect",async () => client);
    t.mock.method(usuario,"lockAdministracion",async () => {});
    t.mock.method(usuario,"findByIdForUpdate",async () => actor);
    t.mock.method(permisos,"findByRol",async () => [{codigo:"usuarios.crear"}]);
    t.mock.method(roles,"findById",async () => ({id_rol:2}));
    t.mock.method(mail,"configurado",() => true);
    t.mock.method(mail,"enlaceInvitacion",() => "https://example.com");
    t.mock.method(intentos,"limpiarVencidos",async () => {});
    t.mock.method(intentos,"registrar",async () => 1);
    t.mock.method(model,"correoOcupado",async () => false);
    let invitacion;
    let token;
    t.mock.method(model,"crearInvitacion",async (_,correo,id_rol,id_actor,hash) => {
        invitacion={id_invitacion:1,correo,id_rol,id_actor,hash};
        return {id_invitacion:1};
    });
    t.mock.method(mail,"enviarInvitacion",async (_,value) => { token=value; });
    t.mock.method(model,"marcarEnviada",async () => {});
    t.mock.method(model,"buscarToken",async (_,hash) => invitacion && coincide(hash,invitacion.hash) ? invitacion : null);
    const crear = t.mock.method(usuario,"create",async (_,data) => {
        assert.equal(data.correo,"operador@example.com");
        assert.equal(data.id_rol,2);
        assert.match(data.password_hash,/^scrypt\$/);
        return {id_usuario:7};
    });
    const habilitar = t.mock.method(model,"habilitarCuenta",async () => {});
    t.mock.method(model,"aceptarInvitacion",async () => { invitacion=null; });
    t.mock.method(historial,"create",async () => {});
    const result=await service.invitar({correo:"operador@example.com",id_rol:2},1);
    assert.equal(result.correo_enviado,true);
    assert.equal(Object.hasOwn(result,"token"),false);
    const data={ token,nombre:"Usuario de prueba",nombre_usuario:"operador",password:"Contraseña segura 123",id_rol:1,correo:"otro@example.com" };
    await service.registrar(data,"ip");
    assert.equal(crear.mock.callCount(),1);
    assert.equal(habilitar.mock.callCount(),1);
    await assert.rejects(service.registrar(data,"ip"),{status:400});
});
