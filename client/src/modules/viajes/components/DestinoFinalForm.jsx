import { useId } from 'react';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { SwitchField } from '../../../components/SwitchField/SwitchField.jsx';
import { normalizar } from '../../../domain/catalogoFiltros.js';

export function DestinoFinalForm({ agregarFinal, destinoFinal, lugares, onAgregarFinal, onDestinoFinal }) {
    const contentId = useId();
    const nombres = new Map();
    for (const { label } of lugares) {
        const nombre = normalizar(label);
        nombres.set(nombre, (nombres.get(nombre) ?? 0) + 1);
    }
    const opciones = lugares.map(lugar => nombres.get(normalizar(lugar.label)) > 1 ? {
        ...lugar, label: `${lugar.label} (${lugar.value.startsWith('terminal:') ? 'terminal' : 'gasolinera'})`
    } : lugar);
    return <div className="viaje-destino-final">
        <SwitchField name="agregar_final" label="Destino final adicional"
            description="Agregar un destino después de completar todas las entregas."
            checked={agregarFinal} onChange={event => onAgregarFinal(event.target.checked)} aria-controls={contentId} />
        <div id={contentId}>
            {agregarFinal ? <div className="viaje-destino-final-content">
                <FormField name="destino_final" label="Destino final adicional (opcional)" type="select"
                    options={opciones} required value={destinoFinal} onChange={event => onDestinoFinal(event.target.value)} />
            </div> : <NotasDetalle className="recorrido-aviso-advertencia"
                texto="Si no se especifica un destino final adicional, el último terminal de carga será considerado el destino final del vehículo. Omitir este destino podría generar cálculos incompletos del kilometraje y del consumo de combustible." />}
        </div>
    </div>;
}
