const { randomInt, randomBytes, createHash, createHmac, timingSafeEqual } = require("node:crypto");

const digest = (value) => createHash("sha256").update(value).digest();
const generarCodigo = () => String(randomInt(0, 1000000)).padStart(6, "0");
const generarToken = () => randomBytes(32).toString("hex");
const hashCodigo = (id, code, secret = process.env.AUTH_RECOVERY_SECRET) => {
    if (!secret || secret.length < 32) throw new Error("Configure AUTH_RECOVERY_SECRET");
    return createHmac("sha256", secret).update(`${id}:${code}`).digest();
};
const coincide = (a, b) => Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.length === b.length && timingSafeEqual(a, b);
const correoValido = (value) => typeof value === "string" && value.length <= 254
    && /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value);

module.exports = { digest, generarCodigo, generarToken, hashCodigo, coincide, correoValido };
