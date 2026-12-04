const assert = require('node:assert/strict');

// Conserva filas originales. Las anuladas no se fusionan.
const agruparEntregas = (filas, capacidades) => {
    const grupos = [];
    const abiertos = new Map();
    const claves = new Set();
    for (const fila of [...filas].sort((a, b) => Number(a.fila) - Number(b.fila))) {
        assert(!claves.has(String(fila.fila)), 'Fila repetida');
        claves.add(String(fila.fila));
        const capacidad = Number(capacidades[fila.placa]);
        const galones = Number(fila.galones);
        assert(capacidad > 0 && galones > 0 && galones <= capacidad, 'Capacidad inválida: fila ' + fila.fila);
        const clave = JSON.stringify([fila.fecha_inicio ?? fila.fecha, fila.placa, fila.chofer, fila.terminal, fila.estado]);
        let grupo = abiertos.get(clave);
        if (!grupo || fila.estado === 'ANULADO' || grupo.galones + galones > capacidad) {
            grupo = { filas: [], galones: 0 };
            grupos.push(grupo);
            abiertos.set(clave, grupo);
        }
        grupo.filas.push(fila);
        grupo.galones += galones;
        if (grupo.galones === capacidad || fila.estado === 'ANULADO') abiertos.delete(clave);
    }
    return grupos;
};

module.exports = { agruparEntregas };
