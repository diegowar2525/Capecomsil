import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useRecorridoCatalogos } from '../hooks/useRecorridoCatalogos.js';
import { RecorridoRegistro } from './RecorridoRegistro.jsx';
import { AvisoConfiguracionTarifa, ConfiguracionTarifaViaje } from './ConfiguracionTarifaViaje.jsx';
import { useConfiguracionTarifas } from '../hooks/useConfiguracionTarifas.js';
import { useEstimacionViaje } from '../hooks/useEstimacionViaje.js';
import { EstimacionViaje } from './EstimacionViaje.jsx';

import { Plus } from 'lucide-react';

import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { DestinoFinalForm } from './DestinoFinalForm.jsx';
import { useViajeForm } from '../hooks/useViajeForm.js';
import { ViajeCabecera } from './ViajeCabecera.jsx';
import { EntregaForm } from './EntregaForm.jsx';
import { RecorridoPreview } from './RecorridoPreview.jsx';

export function ViajeForm({
    catalogos = {},
    onPrepare,
    initialViaje,
    id,
    saving,
    children,
    savingConfig,
    onSavingConfig,
    onNestedFormChange,
    externalSubmit = false
}) {
    const { permisos = [] } = useAuth();
    const recursos = useRecorridoCatalogos(catalogos, permisos.includes('configuraciones.consultar'));
    const form = useViajeForm(recursos.catalogos, onPrepare, initialViaje);
    const avisosAsignacion = [];
    if (!form.cabecera.id_vehiculo) avisosAsignacion.push(form.opcionesVehiculos.length
        ? 'Selecciona el vehículo para este viaje.'
        : 'Registra un vehículo activo para poder seleccionarlo.');
    if (!form.cabecera.id_chofer) avisosAsignacion.push(form.opcionesChoferes.length
        ? 'Selecciona el chofer para este viaje.'
        : 'Registra un chofer activo para poder seleccionarlo.');
    const tarifas = useConfiguracionTarifas(form, initialViaje?.id_viaje);
    const estimacion = useEstimacionViaje(form, initialViaje?.id_viaje);
    const [dialog, setDialog] = useState(null);
    const cerrarConfiguracion = useCallback(() => {
        onSavingConfig?.(false);
        setDialog(null);
    }, [onSavingConfig]);
    useEffect(() => { onNestedFormChange?.(Boolean(dialog)); }, [dialog, onNestedFormChange]);

    const submit = (event) => {
        event.preventDefault();
        if (!dialog) form.preparar();
    };

    return (
        <>
        <form hidden={Boolean(dialog)}
            id={id}
            className="viaje-form"
            onSubmit={submit}
            onChange={form.limpiarError}
        >
            <fieldset
                className="viaje-form-wrapper"
                disabled={saving}
            >
                <ViajeCabecera
                    cabecera={form.cabecera}
                    salida={form.salida}
                    origen={form.origen}
                    lugares={form.lugares}
                    opcionesVehiculos={form.opcionesVehiculos}
                    opcionesChoferes={form.opcionesChoferes}
                    onCabecera={form.cambiarCabecera}
                    onOrigen={form.setOrigen}
                />

                {form.sinTerminales && (
                    <NotasDetalle className="recorrido-aviso-advertencia"
                        texto="Registra un terminal de carga antes de crear viajes." />
                )}

                {form.paradas.map((parada, index) => (
                    <EntregaForm
                        key={parada.key}
                        parada={parada}
                        index={index}
                        totalEntregas={form.paradas.length}
                        origenTramo={form.nombre(
                            form.recorrido[index + (form.recorrido[0]?.previo ? 1 : 0)].origen
                        )}
                        terminalCarga={form.nombre(form.origen)}
                        opcionesGasolineras={form.opcionesGasolineras}
                        opcionesProductos={form.opcionesProductos}
                        onDestino={(value) =>
                            form.cambiarDestino(parada.key, value)
                        }
                        onProducto={(key, campo, value) =>
                            form.cambiarProducto(
                                parada.key,
                                key,
                                campo,
                                value
                            )
                        }
                        onAgregarProducto={() =>
                            form.agregarProducto(parada.key)
                        }
                        onQuitarProducto={(key) =>
                            form.quitarProducto(parada.key, key)
                        }
                        onMover={(direccion) =>
                            form.moverEntrega(index, direccion)
                        }
                        onQuitar={() =>
                            form.quitarEntrega(parada.key)
                        }
                    />
                ))}

                <div className="viaje-agregar-entrega">
                    <button
                        type="button"
                        className="btn-add btn-add-block"
                        onClick={form.agregarEntrega}
                    >
                        <Plus size={18} />
                        Agregar entrega
                    </button>
                </div>

                <DestinoFinalForm agregarFinal={form.agregarFinal} destinoFinal={form.destinoFinal}
                    lugares={form.lugares} onAgregarFinal={form.setAgregarFinal} onDestinoFinal={form.setDestinoFinal} />

                <RecorridoPreview
                    recorrido={form.recorrido}
                    nombre={form.nombre}
                    onSeleccionar={form.seleccionarTrayecto}
                    fecha={form.cabecera.fecha_inicio}
                    peajes={recursos.peajes}
                    peajesLoaded={recursos.loaded}
                    peajesError={recursos.error}
                    puedeConsultarPeajes={permisos.includes('configuraciones.consultar')}
                    onCrearTrayecto={permisos.includes('catalogos.crear') ? tramo => setDialog({ tipo: 'trayecto', tramo }) : undefined}
                    onCrearPeaje={permisos.includes('configuraciones.crear') ? tramo => setDialog({ tipo: 'peaje', tramo, fecha: form.cabecera.fecha_inicio }) : undefined}
                >
                    {(tarifas.avisos.length > 0 || tarifas.error) && <div className="recorrido-avisos">
                        {tarifas.avisos.map(aviso => <AvisoConfiguracionTarifa key={aviso.configuracionTarifa.id_gasolinera}
                            error={aviso} permisos={permisos} onConfigurar={datos => setDialog({ tipo: 'tarifa', datos })} />)}
                        {tarifas.error && <FormNotice>Las tarifas se comprobarán al guardar. <button type="button"
                            className="btn btn-outline" onClick={tarifas.reconsultar}>Reintentar consulta</button></FormNotice>}
                    </div>}
                </RecorridoPreview>

                {avisosAsignacion.length > 0 && <NotasDetalle className="recorrido-aviso-advertencia" items={avisosAsignacion} />}
                {recursos.error && <FormNotice variant="error">No se pudieron consultar los peajes: {recursos.error} <button type="button" className="btn btn-outline" onClick={recursos.reintentar}>Reintentar</button></FormNotice>}
                {form.error && !tarifas.avisos.some(aviso => aviso.configuracionTarifa.id_gasolinera === form.error.configuracionTarifa?.id_gasolinera
                    && aviso.configuracionTarifa.tipo === form.error.configuracionTarifa?.tipo) && (
                    <AvisoConfiguracionTarifa error={form.error} permisos={permisos}
                        onConfigurar={datos => setDialog({ tipo: 'tarifa', datos })} />
                )}

                <EstimacionViaje {...estimacion} puedeConsultarSaldo={permisos.includes('abastecimientos.consultar')}
                    choferSeleccionado={Boolean(form.cabecera.id_chofer)} />

                {children}

                {onPrepare && !externalSubmit && (
                    <button
                        type="submit"
                        className="btn btn-primary"
                    >
                        Validar recorrido
                    </button>
                )}
            </fieldset>
        </form>
        {dialog?.tipo === 'tarifa' && <ConfiguracionTarifaViaje datos={dialog.datos}
            gasolinera={catalogos.gasolineras?.find(row => Number(row.id_gasolinera) === dialog.datos.id_gasolinera)}
            busy={savingConfig} onBusy={onSavingConfig} onClose={cerrarConfiguracion}
            onSaved={() => { form.limpiarError(); tarifas.reconsultar(); cerrarConfiguracion(); }} />}
        {dialog && dialog.tipo !== 'tarifa' && <RecorridoRegistro dialog={dialog} onClose={cerrarConfiguracion}
            busy={savingConfig} onBusy={onSavingConfig}
            onTrayecto={(row, clave) => { recursos.agregarTrayecto(row); form.seleccionarTrayecto(clave, String(row.id_trayecto)); }}
            onPeaje={() => { recursos.agregarPeaje(); estimacion.reconsultar(); }} />}
        </>
    );
}
