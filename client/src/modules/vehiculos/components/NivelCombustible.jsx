import { Gauge, Fuel } from 'lucide-react';
const n = (value) =>
    Number(value).toLocaleString('es-EC', { maximumFractionDigits: 2 });
export function NivelCombustible({ row, onOpen }) {
    const Tag = onOpen ? 'button' : 'div';
    const interaction = onOpen
        ? {
              type: 'button',
              onClick: onOpen,
              'aria-label': `Ver combustible de ${row?.placa ?? 'vehículo'}`
          }
        : {};
    if (!row || row.saldo == null)
        return (
            <Tag {...interaction} className="fuel-empty">
                Sin configurar
            </Tag>
        );
    const pct = Number(row.porcentaje);
    const invalid = pct < 0 || pct > 100;
    const tone = pct <= 20 ? 'low' : pct <= 50 ? 'medium' : 'high';
    return (
        <Tag
            {...interaction}
            className={`fuel-level fuel-level--${invalid ? 'low' : tone}`}
        >
            <div className="fuel-level__heading">
                <Fuel size={18} />
                <strong>{n(pct)} %</strong>
                <span
                    title="Nivel estimado a partir de movimientos"
                    aria-label="Nivel estimado"
                >
                    <Gauge size={18} />
                </span>
            </div>
            <div
                className="fuel-level__track"
                role="progressbar"
                aria-label="Nivel estimado de combustible"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.max(0, pct))}
                aria-valuetext={`${n(pct)} %`}
            >
                <span
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
            </div>
            <span>
                {n(row.saldo)} de {n(row.capacidad_galones)} gal
            </span>
        </Tag>
    );
}
