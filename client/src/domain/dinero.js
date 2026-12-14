const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });

export const dinero = value => moneda.format(Number(value ?? 0));
