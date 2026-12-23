import { useId } from 'react';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { SwitchField } from '../../../components/SwitchField/SwitchField.jsx';
import { lugarConTipo } from '../domain/recorrido.js';

export function DestinoFinalForm({ agregarFinal, destinoFinal, lugares, onAgregarFinal, onDestinoFinal }) {
    const contentId = useId();
    const opciones = lugares.map(lugarConTipo);
    return <div className="viaje-destino-final">
        <SwitchField name="agregar_final" label="Destino final adicional"
            description="Agregar un destino después de completar todas las entregas."
            checked={agregarFinal} onChange={event => onAgregarFinal(event.target.checked)} aria-controls={contentId} />
        <div id={contentId}>
            {agregarFinal ? <div className="viaje-destino-final-content">
                <FormField name="destino_final" label="Destino final adicional (opcional)" type="select"
                    options={opciones} required value={destinoFinal} onChange={event => onDestinoFinal(event.target.value)} />
            </div> : <NotasDetalle className="recorrido-aviso-advertencia"
                texto="El vehículo quedará en la última gasolinera. Si ya regresó al terminal, agrégalo aquí para incluir el regreso en este viaje." />}
        </div>
    </div>;
}
