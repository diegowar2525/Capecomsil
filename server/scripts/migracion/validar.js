const { leer } = require('./comun/paquete');
if (require.main === module) {
    try {
        if (!process.argv[2] || process.argv.includes('--help')) console.log('Uso: node scripts/migracion/validar.js manifiesto.json\nComprueba estructura, fuentes originales y controles sin conexión. La simulación SQL comprueba catálogos, vigencias y restricciones.');
        else {
            const { paquete, hash } = leer(process.argv[2]);
            console.log(JSON.stringify({ periodo: paquete.periodo, hash, controles: paquete.controles, validacion: 'ESTRUCTURA_Y_FUENTES', validacion_sql: 'PENDIENTE' }, null, 2));
        }
    } catch (e) { console.error(e.message); process.exitCode = 1; }
}
