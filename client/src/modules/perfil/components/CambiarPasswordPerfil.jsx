import { useId } from 'react';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { LimiteIntentos } from '../../login/components/LimiteIntentos.jsx';
import { camposCambioPassword } from '../../login/domain/credenciales.js';
import { useCambioPassword } from '../../login/hooks/useCambioPassword.js';

export function CambiarPasswordPerfil({ onClose }) {
    const { establecerSesion } = useAuth();
    const form = useCambioPassword(({ message }) => establecerSesion(message));
    const id = useId();
    const limitado = form.failure?.status === 429;
    const campoError = form.failure?.field;
    const cerrar = () => form.closeWhenIdle(onClose);
    return <Modal isOpen title="Cambiar contraseña" className="perfil-modal perfil-password-modal" onClose={cerrar} footer={<>
        <button type="button" className="btn btn-outline" disabled={form.saving} onClick={cerrar}>Cerrar</button>
        {!limitado && <button type="submit" form={id} className="btn btn-primary" disabled={form.saving}>
            {form.saving ? 'Guardando…' : 'Cambiar contraseña'}
        </button>}
    </>}>
        {limitado ? <LimiteIntentos segundos={form.failure.retryAfter} onRetry={form.clearError} embedded /> :
            <form id={id} className="perfil-password-form" onSubmit={form.submit} aria-busy={form.saving} noValidate>
                <NotasDetalle texto="Al cambiar tu contraseña se cerrarán tus sesiones. Vuelve a ingresar con la nueva." />
                {camposCambioPassword.map(({ name, ...props }) => {
                    const errorId = campoError === name ? `${id}-error` : undefined;
                    return <div className="form-field-wrapper" key={name}>
                        <FormField name={name} {...props} type="password" required maxLength={128}
                            value={form.values[name]} onChange={form.change} disabled={form.saving}
                            aria-invalid={Boolean(errorId) || undefined} aria-describedby={errorId} />
                        {errorId && <p className="form-error" id={errorId} role="alert">{form.error}</p>}
                    </div>;
                })}
                {form.error && !campoError && <p className="form-error" role="alert">{form.error}</p>}
            </form>}
    </Modal>;
}
