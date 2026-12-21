import { formError } from '../../../domain/formError.js';

export function validarNombreUsuario(nombreUsuario) {
    const usuario = nombreUsuario.trim().toLowerCase();
    if (!usuario) throw formError('nombre_usuario', 'Introduce tu nombre de usuario.');
    if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(usuario)) throw formError('nombre_usuario', 'El nombre de usuario debe tener entre 3 y 50 caracteres: letras, números, puntos, guiones o guiones bajos.');
    return usuario;
}

export const camposCambioPassword = [
    { name: 'password_actual', label: 'Contraseña actual', minLength: 1, autoComplete: 'current-password' },
    { name: 'password_nueva', label: 'Nueva contraseña', minLength: 10, autoComplete: 'new-password' },
    { name: 'confirmacion', label: 'Confirmar nueva contraseña', minLength: 10, autoComplete: 'new-password' }
];

export function prepararLogin({ nombre_usuario, password }) {
    const usuario = validarNombreUsuario(nombre_usuario);
    if (!password) throw formError('password', 'Introduce tu contraseña.');
    return { nombre_usuario: usuario, password };
}

export function prepararPassword({ password_actual, password_nueva, confirmacion }) {
    if (!password_actual) throw formError('password_actual', 'Introduce tu contraseña actual.');
    if ([...password_nueva].length < 10 || [...password_nueva].length > 128) throw formError('password_nueva', 'La contraseña nueva debe tener entre 10 y 128 caracteres.');
    if (password_actual === password_nueva) throw formError('password_nueva', 'La contraseña nueva debe ser diferente.');
    if (password_nueva !== confirmacion) throw formError('confirmacion', 'Las contraseñas nuevas no coinciden.');
    return { password_actual, password_nueva };
}
