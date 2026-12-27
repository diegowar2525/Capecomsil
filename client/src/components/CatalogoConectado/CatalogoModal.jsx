import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { useRegistroCatalogo } from '../../hooks/useRegistroCatalogo.js';
import { AccionCatalogo } from './AccionCatalogo.jsx';

export function CatalogoModal(props) {
    const { action, definition, id, registros, onClose, onSaved, onBack, onAction } = props;
    if (action.withoutModal && action.usarListado) {
        const registro = registros.find(row => String(row[definition.rowKey]) === String(id));
        return definition.renderDirectAction?.({ action, registro, registros, onClose, onSaved, onBack, onAction });
    }
    return <CatalogoModalRemoto {...props} />;
}

function CatalogoModalRemoto(props) {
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
    if (action.withoutModal) return definition.renderDirectAction?.({
        ...state, action, onClose, onSaved: props.onSaved, onBack: props.onBack, onAction: props.onAction
    });
    return <AccionCatalogo {...props} {...state} />;
}
