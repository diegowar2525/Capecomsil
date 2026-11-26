import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { ajustarCombustible } from '../services/combustible.api.js';
import { useMovimientosCombustible } from '../hooks/useCombustible.js';
import { NivelCombustible } from './NivelCombustible.jsx';
import { DataTable } from '../../../components/DataTable/DataTable.jsx';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { CatalogoModal } from '../../../components/CatalogoConectado/CatalogoModal.jsx';
import { definition as cargaDefinition } from '../../abastecimientos-combustible/abastecimientos-combustible.definition.js';

const n = (value) =>
    Number(value).toLocaleString('es-EC', { maximumFractionDigits: 2 });

const ajusteApi = {};
const hoy = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(
        new Date()
    );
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
    const saved = () => {
        setVista('resumen');
        setBusy(false);
        recargar();
        onSaved();
    };
    const inicial = row.saldo == null;
    const ajusteDefinition = {
        api: ajusteApi,
        initial: () => ({ fecha_inicio: hoy() }),
        prepareAction: (_action, values) => values
    };
    const ajusteAction = {
        id: inicial ? 'CONFIGURAR' : 'AJUSTAR',
        label: inicial ? 'Guardar saldo inicial' : 'Guardar nivel real',
        fields: inicial
            ? [
                  {
                      name: 'saldo_inicial',
                      label: 'Saldo inicial (gal)',
                      type: 'number',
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
                      min: 0,
                      max: row.capacidad_galones,
                      step: 0.0001,
                      required: true
                  },
                  {
                      name: 'motivo',
                      label: 'Motivo del ajuste',
                      maxLength: 300,
                      required: true
                  }
              ]
    };
    return (
        <Modal
            isOpen
            title={`Combustible · ${row.placa}`}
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
            {vista !== 'resumen' && (
                <div className="fuel-panel-toolbar">
                    <button
                        type="button"
                        className="btn btn-outline"
                        disabled={busy}
                        onClick={() => setVista('resumen')}
                    >
                        ← Volver al combustible
                    </button>
                </div>
            )}
            {vista === 'abastecer' ? (
                <>
                    <h3>Registrar abastecimiento</h3>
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
                </>
            ) : vista === 'ajustar' ? (
                <>
                    <h3>
                        {inicial
                            ? 'Registrar saldo inicial'
                            : 'Registrar nivel real'}
                    </h3>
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
                </>
            ) : (
                <section className="fuel-detail">
                    <div className="fuel-detail__summary">
                        <NivelCombustible row={row} />
                        <div>
                            <p>
                                Última carga:{' '}
                                {row.ultima_carga ?? 'Sin registrar'}
                            </p>
                            {medicion && (
                                <p>
                                    <CircleCheck size={18} aria-hidden="true" />{' '}
                                    Última medición real:{' '}
                                    <strong>
                                        {n(medicion.nivel_real)} gal
                                    </strong>{' '}
                                    · {medicion.fecha}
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
                        <p>
                            Define la capacidad de combustible en la edición del
                            vehículo para registrar su nivel inicial.
                        </p>
                    )}
                    {error && <p role="alert">{error}</p>}
                    <h3>Movimientos de combustible</h3>
                    <DataTable
                        data={movimientos}
                        loading={loading}
                        columns={[
                            { key: 'fecha', label: 'Fecha' },
                            { key: 'tipo', label: 'Movimiento' },
                            {
                                key: 'descripcion',
                                label: 'Referencia / motivo'
                            },
                            {
                                key: 'galones',
                                label: 'Variación (gal)',
                                render: (r) => n(r.galones)
                            },
                            {
                                key: 'nivel_real',
                                label: 'Nivel comprobado',
                                render: (r) =>
                                    r.nivel_real == null ? '—' : n(r.nivel_real)
                            },
                            { key: 'usuario', label: 'Registrado por' }
                        ]}
                    />
                </section>
            )}
        </Modal>
    );
}
