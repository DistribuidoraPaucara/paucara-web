import { useCallback, useEffect, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Bell, CheckCheck, ChevronLeft, ChevronRight, X } from 'lucide-react';
import AppLayout from '@/layouts/app-layout';
import { useNotifications } from '@/application/contexts/notifications-context';
import type {
  CategoriaNotificacion,
  NotificacionBandeja,
} from '@/application/hooks/use-bandeja-notificaciones';
import { Button } from '@/presentation/components/ui/button';
import { esImagenReal } from '@/presentation/components/notificaciones/NotificacionImagenToast';

type Estado = 'todas' | 'no_leidas' | 'leidas';

const CATEGORIAS: { id: '' | CategoriaNotificacion; label: string }[] = [
  { id: '', label: 'Todas' },
  { id: 'proformas', label: 'Proformas' },
  { id: 'entregas', label: 'Entregas' },
  { id: 'creditos', label: 'Créditos' },
  { id: 'avisos', label: 'Avisos' },
];

const ETIQUETA_CATEGORIA: Record<CategoriaNotificacion, string> = {
  proformas: 'Proforma',
  entregas: 'Entrega',
  creditos: 'Crédito',
  avisos: 'Aviso',
};

const ETIQUETA_FECHA = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const INPUT = 'h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-100 dark:focus:ring-slate-100';

interface Meta {
  current_page: number;
  last_page: number;
  total: number;
}

export default function MisNotificaciones() {
  const { bandeja } = useNotifications();
  const [items, setItems] = useState<NotificacionBandeja[]>([]);
  const [meta, setMeta] = useState<Meta>({ current_page: 1, last_page: 1, total: 0 });
  const [cargando, setCargando] = useState(true);

  const [categoria, setCategoria] = useState<'' | CategoriaNotificacion>('');
  const [estado, setEstado] = useState<Estado>('todas');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const { data } = await axios.get('/api/mis-notificaciones/historial', {
        params: {
          categoria: categoria || undefined,
          estado,
          desde: desde || undefined,
          hasta: hasta || undefined,
          page: pagina,
          per_page: 25,
        },
      });
      setItems(data.data ?? []);
      setMeta(data.meta);
    } catch (e) {
      console.warn('No se pudo cargar el historial de notificaciones', e);
    } finally {
      setCargando(false);
    }
  }, [categoria, estado, desde, hasta, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Al cambiar un filtro, volver a la primera página (mismo render → una sola consulta)
  const filtro = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPagina(1);
  };

  const hayFiltros = categoria !== '' || estado !== 'todas' || desde !== '' || hasta !== '';

  const limpiarFiltros = () => {
    setCategoria('');
    setEstado('todas');
    setDesde('');
    setHasta('');
    setPagina(1);
  };

  const abrir = async (n: NotificacionBandeja) => {
    if (!n.leida) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
      axios.post(`/api/mis-notificaciones/${n.id}/marcar-leida`).finally(() => bandeja.recargar());
    }
    if (n.url) router.visit(n.url);
  };

  const marcarTodas = async () => {
    await bandeja.marcarTodasLeidas();
    cargar();
  };

  const noLeidas = bandeja.noLeidas;

  return (
    <AppLayout breadcrumbs={[{ title: 'Mis notificaciones', href: '/mis-notificaciones' }]}>
      <Head title="Mis notificaciones" />

      <div className="mx-auto w-full max-w-4xl space-y-4 p-4">
        {/* Encabezado */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Mis notificaciones</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Las leídas se conservan 90 días</p>
          </div>
          {noLeidas > 0 && (
            <Button variant="outline" size="sm" onClick={marcarTodas} className="gap-1.5">
              <CheckCheck className="h-4 w-4" />
              Marcar todas como leídas
            </Button>
          )}
        </div>

        {/* Indicadores (bento) */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
          <div className="bg-white p-4 dark:bg-slate-900">
            <p className={ETIQUETA_FECHA}>Total</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{meta.total}</p>
          </div>
          <div className="bg-white p-4 dark:bg-slate-900">
            <p className={ETIQUETA_FECHA}>No leídas</p>
            <p
              className={`mt-1 text-2xl font-semibold tabular-nums ${
                noLeidas > 0 ? 'text-sky-700 dark:text-sky-300' : 'text-slate-400'
              }`}
            >
              {noLeidas}
            </p>
          </div>
        </div>

        {/* Barra de filtros compacta */}
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap gap-1">
            {CATEGORIAS.map((c) => (
              <button
                key={c.id || 'todas'}
                type="button"
                onClick={() => filtro(setCategoria)(c.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                  categoria === c.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-44">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</label>
            <select
              value={estado}
              onChange={(e) => filtro(setEstado)(e.target.value as Estado)}
              className={`${INPUT} w-full`}
              aria-label="Estado"
            >
              <option value="todas">Leídas y no leídas</option>
              <option value="no_leidas">Solo no leídas</option>
              <option value="leidas">Solo leídas</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Desde</label>
            <input type="date" value={desde} onChange={(e) => filtro(setDesde)(e.target.value)} className={`${INPUT} w-36`} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Hasta</label>
            <input type="date" value={hasta} onChange={(e) => filtro(setHasta)(e.target.value)} className={`${INPUT} w-36`} />
          </div>

          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20"
            >
              <X className="h-3.5 w-3.5" />
              Limpiar
            </button>
          )}
        </div>

        {/* Lista densa */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {cargando && items.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">Cargando…</p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              <Bell className="h-7 w-7 text-slate-300 dark:text-slate-600" />
              No hay notificaciones con estos filtros
            </div>
          ) : (
            <div className="max-h-[70vh] divide-y divide-slate-100 overflow-auto dark:divide-slate-800">
              {items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => abrir(n)}
                  className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                    n.leida ? '' : 'bg-sky-50/60 dark:bg-sky-900/10'
                  }`}
                >
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.leida ? 'bg-transparent' : 'bg-sky-500'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-xs ${n.leida ? 'text-slate-700 dark:text-slate-300' : 'font-semibold text-slate-900 dark:text-slate-100'}`}>
                        {n.titulo}
                      </p>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {ETIQUETA_CATEGORIA[n.categoria]}
                      </span>
                    </div>
                    {n.mensaje && <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">{n.mensaje}</p>}
                    {esImagenReal(n.imagen_url) && (
                      <img
                        src={n.imagen_url}
                        alt=""
                        loading="lazy"
                        onError={(e) => (e.currentTarget.style.display = 'none')}
                        className="mt-2 aspect-[2/1] w-full max-w-sm rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    )}
                  </div>
                  <time className="whitespace-nowrap text-[11px] tabular-nums text-slate-500 dark:text-slate-400" dateTime={n.created_at}>
                    {format(new Date(n.created_at), 'd MMM, HH:mm', { locale: es })}
                  </time>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Paginación */}
        {meta.last_page > 1 && (
          <div className="flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)} className="h-8 w-8 p-0">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="tabular-nums">
              Página {meta.current_page} de {meta.last_page}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pagina >= meta.last_page}
              onClick={() => setPagina((p) => p + 1)}
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
