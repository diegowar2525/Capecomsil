import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { avisarOperacion } from '../../../services/avisos-operacion.js';
import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { ajustarCombustible } from '../services/combustible.api.js';
import { useMovimientosCombustible } from '../hooks/useCombustible.js';
import { NivelCombustible } from './NivelCombustible.jsx';
import { DataTable } from '../../../components/DataTable/DataTable.jsx';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { CatalogoModal } from '../../../components/CatalogoConectado/CatalogoModal.jsx';
import { definition as cargaDefinition } from '../../abastecimientos-combustible/abastecimientos-combustible.definition.js';

import { crearAjuste, columnasCombustible, numeroCombustible as n, fechaCombustible, hoy } from './combustible-panel.config.js';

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
    const medicion = movimientos
        .filter((m) => m.tipo === 'AJUSTE' && !m.futuro)
        .sort((a, b) =>
            String(b.registrado_en).localeCompare(String(a.registrado_en))
        )[0];
    const saved = (accion) => {
        setVista('resumen');
        avisarOperacion(accion);
        setBusy(false);
        recargar();
        onSaved();
    };
    const inicial = row.saldo == null;
    const { definition: ajusteDefinition, action: ajusteAction } = crearAjuste(row);
    return (
        <Modal
            isOpen
            className={`fuel-modal fuel-modal--${vista}`}
            title={`${vista === 'abastecer' ? 'Registrar abastecimiento' : vista === 'ajustar' ? (inicial ? 'Registrar saldo inicial' : 'Registrar nivel real') : 'Combustible'} · ${row.placa}`}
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
            {vista === 'abastecer' ? (
                <div className="fuel-form">
                    <CatalogoModal
                        embedded
                        definition={{
                            ...cargaDefinition,
                            initial: (record) => ({
                                id_vehiculo: id,
                                fecha_hora: hoy(),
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
            ) : vista === 'ajustar' ? (
                <div className="fuel-form">
                    <NotasDetalle items={[<>
                        {inicial ? 'Define el saldo inicial del tanque.' : 'Registra los galones comprobados en el tanque.'}
                        {row.capacidad_galones != null && ` Capacidad: ${n(row.capacidad_galones)} gal.`}
                    </>]} />
                    <CatalogoModal
                        embedded
                        definition={ajusteDefinition}
                        action={ajusteAction}
                        ejecutar={(accion, _id, values) =>
                            ajustarCombustible(id, accion, values)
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
                                {fechaCombustible(row.ultima_carga)}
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
                        {permisos.includes('configuraciones.editar') && (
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
                    </div>
                    {row.capacidad_galones == null && (
                        <NotasDetalle texto="Define la capacidad de combustible en la edición del vehículo para registrar su nivel inicial." />
                    )}

                    <h3>Movimientos de combustible</h3>
                    <DataTable
                        data={movimientos}
                        loading={loading}
                        error={error}
                        emptyMessage="No hay movimientos de combustible registrados."
                        columns={columnasCombustible}
                    />
                </section>
            )}
        </Modal>
    );
}
