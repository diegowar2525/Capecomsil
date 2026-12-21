import { useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { LoginPage } from '../LoginPage.jsx';
import { useRouteHash } from '../../../app/useLocation.js';
import { RecuperacionCorreo, RegistroInvitacion } from './AccesoCorreo.jsx';
import { CambioPassword } from './CambioPassword.jsx';

export function SesionGate({ children }) {
    const { usuario, loading, error, recargar, establecerSesion } = useAuth();
    const [message, setMessage] = useState('');
    const [recuperando, setRecuperando] = useState(false);
    const hash = useRouteHash();
    const esRegistro = hash.split('?')[0] === '#/registro';
    const token = new URLSearchParams(hash.split('?')[1]).get('token');
    const volver = () => { setRecuperando(false); if (esRegistro) window.location.replace('#/dashboard'); };
    const exito = result => { setMessage(result.message); volver(); };
    if (loading || error) return <div className="lock-screen"><div className="lock-card">
        <h1 className="lock-company-name">CAPECOMSIL S.A.</h1>
        {loading ? <p className="lock-message" role="status">Comprobando sesión…</p> : <>
            <p className="lock-message lock-field-error" role="alert">{error}</p>
            <button className="lock-submit-btn" onClick={recargar}>Reintentar</button>
        </>}
    </div></div>;
    if (esRegistro) return <RegistroInvitacion token={token} usuario={usuario} onBack={volver} onSuccess={exito} />;
    if (!usuario && recuperando) return <RecuperacionCorreo onBack={volver} onSuccess={exito} />;
    if (!usuario) return <LoginPage onRecovery={() => setRecuperando(true)} message={message} onLoginSuccess={() => { setMessage(''); recargar(); }} />;
    if (usuario.requiere_cambio_password) return <CambioPassword onSuccess={() => {
        setMessage('Contraseña actualizada correctamente. Inicia sesión con tu nueva contraseña.');
        establecerSesion(null);
    }} />;
    return children;
}
