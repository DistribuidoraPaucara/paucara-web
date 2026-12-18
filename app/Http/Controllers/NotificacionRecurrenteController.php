<?php
namespace App\Http\Controllers;

use App\DTOs\Notificaciones\CrearNotificacionDTO;
use App\Http\Requests\StoreNotificacionRequest;
use App\Http\Traits\ApiInertiaUnifiedResponse;
use App\Models\NotificacionRecurrente;
use App\Services\Notificaciones\NotificacionRecurrenteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class NotificacionRecurrenteController extends Controller
{
    use ApiInertiaUnifiedResponse;

    public function __construct(
        private NotificacionRecurrenteService $service,
    ) {
        $this->middleware("permission:notificaciones.index")->only("index");
        $this->middleware("permission:notificaciones.show")->only("show");
        $this->middleware("permission:notificaciones.create")->only("create", "store");
        $this->middleware("permission:notificaciones.update")->only("edit", "update");
        $this->middleware("permission:notificaciones.delete")->only("destroy");
    }

    /**
     * Listar notificaciones recurrentes (solo ACTIVAS para clientes móviles)
     * ✅ PÚBLICO: Sin permisos requeridos - accesible desde Flutter
     */
    public function indexPublic(Request $request): JsonResponse
    {
        try {
            // Solo mostrar notificaciones ACTIVAS y dentro de fechas válidas
            $notificaciones = NotificacionRecurrente::where('activo', true)
                ->where('fecha_inicio', '<=', now()->toDateString())
                ->where(function ($q) {
                    $q->whereNull('fecha_fin')
                      ->orWhere('fecha_fin', '>=', now()->toDateString());
                })
                ->with(['usuario', 'roles'])
                ->orderBy('created_at', 'desc')
                ->paginate($request->input('per_page', 15));

            return response()->json([
                "success" => true,
                "notificaciones" => $notificaciones->items(),
                "pagination" => [
                    "current_page" => $notificaciones->currentPage(),
                    "last_page" => $notificaciones->lastPage(),
                    "total" => $notificaciones->total(),
                    "per_page" => $notificaciones->perPage(),
                ],
            ]);
        } catch (\Exception $e) {
            Log::error("Error al listar notificaciones públicas", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => "Error al cargar notificaciones",
            ], 500);
        }
    }

    /**
     * Listar notificaciones recurrentes (con permisos)
     */
    public function index(Request $request): JsonResponse | InertiaResponse
    {
        try {
            $query = NotificacionRecurrente::query();

            if ($request->filled("search")) {
                $search = $request->search;
                $query->where(function ($q) use ($search) {
                    $q->where("titulo", "like", "%{$search}%")
                      ->orWhere("descripcion", "like", "%{$search}%");
                });
            }

            if ($request->filled("tipo")) {
                $query->where("tipo", $request->tipo);
            }

            if ($request->filled("frecuencia")) {
                $query->where("frecuencia", $request->frecuencia);
            }

            if ($request->filled("activo")) {
                $query->where("activo", $request->activo === "true" ? true : false);
            }

            $notificaciones = $query->with(["usuario", "roles", "horarios"])
                ->orderBy("created_at", "desc")
                ->paginate($request->input("per_page", 15));

            $estadisticas = [
                "total" => NotificacionRecurrente::count(),
                "activas" => NotificacionRecurrente::where("activo", true)->count(),
                "inactivas" => NotificacionRecurrente::where("activo", false)->count(),
                "proximas" => NotificacionRecurrente::activas()->count(),
            ];

            // Si es solicitud AJAX/API, retornar JSON
            if ($request->wantsJson()) {
                return response()->json([
                    "success" => true,
                    "notificaciones" => $notificaciones->items(),
                    "estadisticas" => $estadisticas,
                    "pagination" => [
                        "current_page" => $notificaciones->currentPage(),
                        "last_page" => $notificaciones->lastPage(),
                        "total" => $notificaciones->total(),
                        "per_page" => $notificaciones->perPage(),
                    ],
                ]);
            }

            // Si es solicitud web, retornar Inertia
            return Inertia::render("notificaciones/Index", [
                'notificaciones' => $notificaciones,
                'estadisticas' => $estadisticas,
            ]);
        } catch (\Exception $e) {
            Log::error("Error al listar notificaciones", ["error" => $e->getMessage()]);

            if ($request->wantsJson()) {
                return response()->json([
                    "success" => false,
                    "notificaciones" => [],
                    "estadisticas" => ['total' => 0, 'activas' => 0, 'inactivas' => 0, 'proximas' => 0],
                    "error" => "Error al cargar notificaciones",
                ], 500);
            }

            return Inertia::render("notificaciones/Index", [
                'notificaciones' => [],
                'estadisticas' => ['total' => 0, 'activas' => 0, 'inactivas' => 0, 'proximas' => 0],
                'error' => 'Error al cargar notificaciones',
            ]);
        }
    }

    /**
     * Crear notificación (mostrar formulario)
     */
    public function create(): InertiaResponse
    {
        return Inertia::render("notificaciones/Create");
    }

    /**
     * Guardar notificación recurrente
     */
    public function store(StoreNotificacionRequest $request): JsonResponse
    {
        try {
            $dto = CrearNotificacionDTO::fromRequest($request);
            $notificacion = $this->service->crear($dto);

            // ✅ Asignar roles (siempre sincronizar, incluso si está vacío)
            $rolesArray = is_array($request->roles) ? $request->roles : [];
            $notificacion->roles()->sync($rolesArray);

            // ✅ NUEVO: Crear horarios asociados a la notificación
            if (!empty($dto->horarios)) {
                foreach ($dto->horarios as $horarioData) {
                    $notificacion->horarios()->create([
                        'hora' => $horarioData['hora'],
                        'activo' => $horarioData['activo'] ?? true,
                    ]);
                }

                Log::debug("✅ Horarios creados para nueva notificación", [
                    "notificacion_id" => $notificacion->id,
                    "total_horarios" => count($dto->horarios),
                    "horarios" => array_column($dto->horarios, 'hora'),
                ]);
            }

            $notificacion->load('roles', 'horarios');

            Log::info("✅ Notificación recurrente creada", [
                "notificacion_id" => $notificacion->id,
                "roles" => $notificacion->roles->pluck('name'),
                "horarios" => $notificacion->horarios->pluck('hora'),
            ]);

            return response()->json([
                "success" => true,
                "message" => "Notificación creada exitosamente",
                "data" => $notificacion,
            ], 201);
        } catch (\Exception $e) {
            Log::error("Error al crear notificación", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Mostrar detalle de notificación
     */
    public function show(string $notificacion): JsonResponse
    {
        $notificacionModel = NotificacionRecurrente::findOrFail($notificacion);
        return response()->json([
            "success" => true,
            "data" => $notificacionModel->load("usuario"),
        ]);
    }

    /**
     * Editar notificación
     */
    public function edit(Request $request, string $notificacion): InertiaResponse
    {
        // ✅ Cargar manualmente desde el parámetro (workaround para route model binding)
        $notificacionModel = NotificacionRecurrente::findOrFail($notificacion);

        // ✅ Cargar relaciones necesarias para el formulario
        $notificacionModel->load(['roles', 'usuario', 'horarios']);

        // ✅ NUEVO: Serializar horarios
        $horariosData = $notificacionModel->horarios->map(fn($h) => [
            'id' => $h->id,
            'hora' => substr($h->hora, 0, 5),
            'activo' => $h->activo,
            'ultimo_envio' => $h->ultimo_envio,
        ])->sortBy('hora')->values()->toArray();

        // Notificaciones creadas antes de los horarios múltiples solo tienen hora_envio
        if (empty($horariosData) && $notificacionModel->hora_envio) {
            $horariosData = [[
                'hora' => substr($notificacionModel->hora_envio, 0, 5),
                'activo' => true,
                'ultimo_envio' => null,
            ]];
        }

        // ✅ Serializar explícitamente con relaciones incluidas
        $notificacionData = [
            'id' => $notificacionModel->id,
            'titulo' => $notificacionModel->titulo,
            'descripcion' => $notificacionModel->descripcion,
            'tipo' => $notificacionModel->tipo,
            'frecuencia' => $notificacionModel->frecuencia,
            'activo' => $notificacionModel->activo,
            'hora_envio' => $notificacionModel->hora_envio,
            // Y-m-d para evitar el corrimiento de zona horaria del ISO en UTC
            'fecha_inicio' => $notificacionModel->fecha_inicio?->format('Y-m-d'),
            'fecha_fin' => $notificacionModel->fecha_fin?->format('Y-m-d'),
            // El cast 'array' del modelo ya decodifica el JSON
            'dias_semana' => $notificacionModel->dias_semana ?? [],
            'dia_mes' => $notificacionModel->dia_mes,
            'total_enviadas' => $notificacionModel->total_enviadas,
            'vistas' => $notificacionModel->vistas,
            'ultimo_envio' => $notificacionModel->ultimo_envio,
            // ✅ NUEVO: Horarios múltiples
            'horarios' => $horariosData,
            // ✅ NUEVO: Imagen URL
            'imagen_url' => $notificacionModel->imagen_url,
            'producto_id' => $notificacionModel->producto_id,
            'tipo_precio_id' => $notificacionModel->tipo_precio_id,
            'promocion' => $notificacionModel->datosPromocion(),
            'roles' => $notificacionModel->roles->map(fn($r) => [
                'id' => $r->id,
                'name' => $r->name,
            ])->toArray(),
            'usuario' => $notificacionModel->usuario ? [
                'id' => $notificacionModel->usuario->id,
                'name' => $notificacionModel->usuario->name,
            ] : null,
        ];

        return Inertia::render("notificaciones/Edit", [
            "notificacion" => $notificacionData,
        ]);
    }

    /**
     * Actualizar notificación
     */
    public function update(StoreNotificacionRequest $request, string $notificacion): JsonResponse
    {
        try {
            $notificacionModel = NotificacionRecurrente::findOrFail($notificacion);
            $dto = CrearNotificacionDTO::fromRequest($request);
            $dto->validar();

            $notificacionModel->update([
                "titulo" => $dto->titulo,
                "descripcion" => $dto->descripcion,
                "tipo" => $dto->tipo,
                "frecuencia" => $dto->frecuencia,
                "hora_envio" => $dto->hora_envio,
                "dias_semana" => $dto->dias_semana,
                "dia_mes" => $dto->dia_mes,
                "fecha_inicio" => $dto->fecha_inicio,
                "fecha_fin" => $dto->fecha_fin,
                "activo" => $dto->activo,
                "imagen_url" => $dto->imagen_url, // ✅ NUEVO: Guardar imagen_url
                "producto_id" => $dto->producto_id,
                "tipo_precio_id" => $dto->tipo_precio_id,
            ]);

            // ✅ Actualizar roles (siempre sincronizar, incluso si está vacío)
            $rolesArray = is_array($request->roles) ? $request->roles : [];
            $notificacionModel->roles()->sync($rolesArray);

            // Sincronizar horarios por hora: se conservan las filas existentes (y su ultimo_envio)
            // para no reenviar un horario que ya salió hoy, se crean las nuevas y se borran las quitadas
            if (!empty($dto->horarios)) {
                $existentes = $notificacionModel->horarios()->get()
                    ->keyBy(fn($h) => substr($h->hora, 0, 5));
                $horasNuevas = array_column($dto->horarios, 'hora');

                // Ojo: Eloquent\Collection::only() filtra por ID de modelo, no por clave; por eso filter()
                $idsConservados = $existentes
                    ->filter(fn($h, $hora) => in_array($hora, $horasNuevas, true))
                    ->pluck('id');

                $notificacionModel->horarios()
                    ->whereNotIn('id', $idsConservados)
                    ->delete();

                foreach ($dto->horarios as $horarioData) {
                    $activo = $horarioData['activo'] ?? true;
                    if ($existente = $existentes->get($horarioData['hora'])) {
                        $existente->update(['activo' => $activo]);
                    } else {
                        $notificacionModel->horarios()->create([
                            'hora' => $horarioData['hora'],
                            'activo' => $activo,
                        ]);
                    }
                }

                Log::debug("✅ Horarios actualizados para notificación", [
                    "notificacion_id" => $notificacionModel->id,
                    "total_horarios" => count($dto->horarios),
                    "horarios" => array_column($dto->horarios, 'hora'),
                ]);
            }

            Log::debug("✅ Roles sincronizados para notificación", [
                "notificacion_id" => $notificacionModel->id,
                "roles_enviados" => $request->roles,
                "roles_sincronizados" => $rolesArray,
            ]);

            $notificacionModel->load('roles', 'horarios');

            Log::info("✅ Notificación actualizada", [
                "notificacion_id" => $notificacionModel->id,
                "roles" => $notificacionModel->roles->pluck('name'),
                "horarios" => $notificacionModel->horarios->pluck('hora'),
            ]);

            return response()->json([
                "success" => true,
                "message" => "Notificación actualizada exitosamente",
                "data" => $notificacionModel,
            ]);
        } catch (\Exception $e) {
            Log::error("Error al actualizar notificación", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Eliminar notificación (soft delete)
     */
    public function destroy(string $notificacion): JsonResponse
    {
        try {
            $notificacionModel = NotificacionRecurrente::findOrFail($notificacion);
            $notificacionModel->delete();

            Log::info("✅ Notificación eliminada", [
                "notificacion_id" => $notificacionModel->id,
            ]);

            return response()->json([
                "success" => true,
                "message" => "Notificación eliminada exitosamente",
            ]);
        } catch (\Exception $e) {
            Log::error("Error al eliminar notificación", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Obtener roles disponibles para asignar a notificaciones
     */
    /**
     * Subir imagen para notificaciones (disco public, carpeta notificacion).
     * Se devuelve la ruta relativa: la URL absoluta se arma al enviar con APP_URL,
     * así un cambio de IP o dominio no rompe las imágenes ya guardadas.
     */
    public function subirImagen(Request $request): JsonResponse
    {
        $request->validate([
            'imagen' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
        ], [
            'imagen.image' => 'El archivo debe ser una imagen',
            'imagen.mimes' => 'Formatos permitidos: JPG, PNG, WEBP o GIF',
            'imagen.max' => 'La imagen no puede superar los 5MB',
        ]);

        $archivo = $request->file('imagen');
        $nombre = Str::slug(pathinfo($archivo->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'imagen';
        $ruta = $archivo->storeAs(
            'notificacion',
            $nombre . '-' . now()->format('YmdHis') . '.' . $archivo->extension(),
            'public'
        );

        return response()->json([
            'success' => true,
            'data' => $this->datosImagen($ruta),
        ]);
    }

    /**
     * Listar imágenes disponibles para notificaciones (más recientes primero)
     */
    public function listarImagenes(): JsonResponse
    {
        $imagenes = collect(Storage::disk('public')->files('notificacion'))
            ->filter(fn($ruta) => preg_match('/\.(jpe?g|png|webp|gif)$/i', $ruta))
            ->map(fn($ruta) => $this->datosImagen($ruta))
            ->sortByDesc('modificado')
            ->values();

        return response()->json(['success' => true, 'data' => $imagenes]);
    }

    private function datosImagen(string $ruta): array
    {
        $disco = Storage::disk('public');

        return [
            'url' => '/storage/' . $ruta,
            'nombre' => basename($ruta),
            'tamano' => $disco->size($ruta),
            'modificado' => $disco->lastModified($ruta),
        ];
    }

    public function getRoles(): JsonResponse
    {
        try {
            // Roles administrativos que no se ofrecen como destinatarios de notificaciones
            $rolesOcultos = ['super admin', 'admin'];

            $roles = \Spatie\Permission\Models\Role::select('id', 'name')
                ->whereRaw('LOWER(name) NOT IN (' . implode(',', array_fill(0, count($rolesOcultos), '?')) . ')', $rolesOcultos)
                ->orderBy('name')
                ->get()
                ->map(function ($role) {
                    return [
                        'id' => $role->id,
                        'name' => $role->name,
                        'display_name' => ucfirst(str_replace('_', ' ', $role->name)),
                    ];
                });

            return response()->json([
                "success" => true,
                "data" => $roles,
            ]);
        } catch (\Exception $e) {
            Log::error("Error al obtener roles", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Enviar notificación manualmente (botón postal en admin)
     */
    public function enviarManual(string $notificacion): JsonResponse
    {
        try {
            $notificacionModel = NotificacionRecurrente::findOrFail($notificacion);
            $id = $notificacionModel->id;

            // Se envía después de responder: con muchos dispositivos el envío
            // uno por uno a Firebase tarda decenas de segundos y la pantalla
            // quedaba esperando. Un fallo queda en el log.
            dispatch(function () use ($id) {
                $notif = NotificacionRecurrente::find($id);
                if (! $notif) {
                    return;
                }
                try {
                    app(NotificacionRecurrenteService::class)->enviar($notif);
                } catch (\Throwable $e) {
                    Log::error("Error al enviar notificación manual en segundo plano", [
                        "notificacion_id" => $id,
                        "error" => $e->getMessage(),
                    ]);
                }
            })->afterResponse();

            return response()->json([
                "success" => true,
                "message" => "Envío en curso",
                "data" => $notificacionModel,
                "en_segundo_plano" => true,
            ], 202);
        } catch (\Exception $e) {
            Log::error("Error al enviar notificación manualmente", ["error" => $e->getMessage()]);
            return response()->json([
                "success" => false,
                "message" => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * ✅ Endpoint público para ejecutar notificaciones recurrentes vía cron externo
     * Puede ser llamado por EasyCron, Cron-job.org, o cualquier servicio de scheduling
     *
     * GET /api/public/notificaciones/ejecutar-recurrentes?api_key=tu_clave_secreta
     */
    public function ejecutarRecurrentes(Request $request): JsonResponse
    {
        try {
            // 🔐 Validar token/API key (desde config: env() no funciona aquí con la configuración en caché)
            $apiKey = (string) config('services.notificaciones.api_key');
            $providedKey = $request->query('api_key');

            // Debug log para verificar las claves
            Log::debug('🔐 Validando acceso a ejecutarRecurrentes', [
                'key_provided' => !empty($providedKey),
                'key_configured' => $apiKey !== '',
                'keys_match' => $providedKey === $apiKey,
            ]);

            if (empty($providedKey) || $providedKey !== $apiKey) {
                Log::warning('🔒 Intento de acceso no autorizado a ejecutarRecurrentes', [
                    'ip' => $request->ip(),
                    'key_provided' => !empty($providedKey) ? 'yes' : 'no',
                    'match' => $providedKey === $apiKey,
                ]);
                return response()->json([
                    "success" => false,
                    "message" => "Acceso no autorizado",
                ], 403);
            }

            Log::info('🚀 Ejecutando notificaciones recurrentes vía endpoint público');

            // Ejecutar el comando Artisan de forma sincrónica
            $exitCode = Artisan::call('notificaciones:enviar-fcm', [
                '--force' => false,
            ]);

            $output = Artisan::output();

            Log::info('✅ Comando notificaciones:enviar-fcm ejecutado', [
                'exit_code' => $exitCode,
                'output_length' => strlen($output),
            ]);

            return response()->json([
                "success" => true,
                "message" => "Notificaciones recurrentes procesadas",
                "timestamp" => now()->toIso8601String(),
                "command_output" => $output, // Mostrar salida del comando para debugging
            ]);

        } catch (\Exception $e) {
            Log::error('❌ Error ejecutando notificaciones recurrentes', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                "success" => false,
                "message" => "Error al ejecutar notificaciones",
                "error" => $e->getMessage(),
            ], 500);
        }
    }
}
