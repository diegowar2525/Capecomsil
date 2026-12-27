const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const tasa = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });

export const dinero = value => moneda.format(Number(value ?? 0));
export const dineroTasa = value => tasa.format(Number(value));
