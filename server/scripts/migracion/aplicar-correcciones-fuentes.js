const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const {
    corregirViaje, transaccion, cerrarCostos, conciliarLiquidaciones, reclasificarViaticos,
    clasificarPrestamos, completarRemuneraciones, conciliarCatalogos, verificarFacturacionNoviembre
} = require('./comun/correcciones-fuentes');

const base = process.argv[2];
assert.match(base ?? '', /^capecomsil_ensayo_enero_[a-z0-9_]{1,30}$/);
assert(!['capecomsil_ensayo_enero_abril_mi_revision', process.env.DB_NAME].includes(base));
const raiz = path.resolve(__dirname, '../../../.local-migracion/2026');
const cliente = new Client({
    database: base, host: process.env.DB_HOST, port: process.env.DB_PORT,
    user: process.env.DB_USER, password: process.env.DB_PASSWORD
});

async function main() {
    await cliente.connect();
    try {
        const { rows: [actual] } = await cliente.query('SELECT current_database() nombre');
        assert.equal(actual.nombre, base);
        const { rows: [territorio] } = await cliente.query('SELECT count(*)::int ciudades FROM ciudad');
        if (!territorio.ciudades) {
            await cliente.query(fs.readFileSync(path.resolve(__dirname, '../../../database/migrations/065_catalogo_territorial_ecuador.sql'), 'utf8'));
        }
        const decision = JSON.parse(fs.readFileSync(path.join(raiz, '07/correccion-transp-336.json'), 'utf8'));
        const viaje = await transaccion(cliente, () => corregirViaje(cliente, decision));
        console.log(JSON.stringify({ viaje }));
        const plan = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/decisiones-cierre-portables.json'), 'utf8'));
        const costos = await transaccion(cliente, () => cerrarCostos(cliente, plan.candidatos));
        console.log(JSON.stringify({ costos }));
        const reclasificacion = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/reclasificacion-viaticos-portable.json'), 'utf8'));
        const viaticosReclasificados = await transaccion(cliente, () => reclasificarViaticos(cliente, reclasificacion));
        console.log(JSON.stringify({ viaticosReclasificados }));
        const prestamos = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/clasificacion-prestamos-mechita.json'), 'utf8'));
        await transaccion(cliente, () => clasificarPrestamos(cliente, prestamos));
        const remuneraciones = await transaccion(cliente, () => completarRemuneraciones(cliente, decision));
        console.log(JSON.stringify({ remuneraciones }));
        const cambios = JSON.parse(fs.readFileSync(path.join(raiz, '../plan-conciliacion-liquidaciones.json'), 'utf8')).cambios;
        const liquidaciones = await transaccion(cliente, async () => {
            for (const { nombre, nuevo } of cambios) {
                await cliente.query('UPDATE empresa SET nombre=$2 WHERE nombre=$1', [nombre, nuevo]);
            }
            return conciliarLiquidaciones(cliente, plan);
        });
        console.log(JSON.stringify({ liquidaciones }));
        const catalogos = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/catalogos-al-corte.json'), 'utf8'));
        await transaccion(cliente, () => conciliarCatalogos(cliente, catalogos));
        const { sheet } = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/informes/AUDITORIA_FACTURACION_DATOS.json'), 'utf8'));
        const facturas = await verificarFacturacionNoviembre(cliente, sheet);
        fs.writeFileSync(path.join(raiz, '../revisiones', base, 'COTEJO-FACTURACION-NOVIEMBRE.json'), JSON.stringify(facturas, null, 2));
        console.log(JSON.stringify({ comprobadas: facturas.comprobadas, anuladasEnFuente: facturas.anuladasEnFuente.length,
            filasCierre: facturas.cierre.length }));
    } finally {
        await cliente.end();
    }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
