export const fields = [
    { name: 'nombre', placeholder: 'Ej.: Ana Pérez', label: 'Nombre', required: true, maxLength: 150, autoComplete: 'name' },
    { name: 'nombre_usuario', placeholder: 'Ej.: ana.perez', label: 'Nombre de usuario', required: true, minLength: 3, maxLength: 50, autoComplete: 'username', autoCapitalize: 'none', spellCheck: false },
    { name: 'correo', label: 'Correo electrónico', type: 'email', maxLength: 254, autoComplete: 'email' },
    { name: 'imagen_url', label: 'URL de la foto de perfil', type: 'url', maxLength: 2048 }
];
