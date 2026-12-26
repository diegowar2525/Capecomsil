import { BackButton } from '../../../components/BackButton/BackButton.jsx';
import { CatalogoModal } from '../../../components/CatalogoConectado/CatalogoModal.jsx';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { ModalidadTarifaForm, PanelConfiguracionTarifa } from '../../modalidades-tarifa/ModalidadTarifaForm.jsx';
import { prepararCampos } from '../../../domain/catalogo.js';
import { fields as modalidadFields } from '../../modalidades-tarifa/modalidades-tarifa.fields.js';
import { api as modalidadApi } from '../../modalidades-tarifa/services/modalidades-tarifa.api.js';
import { fields as terminalFields } from '../../tarifas/tarifas.fields.js';
import { api as terminalApi } from '../../tarifas/services/tarifas.api.js';
import { fields as capacidadFields } from '../../tarifas-capacidad/tarifas-capacidad.fields.js';
import { api as capacidadApi } from '../../tarifas-capacidad/services/tarifas-capacidad.api.js';

const configuraciones = {
    MODALIDAD: { label: 'Cambiar modalidad', permission: 'tarifas.editar', fields: modalidadFields, api: modalidadApi },
    TARIFA_TERMINAL: { label: 'Crear tarifa por terminal', permission: 'tarifas.crear', fields: terminalFields, api: terminalApi },
    TARIFA_CAPACIDAD: { label: 'Crear tarifa por capacidad', permission: 'tarifas.crear', fields: capacidadFields, api: capacidadApi }
};
const apiSinOpciones = {};

export function AvisoConfiguracionTarifa({ error, permisos, onConfigurar }) {
    const datos = error.configuracionTarifa;
    const configuracion = configuraciones[datos?.tipo];
    if (!configuracion) return <FormNotice variant="error">{error.message}</FormNotice>;
    const capacidadAdmitida = datos.tipo !== 'TARIFA_CAPACIDAD' || capacidadFields
        .find(field => field.name === 'capacidad_galones').options.some(option => Number(option.value) === datos.capacidad_galones);
    const puedeConfigurar = datos.admite_vigencia_nueva && capacidadAdmitida && permisos.includes(configuracion.permission);
    return <div className="recorrido-tramo">
        <NotasDetalle className="recorrido-aviso-advertencia" items={[
            error.message,
            ...(!datos.admite_vigencia_nueva ? ['Para este viaje hace falta una vigencia que cubra su fecha e instante.'] : []),
            ...(!capacidadAdmitida ? ['El catálogo de tarifas por capacidad no admite ese tamaño de vehículo.'] : []),
            ...(datos.admite_vigencia_nueva && capacidadAdmitida && !puedeConfigurar ? ['Solicita la configuración a un usuario autorizado.'] : [])
        ]} />
        {puedeConfigurar && <div className="recorrido-accion">
            <button type="button" className="btn-add" onClick={() => onConfigurar(datos)}>{configuracion.label}</button>
        </div>}
    </div>;
}

export function ConfiguracionTarifaViaje({ datos, gasolinera, busy, onBusy, onClose, onSaved }) {
    const { label, api, fields: catalogFields } = configuraciones[datos.tipo];
    const ambito = {
        id_gasolinera: datos.id_gasolinera,
        ...(datos.id_terminal ? { id_terminal: datos.id_terminal } : {}),
        ...(datos.capacidad_galones ? { capacidad_galones: datos.capacidad_galones } : {})
    };
    const fields = catalogFields.filter(field => !Object.hasOwn(ambito, field.name));
    const esModalidad = datos.tipo === 'MODALIDAD';
    const definition = {
        api: apiSinOpciones,
        prepareAction: (_action, values) => ({ ...prepararCampos(fields, values), ...ambito }),
        renderActionForm: esModalidad ? props => <ModalidadTarifaForm {...props}
            registro={{ ...gasolinera, nombre: datos.gasolinera }} />
            : props => <PanelConfiguracionTarifa {...props} title={label} resumen={<>
                <span>Gasolinera</span>
                <strong>{datos.gasolinera}</strong>
                <span>{datos.terminal ? 'Terminal de carga' : 'Capacidad del vehículo'}</span>
                <strong>{datos.terminal ?? `${datos.capacidad_galones?.toLocaleString('es-EC')} galones`}</strong>
            </>} />
    };
    return <section className="viaje-registro-conexion" aria-label={label}>
        <BackButton disabled={busy} onClick={onClose} label="Volver al viaje" />
        <CatalogoModal embedded definition={definition} action={{ id: esModalidad ? 'change-modality' : 'create-rate', label, fields }}
            ejecutar={(_action, _id, values) => api.crear(values)}
            onBusy={onBusy} onSaved={onSaved} />
    </section>;
}
