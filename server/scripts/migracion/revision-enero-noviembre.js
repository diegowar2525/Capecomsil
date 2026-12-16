const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const raiz = path.resolve(__dirname, '../../..');
const base = process.argv[2];
const origenHistorico = 'capecomsil_ensayo_enero_abril_mi_revision';
assert.match(base ?? '', /^capecomsil_ensayo_enero_[a-z0-9_]{1,30}$/);
assert(![origenHistorico, process.env.DB_NAME].includes(base), 'Use una base independiente');

const informes = `.local-migracion/revisiones/${base}`;
const trabajo = `${informes}/trabajo`;
const resolver = archivo => path.resolve(raiz, archivo);
const ejecutar = (archivo, args = [], env = process.env) =>
    execFileSync(process.execPath, [archivo, ...args], { cwd: raiz, env, stdio: 'inherit' });

function correcciones(periodo, scripts) {
    for (const nombre of scripts) {
        const original = `${trabajo}/${periodo}/${nombre}.cjs`;
        const adaptado = original.replace(/\.cjs$/, '.ensayo.cjs');
        let js = fs.readFileSync(resolver(original), 'utf8');
        assert(js.includes(origenHistorico), `Destino sin validar en ${original}`);
        js = js.replaceAll(origenHistorico, base).replaceAll('.local-migracion/2026/', trabajo + '/');
        if (nombre === 'reactivar-facturas-ensayo') {
            js = js.replace('filter(f=>plan.some', 'filter(f=>Number(f.saldo)>0 && plan.some');
        }
        fs.writeFileSync(resolver(adaptado), js);
        ejecutar(resolver(adaptado), ['--aplicar'], { ...process.env, DB_NAME: base });
    }
}

function pendientesOctubre() {
    const original = JSON.parse(fs.readFileSync(resolver('.local-migracion/2026/10/informes/AJUSTES_GASTOS_OCTUBRE.json'), 'utf8'));
    const montos = new Map();
    for (const fila of original.out) {
        montos.set(fila.ticket, (montos.get(fila.ticket) ?? 0) + Math.round(fila.n * 100));
    }
    assert.equal(montos.size, 43);
    assert.equal([...montos.values()].reduce((total, monto) => total + monto, 0), original.moved);
    const pendientes = [...montos].map(([numero_comprobante, centavos]) => ({
        numero_comprobante, monto: (centavos / 100).toFixed(2)
    }));
    fs.writeFileSync(resolver(`${trabajo}/10/informes/PENDIENTES_CIERRE_OCTUBRE.json`), JSON.stringify(pendientes));
}

function main() {
    if (!process.argv.includes('--continuar-abril')) {
        ejecutar(path.join(__dirname, 'revision-enero-abril.js'), [base, '--continuar']);
    }
    fs.cpSync(resolver('.local-migracion/2026'), resolver(trabajo), { recursive: true, force: false, errorOnExist: true });
    const mes = nombre => ejecutar(path.join(__dirname, 'revision-mayo-noviembre.js'), [base, nombre]);
    mes('mayo');
    correcciones('05', ['ajuste-viaticos-petrillo', 'ajuste-peajes-petrillo']);
    mes('junio');
    mes('julio');
    correcciones('07', ['vincular-2038', 'ajustes-julio', 'cargar-cheques-864-879', 'ajustar-cheques-903-916']);
    mes('agosto');
    correcciones('08', ['vincular-2089', 'ajustar-gastos-agosto']);
    mes('septiembre');
    correcciones('09', ['ajustar-gastos-septiembre', 'repartir-pendientes']);
    mes('octubre');
    correcciones('11-actualizado', ['cargar-cheques']);
    mes('noviembre');
    correcciones('11-actualizado', ['ajustar-pendientes', 'cierre-facturas']);
    pendientesOctubre();
    correcciones('10', ['ajustar-gastos-octubre']);
    correcciones('11-actualizado', ['ajuste-facturas', 'cargar-facturacion-historica', 'ajustar-fechas-cobro', 'reactivar-facturas-ensayo']);
    ejecutar(path.join(__dirname, 'aplicar-correcciones-fuentes.js'), [base]);
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
