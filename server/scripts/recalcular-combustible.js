// Herramienta administrativa: no modifica costos ya registrados ni recorridos.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { Client } = require('pg');
const { ejecutar, validarPeriodo } = require('./migracion/comun/recalculo-combustible');
const { validateRecorrido } = require('../src/utils/validators/tramo_viaje.validators');
const { createCombustible } = require('../src/models/costo_viaje.model');
const main = async () => {
    const args = process.argv.slice(2);
    const opciones = {};
    for (let i=0;i<args.length;i+=2) {
        const k=args[i], v=args[i+1];
        if (!['--base','--periodo','--aprobar'].includes(k) || !v || v.startsWith('--') || opciones[k]) throw Error('Uso: --base NOMBRE --periodo AAAA-MM [--aprobar HUELLA]');
        opciones[k]=v;
    }
    validarPeriodo(opciones['--periodo']);
    if (!opciones['--base']) throw Error('Indique explícitamente --base');
    if (opciones['--aprobar'] && !/^[a-f0-9]{64}$/.test(opciones['--aprobar'])) throw Error('Huella inválida');
    const client = new Client({host:process.env.DB_HOST,port:process.env.DB_PORT||5432,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:opciones['--base']});
    await client.connect();
    try {
        const informe=await ejecutar(client,{periodo:opciones['--periodo'],aprobar:opciones['--aprobar'],validarRecorrido:validateRecorrido,crearCombustible:createCombustible});
        console.log(JSON.stringify(informe,null,2));
    } finally { await client.end(); }
};
main().catch(e=>{console.error(e.message);process.exitCode=1;});
