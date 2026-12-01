export const dineroPeaje = value => Number(value).toLocaleString('es-EC', { style: 'currency', currency: 'USD' });
export function totalPeajes(valores) {
    const definidos = valores.filter(v => v !== null && v !== undefined && v !== '');
    if (!definidos.length) return 'Sin configurar';
    if (definidos.length !== valores.length) return 'Configuración incompleta';
    return dineroPeaje(definidos.reduce((total, v) => total + Math.round(Number(v) * 100), 0) / 100);
}
export const campoPeaje = (reverse = false) => ({
    name: reverse ? 'peaje_vuelta' : 'peaje', label: reverse ? 'Peaje de vuelta' : 'Peaje de ida',
    type: 'money', min: 0, step: .01, placeholder: 'Sin configurar'
});
