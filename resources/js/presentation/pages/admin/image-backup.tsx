import React from 'react';
import AppLayout from '@/layouts/app-layout';
import { ImageBackupPanel } from '@/presentation/components/image-backup/ImageBackupPanel';

export default function ImageBackupPage() {
    return (
        <AppLayout>
            <div className="mx-auto max-w-6xl px-4 py-8">
                <div className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight">Backup de imágenes</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Crea, descarga y restaura copias de las fotos de clientes, proveedores, productos y demás carpetas.
                    </p>
                </div>

                <ImageBackupPanel />
            </div>
        </AppLayout>
    );
}
