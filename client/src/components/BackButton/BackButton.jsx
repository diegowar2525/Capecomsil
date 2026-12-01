import { ArrowLeft } from 'lucide-react';

export function BackButton({ onClick, disabled = false, label = 'Volver' }) {
    return <button type="button" className="back-button" onClick={onClick} disabled={disabled} title={label} aria-label={label}>
        <ArrowLeft size={21} strokeWidth={2} aria-hidden="true" />
    </button>;
}
