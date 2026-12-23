import { useState } from 'react';
import { CatalogoDetalle } from '../../../components/CatalogoConectado/CatalogoDetalle.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { Avatar } from './Avatar.jsx';
import { CerrarSesion } from '../../login/components/CerrarSesion.jsx';
import { KeyRound, Pencil, ShieldCheck } from 'lucide-react';
import { CambiarPasswordPerfil } from './CambiarPasswordPerfil.jsx';

export function PerfilFicha({ registro: usuario, onEdit }) {
    const [cambiandoPassword, setCambiandoPassword] = useState(false);
    return <div className="profile-card">
        <div className="profile-banner" aria-hidden="true"><span>CAPECOMSIL S.A.</span></div>
        <div className="profile-identity">
            <Avatar nombre={usuario.nombre} url={usuario.imagen_url} />
            <h2>{usuario.nombre}</h2>
            <span className="profile-role"><ShieldCheck size={15} aria-hidden="true" />{{ JEFE: 'Jefe', OPERADOR: 'Operador' }[usuario.rol] ?? usuario.rol}</span>
        </div>
        <CatalogoDetalle registro={usuario} columns={[
            { key: 'nombre', label: 'Nombre' },
            { key: 'nombre_usuario', label: 'Nombre de usuario' },
            { key: 'correo', label: 'Correo electrónico' },
            { key: 'correo_recuperacion_habilitado', label: 'Recuperación habilitada' },
            { key: 'rol', label: 'Rol', options: [{ value: 'JEFE', label: 'Jefe' }, { value: 'OPERADOR', label: 'Operador' }] }
        ]} />
        {!usuario.correo_recuperacion_habilitado && <NotasDetalle texto={usuario.rol === 'JEFE'
            ? 'En Usuarios, edita tu cuenta para autorizar tu correo y poder recuperar tu contraseña.'
            : 'Pide al jefe que autorice tu correo para recuperar la contraseña.'} />}
        {usuario.requiere_cambio_password && <NotasDetalle role="status" texto="Debes cambiar tu contraseña temporal antes de editar el perfil." />}
        <div className="profile-actions">
            {onEdit && <>
                <button type="button" className="btn btn-primary" onClick={onEdit}><Pencil size={16} aria-hidden="true" />Editar perfil</button>
                <button type="button" className="btn btn-outline" onClick={() => setCambiandoPassword(true)}><KeyRound size={16} aria-hidden="true" />Cambiar contraseña</button>
            </>}
            <CerrarSesion />
        </div>
        {cambiandoPassword && <CambiarPasswordPerfil onClose={() => setCambiandoPassword(false)} />}
    </div>;
}
