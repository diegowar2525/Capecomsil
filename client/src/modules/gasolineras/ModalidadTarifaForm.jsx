import { mensajeNuevaVigencia, mostrarInstante } from '../../domain/vigencias.js';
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
            {registro?.modalidad_vigente_desde && <span>Vigente desde {mostrarInstante(registro.modalidad_vigente_desde)} (Ecuador)</span>}
        </div>
        <CatalogoForm fields={fields} values={form.values} change={form.change} saving={saving} />
        <NotasDetalle texto={mensajeNuevaVigencia} />
    </CatalogoPanel>;
}
