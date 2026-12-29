import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { avisarOperacion } from '../../../services/avisos-operacion.js';
import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { ajustarCombustible, editarAjusteCombustible, anularAjusteCombustible } from '../services/combustible.api.js';
import { RowActions } from '../../../components/RowActions/RowActions.jsx';
import { useMovimientosCombustible } from '../hooks/useCombustible.js';
import { NivelCombustible } from './NivelCombustible.jsx';
import { DataTable } from '../../../components/DataTable/DataTable.jsx';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { CatalogoModal } from '../../../components/CatalogoConectado/CatalogoModal.jsx';
import { definition as cargaDefinition } from '../../abastecimientos-combustible/abastecimientos-combustible.definition.js';

import { crearAjuste, columnasCombustible, numeroCombustible as n, fechaCombustible, fechaHoraCombustible, ahoraLocal } from './combustible-panel.config.js';

export function CombustiblePanel({ row, permisos, onClose, onSaved }) {
    const id = row.id_vehiculo;
    const {
        data: movimientos,
        error,
        loading,
        recargar
    } = useMovimientosCombustible(id);
    const [vista, setVista] = useState('resumen');
    const [busy, setBusy] = useState(false);
    const [ajusteSeleccionado, setAjusteSeleccionado] = useState(null);
    const medicion = movimientos
        .filter((m) => m.tipo === 'AJUSTE' && !m.futuro && !m.anulado_en)
        .sort((a, b) =>
            String(b.fecha).localeCompare(String(a.fecha)) || String(b.registrado_en).localeCompare(String(a.registrado_en))
        )[0];
    const saved = (accion) => {
        setVista('resumen');
        avisarOperacion(accion);
        setBusy(false);
        recargar();
        onSaved();
    };
    const inicial = row.saldo == null;
    const puedeAjustar = permisos.includes('configuraciones.editar');
    const editarApertura = vista === 'editar-apertura';
    const editandoAjuste = vista === 'editar-ajuste';
    const { definition: ajusteDefinition, action: ajusteAction } = crearAjuste(row, editarApertura, editandoAjuste ? ajusteSeleccionado : null);
    const titulo = vista === 'abastecer' ? 'Registrar abastecimiento'
        : editarApertura ? 'Editar saldo inicial'
        : editandoAjuste ? 'Editar nivel real'
        : vista === 'ajustar' ? (inicial ? 'Registrar saldo inicial' : 'Registrar nivel real')
        : vista === 'anular-ajuste' ? 'Anular ajuste'
        : 'Combustible';
    return (
        <Modal
            isOpen
            className={`fuel-modal fuel-modal--${editarApertura ? 'ajustar' : vista}`}
            title={`${titulo} · ${row.placa}`}
            onBack={vista !== 'resumen' ? () => { if (!busy) setVista('resumen'); } : undefined}
            backLabel="Volver al combustible"
            backDisabled={busy}
            onClose={() => {
                if (!busy) onClose();
            }}
            footer={
                <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={onClose}
                >
                    Cerrar
                </button>
            }
        >
            {vista === 'anular-ajuste' ? (
                <div className="fuel-form">
                    <NotasDetalle texto={`¿Anular la medición de ${n(ajusteSeleccionado.nivel_real)} gal del ${fechaCombustible(ajusteSeleccionado.fecha)}? El movimiento permanecerá visible para auditoría y los saldos se recalcularán.`} />
                    <div className="record-actions">
                        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setVista('resumen')}>Cancelar</button>
                        <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => {
                            setBusy(true);
                            try { await anularAjusteCombustible(id, ajusteSeleccionado.referencia); saved('annul'); }
                            catch (e) { setBusy(false); window.alert(e.message || 'No se pudo anular el ajuste'); }
                        }}>Confirmar anulación</button>
                    </div>
                </div>
            ) : vista === 'abastecer' ? (
                <div className="fuel-form">
                    <CatalogoModal
                        embedded
                        definition={{
                            ...cargaDefinition,
                            initial: (record) => ({
                                id_vehiculo: id,
                                fecha_hora: ahoraLocal(),
                                ...record
                            })
                        }}
                        action={{
                            id: 'create',
                            label: 'Registrar abastecimiento'
                        }}
                        guardar={(_id, data) => cargaDefinition.api.crear(data)}
                        onBusy={setBusy}
                        onSaved={saved}
                    />
                </div>
            ) : vista === 'ajustar' || editarApertura || editandoAjuste ? (
                <div className="fuel-form">
                    <NotasDetalle items={[<>
                        {inicial || editarApertura ? 'Indica los galones que había al inicio de la fecha elegida, antes de los abastecimientos y viajes de ese día.' : 'Indica el nivel real al final de la fecha efectiva seleccionada. La fecha y hora de registro se conservarán automáticamente.'}
                        {row.capacidad_galones != null && ` Capacidad: ${n(row.capacidad_galones)} gal.`}
                    </>]} />
                    {editarApertura && <NotasDetalle texto="El saldo se recalculará desde la fecha elegida con los movimientos correspondientes." />}
                    <CatalogoModal
                        key={`${vista}-${ajusteSeleccionado?.referencia ?? ''}`}
                        embedded
                        definition={ajusteDefinition}
                        action={ajusteAction}
                        ejecutar={(accion, _id, values) =>
                            editandoAjuste ? editarAjusteCombustible(id, ajusteSeleccionado.referencia, values) : ajustarCombustible(id, accion, values)
                        }
                        onBusy={setBusy}
                        onSaved={saved}
                    />
                </div>
            ) : (
                <section className="fuel-detail">
                    <div className="fuel-detail__summary">
                        <NivelCombustible row={row} />
                        <div className="fuel-detail__metadata">
                            <p>
                                Última carga:{' '}
                                {fechaHoraCombustible(row.ultima_carga)}
                            </p>
                            {medicion && (
                                <p>
                                    <CircleCheck size={18} aria-hidden="true" />{' '}
                                    Última medición real:{' '}
                                    <strong>
                                        {n(medicion.nivel_real)} gal
                                    </strong>{' '}
                                    · {fechaCombustible(medicion.fecha)}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="fuel-panel-toolbar">
                        {permisos.includes('abastecimientos.crear') && (
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setVista('abastecer')}
                            >
                                Registrar abastecimiento
                            </button>
                        )}
                        {puedeAjustar && (
                            <button
                                type="button"
                                className="btn btn-outline"
                                disabled={row.capacidad_galones == null}
                                onClick={() => setVista('ajustar')}
                            >
                                {inicial
                                    ? 'Registrar saldo inicial'
                                    : 'Registrar nivel real'}
                            </button>
                        )}
                        {puedeAjustar && row.fecha_inicio && (
                            <button type="button" className="btn btn-outline" onClick={() => setVista('editar-apertura')}>
                                Editar saldo inicial
                            </button>
                        )}
                    </div>
                    {inicial && <NotasDetalle texto={puedeAjustar
                        ? (row.capacidad_galones == null
                            ? 'Define la capacidad de combustible del vehículo y registra el saldo inicial para calcular el nivel del tanque.'
                            : 'Registra el saldo inicial para calcular el nivel del tanque. Los abastecimientos ya guardados aparecen en la tabla.')
                        : 'El jefe debe registrar el saldo inicial para calcular el nivel del tanque. Los abastecimientos ya guardados aparecen en la tabla.'} />}

                    <h3>Movimientos de combustible</h3>
                    <DataTable
                        data={movimientos}
                        loading={loading}
                        error={error}
                        emptyMessage="No hay movimientos de combustible registrados."
                        rowKey={(m) => `${m.tipo}-${m.referencia}`}
                        columns={[...columnasCombustible, ...(puedeAjustar ? [{
                            key: 'actions', label: 'Acciones', render: m => m.tipo === 'AJUSTE' && !m.anulado_en ? (
                                <RowActions actions={[
                                    { id: 'edit', icon: 'pencil', label: 'Editar' },
                                    { id: 'annul', icon: 'ban', label: 'Anular' }
                                ]} onAction={action => { setAjusteSeleccionado(m); setVista(action.id === 'edit' ? 'editar-ajuste' : 'anular-ajuste'); }} />
                            ) : '—'
                        }] : [])]}
                    />
                </section>
            )}
        </Modal>
    );
}
