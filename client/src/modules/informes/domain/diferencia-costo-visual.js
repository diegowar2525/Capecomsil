import { createElement, Fragment } from 'react';
import { excesoVisual } from '../../../domain/importeVisual.js';

export function diferenciaCostoVisual(valor, resumen) {
    const importe = excesoVisual(valor);
    return valor != null && resumen.diferenciaParcial
        ? createElement(Fragment, null, importe, ' *')
        : importe;
}
