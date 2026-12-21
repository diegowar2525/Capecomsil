import { createElement } from 'react';
import { dinero } from './dinero.js';

// Sign describes the economic direction, without modifying the stored amount.
export function importeVisual(value, tipo = 'resultado') {
    if (value == null || !Number.isFinite(Number(value))) return '—';
    const original = Math.round(Number(value) * 100) / 100;
    const importe = tipo === 'salida' ? -original : original;
    const desfavorablePositivo = tipo === 'pendiente' || tipo === 'exceso';
    const tono = importe === 0 ? 'neutro' : (desfavorablePositivo ? importe < 0 : importe > 0) ? 'verde' : 'rojo';
    const signo = importe > 0 ? '+' : importe < 0 ? '−' : '';
    return createElement('span', { className: `importe-visual importe-visual--${tono}` }, signo + dinero(Math.abs(importe)));
}
export const ingresoVisual = value => importeVisual(value, 'entrada');
export const salidaVisual = value => importeVisual(value, 'salida');
export const pendienteVisual = value => importeVisual(value, 'pendiente');
export const excesoVisual = value => importeVisual(value, 'exceso');

export const importeFactura = tono => valor => valor == null ? '—' : createElement('span', {
    className: `importe-visual importe-visual--${Number(valor) === 0 ? 'neutro' : tono}`
}, dinero(valor));
