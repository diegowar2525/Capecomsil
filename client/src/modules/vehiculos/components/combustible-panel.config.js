export const numeroCombustible = (value) => Number(value).toLocaleString('es-EC', { maximumFractionDigits: 2 });
export const fechaCombustible = (value) => {
    if (!value) return 'Sin registrar';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};
export const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
const ajusteApi = {};

export function crearAjuste(row) {
    const inicial = row.saldo == null;
    const definition = {
        api: ajusteApi,
        initial: () => ({ fecha_inicio: hoy() }),
        prepareAction: (_action, values) => values
    };
    const action = {
        panel: true,
        id: inicial ? 'CONFIGURAR' : 'AJUSTAR',
        label: inicial ? 'Guardar saldo inicial' : 'Guardar nivel real',
        fields: inicial
            ? [
                  {
                      name: 'saldo_inicial',
                      label: 'Saldo inicial (gal)',
                      type: 'number',
                      numeric: { unit: 'gal', decimals: 4 },
                      min: 0,
                      max: row.capacidad_galones,
                      step: 0.0001,
                      required: true
                  },
                  {
                      name: 'fecha_inicio',
                      label: 'Fecha de apertura',
                      type: 'date',
                      max: hoy(),
                      required: true
                  }
              ]
            : [
                  {
                      name: 'nivel_real',
                      label: 'Galones reales comprobados',
                      type: 'number',
                      numeric: { unit: 'gal', decimals: 4 },
                      min: 0,
                      max: row.capacidad_galones,
                      step: 0.0001,
                      required: true
                  },
                  {
                      name: 'motivo',
                      label: 'Motivo del ajuste',
                      type: 'textarea',
                      rows: 3,
                      placeholder: 'Describe el motivo de la diferencia encontrada',
                      maxLength: 300,
                      required: true
                  }
              ]
    };
    return { definition, action };
}

export const columnasCombustible = [
    { key: 'fecha', label: 'Fecha', render: (r) => fechaCombustible(r.fecha) },
    { key: 'tipo', label: 'Movimiento' },
    {
        key: 'descripcion',
        label: 'Referencia / motivo'
    },
    {
        key: 'galones',
        label: 'Variación (gal)',
        numeric: true,
        render: (r) => numeroCombustible(r.galones)
    },
    {
        key: 'nivel_real',
        label: 'Nivel real (gal)',
        numeric: true,
        render: (r) =>
            r.nivel_real == null ? '—' : numeroCombustible(r.nivel_real)
    },
    { key: 'usuario', label: 'Registrado por' }
];
