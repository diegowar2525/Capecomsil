import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { prepararCampos } from '../../domain/catalogo.js';
import { filtroEstado } from '../../domain/catalogoFiltros.js';
import { usuariosApi } from './services/usuarios.api.js';

const motivo = { name: 'motivo', label: 'Motivo', type: 'textarea', required: true, maxLength: 500 };
const autorizacion = 'correo_recuperacion_habilitado';
const fields = [
    { name: 'nombre_usuario', label: 'Nombre de usuario', required: true, maxLength: 50 },
    { name: 'nombre', label: 'Nombre', required: true, maxLength: 150 },
    { name: 'correo', label: 'Correo electrónico', type: 'email', maxLength: 254 },
    { name: 'id_rol', label: 'Rol', type: 'select', source: 'roles', required: true, searchable: false },
    { name: autorizacion, label: 'Autorizar este correo para recuperar contraseña', type: 'checkbox' }
];

const columns = [
    { key: 'nombre_usuario', label: 'Usuario' }, { key: 'nombre', label: 'Nombre' },
    { key: 'correo', label: 'Correo' }, { key: 'rol', label: 'Rol' },
    { key: 'correo_recuperacion_habilitado', label: 'Recuperación habilitada' },
    { key: 'requiere_cambio_password', label: 'Cambio de contraseña pendiente' },
    { key: 'estado', label: 'Estado' }
];

const actions = [
    { id: 'detail', label: 'Detalle de usuario', readOnly: true, tables: [{
        name: 'historial', label: 'Historial de usuario', rowKey: 'id_historial',
        columns: [{ key: 'accion', label: 'Acción' }, { key: 'motivo', label: 'Motivo' },
            { key: 'fecha', label: 'Fecha', type: 'datetime' }]
    }] },
    { id: 'edit', label: 'Editar usuario' },
    { id: 'activar', label: 'Activar usuario', icon: 'undo', permission: 'usuarios.desactivar', placement: 'row',
        states: [false], ocultarSiDeshabilitada: true, fields: [motivo],
        message: 'El usuario podrá volver a iniciar sesión.' },
    { id: 'desactivar', label: 'Desactivar usuario', icon: 'ban', permission: 'usuarios.desactivar', placement: 'row',
        states: [true], ocultarSiDeshabilitada: true, fields: [motivo],
        message: 'Se cerrarán todas las sesiones de este usuario.' },
    { id: 'password', label: 'Restablecer contraseña temporal', icon: 'resolve', placement: 'detail',
        permission: 'usuarios.restablecer_credenciales', ocultarSiDeshabilitada: true,
        message: 'El usuario deberá cambiarla al iniciar sesión.',
        fields: [{ name: 'password_temporal', label: 'Contraseña temporal', type: 'password',
            minLength: 10, maxLength: 128, required: true, autoComplete: 'new-password' }, motivo] }
];

export const usuariosCatalogo = {
    api: usuariosApi,
    rowKey: 'id_usuario',
    permissionResource: 'usuarios',
    page: { title: 'Usuarios', subtitle: 'Administra las cuentas y permisos de acceso' },
    columns,
    fields,
    detailFields: [
        { name: 'imagen_url', label: 'Foto de perfil', rostro: true },
        { name: 'fecha_creacion', label: 'Alta', type: 'datetime' },
        { name: 'fecha_actualizacion', label: 'Última actualización', type: 'datetime' }
    ],
    filters: [filtroEstado, { name: 'rol', label: 'Rol', type: 'select' }],
    actions,
    formMessage: 'Ingresa un correo y verifica que pertenece al usuario antes de autorizar la recuperación.',
    prepare: values => {
        const data = prepararCampos(fields, values);
        return { ...data, id_rol: Number(data.id_rol), [autorizacion]: Boolean(data.correo && data[autorizacion]) };
    },
    prepareAction: (action, values) => action.id === 'password'
        ? { ...prepararCampos([motivo], values), password_temporal: values.password_temporal }
        : prepararCampos(action.fields, values),
    renderForm: ({ form, catalogos, saving }) => {
        const hayCorreo = Boolean(form.values.correo?.trim());
        const campos = fields.map(field => field.name === autorizacion ? { ...field, disabled: !hayCorreo } : field);
        return <CatalogoForm fields={campos} values={{ ...form.values, [autorizacion]: hayCorreo && form.values[autorizacion] }}
            catalogos={catalogos} saving={saving} change={event => {
                if (event.target.name === 'correo' && event.target.value !== form.values.correo) {
                    form.change({ target: { name: autorizacion, type: 'checkbox', checked: false } });
                }
                form.change(event);
            }} />;
    },
    successMessages: {
        activar: 'Usuario activado.', desactivar: 'Usuario desactivado.', password: 'Contraseña temporal actualizada.'
    }
};
