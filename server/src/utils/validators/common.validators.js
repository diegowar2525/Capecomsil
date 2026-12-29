const { createHttpError } = require("../errors/http.error");

const validateId = (id) => {
    const idNumerico = Number(id);
    if (
        !["string", "number"].includes(typeof id) ||
        !/^\d+$/.test(String(id)) ||
        !Number.isSafeInteger(idNumerico) ||
        idNumerico <= 0 ||
        idNumerico > 2147483647
    ) {
        throw createHttpError("El ID debe ser un entero positivo válido", 400);
    }
    return idNumerico;
};

const validateDate = (value) => {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000")
    ) {
        throw createHttpError("Las fechas deben tener formato YYYY-MM-DD", 400);
    }
    const fecha = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== value) {
        throw createHttpError("La fecha no existe en el calendario", 400);
    }
    return value;
};

const vencimientoFactura = (emision, vencimiento) => {
    if (vencimiento !== undefined) {
        return vencimiento === null || vencimiento === "" ? null : validateDate(vencimiento);
    }
    const fecha = new Date(`${emision}T00:00:00Z`);
    const dia = fecha.getUTCDate();
    fecha.setUTCDate(1);
    fecha.setUTCMonth(fecha.getUTCMonth() + 1);
    const finDeMes = new Date(fecha);
    finDeMes.setUTCMonth(finDeMes.getUTCMonth() + 1, 0);
    fecha.setUTCDate(Math.min(dia, finDeMes.getUTCDate()));
    return fecha.toISOString().split("T")[0];
};

// Hora local del negocio, sin conversión implícita por zona horaria.
const validateDateTime = (value) => {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?)?$/.test(value)
    ) {
        throw createHttpError(
            "La fecha debe tener formato YYYY-MM-DD o YYYY-MM-DDTHH:mm:ss, sin zona horaria",
            400
        );
    }
    const fecha = validateDate(value.slice(0, 10));
    const hora =
        value.length === 10
            ? "00:00:00"
            : value.slice(11, 16) + (value.length === 16 ? ":00" : value.slice(16));
    const [h, m, segundos = "00"] = hora.split(":");
    const [segundo, fraccion] = segundos.split(".");
    const [horaNumero, minutoNumero, segundoNumero] = [h, m, segundo].map(Number);
    if (horaNumero > 23 || minutoNumero > 59 || segundoNumero > 59) {
        throw createHttpError("La hora no es válida", 400);
    }
    const horaNormalizada = `${h}:${m}:${segundo}${fraccion ? `.${fraccion.padEnd(6, "0")}` : ""}`;
    return `${fecha}T${horaNormalizada}`;
};

const validateDecimal = (value, campo, enteros, decimales) => {
    const formato = new RegExp(`^\\d{1,${enteros}}(\\.\\d{1,${decimales}})?$`);
    if (!["string", "number"].includes(typeof value) || !formato.test(String(value))) {
        throw createHttpError(
            `El campo ${campo} debe ser un decimal no negativo con máximo ${decimales} decimales`,
            400
        );
    }
    return String(value);
};

const validateOptionalText = (value, campo, maximo) => {
    if (value == null) {
        return null;
    }
    if (typeof value !== "string" || (maximo && value.trim().length > maximo)) {
        throw createHttpError(
            `El campo ${campo} debe ser texto${maximo ? ` de máximo ${maximo} caracteres` : ""}`,
            400
        );
    }
    return value.trim() || null;
};

const validateImagenUrl = (value) => {
    const text = validateOptionalText(value, "imagen_url", 2048);
    if (text === null) {
        return null;
    }
    try {
        const url = new URL(text);
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
            throw new Error();
        }
    } catch {
        throw createHttpError("imagen_url debe ser una URL HTTP o HTTPS válida", 400);
    }
    return text;
};

function validateRangoListado(query = {}) {
    const desde = query.fecha_desde === undefined ? null : validateDate(query.fecha_desde);
    const hasta = query.fecha_hasta === undefined ? null : validateDate(query.fecha_hasta);
    if (desde && hasta && desde > hasta) throw createHttpError('Rango de fechas inválido', 400);
    return [desde, hasta];
}

module.exports = {
    validateRangoListado,
    vencimientoFactura,
    validateDateTime,
    validateImagenUrl,
    validateId,
    validateDate,
    validateDecimal,
    validateOptionalText
};
