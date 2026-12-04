const fs = require('node:fs');
const path = require('node:path');
const { periodo } = require('./comun/paquete');

function preparar(mes, raiz) {
    periodo(mes);
    const carpeta = path.resolve(raiz, mes.replace('-', '/'));
    fs.mkdirSync(carpeta, { recursive: true });
    const fichero = path.join(carpeta, 'manifiesto.json');
    // wx impide sustituir una revisión ya existente.
    fs.writeFileSync(fichero, JSON.stringify({ version: 1, periodo: mes, estado: 'BORRADOR', fuentes: [], referencias: [], movimientos: [], decisiones: [], exclusiones: [], controles: { conteos: {}, sumas: [] } }, null, 2), { flag: 'wx' });
    for (const sub of ['fuentes', 'paquetes', 'informes']) fs.mkdirSync(path.join(carpeta, sub), { recursive: true });
    return fichero;
}
if (require.main === module) {
    try {
        if (!process.argv[2] || process.argv.includes('--help')) console.log('Uso: node scripts/migracion/preparar.js YYYY-MM [directorio]\nCrea una carpeta mensual y un manifiesto BORRADOR; no interpreta Excel ni modifica la base.');
        else console.log(preparar(process.argv[2], process.argv[3] || path.resolve(__dirname, '../../../.local-migracion')));
    } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { preparar };
