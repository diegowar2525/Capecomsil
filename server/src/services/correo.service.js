const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { correoValido } = require("../utils/credenciales-correo");

const configurado = () => correoValido(process.env.GMAIL_FROM)
    && ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"].every(key => Boolean(process.env[key]));
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const plantilla = (titulo, contenido) => `<!doctype html><html lang="es"><body style="margin:0;background:#19191c;color:#dedcde;font-family:Arial,sans-serif;padding:24px"><table role="presentation" width="100%" style="max-width:480px;margin:auto;background:#252528;border:1px solid #555458;border-radius:20px"><tr><td style="padding:32px;text-align:center"><img src="cid:marca-capecomsil" alt="Capecomsil" width="84" height="84" style="display:block;margin:auto;border-radius:50%"><p style="color:#f5b87d;font-size:21px;font-weight:bold">CAPECOMSIL S.A.</p><h1 style="color:#ff777b;font-size:25px">${escapeHtml(titulo)}</h1><div style="font-size:16px;line-height:1.6;color:#dedcde">${contenido}</div><p style="font-size:12px;color:#b8b6ba">Mensaje automático. No compartas tus credenciales.</p></td></tr></table></body></html>`;
const enviar = async (to, asunto, html) => {
    if (!configurado() || !correoValido(to)) throw new Error("Correo no configurado o inválido");
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", body: new URLSearchParams({
            client_id: process.env.GMAIL_CLIENT_ID, client_secret: process.env.GMAIL_CLIENT_SECRET,
            refresh_token: process.env.GMAIL_REFRESH_TOKEN, grant_type: "refresh_token"
        }), signal: AbortSignal.timeout(10000)
    });
    if (!tokenResponse.ok) throw new Error("No se pudo autenticar Gmail");
    const { access_token } = await tokenResponse.json();
    if (!access_token) throw new Error("Gmail no devolvió autorización");
    const subject = `=?UTF-8?B?${Buffer.from(asunto).toString("base64")}?=`;
    const boundary = "capecomsil-related-2026";
    const imagen = readFileSync(resolve(__dirname, "../../../client/src/assets/brand/icono.png"));
    const base64Lines = value => Buffer.from(value).toString("base64").match(/.{1,76}/g).join("\r\n");
    const raw = Buffer.from([
        `From: Capecomsil S.A. <${process.env.GMAIL_FROM}>`, `To: ${to}`, `Subject: ${subject}`,
        "MIME-Version: 1.0", `Content-Type: multipart/related; boundary="${boundary}"`, "",
        `--${boundary}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", base64Lines(html),
        `--${boundary}`, "Content-Type: image/png", "Content-ID: <marca-capecomsil>", "Content-Disposition: inline",
        "Content-Transfer-Encoding: base64", "", base64Lines(imagen), `--${boundary}--`, ""
    ].join("\r\n")).toString("base64url");
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST", headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw }), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error("Gmail rechazó el mensaje");
};
const enviarCodigo = (to, codigo) => enviar(to, "Código de recuperación — Capecomsil", plantilla("Recuperar contraseña",
    `<p>Usa este código para establecer una nueva contraseña.</p><p style="background:#19191c;border:1px solid #666569;border-radius:10px;padding:15px;color:#f5b87d;font-size:32px;letter-spacing:8px;font-weight:bold">${escapeHtml(codigo)}</p><p>Válido durante 10 minutos. Si no solicitaste el código, ignora este mensaje.</p>`));
const enlaceInvitacion = token => {
    const url = new URL(process.env.APP_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "");
    if (url.username || url.password || !["https:", "http:"].includes(url.protocol)
        || (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("APP_PUBLIC_URL inválida");
    url.hash = `/registro?token=${token}`;
    return url.toString();
};
const enviarInvitacion = (to, token) => enviar(to, "Invitación a Capecomsil", plantilla("Invitación al sistema",
    `<p>El administrador te ha invitado a registrar tu cuenta.</p><p><a style="display:inline-block;background:#f5b87d;color:#19191c;padding:14px 24px;border-radius:8px;text-decoration:none;font-weight:bold" href="${escapeHtml(enlaceInvitacion(token))}">Crear mi cuenta</a></p><p>El enlace vence en 48 horas y solo puede usarse una vez.</p>`));

module.exports = { configurado, enviarCodigo, enviarInvitacion, enlaceInvitacion, plantilla };
