import { pendienteVisual } from '../../../domain/importeVisual.js';
import { dinero } from '../../../domain/dinero.js';

export function importeCierre(valor, diferencia, formato = pendienteVisual) {
    if (valor == null) return '—';
    return Number(diferencia) > 0
        ? `${dinero(valor)} – ${dinero(Number(valor) + Number(diferencia))}`
        : formato(valor);
}
