<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Services\Notifications\DatabaseNotificationService;
use App\Services\Notifications\NotificationPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Controlador API para gestión de notificaciones
 *
 * Proporciona endpoints para que Flutter y otras apps consulten
 * y gestionen las notificaciones persistentes de los usuarios
 */
class NotificationController extends Controller
{
    public function __construct(
        private DatabaseNotificationService $notificationService
    ) {}

    /**
     * Listar todas las notificaciones del usuario autenticado
     *
     * GET /api/notificaciones
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $user = $request->user();
            $limit = $request->input('limit', 50);

            $notifications = $this->notificationService->getAllNotifications($user, $limit);

            return response()->json([
                'success' => true,
                'data' => $notifications,
                'meta' => [
                    'total' => $notifications->count(),
                    'limit' => $limit,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Error obteniendo notificaciones', [
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener notificaciones',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Bandeja de la campana: notificaciones de HOY + no leídas anteriores.
     *
     * GET /api/mis-notificaciones/bandeja?limit=50&categoria=entregas
     *
     * `categoria` es opcional: sin ella, el límite se reparte entre todas y una
     * categoría con poco movimiento puede quedar fuera de las más recientes.
     */
    public function bandeja(Request $request): JsonResponse
    {
        $request->validate([
            'categoria' => 'nullable|in:' . implode(',', NotificationPresenter::CATEGORIAS),
        ]);

        $user  = $request->user();
        $limit = min((int) $request->input('limit', 50), 100);

        $base = Notification::where('user_id', $user->id)
            ->where(function ($q) {
                $q->where('created_at', '>=', today())->orWhere('read', false);
            });

        if ($categoria = $request->input('categoria')) {
            NotificationPresenter::aplicarCategoria($base, $categoria);
        }

        $items = $base->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get();

        // Conteo de no leídas por categoría (para badges de las pestañas)
        $porCategoria = array_fill_keys(NotificationPresenter::CATEGORIAS, 0);
        Notification::where('user_id', $user->id)->where('read', false)
            ->selectRaw('type, count(*) as c')->groupBy('type')->get()
            ->each(function ($row) use (&$porCategoria) {
                $porCategoria[NotificationPresenter::categoria($row->type)] += (int) $row->c;
            });

        return response()->json([
            'success' => true,
            'data'    => $items->map(fn ($n) => NotificationPresenter::present($n))->values(),
            'meta'    => [
                'no_leidas'     => array_sum($porCategoria),
                'por_categoria' => $porCategoria,
            ],
        ]);
    }

    /**
     * Historial paginado con filtros.
     *
     * GET /api/mis-notificaciones/historial?categoria=proformas&estado=no_leidas&desde=2026-11-01&hasta=2026-11-19&page=1
     */
    public function historial(Request $request): JsonResponse
    {
        $request->validate([
            'categoria' => 'nullable|in:' . implode(',', NotificationPresenter::CATEGORIAS),
            'estado'    => 'nullable|in:todas,leidas,no_leidas',
            'desde'     => 'nullable|date',
            'hasta'     => 'nullable|date',
            'per_page'  => 'nullable|integer|min:5|max:100',
        ]);

        $query = Notification::where('user_id', $request->user()->id);

        if ($categoria = $request->input('categoria')) {
            NotificationPresenter::aplicarCategoria($query, $categoria);
        }

        match ($request->input('estado')) {
            'leidas'    => $query->where('read', true),
            'no_leidas' => $query->where('read', false),
            default     => null,
        };

        if ($desde = $request->input('desde')) {
            $query->where('created_at', '>=', \Carbon\Carbon::parse($desde)->startOfDay());
        }
        if ($hasta = $request->input('hasta')) {
            $query->where('created_at', '<=', \Carbon\Carbon::parse($hasta)->endOfDay());
        }

        $page = $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 25));

        return response()->json([
            'success' => true,
            'data'    => collect($page->items())->map(fn ($n) => NotificationPresenter::present($n))->values(),
            'meta'    => [
                'current_page' => $page->currentPage(),
                'last_page'    => $page->lastPage(),
                'total'        => $page->total(),
                'per_page'     => $page->perPage(),
            ],
        ]);
    }

    /**
     * Listar solo notificaciones no leídas
     *
     * GET /api/notificaciones/no-leidas
     */
    public function unread(Request $request): JsonResponse
    {
        try {
            $user = $request->user();
            $notifications = $this->notificationService->getUnreadNotifications($user);

            return response()->json([
                'success' => true,
                'data' => $notifications,
                'meta' => [
                    'total' => $notifications->count(),
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Error obteniendo notificaciones no leídas', [
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener notificaciones no leídas',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Marcar una notificación como leída
     *
     * POST /api/notificaciones/{notification}/marcar-leida
     */
    public function markAsRead(Request $request, Notification $notification): JsonResponse
    {
        try {
            // Verificar que la notificación pertenece al usuario autenticado
            if ($notification->user_id !== $request->user()->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para modificar esta notificación',
                ], 403);
            }

            $this->notificationService->markAsRead($notification);

            return response()->json([
                'success' => true,
                'message' => 'Notificación marcada como leída',
                'data' => $notification->fresh(),
            ]);
        } catch (\Exception $e) {
            Log::error('Error marcando notificación como leída', [
                'notification_id' => $notification->id ?? null,
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al marcar notificación como leída',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Marcar una notificación como no leída
     *
     * POST /api/notificaciones/{notification}/marcar-no-leida
     */
    public function markAsUnread(Request $request, Notification $notification): JsonResponse
    {
        try {
            // Verificar que la notificación pertenece al usuario autenticado
            if ($notification->user_id !== $request->user()->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para modificar esta notificación',
                ], 403);
            }

            $notification->markAsUnread();

            return response()->json([
                'success' => true,
                'message' => 'Notificación marcada como no leída',
                'data' => $notification->fresh(),
            ]);
        } catch (\Exception $e) {
            Log::error('Error marcando notificación como no leída', [
                'notification_id' => $notification->id ?? null,
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al marcar notificación como no leída',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Marcar todas las notificaciones como leídas
     *
     * POST /api/notificaciones/marcar-todas-leidas
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        try {
            $user = $request->user();
            $this->notificationService->markAllAsRead($user);

            return response()->json([
                'success' => true,
                'message' => 'Todas las notificaciones han sido marcadas como leídas',
            ]);
        } catch (\Exception $e) {
            Log::error('Error marcando todas las notificaciones como leídas', [
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al marcar todas las notificaciones como leídas',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Eliminar una notificación
     *
     * DELETE /api/notificaciones/{notification}
     */
    public function destroy(Request $request, Notification $notification): JsonResponse
    {
        try {
            // Verificar que la notificación pertenece al usuario autenticado
            if ($notification->user_id !== $request->user()->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para eliminar esta notificación',
                ], 403);
            }

            $this->notificationService->deleteNotification($notification);

            return response()->json([
                'success' => true,
                'message' => 'Notificación eliminada correctamente',
            ]);
        } catch (\Exception $e) {
            Log::error('Error eliminando notificación', [
                'notification_id' => $notification->id ?? null,
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al eliminar notificación',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Eliminar todas las notificaciones del usuario
     *
     * DELETE /api/notificaciones/eliminar-todas
     */
    public function destroyAll(Request $request): JsonResponse
    {
        try {
            $user = $request->user();
            $count = $this->notificationService->deleteAllNotifications($user);

            return response()->json([
                'success' => true,
                'message' => 'Todas las notificaciones han sido eliminadas',
                'data' => [
                    'deleted_count' => $count,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Error eliminando todas las notificaciones', [
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al eliminar todas las notificaciones',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Obtener estadísticas de notificaciones
     *
     * GET /api/mis-notificaciones/estadisticas
     */
    public function stats(Request $request): JsonResponse
    {
        // Logs detallados para debugging
        Log::info('📊 [NotificationController@stats] REQUEST RECIBIDO', [
            'method' => $request->method(),
            'path' => $request->path(),
            'bearer_token' => $request->bearerToken() ? 'present' : 'missing',
            'auth_header' => $request->header('Authorization') ? 'present' : 'missing',
            'user' => $request->user() ? [
                'id' => $request->user()->id,
                'email' => $request->user()->email,
                'roles' => $request->user()->roles->pluck('name')->toArray(),
            ] : 'null',
            'client_ip' => $request->ip(),
        ]);

        try {
            $user = $request->user();

            if (!$user) {
                Log::warning('⚠️  [NotificationController@stats] Usuario no autenticado', [
                    'bearer_token' => $request->bearerToken() ? 'present' : 'missing',
                    'auth_header' => $request->header('Authorization') ? 'present' : 'missing',
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'No autenticado',
                ], 401);
            }

            Log::info('✅ [NotificationController@stats] Usuario autenticado', [
                'user_id' => $user->id,
                'user_email' => $user->email,
            ]);

            $stats = $this->notificationService->getNotificationStats($user);

            Log::info('✅ [NotificationController@stats] RESPUESTA', [
                'total_notificaciones' => $stats['total'] ?? 0,
                'no_leidas' => $stats['no_leidas'] ?? 0,
            ]);

            return response()->json([
                'success' => true,
                'data' => $stats,
            ]);
        } catch (\Exception $e) {
            Log::error('❌ [NotificationController@stats] ERROR', [
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener estadísticas de notificaciones',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Obtener notificaciones por tipo
     *
     * GET /api/notificaciones/por-tipo/{type}
     */
    public function byType(Request $request, string $type): JsonResponse
    {
        try {
            $user = $request->user();
            $limit = $request->input('limit', 50);

            $notifications = Notification::where('user_id', $user->id)
                ->where('type', $type)
                ->latest()
                ->limit($limit)
                ->get();

            return response()->json([
                'success' => true,
                'data' => $notifications,
                'meta' => [
                    'type' => $type,
                    'total' => $notifications->count(),
                    'limit' => $limit,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Error obteniendo notificaciones por tipo', [
                'user_id' => $request->user()->id ?? null,
                'type' => $type,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener notificaciones por tipo',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Obtener una notificación específica
     *
     * GET /api/notificaciones/{notification}
     */
    public function show(Request $request, Notification $notification): JsonResponse
    {
        try {
            // Verificar que la notificación pertenece al usuario autenticado
            if ($notification->user_id !== $request->user()->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para ver esta notificación',
                ], 403);
            }

            // Cargar relaciones si existen
            $notification->load(['user', 'proforma', 'venta']);

            return response()->json([
                'success' => true,
                'data' => $notification,
            ]);
        } catch (\Exception $e) {
            Log::error('Error obteniendo notificación', [
                'notification_id' => $notification->id ?? null,
                'user_id' => $request->user()->id ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener notificación',
                'error' => $e->getMessage(),
            ], 500);
        }
    }
}
