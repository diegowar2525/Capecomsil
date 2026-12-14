import { useEffect, useState } from 'react';
import { PageHeader } from '../PageHeader/PageHeader.jsx';
import { Listado } from '../Listado/Listado.jsx';
import { crudActions } from '../CatalogoConectado/catalogo.actions.js';
import { CatalogoModal } from './CatalogoModal.jsx';
import { CatalogoFiltros } from './CatalogoFiltros.jsx';
import { CatalogoPaginacion } from './CatalogoPaginacion.jsx';
import { useCatalogoFiltros } from '../../hooks/useCatalogoFiltros.js';
import { RowActions } from '../RowActions/RowActions.jsx';
import { accionDisponible, organizarAcciones, accionesDeFila } from '../../domain/acciones.js';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';

export function CatalogoConectado({ definition, controller, showHeader = true }) {
    const {
        page,
        columns = [],
        rowKey,
        filters = [],
        actions: declaredActions = crudActions,
        mode = 'list',
        Card
    } = definition;
    const {
        data = [],
        registro,
        loading,
        error,
        recargar,
        guardar,
        eliminar,
        ejecutar
    } = controller;
    const [, actualizarReloj] = useState(0);
    useEffect(() => {
        if (!definition.vigencias) return;
        const timer = setInterval(() => actualizarReloj(value => value + 1), 1000);
        return () => clearInterval(timer);
    }, [definition.vigencias]);
    const single = mode === 'single';
    const actions = organizarAcciones(declaredActions, definition.permissionResource, single);
    const modalDefinition = { ...definition, actions };
    const { permisos } = useAuth();
    const permissionFor = (action) =>
        action.permission ??
        (single
            ? undefined
            : `${definition.permissionResource ?? 'catalogos'}.${{ detail: 'consultar', edit: 'editar', delete: 'eliminar', create: 'crear' }[action.id] ?? 'consultar'}`);
    const allowed = (action, row) =>
        accionDisponible({ ...action, permission: permissionFor(action) }, row, permisos);
    const canEdit = registro && (!definition.canEdit || definition.canEdit(registro));
    const filterState = useCatalogoFiltros(data, columns, rowKey, filters, definition.initialFilters, definition.transformFilterChange, definition.orderOptions);
    const [dialog, setDialog] = useState(() => {
        const request = definition.openOnLoad;
        const action = request && (request.action === 'create'
            ? { id: 'create', label: page.actionLabel, permission: definition.createPermission }
            : actions.find(item => item.id === request.action));
        return action && allowed(action) ? {action, id: request.id} : null;
    });
    const [message, setMessage] = useState('');
    const open = (action, id) => {
        setMessage('');
        setDialog({ action, id });
    };
    const saved = (action) => {
        setDialog(null);
        setMessage(
            definition.successMessages?.[action] ?? (action === 'delete'
                ? 'Registro eliminado correctamente.'
                : 'Cambios guardados correctamente.')
        );
        if (!single) recargar();
    };

    const tableColumns = [
        ...columns.map((column) =>
            column.key === 'estado' && definition.renderStateCell
                ? {
                    ...column,
                    render: (row) =>
                        definition.renderStateCell({
                            row,
                            open: (action) => open(action, row[rowKey]),
                            actions,
                            allowed
                        })
                }
                : column
        ),
        ...(actions.some((action) => !action.global && !action.parent && (action.placement === 'row' || ['edit', 'resolve', 'resolver', 'delete', 'annul'].includes(action.id)))
            ? [
                {
                    key: 'actions',
                    label: 'Acciones',
                    render: (row) => (
                        <RowActions
                            actions={accionesDeFila(actions, row, permisos).filter(action => (action.placement === 'row' || ['edit', 'resolve', 'resolver', 'delete', 'annul'].includes(action.id)))}
                            onAction={(action) => open(action, row[rowKey])}
                        />
                    )
                }
            ]
            : [])
    ];

    return (
        <section>
            {showHeader && <PageHeader
                {...page}
                actionLabel={
                    !definition.editInCard &&
                        !loading &&
                        !error &&
                        (!single || canEdit) &&
                        allowed(
                            { id: single ? 'edit' : 'create', permission: definition.createPermission },
                            registro
                        )
                        ? page.actionLabel
                        : undefined
                }
                onAction={() =>
                    open(
                        { id: single ? 'edit' : 'create', label: page.actionLabel },
                        single ? registro[rowKey] : undefined
                    )
                }
            />}
            {controller.toolbar}
            {controller.renderSummary?.(filterState.visible)}
            <div className="record-actions">
                {actions
                    .filter((action) => action.global && allowed(action))
                    .map((action) => (
                        <button
                            key={action.id}
                            type="button"
                            className="btn btn-outline"
                            onClick={() => open(action)}
                        >
                            {action.label}
                        </button>
                    ))}
            </div>
            {message && <p role="status">{message}</p>}
            {single ? (
                <>
                    {loading && <p role="status">Cargando…</p>}
                    {error && (
                        <div>
                            <p role="alert">{error}</p>
                            <button type="button" className="btn btn-outline" onClick={recargar}>
                                Volver a consultar
                            </button>
                        </div>
                    )}
                    {registro && Card && (
                        <Card
                            registro={registro}
                            onEdit={
                                definition.editInCard &&
                                    canEdit &&
                                    allowed(
                                        { id: 'edit', permission: definition.createPermission },
                                        registro
                                    )
                                    ? () =>
                                        open(
                                            { id: 'edit', label: page.actionLabel },
                                            registro[rowKey]
                                        )
                                    : undefined
                            }
                        />
                    )}
                </>
            ) : definition.showList === false ? null : (
                <>
                    <Listado
                        onRowClick={actions.some(action => action.id === 'detail') ? row => open(actions.find(action => action.id === 'detail'), row[rowKey]) : undefined}
                        canOpenRow={row => { const detail = actions.find(action => action.id === 'detail'); return detail && !detail.disabled && allowed(detail, row); }}
                        totals={definition.totals?.(filterState.visible)}
                        columns={tableColumns}
                        data={filterState.pagination.rows}
                        rowKey={rowKey}
                        loading={loading}
                        error={error}
                        emptyMessage={
                            filterState.active
                                ? 'No hay coincidencias con los filtros.'
                                : 'No hay registros disponibles.'
                        }
                        toolbar={
                            <CatalogoFiltros
                                title={page.title}
                                orderKeyLabel={definition.orderOptions?.label}
                                data={data}
                                filters={filters}
                                state={filterState}
                                showClearFilters={definition.showClearFilters}
                                loading={loading}
                                error={error}
                                refreshDisabled={Boolean(dialog)}
                                onRefresh={recargar}
                            />
                        }
                        pagination={
                            !definition.paginationAfterFooter && (
                                <CatalogoPaginacion
                                    state={filterState}
                                    disabled={Boolean(dialog)}
                                />
                            )
                        }
                    />
                </>
            )}
            {controller.renderFooter?.(filterState.visible)}
            {definition.paginationAfterFooter &&
                !single &&
                definition.showList !== false &&
                !loading &&
                !error && <CatalogoPaginacion state={filterState} disabled={Boolean(dialog)} />}
            {dialog && (!single || canEdit) && (
                <CatalogoModal
                    key={`${dialog.action.id}-${dialog.id ?? 'nuevo'}`}
                    {...dialog}
                    definition={modalDefinition}
                    guardar={guardar}
                    eliminar={eliminar}
                    ejecutar={ejecutar}
                    actualizarRegistro={controller.actualizarRegistro}
                    onClose={() => setDialog(null)}
                    onSaved={saved}
                    onRefresh={() => { setDialog(null); recargar(); }}
                    onBack={dialog.previous ? () => setDialog(dialog.previous) : undefined}
                    backLabel="Volver al detalle"
                    onAction={(action, id) => {
                        setMessage('');
                        setDialog({ action, id, previous: dialog });
                    }}
                />
            )}
        </section>
    );
}
