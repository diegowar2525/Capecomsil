import { useState } from 'react';
import { Scale } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { dinero } from '../../../domain/dinero.js';
import { requestJson } from '../../../services/http.js';
import { avisarOperacion } from '../../../services/avisos-operacion.js';
import { admiteAjuste } from '../../facturas-proveedores/domain/ajuste-cierre.js';

export function CierreFacturaCheque({ factura, alAjustar }) {
    const { permisos } = useAuth();
    const [abierto, abrir] = useState(false);
    const [motivo, cambiarMotivo] = useState('');
    const [error, setError] = useState('');
    const [guardando, guardar] = useState(false);
    const saldo = factura.saldoFinal ?? factura.saldo;
    if (Number(factura.importe_ajuste_cierre) > 0) return <p className="cheque-ajuste-estado">
        <strong>Liquidada por ajuste · {dinero(factura.importe_ajuste_cierre)}</strong>
        <span>{factura.motivo_ajuste_cierre}</span>
    </p>;
    if (!alAjustar || !permisos.includes('pagos_proveedor.crear') || !admiteAjuste(factura.total, saldo)) return null;
    if (!abierto) return <div><button type="button" className="record-action-btn record-action-ajuste-cierre"
        title="Cerrar por ajuste" aria-label="Cerrar por ajuste" onClick={() => abrir(true)}>
        <Scale size={18} aria-hidden="true" />
    </button></div>;

    async function confirmar(event) {
        event.preventDefault();
        if (!motivo.trim() || guardando) return;
        guardar(true);
        setError('');
        try {
            const ajuste = await requestJson(`/api/facturas-proveedor/${factura.id_factura}/ajuste-cierre`, {
                method: 'POST', data: { motivo: motivo.trim() }
            });
            alAjustar(factura.id_factura, ajuste);
            avisarOperacion('ajuste', 'Factura liquidada por ajuste.');
        } catch (fallo) {
            setError(fallo.message);
        } finally {
            guardar(false);
        }
    }

    return <form className="cheque-ajuste-form" onSubmit={confirmar}>
        <p>Confirma el cierre de {dinero(saldo)} pendientes mediante un ajuste.</p>
        <label>Motivo del ajuste
            <textarea value={motivo} required maxLength={150} disabled={guardando}
                onChange={event => cambiarMotivo(event.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div>
            <button type="button" className="btn btn-outline" disabled={guardando} onClick={() => abrir(false)}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={guardando || !motivo.trim()}>Confirmar ajuste</button>
        </div>
    </form>;
}
