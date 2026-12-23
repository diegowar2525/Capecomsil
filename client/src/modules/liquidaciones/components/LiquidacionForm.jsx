import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { useOpcionesDependientes } from '../../../hooks/useOpcionesDependientes.js';
import { fields, recargosField } from '../liquidaciones.fields.js';
import { api } from '../services/liquidaciones.api.js';
import { SelectorEntregas } from './SelectorEntregas.jsx';
const cargar = async (values, signal) => {
    const resultado = await api.disponibles(values, signal);
    return resultado.entregas;
};
export function LiquidacionForm({ form, registro, catalogos, action, saving }) {
    const { id_gasolinera, periodo_inicio, periodo_fin } = form.values;
    const key = id_gasolinera && periodo_inicio && periodo_fin ? JSON.stringify({ id_gasolinera, periodo_inicio, periodo_fin, ...(registro ? { id_liquidacion: registro.id_liquidacion } : {}) }) : null;
    const state = useOpcionesDependientes(cargar, key);
    const manual = action.id === 'edit' || form.values.seleccion_entregas === 'MANUAL';
    const creating = !registro && action.id !== 'edit';
    const formFields = (action.fields ?? fields).filter(field =>
        !['id_detalles_viaje', 'recargos'].includes(field.name) && !(creating && field.name === 'periodo_fin'));
    const change = event => {
        if (['id_gasolinera', 'periodo_inicio', 'periodo_fin'].includes(event.target.name)) form.change({ target: { name: 'id_detalles_viaje', value: [] } });
        form.change(event);
    };
    return <>
        {!manual && state.loading && <IndicadorCarga etiqueta="Consultando entregas disponibles…" compacto />}
        {!manual && state.error && <p role="alert">{state.error}</p>}
        <CatalogoForm fields={formFields} values={form.values} change={change} saving={saving} catalogos={catalogos}
            renderField={field => creating && field.name === 'periodo_inicio' && <FormField
                type="month" name="periodo_inicio" label="Mes de liquidación" required disabled={saving}
                min="1900-01" max="2199-12" value={periodo_inicio?.slice(0, 7) ?? ''}
                onChange={event => {
                    const limites = limitesMes(event.target.value);
                    change({ target: { name: 'periodo_inicio', value: limites?.fecha_desde ?? '' } });
                    form.change({ target: { name: 'periodo_fin', value: limites?.fecha_hasta ?? '' } });
                }} />} />
        {manual && <SelectorEntregas entregas={state.data} seleccion={form.values.id_detalles_viaje ?? []}
            onChange={value => form.change({ target: { name: 'id_detalles_viaje', value } })}
            disabled={saving} loading={state.loading} error={state.error} ready={Boolean(key)} />}
        <NotasDetalle texto="La retención es del 1% del transporte si la gasolinera es agente de retención. Los recargos no llevan retención." />
        <CatalogoForm fields={[recargosField]} values={form.values} change={change} saving={saving} catalogos={catalogos} />
    </>;
}
import { limitesMes } from '../../../domain/atajosResumen.js';
import { FormField } from '../../../components/FormField/FormField.jsx';
