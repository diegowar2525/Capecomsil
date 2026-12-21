import { useState } from 'react';
import { CircleCheck, LockKeyhole } from 'lucide-react';
import { MarcaCapecomsil } from '../../../components/MarcaCapecomsil/MarcaCapecomsil.jsx';
import { useForm } from '../../../hooks/useForm.js';
import { solicitarRecuperacion, confirmarRecuperacion, registrarInvitacion } from '../services/login.api.js';
import { CerrarSesion } from './CerrarSesion.jsx';
import { LimiteIntentos } from './LimiteIntentos.jsx';

const camposPassword = [
    { name: 'password', label: 'Nueva contraseña', type: 'password', autoComplete: 'new-password', minLength: 10, maxLength: 128 },
    { name: 'confirmacion', label: 'Confirmar contraseña', type: 'password', autoComplete: 'new-password', minLength: 10, maxLength: 128 }
];
const campoUsuario = { name: 'nombre_usuario', label: 'Nombre de usuario', autoComplete: 'username', minLength: 3, maxLength: 50 };
const comprobarPassword = data => {
    if (data.password !== data.confirmacion) throw new Error('Las contraseñas no coinciden.');
    return data.password;
};

function Tarjeta({ title, children, onBack, completada = false }) {
    return <main className="lock-screen"><section className="lock-card lock-access-card" aria-labelledby="lock-access-title">
        <header className={completada ? 'lock-brand lock-brand-success' : 'lock-brand'}>
            <MarcaCapecomsil compacta />
            <p className="lock-brand-name">Capecomsil S.A.</p>
            <h1 id="lock-access-title" tabIndex={completada ? -1 : undefined} ref={completada ? enfocarTitulo : undefined}>{title}</h1>
            {completada
                ? <CircleCheck className="lock-symbol" size={45} aria-hidden="true" />
                : <LockKeyhole className="lock-symbol" size={45} aria-hidden="true" />}
        </header>
        {children}
        {onBack && <button className="lock-secondary-btn" type="button" onClick={onBack}>Volver al inicio de sesión</button>}
    </section></main>;
}

function enfocarTitulo(titulo) {
    titulo?.focus();
}

function Formulario({ fields, initialValues, onSubmit, onSuccess, label, mensaje, extra }) {
    const form = useForm({ initialValues, onSubmit, onSuccess });
    if (form.failure?.status === 429)
        return <LimiteIntentos segundos={form.failure.retryAfter} onRetry={form.clearError} embedded />;
    return <form className="lock-form" onSubmit={form.submit} aria-busy={form.saving}>
        {mensaje && <p className="lock-message" role="status">{mensaje}</p>}
        {fields.map(({ name, label, ...props }) => <div className="lock-field" key={name}>
            <label className="lock-label" htmlFor={name}>{label}</label>
            <input className="lock-input" id={name} name={name} required value={form.values[name] ?? ''} onChange={form.change} disabled={form.saving} {...props} />
        </div>)}
        {form.error && <p className="lock-field-error" role="alert">{form.error}</p>}
        <button className="lock-submit-btn" disabled={form.saving}>{form.saving ? 'Procesando…' : label}</button>
        {extra && extra(form.saving)}
    </form>;
}
export function RecuperacionCorreo({ onBack, onSuccess }) {
    const [solicitud, setSolicitud] = useState(null);
    return <Tarjeta title="Recuperar contraseña" onBack={onBack}>
        {!solicitud ? <Formulario key="solicitar" fields={[campoUsuario]} initialValues={{ nombre_usuario: '' }} label="Enviar código"
            onSubmit={async data => ({ ...await solicitarRecuperacion(data), nombre_usuario: data.nombre_usuario })} onSuccess={setSolicitud}
            mensaje="Introduce tu nombre de usuario. El código se enviará al correo de recuperación autorizado por el administrador." />
            : <Formulario key="confirmar" fields={[{ name: 'codigo', label: 'Código de seis dígitos', inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '[0-9]{6}', maxLength: 6 }, ...camposPassword]}
                initialValues={{ codigo: '', password: '', confirmacion: '' }} label="Cambiar contraseña" mensaje={solicitud.message}
                onSubmit={data => confirmarRecuperacion({ nombre_usuario: solicitud.nombre_usuario, codigo: data.codigo, password_nueva: comprobarPassword(data) })}
                onSuccess={onSuccess} extra={saving => <button type="button" className="lock-secondary-btn" disabled={saving} onClick={() => setSolicitud(null)}>Solicitar otro código</button>} />}
    </Tarjeta>;
}
export function RegistroInvitacion({ token, onBack, usuario }) {
    const [registrado, setRegistrado] = useState(false);
    if (registrado) return <Tarjeta title="Registro exitoso" completada>
        <p className="lock-success-message">Tu cuenta está lista. Inicia sesión con tu usuario y contraseña.</p>
        <button className="lock-submit-btn" type="button" onClick={onBack}>Iniciar sesión</button>
    </Tarjeta>;

    return <Tarjeta title="Crear cuenta" onBack={onBack}>
        {usuario ? <><p className="lock-message">Cierra tu sesión actual para completar el registro.</p><CerrarSesion buttonClassName="lock-submit-btn" /></>
            : !/^[a-f0-9]{64}$/.test(token ?? '') ? <p className="lock-message lock-field-error" role="alert">El enlace de invitación no es válido.</p>
                : <Formulario fields={[{ name: 'nombre', label: 'Nombre completo', autoComplete: 'name', maxLength: 150 }, campoUsuario, ...camposPassword]}
                    initialValues={{ nombre: '', nombre_usuario: '', password: '', confirmacion: '' }} label="Crear cuenta"
                    onSubmit={data => registrarInvitacion({ token, nombre: data.nombre, nombre_usuario: data.nombre_usuario, password: comprobarPassword(data) })}
                    onSuccess={() => setRegistrado(true)} mensaje="Tu cuenta se vinculará al correo y rol asignados en la invitación." />}
    </Tarjeta>;
}
