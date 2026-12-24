import { useId } from 'react';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { SwitchField } from '../../components/SwitchField/SwitchField.jsx';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { RecorridoDetalle } from '../viajes/components/RecorridoDetalle.jsx';
import { fields } from './trayectos.fields.js';
import { campoPeaje } from './domain/peajes.js';
import { useAuth } from '../auth/hooks/useAuth.js';
export function TrayectoForm({ form, catalogos, saving, title = 'Ida', reverse = false, formFields = fields, vueltaDeshabilitada = false, children }) {
    const contenidoId = useId();
    const values = form.values;
    const { permisos } = useAuth();
    const puedePeaje = ['crear', 'editar', 'eliminar'].some(p => permisos.includes(`configuraciones.${p}`));
    const tramo = { kilometros: reverse ? values.kilometros_vuelta : values.kilometros, orden: 1 };
    for (const lado of ['origen', 'destino']) {
        const source = reverse ? (lado === 'origen' ? 'destino' : 'origen') : lado;
        const tipo = values[`tipo_${source}`]?.toLowerCase();
        const campo = `id_${tipo}_${lado}`;
        const sourceField = `id_${tipo}_${source}`;
        tramo[campo] = values[sourceField];
        tramo[`nombre_${lado}`] = catalogos[campo]?.find(o => String(o.value) === String(values[sourceField]))?.label?.replace(/ \(inactivo\)$/, '') ?? '';
    }
    const completo = tramo.nombre_origen && tramo.nombre_destino;
    return <section className="trayecto-sentido-panel" aria-label={title}>
        {reverse ? <SwitchField name="ida_vuelta" label={title} checked={values.ida_vuelta}
            onChange={form.change} disabled={saving || vueltaDeshabilitada} aria-controls={contenidoId} />
            : <h3>{title}</h3>}
        <div className="trayecto-sentido-content" id={contenidoId} hidden={reverse && !values.ida_vuelta}>
        {(!reverse || values.ida_vuelta) && <>
        <label className="form-group"><span className="form-label">Nombre del trayecto (automático)</span>
            <input className="form-control" readOnly value={completo ? `${tramo.nombre_origen} → ${tramo.nombre_destino}` : ''} placeholder="Selecciona origen y destino" />
        </label>
        <CatalogoForm fields={formFields} values={values} change={form.change} catalogos={catalogos} saving={saving} />
        <CatalogoForm fields={[{ ...campoPeaje(reverse), disabled: !puedePeaje }]}
            values={values} change={form.change} saving={saving} />
        <NotasDetalle texto="Vacío: sin configurar. Cero: sin costo de peaje. Al cambiar un importe se crea una vigencia inmediata y se finaliza la anterior, conservando el historial. Al vaciar un importe existente se cierra su vigencia y queda sin configurar para nuevos registros." />
        {completo && <RecorridoDetalle rows={[tramo]} title={`Recorrido de ${title.toLowerCase()}`} tramoLabel={title} showTotal={false} />}
        {children}
        </>}
        </div>
    </section>;
}
