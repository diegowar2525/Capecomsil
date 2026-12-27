import React from 'react';

export function PageHeader({ title, subtitle, actionLabel, onAction, extraActions, tabs, variant = 'catalogo', as: Titulo = 'h1' }) {
    return (
        <header className="page-header" data-variant={variant} data-tabs={tabs ? true : undefined}>
            <div className="page-header-info">
                <Titulo className="page-title">{title}</Titulo>
                {subtitle && <p className="page-subtitle">{subtitle}</p>}
            </div>
            {tabs && <div className="page-header-tabs">{tabs}</div>}
            {(extraActions || actionLabel) && (
                <div className="page-header-actions">
                    {extraActions}
                    {actionLabel && <button type="button" className="btn btn-primary" onClick={onAction}>
                        + {actionLabel}
                    </button>}
                </div>
            )}
        </header>
    );
}
