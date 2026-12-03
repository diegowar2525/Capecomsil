import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../components/FormField/FormField.jsx';
import { useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable/DataTable.jsx';
import { RowActions } from '../../components/RowActions/RowActions.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { BackButton } from '../../components/BackButton/BackButton.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { listarPaginas } from '../../services/consultas.api.js';
import { api } from './services/inventario.api.js';

export function MovimientosProducto({ id, onSaved, onBusy }) {
    const { permisos } = useAuth();
    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState(null);
    const [motivo, setMotivo] = useState('');
    const [saving, setSaving] = useState(false);
    useEffect(() => { onBusy?.(saving); return () => onBusy?.(false); }, [saving, onBusy]);
    useEffect(() => {
        if (!open) return;
        const abort = new AbortController();
        listarPaginas('/api/inventario/movimientos', { id_producto: id }, abort.signal)
            .then(setRows).catch(e => { if (!abort.signal.aborted) setError(e.message); })
            .finally(() => { if (!abort.signal.aborted) setLoading(false); });
        return () => abort.abort();
    }, [id, open]);
    const revertir = async event => {
        event.preventDefault();
        if (saving) return;
        setSaving(true); setError('');
        try {
            await api.ejecutar('reverse', id, { id_movimiento: selected.id_movimiento, motivo });
            onSaved('reverse');
        } catch (e) { setError(e.message); }
        finally { setSaving(false); }
    };
    return <section className="catalogo-related-action">
        <button type="button" className="btn btn-outline" aria-expanded={open} disabled={saving} onClick={() => { if (!open) { setLoading(true); setError(''); } setOpen(!open); }}>Movimientos del producto</button>
        {open && <div>
            {error && <p role="alert">{error}</p>}
            {selected ? <>
                <BackButton label="Volver a movimientos" disabled={saving} onClick={() => { setSelected(null); setError(''); }} />
                <form onSubmit={revertir}>
                    <CatalogoPanel enabled title="Revertir ajuste">
                        <p>Ajuste #{selected.id_movimiento} · Cantidad: {selected.cantidad}</p>
                        <NotasDetalle texto="Se registrará el movimiento contrario y se conservará el historial." />
                        <FormField name="motivo" label="Motivo" type="textarea" required maxLength={150} value={motivo} disabled={saving} onChange={event => setMotivo(event.target.value)} />
                        <div className="form-actions"><button className="btn btn-primary" disabled={saving}>{saving ? 'Procesando…' : 'Confirmar reversión'}</button></div>
                    </CatalogoPanel>
                </form>
            </> : <DataTable rowKey="id_movimiento" data={rows} loading={loading} columns={[
                { key: 'id_movimiento', label: 'Movimiento' }, { key: 'fecha', label: 'Fecha', type: 'datetime' },
                { key: 'tipo_movimiento', label: 'Tipo' }, { key: 'cantidad', label: 'Cantidad' },
                { key: 'motivo', label: 'Motivo' },
                { key: 'actions', label: 'Acciones', render: row => row.puede_revertir && permisos.includes('inventario.revertir') ? <RowActions actions={[{ id: 'reverse', icon: 'undo', label: 'Revertir ajuste' }]} onAction={() => { setSelected(row); setMotivo(''); setError(''); }} /> : null }
            ]} />}
        </div>}
    </section>;
}
