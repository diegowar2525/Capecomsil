import { actionIcons } from './actionIcons.js';

export function BotonAccionRegistro({ action, onClick, disabled = false, iconSize = 18 }) {
    const Icon = actionIcons[action.icon];

    return (
        <button
            type="button"
            className={`record-action-btn record-action-${action.id}`}
            disabled={disabled || action.disabled}
            onClick={onClick}
            title={action.label}
            aria-label={action.label}
        >
            {Icon ? <Icon size={iconSize} strokeWidth={1.8} aria-hidden="true" /> : action.label}
        </button>
    );
}
