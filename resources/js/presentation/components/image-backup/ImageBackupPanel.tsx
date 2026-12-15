import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
    AlertTriangle,
    Archive,
    Download,
    FolderArchive,
    HardDrive,
    Loader2,
    RefreshCw,
    RotateCcw,
    Trash2,
    UploadCloud,
    X,
} from 'lucide-react';
import { Button } from '@/presentation/components/ui/button';
import { Badge } from '@/presentation/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/presentation/components/ui/card';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Progress } from '@/presentation/components/ui/progress';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

interface Backup {
    name: string;
    size: number;
    size_formatted: string;
    created_at: number;
    created_at_formatted: string;
}

interface FolderSize {
    bytes: number;
    formatted: string;
}

interface DiskSpaceInfo {
    disk_total_formatted: string;
    disk_used_percent: number;
    backups_size: number;
    backups_size_formatted: string;
    available_for_backups: number;
    available_for_backups_formatted: string;
}

interface UploadProgress {
    fileName: string;
    progress: number;
    uploadedChunks: number;
    totalChunks: number;
}

interface PendingConfirm {
    title: string;
    description: string;
    actionLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
}

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

/** Carpetas que el backend acepta en backup/restauración por carpeta. */
const FOLDERS: { id: string; label: string }[] = [
    { id: 'clientes', label: 'Clientes' },
    { id: 'proveedores', label: 'Proveedores' },
    { id: 'productos', label: 'Productos' },
    { id: 'empresas', label: 'Empresas' },
    { id: 'entregas', label: 'Entregas' },
    { id: 'visitas', label: 'Visitas' },
];

/** Partes seleccionables del backup selectivo. */
const SELECTIVE_PARTS: { id: string; label: string; hint: string }[] = [
    { id: 'clientes', label: 'Clientes', hint: 'Fotos de perfil y CI' },
    { id: 'proveedores', label: 'Proveedores', hint: 'Fotos de perfil y CI' },
    { id: 'productos', label: 'Productos', hint: 'Imágenes de catálogo' },
    { id: 'fotos_lugar', label: 'Fotos de lugar', hint: 'Fachadas de clientes' },
];

const CHUNK_SIZE = 50 * 1024 * 1024; // 50 MB

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const csrf = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

/** fetch + JSON que nunca revienta: si el servidor no devuelve JSON, devuelve un error legible. */
async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<{ success: boolean; message?: string; data?: T }> {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-CSRF-TOKEN': csrf() };
    if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';

    try {
        const res = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
        const text = await res.text();
        try {
            return JSON.parse(text);
        } catch {
            return { success: false, message: `El servidor respondió ${res.status} ${res.statusText}` };
        }
    } catch {
        return { success: false, message: 'No se pudo conectar con el servidor' };
    }
}

function formatBytes(bytes: number): string {
    if (bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function relativeTime(unixSeconds: number): string {
    const diff = Date.now() / 1000 - unixSeconds;
    if (diff < 60) return 'hace un momento';
    if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
    const days = Math.floor(diff / 86400);
    return days === 1 ? 'ayer' : `hace ${days} días`;
}

function formatDate(unixSeconds: number): string {
    return new Date(unixSeconds * 1000).toLocaleString('es', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/** Deduce el tipo de backup a partir del nombre que genera ImageBackupService. */
function backupKind(name: string): { label: string; variant: 'default' | 'secondary' | 'outline' } {
    if (name.startsWith('backup_completo_')) return { label: 'Completo', variant: 'default' };
    const m = name.match(/^backup_(.+)_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.zip$/);
    if (!m) return { label: 'Subido', variant: 'outline' };
    const parts = m[1].split('_').filter((p) => p !== 'lugar' && p !== 'fotos');
    const label = parts.map((p) => FOLDERS.find((f) => f.id === p)?.label ?? p).join(' + ');
    return { label: label || 'Selectivo', variant: 'secondary' };
}

/** Descarga un Blob de una respuesta fetch, mostrando el error del servidor si no es un archivo. */
async function saveResponseAsFile(res: Response, fallbackName: string) {
    const type = res.headers.get('content-type') || '';
    if (!res.ok || type.includes('application/json')) {
        let message = `El servidor respondió ${res.status}`;
        try {
            message = (await res.json()).message || message;
        } catch {
            /* sin cuerpo JSON */
        }
        throw new Error(message);
    }
    const disposition = res.headers.get('content-disposition') || '';
    const name = disposition.match(/filename="?([^";]+)"?/)?.[1] || fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Componente
// ---------------------------------------------------------------------------

export function ImageBackupPanel() {
    const [backups, setBackups] = useState<Backup[] | null>(null);
    const [folderSizes, setFolderSizes] = useState<Record<string, FolderSize>>({});
    const [diskSpace, setDiskSpace] = useState<DiskSpaceInfo | null>(null);

    /** Acción en curso (p. ej. "create-full", "delete:archivo.zip"); bloquea el resto de acciones. */
    const [busy, setBusy] = useState<string | null>(null);
    const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);

    const [mode, setMode] = useState<'full' | 'selective'>('full');
    const [selectedParts, setSelectedParts] = useState<string[]>([]);

    const [exportFolder, setExportFolder] = useState('');
    const [restoreFolder, setRestoreFolder] = useState('');
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // ---- Carga de datos ---------------------------------------------------

    const loadBackups = useCallback(async () => {
        const res = await api<Backup[]>('/api/image-backup/list');
        if (res.success) setBackups(res.data ?? []);
        else {
            setBackups((prev) => prev ?? []);
            toast.error(res.message || 'Error al cargar backups');
        }
    }, []);

    const loadFolderSizes = useCallback(async () => {
        const res = await api<Record<string, FolderSize>>('/api/image-backup/folder/sizes');
        if (res.success) setFolderSizes(res.data ?? {});
    }, []);

    const loadDiskSpace = useCallback(async () => {
        const res = await api<DiskSpaceInfo>('/api/image-backup/disk-space');
        if (res.success && res.data) setDiskSpace(res.data);
    }, []);

    const refreshAll = useCallback(() => {
        loadBackups();
        loadDiskSpace();
    }, [loadBackups, loadDiskSpace]);

    useEffect(() => {
        loadBackups();
        loadFolderSizes();
        loadDiskSpace();
        const interval = setInterval(loadDiskSpace, 30000);
        return () => clearInterval(interval);
    }, [loadBackups, loadFolderSizes, loadDiskSpace]);

    const sortedFolders = useMemo(
        () => Object.entries(folderSizes).sort(([, a], [, b]) => b.bytes - a.bytes),
        [folderSizes],
    );
    const imagesTotal = sortedFolders.reduce((sum, [, s]) => sum + s.bytes, 0);
    const largestFolder = sortedFolders[0]?.[1].bytes ?? 0;

    const run = async (key: string, fn: () => Promise<void>) => {
        setBusy(key);
        try {
            await fn();
        } finally {
            setBusy(null);
        }
    };

    // ---- Crear backup -----------------------------------------------------

    const handleCreateBackup = () =>
        run('create', async () => {
            const payload = mode === 'selective' ? { tables: selectedParts } : {};
            const res = await api<{ backup_name: string; file_size_formatted: string }>('/api/image-backup/create', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            if (res.success && res.data) {
                toast.success(`Backup creado: ${res.data.backup_name} (${res.data.file_size_formatted})`);
                setSelectedParts([]);
                refreshAll();
            } else {
                toast.error(res.message || 'Error al crear backup');
            }
        });

    // ---- Acciones sobre backups existentes -------------------------------

    const restoreBackup = (name: string) =>
        setConfirmState({
            title: 'Restaurar backup',
            description: `Se extraerán las imágenes de "${name}" y se sobrescribirán las que ya existan con el mismo nombre. Esta acción no se puede deshacer.`,
            actionLabel: 'Restaurar',
            destructive: true,
            onConfirm: () =>
                run(`restore:${name}`, async () => {
                    const res = await api<{ stats: { archivos_restaurados: number } }>('/api/image-backup/restore', {
                        method: 'POST',
                        body: JSON.stringify({ backup_name: name, skip_existing: false }),
                    });
                    if (res.success) {
                        toast.success(`${res.data?.stats.archivos_restaurados ?? 0} archivos restaurados`);
                        loadFolderSizes();
                    } else toast.error(res.message || 'Error al restaurar backup');
                }),
        });

    const deleteBackup = (name: string) =>
        setConfirmState({
            title: 'Eliminar backup',
            description: `Se borrará "${name}" del servidor. Descárgalo antes si quieres conservar una copia.`,
            actionLabel: 'Eliminar',
            destructive: true,
            onConfirm: () =>
                run(`delete:${name}`, async () => {
                    const res = await api(`/api/image-backup/${encodeURIComponent(name)}`, { method: 'DELETE' });
                    if (res.success) {
                        toast.success('Backup eliminado');
                        refreshAll();
                    } else toast.error(res.message || 'Error al eliminar backup');
                }),
        });

    // ---- Exportar por carpeta --------------------------------------------

    const handleCreateFolderBackup = () =>
        run('folder-create', async () => {
            const res = await api('/api/image-backup/folder/backup', {
                method: 'POST',
                body: JSON.stringify({ folder_name: exportFolder }),
            });
            if (res.success) {
                toast.success(`Backup de "${exportFolder}" guardado en el servidor`);
                refreshAll();
            } else toast.error(res.message || 'Error al crear backup de carpeta');
        });

    const handleDownloadFolderBackup = () =>
        run('folder-download', async () => {
            try {
                const res = await fetch('/api/image-backup/folder/download', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf() },
                    body: JSON.stringify({ folder_name: exportFolder }),
                });
                await saveResponseAsFile(res, `backup_${exportFolder}.zip`);
                toast.success(`Backup de "${exportFolder}" descargado`);
                refreshAll();
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Error al descargar backup de carpeta');
            }
        });

    // ---- Subir y restaurar -----------------------------------------------

    const pickFile = (file: File | undefined) => {
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.zip')) {
            toast.error('Solo se permiten archivos .zip');
            return;
        }
        setUploadedFile(file);
    };

    const uploadFileChunked = async (file: File): Promise<string | null> => {
        const uploadId = `upload_${Date.now()}`;
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
        const cancel = () =>
            api('/api/image-backup/chunked/cancel', { method: 'POST', body: JSON.stringify({ upload_id: uploadId }) });

        const start = await api('/api/image-backup/chunked/start', {
            method: 'POST',
            body: JSON.stringify({ upload_id: uploadId, file_name: file.name, total_chunks: totalChunks, total_size: file.size }),
        });
        if (!start.success) {
            toast.error(start.message || 'No se pudo iniciar la subida');
            return null;
        }

        for (let i = 0; i < totalChunks; i++) {
            const form = new FormData();
            form.append('chunk', file.slice(i * CHUNK_SIZE, Math.min((i + 1) * CHUNK_SIZE, file.size)));
            form.append('upload_id', uploadId);
            form.append('chunk_index', String(i));
            form.append('total_chunks', String(totalChunks));
            form.append('file_name', file.name);

            const chunk = await api<{ progress_percent: number; received: number }>('/api/image-backup/chunked/upload', {
                method: 'POST',
                body: form,
            });
            if (!chunk.success || !chunk.data) {
                toast.error(`Error en la parte ${i + 1} de ${totalChunks}: ${chunk.message ?? ''}`);
                await cancel();
                return null;
            }
            setUploadProgress({
                fileName: file.name,
                progress: chunk.data.progress_percent,
                uploadedChunks: chunk.data.received,
                totalChunks,
            });
        }

        const finish = await api<{ backup_name: string }>('/api/image-backup/chunked/finish', {
            method: 'POST',
            body: JSON.stringify({ upload_id: uploadId, file_name: file.name }),
        });
        if (!finish.success || !finish.data) {
            toast.error(finish.message || 'Error al ensamblar el archivo');
            await cancel();
            return null;
        }
        return finish.data.backup_name;
    };

    const doRestoreUpload = (file: File, folder: string) =>
        run('upload-restore', async () => {
            try {
                let backupName: string | null;
                if (file.size > CHUNK_SIZE) {
                    backupName = await uploadFileChunked(file);
                } else {
                    setUploadProgress({ fileName: file.name, progress: 0, uploadedChunks: 0, totalChunks: 1 });
                    const form = new FormData();
                    form.append('file', file);
                    const res = await api<{ backup_name: string }>('/api/image-backup/upload', { method: 'POST', body: form });
                    if (!res.success || !res.data) {
                        toast.error(res.message || 'Error al subir el archivo');
                        return;
                    }
                    backupName = res.data.backup_name;
                    setUploadProgress({ fileName: file.name, progress: 100, uploadedChunks: 1, totalChunks: 1 });
                }
                if (!backupName) return;

                const res = await api<{ stats: { archivos_restaurados: number } }>('/api/image-backup/folder/restore', {
                    method: 'POST',
                    body: JSON.stringify({ backup_name: backupName, folder_name: folder, skip_existing: false }),
                });
                if (res.success) {
                    toast.success(`${res.data?.stats.archivos_restaurados ?? 0} archivos restaurados en "${folder}"`);
                    setUploadedFile(null);
                    setRestoreFolder('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                    refreshAll();
                    loadFolderSizes();
                } else toast.error(res.message || 'Error al restaurar la carpeta');
            } finally {
                setUploadProgress(null);
            }
        });

    const handleRestoreUpload = () => {
        if (!uploadedFile || !restoreFolder) return;
        if (diskSpace && diskSpace.available_for_backups < uploadedFile.size) {
            toast.error(`Espacio insuficiente: se necesitan ${formatBytes(uploadedFile.size)}`);
            return;
        }
        const file = uploadedFile;
        const folder = restoreFolder;
        setConfirmState({
            title: 'Restaurar carpeta',
            description: `Se subirá "${file.name}" (${formatBytes(file.size)}) y se extraerá en "${folder}". Las imágenes con el mismo nombre se sobrescribirán.`,
            actionLabel: 'Subir y restaurar',
            destructive: true,
            onConfirm: () => doRestoreUpload(file, folder),
        });
    };

    // ---- Render -----------------------------------------------------------

    const diskCritical = !!diskSpace && (diskSpace.disk_used_percent > 90 || diskSpace.available_for_backups < 100 * 1024 * 1024);
    const backupsTotal = backups?.reduce((s, b) => s + b.size, 0) ?? 0;

    return (
        <div className="space-y-6">
            {/* ===== Resumen ===== */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label="Backups guardados" value={backups ? String(backups.length) : '—'} sub={backups ? formatBytes(backupsTotal) : undefined} />
                <Stat
                    label="Último backup"
                    value={backups?.[0] ? relativeTime(backups[0].created_at) : backups ? 'Nunca' : '—'}
                    sub={backups?.[0] ? formatDate(backups[0].created_at) : undefined}
                    warn={!!backups && (!backups[0] || Date.now() / 1000 - backups[0].created_at > 7 * 86400)}
                />
                <Stat label="Imágenes en el sistema" value={sortedFolders.length ? formatBytes(imagesTotal) : '—'} sub={sortedFolders.length ? `${sortedFolders.length} carpetas` : undefined} />
                <Stat
                    label="Libre en disco"
                    value={diskSpace?.available_for_backups_formatted ?? '—'}
                    sub={diskSpace ? `${diskSpace.disk_used_percent.toFixed(1)}% usado de ${diskSpace.disk_total_formatted}` : undefined}
                    warn={diskCritical}
                >
                    {diskSpace && (
                        <Progress
                            value={diskSpace.disk_used_percent}
                            className={cn('mt-3 h-1.5', diskCritical && '[&>div]:bg-destructive')}
                        />
                    )}
                </Stat>
            </div>

            {diskCritical && (
                <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    <p>
                        <span className="font-medium">Queda poco espacio en disco.</span> Descarga los backups que quieras conservar y elimina los antiguos antes de crear uno nuevo.
                    </p>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-5">
                {/* ===== Crear backup ===== */}
                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Archive className="h-5 w-5 text-muted-foreground" />
                            Crear backup
                        </CardTitle>
                        <CardDescription>Se guarda en el servidor y aparece en la lista de abajo para descargarlo.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
                            <ModeOption
                                selected={mode === 'full'}
                                onSelect={() => setMode('full')}
                                title="Completo"
                                description={imagesTotal ? `Todas las imágenes · ~${formatBytes(imagesTotal)}` : 'Todas las imágenes del sistema'}
                            />
                            <ModeOption
                                selected={mode === 'selective'}
                                onSelect={() => setMode('selective')}
                                title="Selectivo"
                                description="Solo las partes que elijas"
                            />
                        </div>

                        {mode === 'selective' && (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {SELECTIVE_PARTS.map((part) => {
                                    const checked = selectedParts.includes(part.id);
                                    return (
                                        <label
                                            key={part.id}
                                            className={cn(
                                                'flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors hover:bg-muted/50',
                                                checked && 'border-primary/60 bg-primary/5',
                                            )}
                                        >
                                            <Checkbox
                                                className="mt-0.5"
                                                checked={checked}
                                                onCheckedChange={(v) =>
                                                    setSelectedParts((prev) => (v ? [...prev, part.id] : prev.filter((p) => p !== part.id)))
                                                }
                                            />
                                            <span>
                                                <span className="block text-sm font-medium">{part.label}</span>
                                                <span className="block text-xs text-muted-foreground">{part.hint}</span>
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}

                        <Button
                            onClick={handleCreateBackup}
                            disabled={!!busy || (mode === 'selective' && selectedParts.length === 0)}
                            className="w-full sm:w-auto"
                        >
                            {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
                            {busy === 'create'
                                ? 'Creando backup… puede tardar unos minutos'
                                : mode === 'full'
                                  ? 'Crear backup completo'
                                  : `Crear backup selectivo${selectedParts.length ? ` (${selectedParts.length})` : ''}`}
                        </Button>
                    </CardContent>
                </Card>

                {/* ===== Tamaño por carpeta ===== */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <HardDrive className="h-5 w-5 text-muted-foreground" />
                            Espacio por carpeta
                        </CardTitle>
                        <CardDescription>Imágenes guardadas actualmente.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {sortedFolders.length === 0 ? (
                            <p className="text-sm text-muted-foreground">Sin datos de carpetas.</p>
                        ) : (
                            <ul className="space-y-3">
                                {sortedFolders.slice(0, 8).map(([folder, size]) => (
                                    <li key={folder}>
                                        <div className="mb-1 flex justify-between text-sm">
                                            <span className="truncate capitalize">{folder.replace(/[-_]/g, ' ')}</span>
                                            <span className="ml-2 shrink-0 tabular-nums text-muted-foreground">{size.formatted}</span>
                                        </div>
                                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                            <div
                                                className="h-full rounded-full bg-primary/70"
                                                style={{ width: `${largestFolder ? Math.max(2, (size.bytes / largestFolder) * 100) : 0}%` }}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                {/* ===== Exportar carpeta ===== */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <FolderArchive className="h-5 w-5 text-muted-foreground" />
                            Exportar una carpeta
                        </CardTitle>
                        <CardDescription>Más rápido que el completo: evita problemas de memoria o tiempo de espera.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FolderPicker value={exportFolder} onChange={setExportFolder} sizes={folderSizes} disabled={!!busy} />
                        <div className="flex flex-wrap gap-2">
                            <Button onClick={handleDownloadFolderBackup} disabled={!!busy || !exportFolder}>
                                {busy === 'folder-download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                Descargar ZIP
                            </Button>
                            <Button variant="outline" onClick={handleCreateFolderBackup} disabled={!!busy || !exportFolder}>
                                {busy === 'folder-create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
                                Guardar en el servidor
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* ===== Subir y restaurar ===== */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <UploadCloud className="h-5 w-5 text-muted-foreground" />
                            Restaurar desde un ZIP
                        </CardTitle>
                        <CardDescription>Sube un backup descargado antes y elige en qué carpeta extraerlo.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".zip"
                            className="hidden"
                            onChange={(e) => pickFile(e.target.files?.[0])}
                        />
                        {uploadedFile ? (
                            <div className="flex items-center gap-3 rounded-md border bg-muted/40 p-3">
                                <Archive className="h-5 w-5 shrink-0 text-muted-foreground" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{uploadedFile.name}</p>
                                    <p className="text-xs text-muted-foreground">{formatBytes(uploadedFile.size)}</p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Quitar archivo"
                                    disabled={!!busy}
                                    onClick={() => {
                                        setUploadedFile(null);
                                        if (fileInputRef.current) fileInputRef.current.value = '';
                                    }}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                disabled={!!busy}
                                onClick={() => fileInputRef.current?.click()}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setDragOver(true);
                                }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOver(false);
                                    pickFile(e.dataTransfer.files?.[0]);
                                }}
                                className={cn(
                                    'flex w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed p-6 text-center transition-colors hover:bg-muted/40 disabled:opacity-50',
                                    dragOver && 'border-primary bg-primary/5',
                                )}
                            >
                                <UploadCloud className="h-6 w-6 text-muted-foreground" />
                                <span className="text-sm font-medium">Arrastra un .zip aquí o haz clic para elegirlo</span>
                                <span className="text-xs text-muted-foreground">Los archivos de más de 50 MB se suben por partes</span>
                            </button>
                        )}

                        <FolderPicker value={restoreFolder} onChange={setRestoreFolder} disabled={!!busy} label="Carpeta destino" />

                        {uploadProgress && (
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    <span>
                                        Subiendo{uploadProgress.totalChunks > 1 ? ` parte ${uploadProgress.uploadedChunks} de ${uploadProgress.totalChunks}` : '…'}
                                    </span>
                                    <span className="tabular-nums">{uploadProgress.progress.toFixed(0)}%</span>
                                </div>
                                <Progress value={uploadProgress.progress} className="h-2" />
                            </div>
                        )}

                        <Button onClick={handleRestoreUpload} disabled={!!busy || !uploadedFile || !restoreFolder} className="w-full">
                            {busy === 'upload-restore' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                            {busy === 'upload-restore' ? 'Restaurando…' : 'Subir y restaurar'}
                        </Button>
                    </CardContent>
                </Card>
            </div>

            {/* ===== Lista de backups ===== */}
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                    <div className="space-y-1.5">
                        <CardTitle>Backups en el servidor</CardTitle>
                        <CardDescription>
                            Se guardan en el contenedor y se pierden al volver a desplegar: descarga los que quieras conservar.
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={refreshAll} disabled={!!busy}>
                        <RefreshCw className="h-4 w-4" />
                        Actualizar
                    </Button>
                </CardHeader>
                <CardContent>
                    {backups === null ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Cargando backups…
                        </div>
                    ) : backups.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-10 text-center">
                            <Archive className="h-8 w-8 text-muted-foreground/60" />
                            <p className="font-medium">Todavía no hay backups</p>
                            <p className="text-sm text-muted-foreground">Crea uno con el panel de arriba.</p>
                        </div>
                    ) : (
                        <ul className="divide-y rounded-md border">
                            {backups.map((backup) => {
                                const kind = backupKind(backup.name);
                                const rowBusy = busy === `restore:${backup.name}` || busy === `delete:${backup.name}`;
                                return (
                                    <li key={backup.name} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <Badge variant={kind.variant}>{kind.label}</Badge>
                                                <span className="text-sm font-medium" title={formatDate(backup.created_at)}>
                                                    {relativeTime(backup.created_at)}
                                                </span>
                                                {rowBusy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                                            </div>
                                            <p className="mt-1 truncate text-xs text-muted-foreground" title={backup.name}>
                                                {backup.size_formatted} · {formatDate(backup.created_at)} · {backup.name}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 gap-2">
                                            <Button variant="outline" size="sm" asChild disabled={!!busy}>
                                                <a href={`/api/image-backup/${encodeURIComponent(backup.name)}/download`} download={backup.name}>
                                                    <Download className="h-4 w-4" />
                                                    Descargar
                                                </a>
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={() => restoreBackup(backup.name)} disabled={!!busy}>
                                                <RotateCcw className="h-4 w-4" />
                                                Restaurar
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => deleteBackup(backup.name)}
                                                disabled={!!busy}
                                                aria-label={`Eliminar ${backup.name}`}
                                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </CardContent>
            </Card>

            {/* ===== Confirmación ===== */}
            <AlertDialog open={!!confirmState} onOpenChange={(open) => !open && setConfirmState(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{confirmState?.title}</AlertDialogTitle>
                        <AlertDialogDescription>{confirmState?.description}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(confirmState?.destructive && 'bg-destructive text-white hover:bg-destructive/90')}
                            onClick={() => {
                                confirmState?.onConfirm();
                                setConfirmState(null);
                            }}
                        >
                            {confirmState?.actionLabel}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Subcomponentes
// ---------------------------------------------------------------------------

function Stat({ label, value, sub, warn, children }: { label: string; value: string; sub?: string; warn?: boolean; children?: React.ReactNode }) {
    return (
        <Card className={cn('gap-0 py-0', warn && 'border-destructive/50')}>
            <CardContent className="p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className={cn('mt-1 text-2xl font-semibold tabular-nums', warn && 'text-destructive')}>{value}</p>
                {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
                {children}
            </CardContent>
        </Card>
    );
}

function ModeOption({ selected, onSelect, title, description }: { selected: boolean; onSelect: () => void; title: string; description: string }) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onSelect}
            className={cn(
                'flex items-start gap-3 rounded-md border p-3 text-left transition-colors hover:bg-muted/50',
                selected && 'border-primary bg-primary/5 ring-1 ring-primary',
            )}
        >
            <span
                className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                    selected ? 'border-primary' : 'border-muted-foreground/50',
                )}
            >
                {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <span>
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
        </button>
    );
}

function FolderPicker({
    value,
    onChange,
    sizes,
    disabled,
    label = 'Carpeta',
}: {
    value: string;
    onChange: (v: string) => void;
    sizes?: Record<string, FolderSize>;
    disabled?: boolean;
    label?: string;
}) {
    return (
        <div className="space-y-2">
            <p className="text-sm font-medium">{label}</p>
            <div className="flex flex-wrap gap-2">
                {FOLDERS.map((f) => (
                    <button
                        key={f.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange(value === f.id ? '' : f.id)}
                        aria-pressed={value === f.id}
                        className={cn(
                            'rounded-full border px-3 py-1 text-sm transition-colors hover:bg-muted disabled:opacity-50',
                            value === f.id && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
                        )}
                    >
                        {f.label}
                        {sizes?.[f.id] && <span className="ml-1.5 text-xs opacity-70">{sizes[f.id].formatted}</span>}
                    </button>
                ))}
            </div>
        </div>
    );
}
