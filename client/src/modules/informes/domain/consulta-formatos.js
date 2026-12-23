import { mostrarValorTemporal } from '../../../domain/fechas.js';
import { importeVisual, salidaVisual, excesoVisual } from '../../../domain/importeVisual.js';
const decimal = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 6 });
const montos = new Set(['ingreso_transporte', 'costo_estimado_total', 'margen_estimado', 'estimado', 'gasto_real_registrado', 'diferencia', 'costo_estimado_viajes', 'margen_estimado_viajes', 'gastos_registrados_periodo']);
const estados = {
    PENDIENTE_RESOLVER: 'Pendiente de resolver', SIN_COSTO: 'Sin costo',
    SIN_GASTOS_REGISTRADOS: 'Sin desembolso', REGISTRADO: 'Registrado', COMPARABLE: 'Comparable',
    SIN_CARGA_INICIAL: 'Sin carga inicial', ODOMETRO_SIN_AVANCE: 'Odómetro sin avance',
    SIN_ODOMETRO: 'Sin lectura de odómetro',
    CARGAS_SIN_ORDEN: 'Cargas del mismo día sin lectura de odómetro',
    VIAJES_CRUZAN_LIMITES: 'Viajes en días de carga: sin horario para comparar', SIN_REFERENCIA_VIAJES: 'Sin referencia de viajes'
};
export const formatearColumnaInforme = column => {
    const format = value => {
        if (value === null || value === undefined) return '—';
        if (montos.has(column.key)) return column.key === 'diferencia' ? excesoVisual(value) : /^(costo|gasto|estimado)/.test(column.key) ? salidaVisual(value) : importeVisual(value);
        if (column.key.startsWith('fecha')) return mostrarValorTemporal(column, value);
        if (column.key === 'estado_comparacion') return estados[value] ?? value;
        if (['galones_consumidos', 'consumo_real_galones_km'].includes(column.key)) return decimal.format(Number(value));
        return value;
    };
    return { ...column, numeric: montos.has(column.key), format, render: row => format(row[column.key]) };
};
