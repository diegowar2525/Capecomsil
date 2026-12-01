import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useRecorridoCatalogos } from '../hooks/useRecorridoCatalogos.js';
import { RecorridoRegistro } from './RecorridoRegistro.jsx';

import { Plus } from 'lucide-react';

import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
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
    onConfiguring,
    externalSubmit = false
}) {
    const { permisos = [] } = useAuth();
    const recursos = useRecorridoCatalogos(catalogos, permisos.includes('configuraciones.consultar'));
    const form = useViajeForm(recursos.catalogos, onPrepare, initialViaje);
    const [dialog, setDialog] = useState(null);
    useEffect(() => { onConfiguring?.(Boolean(dialog)); }, [dialog, onConfiguring]);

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
        >
            <fieldset
                className="viaje-form-wrapper"
                disabled={saving}
            >
                <ViajeCabecera
                    cabecera={form.cabecera}
                    origen={form.origen}
                    lugares={form.lugares}
                    opcionesVehiculos={form.opcionesVehiculos}
                    opcionesChoferes={form.opcionesChoferes}
                    onCabecera={form.cambiarCabecera}
                    onOrigen={form.setOrigen}
                />

                {form.cabecera.id_vehiculo && !form.cabecera.id_chofer && <FormNotice>Selecciona un chofer para este viaje; puedes elegir un reemplazo.</FormNotice>}
                {form.sinTerminales && (
                    <FormNotice>
                        Registre un terminal de carga antes de crear viajes.
                    </FormNotice>
                )}

                {form.paradas.map((parada, index) => (
                    <EntregaForm
                        key={parada.key}
                        parada={parada}
                        index={index}
                        totalEntregas={form.paradas.length}
                        origenTramo={form.nombre(
                            form.recorrido[index].origen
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
                />

                {recursos.error && <FormNotice variant="error">No se pudieron consultar los peajes: {recursos.error} <button type="button" className="btn btn-outline" onClick={recursos.reintentar}>Reintentar</button></FormNotice>}
                {form.error && (
                    <FormNotice variant="error">{form.error}</FormNotice>
                )}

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
        {dialog && <RecorridoRegistro dialog={dialog} onClose={() => setDialog(null)}
            onTrayecto={(row, clave) => { recursos.agregarTrayecto(row); form.seleccionarTrayecto(clave, String(row.id_trayecto)); }}
            onPeaje={recursos.agregarPeaje} />}
        </>
    );
}
