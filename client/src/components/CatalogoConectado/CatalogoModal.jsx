import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { useRegistroCatalogo } from '../../hooks/useRegistroCatalogo.js';
import { AccionCatalogo } from './AccionCatalogo.jsx';

export function CatalogoModal(props) {
    const { definition, id, action, onClose, embedded } = props;
    const state = useRegistroCatalogo(definition.api, id, action.id);
    if (state.loading || state.error) {
        const content = (
            <>
                {state.loading ? (
                    <IndicadorCarga etiqueta="Cargando…" />
                ) : (
                    <>
                        <p role="alert">{state.error}</p>
                        <button
                            type="button"
                            className="btn btn-outline"
                            onClick={state.reintentar}
                        >
                            Reintentar
                        </button>
                    </>
                )}
            </>
        );
        return embedded || action.withoutModal ? (
            content
        ) : (
            <Modal isOpen className="modal-catalogo" title={action.label} onClose={onClose} onBack={props.onBack} backLabel={props.backLabel}>
                {content}
            </Modal>
        );
    }
    if (action.withoutModal) return definition.renderDirectAction?.({ ...state, action, onClose, onSaved: props.onSaved, onBack: props.onBack });
    return <AccionCatalogo {...props} {...state} />;
}
