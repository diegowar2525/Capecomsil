import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { fields } from '../perfil.fields.js';

export function PerfilFormulario({ form, saving, fotoSelector }) {
    return <div className="perfil-formulario">
        {fotoSelector}
        <section className="perfil-formulario__datos" aria-labelledby="perfil-datos-titulo">
            <h3 id="perfil-datos-titulo">Información personal</h3>
            <NotasDetalle texto="Usa el nombre de usuario para iniciar sesión. Si cambias tu correo, el jefe deberá autorizarlo nuevamente para recuperar la contraseña." />
            <CatalogoForm fields={fields.filter(field => field.name !== 'imagen_url')} values={form.values} change={form.change} saving={saving} />
        </section>
    </div>;
}
