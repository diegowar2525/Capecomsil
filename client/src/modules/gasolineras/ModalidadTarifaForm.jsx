import { SlidersHorizontal } from 'lucide-react';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import './modalidad-tarifa.css';

export function ModalidadTarifaForm({ form, registro, saving, fields }) {
    const modalidad = fields.find(field => field.name === 'modalidad');
    const actual = modalidad.options.find(option => option.value === registro?.modalidad_actual)?.label;
    return <CatalogoPanel enabled title="Modalidad de tarifa" Icon={SlidersHorizontal}>
        <div className="modalidad-tarifa-resumen">
            <span>Modalidad actual</span>
            <strong>{actual ?? 'Sin modalidad vigente'}</strong>
            {registro?.modalidad_vigente_desde && <span>Vigente desde {registro.modalidad_vigente_desde}</span>}
        </div>
        <CatalogoForm fields={fields} values={form.values} change={form.change} saving={saving} />
        <NotasDetalle items={[
            'Selecciona la modalidad y la fecha desde la que debe aplicarse.',
            'Puedes corregir un período si no tiene entregas, recorridos ni liquidaciones asociados. Las tarifas configuradas y las operaciones de otros períodos no bloquean la corrección.',
            'Al corregir un período se conservan sus fechas y el resto del historial.'
        ]} />
    </CatalogoPanel>;
}
