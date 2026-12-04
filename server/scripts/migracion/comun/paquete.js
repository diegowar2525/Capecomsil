const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const huella = value => crypto.createHash('sha256').update(value).digest('hex');
function periodo(valor) {
    assert.match(valor || '', /^\d{4}-(0[1-9]|1[0-2])$/, 'Período requerido: YYYY-MM');
    const [anio, mes] = valor.split('-').map(Number);
    const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return { inicio: `${valor}-01`, fin: `${valor}-${dias}`, siguiente: mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01` };
}
function centavos(value) {
    assert.match(String(value), /^\d+(\.\d{1,2})?$/, 'Importe no negativo con máximo dos decimales');
    const [entero, decimal = ''] = String(value).split('.');
    const total = Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
    assert(Number.isSafeInteger(total), 'Importe fuera de rango');
    return total;
}
function validar(p) {
    assert.equal(p.version, 1, 'Versión de paquete mensual no admitida');
    periodo(p.periodo);
    assert.equal(p.estado, 'REVISADO', 'El paquete aún no está revisado');
    assert(Array.isArray(p.fuentes) && p.fuentes.length, 'Faltan fuentes');
    assert(Array.isArray(p.referencias), 'Faltan referencias de catálogos');
    assert(Array.isArray(p.movimientos) && p.movimientos.length, 'Paquete sin movimientos');
    assert(Array.isArray(p.decisiones) && Array.isArray(p.exclusiones), 'Declare decisiones y exclusiones, incluso vacías');
    const archivos = new Set();
    for (const f of p.fuentes) {
        assert(f.clave && !archivos.has(f.clave), 'Fuente duplicada o sin clave');
        archivos.add(f.clave);
        assert.match(f.sha256 || '', /^[a-f0-9]{64}$/, 'Huella de fuente inválida');
        assert(typeof f.archivo === 'string' && f.archivo, 'Falta archivo fuente');
    }
    const claves = new Set();
    for (const r of [...p.referencias, ...p.movimientos]) {
        assert(typeof r.clave === 'string' && /^[\w! .:/|áéíóúñÁÉÍÓÚÑ-]+$/.test(r.clave), 'Clave de origen inválida');
        assert(!claves.has(r.clave), `Clave duplicada: ${r.clave}`);
        assert(!r.clave.startsWith('automatico/') && !r.clave.includes('/detalle/') && !r.clave.endsWith('/viatico'), 'Clave reservada para registros derivados');
        claves.add(r.clave);
    }
    const conteos = {};
    for (const m of p.movimientos) {
        assert(m.datos && typeof m.datos === 'object' && !Array.isArray(m.datos), `Datos ausentes: ${m.clave}`);
        assert(archivos.has(m.fuente?.archivo) && m.fuente.hoja && Number.isInteger(m.fuente.fila) && m.fuente.fila > 0, `Evidencia ausente: ${m.clave}`);
        conteos[m.tipo] = (conteos[m.tipo] || 0) + 1;
    }
    assert.deepEqual(p.controles?.conteos, conteos, 'Los conteos esperados no coinciden con el paquete');
    assert(Array.isArray(p.controles?.sumas), 'Declare controles de importes');
    for (const control of p.controles.sumas) {
        const registros = p.movimientos.filter(m => m.tipo === control.tipo);
        assert(registros.length, 'Control sin movimientos');
        assert.equal(registros.reduce((n, m) => n + centavos(m.datos[control.campo]), 0), centavos(control.total), `Total no conciliado: ${control.tipo}.${control.campo}`);
    }
    return p;
}
function leer(fichero) {
    const ruta = path.resolve(fichero);
    const raw = fs.readFileSync(ruta);
    const p = validar(JSON.parse(raw));
    // La fuente se conserva inmutable; no confiar solo en la huella declarada.
    for (const f of p.fuentes) assert.equal(huella(fs.readFileSync(path.resolve(path.dirname(ruta), f.archivo))), f.sha256, `Cambió la fuente ${f.archivo}`);
    return { paquete: p, hash: huella(raw), ruta };
}
module.exports = { huella, periodo, centavos, validar, leer };
