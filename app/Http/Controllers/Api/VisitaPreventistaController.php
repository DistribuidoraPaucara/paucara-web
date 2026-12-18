<?php

namespace App\Http\Controllers\Api;

use App\Enums\EstadoVisitaPreventista;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVisitaPreventistaRequest;
use App\Models\VisitaPreventistaCliente;
use App\Models\Cliente;
use App\Models\Proforma;
use App\Services\VisitaPreventistaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;

class VisitaPreventistaController extends Controller
{
    protected VisitaPreventistaService $visitaService;

    public function __construct(VisitaPreventistaService $visitaService)
    {
        $this->visitaService = $visitaService;
        $this->middleware('auth:sanctum');
    }

    /**
     * POST /api/visitas
     * Registrar nueva visita
     */
    public function store(StoreVisitaPreventistaRequest $request)
    {
        try {
            DB::beginTransaction();

            $data = $request->validated();
            $data['preventista_id'] = auth()->user()->empleado->id;

            $visita = $this->visitaService->registrarVisita($data);

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Visita registrada correctamente.',
                'data' => $visita->load(['cliente', 'preventista']),
                'advertencia' => !$visita->dentro_ventana_horaria
                    ? 'Visita registrada fuera del horario programado'
                    : null,
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'message' => 'Error al registrar visita: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Los empleados ven siempre las visitas; los demás (p. ej. un administrador
     * sin ficha de empleado), si pueden ver clientes. Un cliente no puede.
     */
    private function puedeVerVisitas(): bool
    {
        $user = Auth::user();

        return $user && ($user->empleado || $user->can('clientes.index'));
    }

    /**
     * Visitas de todos los preventistas, con los filtros que comparten la lista
     * y el resumen: fechas, tipo, cliente, preventista y solo_mias.
     */
    private function filtrarVisitas(Request $request)
    {
        $query = VisitaPreventistaCliente::query();

        if ($request->filled('fecha_inicio') && $request->filled('fecha_fin')) {
            $query->entreFechas($request->fecha_inicio, $request->fecha_fin);
        }

        foreach (['tipo_visita', 'cliente_id', 'preventista_id'] as $campo) {
            if ($request->filled($campo)) {
                $query->where($campo, $request->get($campo));
            }
        }

        if ($request->boolean('solo_mias')) {
            $query->where('preventista_id', Auth::user()->empleado?->id);
        }

        return $query;
    }

    /**
     * GET /api/visitas
     * Historial de visitas, de la más reciente a la más antigua.
     */
    public function index(Request $request)
    {
        if (!$this->puedeVerVisitas()) {
            return response()->json([
                'success' => false,
                'message' => 'No tienes permiso para ver las visitas.',
            ], 403);
        }

        try {
            $query = $this->filtrarVisitas($request)
                ->with(['cliente', 'ventanaEntrega', 'preventista']);

            if ($request->filled('estado_visita')) {
                $query->where('estado_visita', $request->estado_visita);
            }

            return response()->json([
                'success' => true,
                'data' => $query->orderByDesc('fecha_hora_visita')
                    ->orderByDesc('id')
                    ->paginate($request->get('per_page', 20)),
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al obtener visitas: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * GET /api/visitas/{id}
     * ✅ Ver detalle de visita (sin validar preventista)
     * Cualquier preventista puede ver detalles de cualquier visita
     */
    public function show(VisitaPreventistaCliente $visita)
    {
        if (!$this->puedeVerVisitas()) {
            return response()->json([
                'success' => false,
                'message' => 'No tienes permiso para ver las visitas.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'data' => $visita->load(['cliente', 'preventista', 'ventanaEntrega']),
        ]);
    }

    /**
     * GET /api/visitas/estadisticas
     * Resumen de las visitas, con los mismos filtros que el historial.
     */
    public function estadisticas(Request $request)
    {
        if (!$this->puedeVerVisitas()) {
            return response()->json([
                'success' => false,
                'message' => 'No tienes permiso para ver las visitas.',
            ], 403);
        }

        try {
            $query = $this->filtrarVisitas($request);

            return response()->json([
                'success' => true,
                'data' => [
                    'estadisticas_generales' => $this->visitaService->resumir($query),
                    'desglose_por_tipo' => $this->visitaService->contarPorTipo($query),
                    // Sin ficha de empleado no hay visitas propias que filtrar
                    'es_empleado' => (bool) Auth::user()->empleado,
                ],
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al obtener estadísticas: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * ✅ GET /api/visitas/dashboard-stats
     * Obtener estadísticas ligeras para el dashboard
     *
     * Retorna SOLO números/conteos (sin cargar listas completas):
     * - Total de proformas creadas por el usuario
     * - Proformas pendientes y aprobadas
     * - Para preventistas: clientes asignados (activos e inactivos)
     *
     * Funciona para cualquier rol (Preventista, Vendedor, Admin, etc.)
     * Esto reemplaza la necesidad de cargar listas completas en la pantalla de inicio
     */
    public function dashboardStats(Request $request)
    {
        try {
            $usuario = auth()->user();

            if (!$usuario) {
                return response()->json([
                    'success' => false,
                    'message' => 'Usuario no autenticado.',
                ], 403);
            }

            // Total de proformas creadas por el usuario
            $totalProformas = Proforma::where('usuario_creador_id', $usuario->id)->count();

            // Proformas pendientes
            $totalProformasPendientes = Proforma::where('usuario_creador_id', $usuario->id)
                ->join('estados_logistica', 'proformas.estado_proforma_id', '=', 'estados_logistica.id')
                ->where('estados_logistica.codigo', 'PENDIENTE')
                ->count();

            // Proformas aprobadas
            $totalProformasAprobadas = Proforma::where('usuario_creador_id', $usuario->id)
                ->join('estados_logistica', 'proformas.estado_proforma_id', '=', 'estados_logistica.id')
                ->where('estados_logistica.codigo', 'APROBADA')
                ->count();

            // Si es preventista, incluir datos de clientes asignados
            $totalClientes = 0;
            $clientesActivos = 0;
            $clientesInactivos = 0;

            $empleado = $usuario->empleado;
            if ($empleado && $empleado->zona()) {
                $totalClientes = Cliente::where('preventista_id', $empleado->id)->count();
                $clientesActivos = Cliente::where('preventista_id', $empleado->id)
                    ->where('activo', 1)
                    ->count();
                $clientesInactivos = $totalClientes - $clientesActivos;
            }

            return response()->json([
                'success' => true,
                'message' => 'Estadísticas del dashboard obtenidas correctamente.',
                'data' => [
                    'total_proformas' => (int) $totalProformas,
                    'proformas_pendientes' => (int) $totalProformasPendientes,
                    'proformas_aprobadas' => (int) $totalProformasAprobadas,
                    'total_clientes' => (int) $totalClientes,
                    'clientes_activos' => (int) $clientesActivos,
                    'clientes_inactivos' => (int) $clientesInactivos,
                ],
            ]);

        } catch (\Exception $e) {
            \Log::error('Error en dashboardStats: ' . $e->getMessage() . ' | ' . $e->getFile() . ':' . $e->getLine());

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener estadísticas del dashboard: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * GET /api/visitas/validar-horario
     * Validar si el cliente tiene ventana horaria ahora
     */
    public function validarHorario(Request $request)
    {
        $request->validate([
            'cliente_id' => 'required|exists:clientes,id',
        ]);

        $resultado = $this->visitaService->estaEnVentanaHoraria(
            $request->cliente_id,
            now()
        );

        return response()->json([
            'success' => true,
            'data' => $resultado,
        ]);
    }

    /**
     * ✅ GET /api/visitas/orden-del-dia
     * Obtener orden del día: clientes a visitar según su ventana de entrega
     *
     * ✅ CAMBIO: Ahora retorna TODOS los clientes sin filtrar por preventista
     * - Cualquier preventista puede ver y ejecutar visitas de otros preventistas
     *
     * ✅ FILTROS AVANZADOS (Backend):
     * - fecha: YYYY-MM-DD (default: hoy)
     * - preventista_id: filtra por preventista específico (opcional)
     * - cliente_nombre: búsqueda por nombre o código (optional, substring)
     * - cliente_codigo: búsqueda por código exacto (optional)
     * - hora_inicio: HH:MM - filtra clientes cuya ventana inicia >= esta hora (optional)
     * - hora_fin: HH:MM - filtra clientes cuya ventana inicia <= esta hora (optional)
     *
     * Ejemplo:
     * GET /api/visitas/orden-del-dia?fecha=2026-04-27&cliente_nombre=Juan&hora_inicio=06:00&hora_fin=14:00
     *
     * Retorna:
     * - Lista de clientes con ventana de entrega para el día
     * - Con horarios de visita programados
     * - Información de contacto y dirección
     * - Estado de visita (visitado/no visitado por CUALQUIER preventista)
     */
    public function ordenDelDia(Request $request)
    {
        try {
            $user = Auth::user();

            // Los empleados la ven siempre; los demás (p. ej. un administrador sin
            // ficha de empleado) si pueden ver clientes. Un cliente no puede.
            if (!$user || (!$user->empleado && !$user->can('clientes.index'))) {
                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para ver la orden del día.',
                ], 403);
            }

            $empleadoActual = $user->empleado;

            // ✅ PARAMETRIZADO: Aceptar fecha opcional (YYYY-MM-DD)
            // Si no se proporciona, usa HOY
            $fechaHoy = $request->get('fecha')
                ? date('Y-m-d', strtotime($request->get('fecha')))
                : now()->toDateString();

            $diaHoy = \Carbon\Carbon::createFromFormat('Y-m-d', $fechaHoy)->dayOfWeek;

            // ✅ QUERY: Obtener TODOS los clientes (sin filtrar por preventista)
            // que tienen ventana de entrega para HOY
            $query = Cliente::where('activo', true);

            // ✅ Filtro por preventista_id si se proporciona
            if ($request->has('preventista_id')) {
                $query->where('preventista_id', $request->preventista_id);
            }

            // ✅ NUEVO: Filtro por búsqueda de cliente (nombre o código)
            if ($request->has('cliente_nombre')) {
                $clienteNombre = $request->get('cliente_nombre');
                $query->where(function ($q) use ($clienteNombre) {
                    $q->where('nombre', 'ilike', "%{$clienteNombre}%")
                      ->orWhere('codigo_cliente', 'ilike', "%{$clienteNombre}%");
                });
            }

            if ($request->has('cliente_codigo')) {
                $query->where('codigo_cliente', 'ilike', "%{$request->get('cliente_codigo')}%");
            }

            // ✅ NUEVO: Filtro por horario (ventana de entrega)
            // Incluir ventanas en el join para poder filtrar por hora
            $horaInicio = $request->get('hora_inicio');
            $horaFin = $request->get('hora_fin');

            if ($horaInicio || $horaFin) {
                $query->whereHas('ventanasEntrega', function ($q) use ($diaHoy, $horaInicio, $horaFin) {
                    $q->where('dia_semana', $diaHoy)
                      ->where('activo', true);

                    if ($horaInicio) {
                        $q->where('hora_inicio', '>=', $horaInicio);
                    }

                    if ($horaFin) {
                        $q->where('hora_inicio', '<=', $horaFin);
                    }
                });
            }

            $clientesHoy = $query->with([
                    'preventista',
                    'ventanasEntrega' => function ($q) use ($diaHoy) {
                        // Filtrar ventanas que sean PARA HOY
                        $q->where('dia_semana', $diaHoy)
                            ->where('activo', true)
                            ->orderBy('hora_inicio');
                    },
                    'direcciones' => function ($q) {
                        // Cargar direcciones (principal primero)
                        $q->orderBy('es_principal', 'desc');
                    },
                    'localidad',
                ])
                ->get()
                // Filtrar solo clientes que tienen ventanas de entrega para hoy
                ->filter(function ($cliente) {
                    return $cliente->ventanasEntrega->isNotEmpty();
                })
                ->values(); // Re-indexar array

            // ✅ PROCESAR: Transformar datos para la orden del día
            $ordenDelDia = $clientesHoy->map(function ($cliente) use ($fechaHoy) {
                $ventana = $cliente->ventanasEntrega->first(); // Primera ventana de hoy
                $direccion = $cliente->direcciones->first(); // Dirección principal

                // ✅ CAMBIO: Verificar si ya fue visitado hoy (por CUALQUIER preventista)
                $visitaHoy = VisitaPreventistaCliente::where('cliente_id', $cliente->id)
                    ->whereDate('fecha_hora_visita', $fechaHoy)
                    ->first();

                return [
                    'cliente_id' => $cliente->id,
                    'nombre' => $cliente->nombre,
                    'telefono' => $cliente->telefono,
                    'email' => $cliente->email,
                    'codigo_cliente' => $cliente->codigo_cliente,
                    'foto_perfil' => $cliente->foto_perfil,
                    'direccion' => [
                        'direccion' => $direccion?->direccion ?? 'N/A',
                        'ciudad' => $direccion?->ciudad ?? 'N/A',
                        'latitud' => $direccion?->latitud,
                        'longitud' => $direccion?->longitud,
                        'observaciones' => $direccion?->observaciones,
                    ],
                    'ventana_horaria' => [
                        'hora_inicio' => $ventana->hora_inicio,
                        'hora_fin' => $ventana->hora_fin,
                        'dia_semana' => $ventana->dia_semana,
                    ],
                    'visitado' => $visitaHoy ? true : false,
                    'visitado_a_las' => $visitaHoy?->fecha_hora_visita?->format('H:i:s'),
                    'tipo_visita_realizada' => $visitaHoy?->tipo_visita,
                    'estado_visita' => $visitaHoy?->estado_visita,
                    'preventista_asignado' => $cliente->preventista ? [
                        'id' => $cliente->preventista->id,
                        'nombre' => $cliente->preventista->user->name ?? 'N/A',
                        'codigo' => $cliente->preventista->codigo_empleado,
                    ] : null,
                    'preventista_que_visito' => $visitaHoy?->preventista ? [
                        'id' => $visitaHoy->preventista->id,
                        'nombre' => $visitaHoy->preventista->user->name ?? 'N/A',
                        'codigo' => $visitaHoy->preventista->codigo_empleado,
                    ] : null,
                    'limite_credito' => $cliente->limite_credito,
                    'puede_tener_credito' => $cliente->puede_tener_credito,
                    'localidad' => $cliente->localidad ? [
                        'id' => $cliente->localidad->id,
                        'nombre' => $cliente->localidad->nombre,
                        'codigo' => $cliente->localidad->codigo,
                    ] : null,
                ];
            })
            ->sortBy('ventana_horaria.hora_inicio') // Ordenar por hora de inicio
            ->values();

            // ✅ ESTADÍSTICAS de la orden del día
            $visitadas = $ordenDelDia->filter(fn($v) => $v['visitado'])->count();
            $pendientes = $ordenDelDia->count() - $visitadas;

            // ✅ Mapeo de días en español (usando fecha parametrizada)
            $diasSemana = [
                'Domingo',
                'Lunes',
                'Martes',
                'Miércoles',
                'Jueves',
                'Viernes',
                'Sábado',
            ];
            $diaSemanaEspanol = $diasSemana[$diaHoy];

            return response()->json([
                'success' => true,
                'data' => [
                    'fecha' => $fechaHoy,
                    'dia_semana' => $diaSemanaEspanol,
                    'preventista' => [
                        'id' => $empleadoActual?->id,
                        'nombre' => $user->name,
                        'codigo' => $empleadoActual?->codigo_empleado,
                    ],
                    // Registrar una visita exige ficha de empleado
                    'puede_registrar_visitas' => (bool) $empleadoActual,
                    'clientes' => $ordenDelDia,
                    'resumen' => [
                        'total_clientes' => $ordenDelDia->count(),
                        'visitados' => $visitadas,
                        'pendientes' => $pendientes,
                        'porcentaje_completado' => $ordenDelDia->count() > 0
                            ? round(($visitadas / $ordenDelDia->count()) * 100, 2)
                            : 0,
                    ],
                ],
                'message' => sprintf(
                    'Orden del día: %d clientes (%d visitados, %d pendientes)',
                    $ordenDelDia->count(),
                    $visitadas,
                    $pendientes
                ),
            ], 200);

        } catch (\Exception $e) {
            \Log::error('Error en ordenDelDia: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener orden del día: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * ✅ NUEVO: GET /api/visitas/estadisticas-localidades
     * Obtener estadísticas de visitas por localidad del día actual
     * (Funciona como endpoint independiente, sin depender del login)
     */
    public function estadisticasLocalidades(Request $request)
    {
        try {
            $user = Auth::user();

            if (!$user || !$user->empleado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Usuario no autenticado',
                ], 401);
            }

            $empleado = $user->empleado;
            $hoy = now()->toDateString();

            \Log::info('📊 Obteniendo estadísticas de visitas por localidad', [
                'preventista_id' => $empleado->id,
                'fecha' => $hoy,
            ]);

            // ✅ CORREGIDO: Contar clientes por localidad DEL PREVENTISTA AUTENTICADO (coherente con orden del día)
            $visitasPorLocalidad = DB::table('clientes')
                ->leftJoin('localidades', 'clientes.localidad_id', '=', 'localidades.id')
                ->leftJoin('visitas_preventista_cliente', function ($join) use ($hoy) {
                    $join->on('clientes.id', '=', 'visitas_preventista_cliente.cliente_id')
                        ->whereDate('visitas_preventista_cliente.fecha_hora_visita', $hoy)
                        ->where('visitas_preventista_cliente.estado_visita', EstadoVisitaPreventista::EXITOSA->value);
                })
                ->where('clientes.preventista_id', $empleado->id)
                ->select(
                    DB::raw("COALESCE(localidades.nombre, 'Sin localidad') as localidad"),
                    DB::raw('COUNT(DISTINCT clientes.id) as total'),
                    DB::raw('COUNT(DISTINCT visitas_preventista_cliente.cliente_id) as completadas')
                )
                ->groupBy('localidad')
                ->get()
                ->mapWithKeys(function ($row) {
                    return [
                        $row->localidad => [
                            'total' => $row->total,
                            'completadas' => $row->completadas,
                            'pendientes' => $row->total - $row->completadas,
                        ],
                    ];
                })
                ->toArray();

            \Log::info('✅ Estadísticas por localidad: ' . json_encode($visitasPorLocalidad));

            // Calcular total de clientes
            $totalClientes = array_reduce($visitasPorLocalidad, function ($carry, $stats) {
                return $carry + ($stats['total'] ?? 0);
            }, 0);

            return response()->json([
                'success' => true,
                'data' => $visitasPorLocalidad,
                'fecha' => $hoy,
                'total_visitas' => $totalClientes,
            ], 200);

        } catch (\Exception $e) {
            \Log::error('Error en estadisticasLocalidades: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al obtener estadísticas: ' . $e->getMessage(),
            ], 500);
        }
    }
}
