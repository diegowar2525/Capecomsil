import { requestJson } from '../../../services/http.js';

const conEstado = usuario => ({ ...usuario, estado: usuario.activo });
const opcionesRol = async signal => ({
    roles: (await requestJson('/api/roles', { signal })).map(rol => ({ value: rol.id_rol, label: rol.nombre }))
});

export const usuariosApi = {
    async listar(signal) {
        const usuarios = [];
        for (let offset = 0; ; offset += 200) {
            const pagina = await requestJson(`/api/usuarios?limit=200&offset=${offset}`, { signal });
            usuarios.push(...pagina);
            if (pagina.length < 200) return usuarios.map(conEstado);
        }
    },
    consultar: async (id, signal) => conEstado(await requestJson(`/api/usuarios/${id}`, { signal })),
    actualizar: async (id, data) => conEstado(await requestJson(`/api/usuarios/${id}`, { method: 'PUT', data })),
    opciones: (signal, accion) => accion === 'edit' ? opcionesRol(signal) : {},
    relacionados: async (accion, id, signal) => accion === 'detail'
        ? { historial: await requestJson(`/api/usuarios/${id}/historial`, { signal }) }
        : {},
    ejecutar: (accion, id, data) => {
        if (accion === 'password') return requestJson(`/api/usuarios/${id}/restablecer-password`, { method: 'POST', data });
        if (accion === 'activar' || accion === 'desactivar') return requestJson(`/api/usuarios/${id}/estado`, {
            method: 'PATCH', data: { ...data, activo: accion === 'activar' }
        });
        throw new Error('Acción no admitida.');
    }
};

export const invitacionesApi = {
    listar: signal => requestJson('/api/invitaciones', { signal }),
    consultar: (id, signal) => requestJson(`/api/invitaciones/${id}`, { signal }),
    opciones: (signal, accion) => accion === 'create' ? opcionesRol(signal) : {},
    crear: data => requestJson('/api/invitaciones', { method: 'POST', data }),
    ejecutar: (accion, id) => {
        if (accion === 'reenviar') return requestJson(`/api/invitaciones/${id}/reenviar`, { method: 'POST' });
        if (accion === 'revocar') return requestJson(`/api/invitaciones/${id}/revocar`, { method: 'PATCH' });
        throw new Error('Acción no admitida.');
    }
};
