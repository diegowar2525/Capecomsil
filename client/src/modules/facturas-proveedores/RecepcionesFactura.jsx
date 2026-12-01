import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../components/FormField/FormField.jsx';
import { useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable/DataTable.jsx';
import { Ban } from 'lucide-react';
import { BackButton } from '../../components/BackButton/BackButton.jsx';
import { CatalogoDetalle } from '../../components/CatalogoConectado/CatalogoDetalle.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { api } from '../recepciones-compra/services/recepciones-compra.api.js';
import { columns } from '../recepciones-compra/recepciones-compra.columns.js';

export function RecepcionesFactura({ rows, onSaved, onBusy }) {
    const { permisos } = useAuth();
    const [selected, setSelected] = useState(null);
    const [annulling, setAnnulling] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { onBusy?.(busy); return () => onBusy?.(false); }, [busy, onBusy]);
    const canAnnul = row => row.estado === 'REGISTRADA' && permisos.includes('recepciones.anular');
    const annulButton = row => canAnnul(row) ? <button type="button" className="record-action-btn record-action-annul" title="Anular recepción" aria-label="Anular recepción" onClick={() => { setSelected(row); setAnnulling(true); setMotivo(''); setError(''); }}><Ban size={20} aria-hidden="true" /></button> : null;
    const submit = async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true); setError('');
        try { await api.ejecutar('annul', selected.id_recepcion_compra, { motivo }); onSaved('annul'); }
        catch (e) { setError(e.message); }
        finally { setBusy(false); }
    };
    return <section>
        <h3>Recepciones de esta factura</h3>
        {selected ? <>
            <BackButton disabled={busy} label={annulling ? 'Volver a la recepción' : 'Volver a recepciones'} onClick={() => { if (annulling) setAnnulling(false); else setSelected(null); setError(''); }} />
            {annulling ? <form onSubmit={submit}>
                <CatalogoPanel enabled title="Anular recepción">
                    <p>Recepción #{selected.id_recepcion_compra} · {selected.numero_comprobante || 'Sin comprobante'}</p>
                    <NotasDetalle texto="Se revertirá la entrada al inventario y se conservará el historial." />
                    <FormField name="motivo" label="Motivo" type="textarea" required maxLength={150} disabled={busy} value={motivo} onChange={event => setMotivo(event.target.value)} />
                    {error && <p role="alert">{error}</p>}
                    <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Procesando…' : 'Confirmar anulación'}</button></div>
                </CatalogoPanel>
            </form> : <>
                <CatalogoDetalle columns={columns} fields={[{ name: 'observacion', label: 'Observación' }, { name: 'motivo_anulacion', label: 'Motivo de anulación' }]} registro={selected} rowKey="id_recepcion_compra" headerActions={annulButton(selected)} />
                <h4>Productos recibidos</h4>
                <DataTable rowKey="id_detalle_recepcion_compra" data={selected.detalles ?? []} columns={[{ key: 'descripcion', label: 'Producto' }, { key: 'cantidad_recibida', label: 'Cantidad recibida' }, { key: 'observacion', label: 'Observación' }]} />
            </>}
        </> : <DataTable columns={[...columns, { key: 'actions', label: 'Acciones', render: annulButton }]} data={rows} rowKey="id_recepcion_compra" onRowClick={row => { setSelected(row); setAnnulling(false); }} />}
    </section>;
}
