import { useState } from 'react';
import { BackButton } from '../../components/BackButton/BackButton.jsx';
import { CatalogoDetalle } from '../../components/CatalogoConectado/CatalogoDetalle.jsx';
import { DataTable } from '../../components/DataTable/DataTable.jsx';
import { columns, columnasProductosRecibidos } from '../recepciones-compra/recepciones-compra.columns.js';

export function RecepcionesFactura({ rows }) {
    const [selected, setSelected] = useState(null);
    return <section>
        <h3>Recepciones de esta factura</h3>
        {selected ? <>
            <BackButton label="Volver a recepciones" onClick={() => setSelected(null)} />
            <CatalogoDetalle columns={columns}
                fields={[{ name: 'observacion', label: 'Observación' }, { name: 'motivo_anulacion', label: 'Motivo de anulación' }]}
                registro={selected} rowKey="id_recepcion_compra" />
            <h4>Productos recibidos</h4>
            <DataTable rowKey="id_detalle_recepcion_compra" data={selected.detalles ?? []} columns={columnasProductosRecibidos} />
        </> : <DataTable columns={columns} data={rows} rowKey="id_recepcion_compra"
            emptyMessage="Esta factura todavía no tiene recepciones." onRowClick={setSelected} />}
    </section>;
}
