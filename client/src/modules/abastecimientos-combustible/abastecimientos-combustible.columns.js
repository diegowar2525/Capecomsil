import { dinero } from '../../domain/dinero.js';
import { mostrarFechaHora } from '../../domain/fechas.js';
export const columns = [
    { key: 'id_recibo_mechita', label: 'Recibo de Mechita', table: true, render: r => r.id_recibo_mechita ? r.numero_comprobante : '—' },
    {
        "key": "placa",
        "label": "Vehículo",
        table: true
    },
    {
        "key": "fecha_hora",
        "label": "Fecha y hora",
        table: true,
        render: row => mostrarFechaHora(row.fecha_hora)
    },
    {
        "key": "galones",
        "label": "Galones",
        table: true
    },
    { key: "monto", label: "Total (IVA incluido)",
        table: true,
        numeric: true,
        render: row => row.monto == null ? '—' : dinero(Number(row.monto))
    },
    {
        "key": "tanque_lleno",
        "label": "Tanque lleno",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_abastecimiento_combustible",
        "label": "Código",
        table: false
    }
];
