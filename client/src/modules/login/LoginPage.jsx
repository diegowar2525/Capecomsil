import { LockKeyhole } from 'lucide-react';
import { MarcaCapecomsil } from '../../components/MarcaCapecomsil/MarcaCapecomsil.jsx';
import { useLogin } from './hooks/useLogin.js';
import { LimiteIntentos } from './components/LimiteIntentos.jsx';

export function LoginPage({ onLoginSuccess, message = '', onRecovery }) {
    const form = useLogin(onLoginSuccess);
    const isLoading = form.saving;
    if (form.failure?.status === 429)
        return <LimiteIntentos segundos={form.failure.retryAfter} onRetry={form.clearError} />;
    const invalidCredentials = form.failure?.code === 'INVALID_CREDENTIALS';
    const userError = form.failure?.field === 'nombre_usuario' ? form.error : '';
    const passwordError = form.failure?.field === 'password' ? form.error : '';
    return (
        <main className="lock-screen">
            <section className="lock-card" aria-labelledby="lock-title">
                <header className="lock-brand">
                    <MarcaCapecomsil compacta />
                    <p className="lock-brand-name" aria-hidden="true">Capecomsil S.A.</p>
                    <h1 id="lock-title">Acceso bloqueado</h1>
                    <LockKeyhole className="lock-symbol" size={52} aria-hidden="true" />
                </header>
                {message && <p className="lock-message" role="status">{message}</p>}

                {/* Formulario de Desbloqueo / Login */}
                <form className="lock-form" onSubmit={form.submit} aria-busy={isLoading} noValidate>
                    <div className="lock-field">
                        <label htmlFor="usuario" className="lock-label">
                            Nombre de usuario
                        </label>
                        <input
                            id="usuario"
                            name="nombre_usuario"
                            autoComplete="username"
                            type="text"
                            className="lock-input"
                            placeholder="Ingrese su usuario"
                            value={form.values.nombre_usuario}
                            onChange={form.change}
                            disabled={isLoading}
                            aria-invalid={Boolean(userError || invalidCredentials) || undefined}
                            aria-describedby={
                                userError
                                    ? 'usuario-error'
                                    : invalidCredentials
                                      ? 'password-error'
                                      : undefined
                            }
                            required
                        />
                        {userError && (
                            <p id="usuario-error" className="lock-field-error" role="alert">
                                {userError}
                            </p>
                        )}
                    </div>

                    <div className="lock-field">
                        <label htmlFor="password" className="lock-label">
                            Contraseña
                        </label>
                        <input
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            className="lock-input"
                            placeholder="••••••••"
                            value={form.values.password}
                            onChange={form.change}
                            disabled={isLoading}
                            aria-invalid={Boolean(passwordError) || undefined}
                            aria-describedby={passwordError ? 'password-error' : undefined}
                            required
                        />
                        {passwordError && (
                            <p id="password-error" className="lock-field-error" role="alert">
                                {passwordError}
                            </p>
                        )}
                    </div>

                    {form.error && !userError && !passwordError && (
                        <p className="lock-field-error" role="alert">
                            {form.error}
                        </p>
                    )}
                    <button type="submit" className="lock-submit-btn" disabled={isLoading}>
                        {isLoading ? 'Verificando acceso...' : 'Desbloquear'}
                    </button>
                    {onRecovery && <button type="button" className="lock-secondary-btn" onClick={onRecovery} disabled={isLoading}>¿Olvidaste tu contraseña?</button>}
                </form>

                {/* Visualizador de Carga Sencillo */}
                {isLoading && (
                    <div className="lock-message lock-loader-box" role="status" aria-live="polite">
                        <div className="lock-loader-row">
                            <span className="lock-spinner" />
                            <span>Validando credenciales y cargando módulos...</span>
                        </div>
                        <div className="lock-progress-track">
                            <div className="lock-progress-bar" />
                        </div>
                    </div>
                )}

            </section>
        </main>
    );
}

export default LoginPage;
