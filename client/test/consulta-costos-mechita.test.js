import test from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {createServer} from 'vite';

test('Consulta distingue base, extras, pagos colectivos y provisionales',async()=>{
    const vite=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
    try {
        const {Choferes,ConciliacionCostos}=await vite.ssrLoadModule('/src/modules/informes/ConciliacionCostos.jsx');
        const chofer={id_chofer:1,chofer:'Ejemplo'};
        const diario=renderToStaticMarkup(createElement(Choferes,{filas:[
            {...chofer,concepto:'REMUNERACION',trabajo_realizado:true,viajes_dia:2,estimado:'34.51'},
            {...chofer,concepto:'EXTRA',importe_real:'15'}
        ]}));
        assert.match(diario,/Ejemplo.*34,51.*15,00/);
        const meses=[{mes:'2026-06',generado:'5245.52',documentado:'8935.31',provisional:'172.06',
            registrado:'9107.37',pendiente_facturar:'9107.37',financiados:[{concepto:'Flete financiado',monto:120}],
            sueldos:[{proveedor:'Mechita',numero_factura:'192176',total:2051.04,pagado:2051.04,pagos:'921 · 2026-07-03'}]}];
        const html=renderToStaticMarkup(createElement(ConciliacionCostos,{meses}));
        assert.match(html,/192176.*921.*Flete financiado.*8.935,31.*172,06.*9.107,37/);
        assert.doesNotMatch(html,/undefined|NaN/);
        const sueldos=renderToStaticMarkup(createElement(ConciliacionCostos,{meses,soloSueldos:true}));
        assert.doesNotMatch(sueldos,/Flete financiado/);
    } finally { await vite.close(); }
});
