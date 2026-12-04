const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararGrupos, sha } = require('../scripts/migracion/perfiles/enero-2026/agrupacion-confirmada');
const raw = Buffer.from(JSON.stringify({ fuente:{sha256:'fuente'}, vehiculos:[{placa:'A',capacidad_galones:6000}], viajes:[1,2,3,4].map(fila => ({fila:String(fila),placa:'A',fecha_inicio:'2026-01-01',chofer:'X',terminal:'T',estado:'REGISTRADO',galones:1500})) }));
const decisiones = () => ({periodo:'2026-01',paquete_sha256:sha(raw),fuente:{sha256:'fuente'},decisiones:[{filas:[1,2,3,4],viajes_confirmados:[[1,2],[3,4]],confirmado_por:'Usuario',evidencia:'Libro físico'}]});
test('la decisión separa cargas parciales aunque juntas completen capacidad', () => {
    assert.deepEqual(prepararGrupos(raw,decisiones()).map(g => g.filas.map(f => f.fila)),[['1','2'],['3','4']]);
});
test('rechaza decisiones de otro paquete y uniones sin confirmar', () => {
    const d=decisiones(); d.paquete_sha256='otro'; assert.throws(() => prepararGrupos(raw,d));
    const vacio=decisiones(); vacio.decisiones=[]; assert.throws(() => prepararGrupos(raw,vacio));
});
test('rechaza pérdida, duplicación y decisiones sobrantes', () => {
    for (const partes of [[[1,2],[2,4]],[[1,2],[3]],[[2,1],[3,4]]]) {
        const d=decisiones(); d.decisiones[0].viajes_confirmados=partes; assert.throws(() => prepararGrupos(raw,d));
    }
    const d=decisiones(); d.decisiones.push({...d.decisiones[0],filas:[9]}); assert.throws(() => prepararGrupos(raw,d));
});
