const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const {
    corregirViaje, transaccion, cerrarCostos, conciliarLiquidaciones, reclasificarViaticos,
    clasificarPrestamos, completarRemuneraciones, registrarSueldosExtraDeGastos, registrarAnticipoEnero,
    conciliarCatalogos, verificarFacturacionNoviembre, reclasificarDieselCadme,
    incorporarFacturasConfirmadas, guardarAjustesFacturasConfirmadas, recuperarEntregaSanJacinto, corregirFactura207
} = require('./comun/correcciones-fuentes');
const { aplicarCostosRecientes, reactivarVigenciasNoviembre } = require('./comun/correcciones-operativas-recientes');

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
        await cliente.query(fs.readFileSync(path.resolve(__dirname, '../../../database/migrations/073_servicio_factura_sin_viajes.sql'), 'utf8'));
        const { rows: [territorio] } = await cliente.query('SELECT count(*)::int ciudades FROM ciudad');
        if (!territorio.ciudades) {
            await cliente.query(fs.readFileSync(path.resolve(__dirname, '../../../database/migrations/065_catalogo_territorial_ecuador.sql'), 'utf8'));
        }
        const decision = JSON.parse(fs.readFileSync(path.join(raiz, '07/correccion-transp-336.json'), 'utf8'));
        const viaje = await transaccion(cliente, () => corregirViaje(cliente, decision));
        console.log(JSON.stringify({ viaje }));
        const plan = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/decisiones-cierre-portables.json'), 'utf8'));
        incorporarFacturasConfirmadas(plan);
        const entregaSanJacinto = await transaccion(cliente, async () => {
            await corregirFactura207(cliente);
            return recuperarEntregaSanJacinto(cliente);
        });
        console.log(JSON.stringify({ entregaSanJacinto }));
        const costos = await transaccion(cliente, () => cerrarCostos(cliente, plan.candidatos));
        console.log(JSON.stringify({ costos }));
        const reclasificacion = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/reclasificacion-viaticos-portable.json'), 'utf8'));
        const viaticosReclasificados = await transaccion(cliente, () => reclasificarViaticos(cliente, reclasificacion));
        console.log(JSON.stringify({ viaticosReclasificados }));
        const prestamos = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/clasificacion-prestamos-mechita.json'), 'utf8'));
        await transaccion(cliente, () => clasificarPrestamos(cliente, prestamos));
        const remuneraciones = await transaccion(cliente, () => completarRemuneraciones(cliente, decision));
        console.log(JSON.stringify({ remuneraciones }));
        const sueldosExtra = await transaccion(cliente, () => registrarSueldosExtraDeGastos(cliente));
        console.log(JSON.stringify({ sueldosExtra }));
        const anticipoEnero = await transaccion(cliente, () => registrarAnticipoEnero(cliente));
        console.log(JSON.stringify({ anticipoEnero }));
        const cambios = JSON.parse(fs.readFileSync(path.join(raiz, '../plan-conciliacion-liquidaciones.json'), 'utf8')).cambios;
        const liquidaciones = await transaccion(cliente, async () => {
            for (const { nombre, nuevo } of cambios) {
                await cliente.query('UPDATE empresa SET nombre=$2 WHERE nombre=$1', [nombre, nuevo]);
            }
            const resultado = await conciliarLiquidaciones(cliente, plan);
            await guardarAjustesFacturasConfirmadas(cliente);
            return resultado;
        });
        console.log(JSON.stringify({ liquidaciones }));
        const catalogos = JSON.parse(fs.readFileSync(path.join(raiz, '11-actualizado/catalogos-al-corte.json'), 'utf8'));
        await transaccion(cliente, () => conciliarCatalogos(cliente, catalogos));
        const dieselCadme = await transaccion(cliente, () => reclasificarDieselCadme(cliente));
        console.log(JSON.stringify({ dieselCadme }));
        const ajustesRecientes = await transaccion(cliente, async () => {
            const costos = await aplicarCostosRecientes(cliente);
            const vigencias = await reactivarVigenciasNoviembre(cliente);
            assert.deepEqual(await aplicarCostosRecientes(cliente), { resoluciones: 0, flete: 0, categorias: 0 });
            assert(Object.values(await reactivarVigenciasNoviembre(cliente)).every(cantidad => cantidad === 0));
            assert.deepEqual(await reclasificarDieselCadme(cliente), { reclasificadas: 0 });
            await guardarAjustesFacturasConfirmadas(cliente);
            return { costos, vigencias };
        });
        console.log(JSON.stringify({ ajustesRecientes }));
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
