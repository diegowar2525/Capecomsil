import { prepararCampos } from '../../domain/catalogo.js';
import { invitacionesApi } from './services/usuarios.api.js';

const fields = [
    { name: 'correo', label: 'Correo electrónico', type: 'email', required: true, maxLength: 254 },
    { name: 'id_rol', label: 'Rol', type: 'select', required: true, searchable: false, source: 'roles' }
];

const mensajeEnvio = result => result?.correo_enviado
    ? 'Invitación enviada correctamente.'
    : 'Invitación guardada. Puedes reenviarla si el envío sigue sin confirmarse.';

const operacion = { permission: 'usuarios.crear', placement: 'row',
    states: ['PENDIENTE', 'VENCIDA'], ocultarSiDeshabilitada: true };

export const invitacionesCatalogo = {
    api: invitacionesApi,
    rowKey: 'id_invitacion',
    permissionResource: 'usuarios',
    page: { title: 'Solicitudes / agregar usuario', subtitle: 'Invitaciones para crear cuentas en el sistema', actionLabel: 'Invitar usuario' },
    columns: [
        { key: 'correo', label: 'Correo electrónico' }, { key: 'rol', label: 'Rol' },
        { key: 'fecha_creacion', label: 'Registrada el', type: 'datetime' },
        { key: 'expira', label: 'Caduca', type: 'datetime' },
        { key: 'correo_enviado', label: 'Envío confirmado' }, { key: 'estado', label: 'Estado' }
    ],
    fields,
    detailFields: [],
    filters: [{ name: 'estado', label: 'Estado', type: 'select' }, { name: 'rol', label: 'Rol', type: 'select' }],
    actions: [
        { id: 'detail', label: 'Detalle de invitación', readOnly: true },
        { ...operacion, id: 'reenviar', label: 'Reenviar invitación', icon: 'undo',
            message: 'Se generará un nuevo enlace para el mismo correo. El enlace anterior quedará invalidado.' },
        { ...operacion, id: 'revocar', label: 'Revocar invitación', icon: 'ban',
            message: 'Se invalidará el enlace de la invitación.' }
    ],
    prepare: values => ({ ...prepararCampos(fields, values), id_rol: Number(values.id_rol) }),
    formMessage: 'El destinatario elegirá su usuario y contraseña. El enlace vence en 48 horas.',
    successMessages: { create: mensajeEnvio, reenviar: mensajeEnvio, revocar: 'Invitación revocada.' }
};
