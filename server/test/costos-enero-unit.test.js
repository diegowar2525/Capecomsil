const test=require('node:test'),assert=require('node:assert/strict');
const {distribuir}=require('../scripts/costos-operativos-enero');
test('Peajes históricos: reparto determinista, conservación de centavos y base cero pendiente',()=>{
 const items=[{id:3,estimado:1},{id:1,estimado:1},{id:2,estimado:1}];
 const r=distribuir('10',items);
 assert.deepEqual(r.map(x=>[x.id,x.importe]),[[1,'3.34'],[2,'3.33'],[3,'3.33']]);
 assert.deepEqual(distribuir('10',[...items].reverse()),r);
 assert.equal(r.reduce((s,x)=>s+x.centavos,0),1000);
 assert.equal(distribuir('10',[]),null);assert.equal(distribuir('10',[{id:1,estimado:0}]),null);
 assert.throws(()=>distribuir('NaN',items));
});

test('Peajes históricos: viajes con estimado cero no reciben residuo', () => {
    const r = distribuir('0.01', [{ id: 1, estimado: 0 }, { id: 2, estimado: 1 }, { id: 3, estimado: 3 }]);
    assert.deepEqual(r.map(x => [x.id, x.importe]), [[2, '0.00'], [3, '0.01']]);
});
test('Comprobantes históricos compartidos forman un documento y conservan importes por fila', () => {
    const { agruparDocumentos } = require('../scripts/costos-operativos-enero');
    const parte = (fila, monto) => ({ e: { fila }, monto });
    const grupos = new Map([
        ['VIATICO:1', { partes: [parte(5, '12'), parte(6, '5')] }],
        ['PEAJE:2', { partes: [parte(5, '18')] }],
        ['VIATICO:3', { partes: [parte(9, '12')] }]
    ]);
    const docs = agruparDocumentos(grupos);
    assert.equal(docs.length, 2);
    assert.equal(docs[0].costos.length, 2);
    assert.deepEqual(docs[0].pagos.map(x => [x.e.fila, x.centavos]), [[5, 3000], [6, 500]]);
    assert.equal(docs[1].pagos[0].centavos, 1200);
});
