<?php

namespace App\Http\Controllers;

use App\Helpers\SearchHelper;
use App\Models\PrestamoEvento;
use App\Services\ImpresionService;
use App\Services\Prestamos\PrestamoEventoService;
use App\Services\Prestamos\ValidacionPrestamosService;
use App\Events\PrestamoEventoCreado;
use App\Events\PrestamoEventoAnulado;
use App\Events\DevolucionEventoRegistrada;
use App\Events\DevolucionEventoAnulada;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Auth;
use App\Models\PrestableStock;
use App\Models\Venta;

class PrestamoEventoController extends Controller
{
    public function __construct(
        private PrestamoEventoService $prestamoService,
        private ImpresionService $impresionService,
        private ValidacionPrestamosService $validacionService,
    ) {
    }

    /**
     * Las ventas de CLIENTE GENERAL no se pueden usar en un préstamo: no hay a quién reclamarle la devolución
     */
    private function rechazarVentasClienteGeneral(array $ventasIds): void
    {
        $rechazadas = Venta::whereIn('id', array_filter($ventasIds))
            ->whereHas('cliente', fn($q) => $q->where('codigo_cliente', 'GENERAL'))
            ->pluck('id');

        if ($rechazadas->isNotEmpty()) {
            // DomainException y no ValidationException: así el texto llega al usuario en `message`
            throw new \DomainException('No se pueden usar ventas de CLIENTE GENERAL en un préstamo de evento: #' . $rechazadas->implode(', #'));
        }
    }

    /**
     * GET /api/prestamos-evento
     * Listar préstamos de eventos
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $query = PrestamoEvento::with([
                'creador', // ✅ Usuario que creó el préstamo
                'cliente',
                'detalles.prestable',
                'detalles.prestable.precios',
                'detalles.prestamosPorAlmacenes.almacen',
                'chofer',
                'almacen',
                'ventas',
                'ubicaciones' => function ($query) {
                    $query->with(['direccionCliente.localidad', 'localidad']);
                },                
                'devoluciones.detalles.prestamoEventoDetalle',
                'devoluciones.detalles.prestamoEventoDetalle.prestable',
                'devoluciones.detalles.devolucionEvento',
                'devoluciones.detalles.devolucionesAlmacenes.almacen',
                // 'devoluciones.detalles.devolucionesAlmacenes.almacen',  
                /* 'devoluciones' => function ($query) {
                    $query->with([
                        'detalles' => function ($q) {
                            $q->with([
                                'detallePrestamoEvento' => function ($dq) {
                                    $dq->with('prestable:id,tipo,nombre');
                                },
                                // ✅ NUEVO: Cargar almacenes de devoluciones con sus datos
                                // 'devolucionesAlmacenes.almacen'
                            ]);
                        }
                    ]);
                }    */           
            ]);

            // ✅ NUEVO (2026-07-03): Filtro por rol del usuario autenticado
            $user = Auth::user();
            if ($user && !$user->hasRole(['admin', 'Admin', 'ADMIN'])) {
                // Si no es admin y tiene chofer_id, filtrar por su propio chofer_id
                if ($user->id) {
                    $query->where('chofer_id', $user->id);
                    Log::info('🔒 Filtrando préstamos de eventos para chofer:', ['chofer_id' => $user->id]);
                }
            }

            // Filtro por ID
            if ($request->has('id')) {
                $query->where('id', $request->string('id'));
            }

            // Filtro por chofer
            if ($request->has('chofer_id')) {
                $query->where('chofer_id', $request->integer('chofer_id'));
            }

            // Filtro por estado
            if ($request->has('estado')) {
                $query->where('estado', $request->string('estado'));
            }

            // Filtro por nombre evento (case insensitive)
            if ($request->has('nombre_evento')) {
                $searchTerm = $request->string('nombre_evento');
                $query->whereRaw(SearchHelper::contiene('nombre_evento'), ['%' . strtolower($searchTerm) . '%']);
            }

            // Buscador del listado: nombre del evento o referencia
            if ($request->has('buscar')) {
                $termino = '%' . strtolower($request->string('buscar')) . '%';
                $query->where(fn($q) => $q
                    ->whereRaw(SearchHelper::contiene('nombre_evento'), [$termino])
                    ->orWhereRaw(SearchHelper::contiene('referencia'), [$termino]));
            }

            // Filtro por encargado evento (case insensitive)
            if ($request->has('encargado_evento')) {
                $searchTerm = $request->string('encargado_evento');
                $query->whereRaw(SearchHelper::contiene('encargado_evento'), ['%' . strtolower($searchTerm) . '%']);
            }

            // Filtro por nombre cliente (relación, case insensitive)
            if ($request->has('nombre_cliente')) {
                $searchTerm = $request->string('nombre_cliente');
                $query->whereHas('cliente', function ($q) use ($searchTerm) {
                    $q->whereRaw(SearchHelper::contiene('nombre'), ['%' . strtolower($searchTerm) . '%'])
                      ->orWhereRaw(SearchHelper::contiene('razon_social'), ['%' . strtolower($searchTerm) . '%']);
                });
            }

            // Filtro por nombre chofer (relación, case insensitive)
            if ($request->has('nombre_chofer')) {
                $searchTerm = $request->string('nombre_chofer');
                $query->whereHas('chofer', function ($q) use ($searchTerm) {
                    $q->whereRaw(SearchHelper::contiene('name'), ['%' . strtolower($searchTerm) . '%']);
                });
            }

            // Filtro por vehículo asignado (case insensitive)
            if ($request->has('vehiculo_asignado')) {
                $searchTerm = $request->string('vehiculo_asignado');
                $query->whereRaw(SearchHelper::contiene('vehiculo_asignado'), ['%' . strtolower($searchTerm) . '%']);
            }

            // Filtro por fecha desde (fecha préstamo)
            if ($request->has('fecha_desde')) {
                $query->whereDate('fecha_prestamo', '>=', $request->string('fecha_desde'));
            }

            // Filtro por fecha hasta (fecha esperada devolución)
            if ($request->has('fecha_hasta')) {
                $query->whereDate('fecha_esperada_devolucion', '<=', $request->string('fecha_hasta'));
            }

            $prestamos = $query->orderByDesc('id')->paginate($request->integer('per_page', 15));

            return response()->json([
                'success' => true,
                'data' => $prestamos,
            ]);
        } catch (\Exception $e) {
            Log::error('❌ Error listando préstamos de evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Error listando préstamos'], 500);
        }
    }

    /**
     * POST /api/prestamos-evento
     * Crear nuevo préstamo de evento
     */
    public function store(Request $request): JsonResponse
    {
        try {
            Log::info('📨 Recibiendo solicitud de préstamo a evento', [
                'datos' => $request->all(),
            ]);

            // Validar datos
            $validated = $request->validate([
                'nombre_evento' => 'required|string|max:255',
                'referencia' => 'nullable|string|max:100',
                'solo_deuda' => 'boolean',
                'encargado_evento' => 'nullable|string|max:255',
                'vehiculo_asignado' => 'nullable|string|max:255',
                'direccion_evento' => 'nullable|string|max:255',
                'telefono_uno' => 'nullable|string|max:25',
                'telefono_dos' => 'nullable|string|max:25',
                'venta_id' => 'nullable|integer|exists:ventas,id',
                'ventas_ids' => 'nullable|array',
                'ventas_ids.*' => 'integer|exists:ventas,id',
                'almacenes_prestables_id' => 'nullable|integer|exists:almacenes_prestables,id', // ✅ OPCIONAL (puede venir en detalles)
                'chofer_id' => 'nullable|exists:users,id',
                'fecha_prestamo' => 'required|date',
                'fecha_entrega' => 'nullable|date|after_or_equal:fecha_prestamo',
                'fecha_esperada_devolucion' => 'nullable|date|after_or_equal:fecha_prestamo',
                'monto_garantia' => 'nullable|numeric|min:0',
                'ubicacion.direccion_cliente_id' => 'nullable|integer|exists:direcciones_cliente,id',
                'ubicacion.localidad_id' => 'nullable|integer|exists:localidades,id',
                'ubicacion.direccion' => 'nullable|string|max:255',
                'ubicacion.es_ubicacion_manual' => 'nullable|boolean',
                'ubicacion.latitud' => 'nullable|numeric|between:-90,90',
                'ubicacion.longitud' => 'nullable|numeric|between:-180,180',
                'detalles' => 'required|array|min:1',
                'detalles.*.prestable_id' => 'required|exists:prestables,id',
                'detalles.*.cantidad' => 'required|integer|min:1',
                'detalles.*.almacenes_ids' => 'nullable|array',
                'detalles.*.almacenes_ids.*' => 'integer|exists:almacenes_prestables,id',
                'detalles.*.almacenes' => 'nullable|array',
                'detalles.*.almacenes.*.almacenes_prestables_id' => 'integer|exists:almacenes_prestables,id',
                'detalles.*.almacenes.*.cantidad' => 'integer|min:1',
            ]);

            $this->rechazarVentasClienteGeneral([...($validated['ventas_ids'] ?? []), $validated['venta_id'] ?? null]);

            // Validar ubicación si viene
            if ($request->has('ubicacion')) {
                $datosUbicacion = $request->input('ubicacion');

                // Si es ubicación manual sin localidad_id, asignar localidad por defecto (Puerto Suárez)
                if (isset($datosUbicacion['es_ubicacion_manual']) && $datosUbicacion['es_ubicacion_manual']) {
                    if (!isset($datosUbicacion['localidad_id']) || empty($datosUbicacion['localidad_id'])) {
                        // Asignar localidad por defecto (Puerto Suárez = ID 1)
                        if (!isset($validated['ubicacion'])) {
                            $validated['ubicacion'] = [];
                        }
                        $validated['ubicacion']['localidad_id'] = 1;
                        Log::info('📍 Ubicación manual sin localidad_id, asignada por defecto: 1 (Puerto Suárez)');
                    }
                }
            }

            // Validar que se especifique almacén en cabecera O en detalles
            if (empty($validated['almacenes_prestables_id'])) {
                $tieneAlmacenesEnDetalles = false;
                foreach ($validated['detalles'] as $detalle) {
                    if (!empty($detalle['almacenes']) || !empty($detalle['almacenes_ids'])) {
                        $tieneAlmacenesEnDetalles = true;
                        break;
                    }
                }
                if (!$tieneAlmacenesEnDetalles) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Debes especificar un almacén en la cabecera O en los detalles',
                    ], 422);
                }
            }

            Log::info('✅ Validación exitosa para préstamo de evento', [
                'nombre_evento' => $validated['nombre_evento'],
                'detalles_count' => count($validated['detalles']),
            ]);

            // Validar stock para cada detalle
            $detalles = $validated['detalles'] ?? [];
            // Solo deuda: los vacíos ya no están en el stock contado, no se exige stock
            $soloDeuda = $request->boolean('solo_deuda');

            foreach ($soloDeuda ? [] : $detalles as $detalle) {
                // Reparto explícito por almacén; si no, almacenes_ids o el almacén de cabecera en conjunto
                $solicitado = (int) $detalle['cantidad'];
                $grupos = [];
                if (!empty($detalle['almacenes'])) {
                    foreach ($detalle['almacenes'] as $a) {
                        $grupos[] = [[(int) $a['almacenes_prestables_id']], (int) ($a['cantidad'] ?? $solicitado)];
                    }
                } else {
                    $grupos[] = [
                        !empty($detalle['almacenes_ids']) ? $detalle['almacenes_ids'] : [$validated['almacenes_prestables_id'] ?? null],
                        $solicitado,
                    ];
                }

                // El evento se lleva vacíos: se valida sin_liquido, lo mismo que descuenta PrestamoEventoService
                foreach ($grupos as [$almacenesIds, $cantidad]) {
                    $vacios = (int) PrestableStock::where('prestable_id', (int) $detalle['prestable_id'])
                        ->whereIn('almacenes_prestables_id', $almacenesIds)
                        ->sum('cantidad_sin_liquido');

                    if ($vacios < $cantidad) {
                        $prestable = \App\Models\Prestable::whereKey($detalle['prestable_id'])->value('nombre');
                        $almacen = \App\Models\AlmacenPrestable::whereKey($almacenesIds)->pluck('nombre')->join(', ') ?: 'sin almacén';

                        return response()->json([
                            'success' => false,
                            'message' => "{$prestable} ({$almacen}): vacíos insuficientes. Hay {$vacios}, solicitado: {$cantidad}",
                        ], 422);
                    }
                }
            }

            Log::info('✅ Stock validado correctamente para todos los detalles');

            // Crear préstamo
            Log::info('💾 Creando préstamo a evento');
            $prestamo = $this->prestamoService->crearPrestamo($validated);

            if (!$prestamo) {
                return response()->json([
                    'success' => false,
                    'message' => 'Error creando préstamo',
                ], 500);
            }

            // ✅ Disparar evento para notificar a múltiples canales (usuario creador, admins, cajeros, cliente)
            event(new PrestamoEventoCreado($prestamo));

            return response()->json([
                'success' => true,
                'data' => $prestamo->load([
                    'cliente',
                    'detalles.prestable',
                    'detalles.prestable.condiciones',
                    'chofer',
                    'almacen',
                    'ventas',
                    'ubicacion' => fn($q) => $q->with(['direccionCliente.localidad', 'localidad']),
                    'ubicaciones' => fn($q) => $q->with(['direccionCliente.localidad', 'localidad']),
                    'creador'
                ]),
                'message' => 'Préstamo a evento creado exitosamente',
            ], 201);
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('⚠️ Validación fallida al crear préstamo', [
                'errores' => $e->errors()
            ]);
            return response()->json([
                'success' => false,
                'message' => 'Datos inválidos',
                'errores' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('❌ Error creando préstamo a evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * GET /api/prestamos-evento/{prestamo}
     * Ver detalles del préstamo
     */
    public function show(PrestamoEvento $prestamo): JsonResponse
    {
        try {
            $prestamo->load([
                'cliente',
                'almacen',
                'detalles.prestable',
                'detalles.prestable.condiciones',
                'detalles.prestable.precios',
                'detalles.almacenes.almacen',
                // ✅ CORREGIDO: Cargar devoluciones anteriores con sus detalles por almacén
                'detalles.devolucionDetalles.devolucionEvento',
                'detalles.devolucionDetalles.devolucionesAlmacenes.almacen',
                'chofer',
                'ventas',
                // ✅ MEJORADO (2026-07-03): Cargar ubicacion con localidad y direccionCliente
                'ubicacion' => function ($query) {
                    $query->with(['direccionCliente.localidad', 'localidad']);
                },
                'ubicaciones' => function ($query) {
                    $query->with(['direccionCliente.localidad', 'localidad']);
                },
                'creador', // ✅ Usuario que creó el préstamo
                // ✅ NUEVO: Cargar prestable en detalles de devoluciones + auditoría
                'devoluciones.detalles.prestamoEventoDetalle.prestable',
                'devoluciones.detalles.devolucionesAlmacenes.almacen',
                'devoluciones.creador', // ✅ Usuario que creó la devolución
                'devoluciones.anulador', // ✅ Usuario que anuló la devolución
            ]);
            $resumen = $this->prestamoService->obtenerResumen($prestamo->id);

            return response()->json([
                'success' => true,
                'data' => $prestamo,
                'resumen' => $resumen,
            ]);
        } catch (\Exception $e) {
            Log::error('❌ Error obteniendo préstamo de evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Error obteniendo préstamo'], 500);
        }
    }

    /**
     * PUT /api/prestamos-evento/{prestamo}
     * Actualizar préstamo a evento
     */
    public function update(Request $request, PrestamoEvento $prestamo): JsonResponse
    {
        try {
            Log::info('📨 Actualizando préstamo a evento', ['prestamo_id' => $prestamo->id]);

            // Validar datos
            $validated = $request->validate([
                'nombre_evento' => 'sometimes|required|string|max:255',
                'encargado_evento' => 'nullable|string|max:255',
                'vehiculo_asignado' => 'nullable|string|max:255',
                'direccion_evento' => 'nullable|string|max:255',
                'telefono_uno' => 'nullable|string|max:25',
                'telefono_dos' => 'nullable|string|max:25',
                'almacenes_prestables_id' => 'nullable|integer|exists:almacenes_prestables,id',
                'chofer_id' => 'nullable|exists:users,id',
                'fecha_prestamo' => 'sometimes|required|date',
                'fecha_entrega' => 'nullable|date|after_or_equal:fecha_prestamo',
                'fecha_esperada_devolucion' => 'nullable|date|after_or_equal:fecha_prestamo',
                'monto_garantia' => 'nullable|numeric|min:0',
                'ventas_ids' => 'nullable|array',
                'ventas_ids.*' => 'integer|exists:ventas,id',
                'ubicacion.direccion_cliente_id' => 'nullable|integer|exists:direcciones_cliente,id',
                'ubicacion.localidad_id' => 'nullable|integer|exists:localidades,id',
                'ubicacion.direccion' => 'nullable|string|max:255',
                'ubicacion.es_ubicacion_manual' => 'nullable|boolean',
                'ubicacion.latitud' => 'nullable|numeric|between:-90,90',
                'ubicacion.longitud' => 'nullable|numeric|between:-180,180',
            ]);

            // Solo las que se agregan: un préstamo antiguo con una venta de GENERAL se puede seguir editando
            if (!empty($validated['ventas_ids'])) {
                $this->rechazarVentasClienteGeneral(array_diff($validated['ventas_ids'], $prestamo->ventas()->pluck('ventas.id')->all()));
            }

            // Validar ubicación si viene
            if ($request->has('ubicacion')) {
                $datosUbicacion = $request->input('ubicacion');

                // Si es ubicación manual sin localidad_id, asignar localidad por defecto (Puerto Suárez)
                if (isset($datosUbicacion['es_ubicacion_manual']) && $datosUbicacion['es_ubicacion_manual']) {
                    if (!isset($datosUbicacion['localidad_id']) || empty($datosUbicacion['localidad_id'])) {
                        // Asignar localidad por defecto (Puerto Suárez = ID 1)
                        if (!isset($validated['ubicacion'])) {
                            $validated['ubicacion'] = [];
                        }
                        $validated['ubicacion']['localidad_id'] = 1;
                        Log::info('📍 Ubicación manual sin localidad_id, asignada por defecto: 1 (Puerto Suárez)');
                    }
                }
            }

            // Actualizar campos del préstamo
            $prestamo->update(collect($validated)->except(['ventas_ids', 'ubicacion'])->toArray());

            // Sincronizar ventas (many-to-many)
            if (isset($validated['ventas_ids'])) {
                $prestamo->ventas()->sync(array_filter($validated['ventas_ids']));
                Log::info('✅ Ventas sincronizadas', [
                    'prestamo_evento_id' => $prestamo->id,
                    'ventas_ids' => $validated['ventas_ids'],
                ]);
            }

            // Actualizar ubicación si viene en los datos
            if (isset($validated['ubicacion'])) {
                $datosUbicacion = $validated['ubicacion'];

                $ubicacion = $prestamo->ubicacion()->first();

                if ($ubicacion) {
                    $ubicacion->update($datosUbicacion);
                } else {
                    $prestamo->ubicacion()->create($datosUbicacion);
                }

                Log::info('✅ Ubicación del préstamo de evento actualizada', [
                    'prestamo_id' => $prestamo->id,
                    'ubicacion_data' => $datosUbicacion
                ]);
            }

            Log::info('✅ Préstamo a evento actualizado exitosamente', [
                'prestamo_evento_id' => $prestamo->id,
            ]);

            return response()->json([
                'success' => true,
                'data' => $prestamo->load(['cliente', 'almacen', 'detalles.prestable', 'chofer', 'ventas', 'ubicacion']),
                'message' => 'Préstamo actualizado exitosamente',
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('⚠️ Validación fallida al actualizar préstamo', ['errores' => $e->errors()]);
            return response()->json([
                'success' => false,
                'message' => 'Datos inválidos',
                'errores' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('❌ Error actualizando préstamo a evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * POST /api/prestamos-evento/{prestamo}/devolver
     * Registrar devolución del evento
     */
    public function registrarDevolucion(Request $request, PrestamoEvento $prestamo): JsonResponse
    {
        try {
            $usuario = auth()->user();

            // ✅ NUEVO: Validar permisos de acceso
            $tienePermiso = false;

            // Admin, Manager: permiso total
            if ($usuario->hasRole(['admin', 'Admin', 'manager', 'Manager', 'ADMIN', 'MANAGER'])) {
                $tienePermiso = true;
            }
            // Chofer: solo puede registrar devoluciones de sus propios préstamos
            elseif ($usuario->hasRole(['chofer', 'Chofer', 'CHOFER'])) {
                if ($prestamo->chofer_id === $usuario->id) {
                    $tienePermiso = true;
                }
            }

            if (!$tienePermiso) {
                Log::warning('⚠️ ACCESO DENEGADO - Intento de registrar devolución evento sin permisos', [
                    'usuario_id' => $usuario->id,
                    'usuario_nombre' => $usuario->name,
                    'prestamo_id' => $prestamo->id,
                    'chofer_asignado_id' => $prestamo->chofer_id,
                    'roles_usuario' => $usuario->getRoleNames()->toArray(),
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'No tienes permiso para registrar devoluciones de este préstamo',
                ], 403);
            }

            // Preparar datos para validación y servicio
            $datosValidacion = $request->all();
            $datosValidacion['prestamo_evento_id'] = $prestamo->id;
            $datosValidacion['created_by'] = auth()->id(); // ✅ Registrar quién creó la devolución

            Log::info('📨 INICIANDO DEVOLUCIÓN EVENTO', [
                'usuario_id' => $usuario->id,
                'usuario_nombre' => $usuario->name,
                'prestamo_id' => $prestamo->id,
                'fecha_devolucion' => $datosValidacion['fecha_devolucion'] ?? null,
                'cantidad_detalles' => count($datosValidacion['detalles'] ?? []),
                'almacen_id' => $prestamo->almacenes_prestables_id,
            ]);

            // ✅ DEBUG: Mostrar payload completo
            Log::info('📦 PAYLOAD RECIBIDO EN CONTROLLER EVENTO', [
                'datos_keys' => array_keys($datosValidacion),
                'prestamo_evento_id' => $datosValidacion['prestamo_evento_id'] ?? 'FALTA',
                'fecha_devolucion' => $datosValidacion['fecha_devolucion'] ?? null,
                'detalles_count' => count($datosValidacion['detalles'] ?? []),
                'almacenes_prestables_id' => $datosValidacion['almacenes_prestables_id'] ?? null,
            ]);

            // ✅ DEBUG: Mostrar primer detalle si existe
            if (!empty($datosValidacion['detalles'])) {
                Log::info('🔍 PRIMER DETALLE EVENTO', $datosValidacion['detalles'][0] ?? []);
            }

            // Validar datos de devolución
            $validacion = $this->validacionService->datosDevolucion($datosValidacion);
            if (!$validacion['valido']) {
                Log::warning('⚠️ VALIDACIÓN FALLIDA EN DEVOLUCIÓN EVENTO', [
                    'prestamo_id' => $prestamo->id,
                    'errores' => $validacion['errores'],
                ]);
                return response()->json([
                    'success' => false,
                    'message' => 'Datos de devolución inválidos',
                    'errores' => $validacion['errores'],
                ], 422);
            }

            // Registrar devolución
            $devolución = $this->prestamoService->registrarDevolucion($datosValidacion);

            if (!$devolución) {
                return response()->json([
                    'success' => false,
                    'message' => $this->prestamoService->ultimoError ?: 'Error registrando devolución',
                ], 422);
            }

            $devolución->load([
                'detalles.prestamoEventoDetalle.prestable',  // ✅ Nombre correcto de la relación
                'detalles.devolucionesAlmacenes.almacen'
            ]);

            // Disparar evento para notificaciones WebSocket
            event(new DevolucionEventoRegistrada($devolución));

            return response()->json([
                'success' => true,
                'data' => $devolución,
                'message' => 'Devolución registrada exitosamente',
            ], 201);
        } catch (\Exception $e) {
            Log::error('❌ Error registrando devolución de evento', [
                'error' => $e->getMessage(),
                'prestamo_id' => $prestamo->id,
            ]);
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * POST /api/prestamos-evento/{prestamo}/anular
     * Anular préstamo a evento
     */
    public function anularPrestamo(Request $request, PrestamoEvento $prestamo): JsonResponse
    {
        try {
            Log::info('📝 Anulando préstamo a evento', [
                'prestamo_id' => $prestamo->id,
            ]);

            $validated = $request->validate([
                'razon_anulacion' => 'nullable|string|max:500',
            ]);

            // Anular préstamo
            $prestamoAnulado = $this->prestamoService->anularPrestamo(
                $prestamo->id,
                $validated['razon_anulacion'] ?? null
            );

            if (!$prestamoAnulado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Error anulando préstamo',
                ], 500);
            }

            Log::info('✅ Préstamo a evento anulado correctamente', [
                'prestamo_id' => $prestamoAnulado->id,
            ]);

            // Disparar evento para notificaciones WebSocket
            event(new PrestamoEventoAnulado($prestamoAnulado, $validated['razon_anulacion'] ?? null));

            return response()->json([
                'success' => true,
                'data' => $prestamoAnulado->load(['detalles.prestable', 'chofer']),
                'message' => 'Préstamo anulado exitosamente',
            ], 200);
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('⚠️ Validación fallida al anular préstamo', [
                'errores' => $e->errors()
            ]);
            return response()->json([
                'success' => false,
                'message' => 'Datos inválidos',
                'errores' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('❌ Error anulando préstamo a evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * POST /api/prestamos-evento/{prestamo}/devoluciones/{devolucion}/anular
     * Anular una devolución de evento
     */
    public function anularDevolucion(Request $request, PrestamoEvento $prestamo, \App\Models\DevolucionEvento $devolucion): JsonResponse
    {
        try {
            Log::info('📝 Anulando devolución de evento', [
                'prestamo_id' => $prestamo->id,
                'devolucion_id' => $devolucion->id,
            ]);

            $validated = $request->validate([
                'razon_anulacion' => 'required|string|min:10|max:500',
            ]);

            // Al anular el préstamo ya se ajustó el stock de lo pendiente
            if ($prestamo->estado === 'CANCELADO') {
                return response()->json([
                    'success' => false,
                    'message' => 'El préstamo ya está anulado; no se pueden anular sus devoluciones',
                ], 422);
            }

            // Anular devolución
            $devolucionAnulada = $this->prestamoService->anularDevolucion(
                $prestamo->id,
                $devolucion->id,
                $validated['razon_anulacion']
            );

            if (!$devolucionAnulada) {
                return response()->json([
                    'success' => false,
                    'message' => 'Error anulando devolución',
                ], 500);
            }

            Log::info('✅ Devolución de evento anulada correctamente', [
                'prestamo_id' => $prestamo->id,
                'devolucion_id' => $devolucionAnulada->id,
            ]);

            // Disparar evento para notificaciones WebSocket
            event(new DevolucionEventoAnulada($devolucionAnulada, $validated['razon_anulacion']));

            return response()->json([
                'success' => true,
                'data' => $devolucionAnulada->load(['detalles.prestamoEventoDetalle.prestable', 'creador', 'anulador']),
                'message' => 'Devolución anulada exitosamente',
            ], 200);
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('⚠️ Validación fallida al anular devolución', [
                'errores' => $e->errors()
            ]);
            return response()->json([
                'success' => false,
                'message' => 'Datos inválidos',
                'errores' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('❌ Error anulando devolución evento', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * GET /prestamos/eventos/{prestamo}/imprimir
     * Imprimir préstamo a evento
     */
    public function imprimir(PrestamoEvento $prestamo, Request $request)
    {
        try {
            $formato = $request->input('formato', 'A4');      // A4 | TICKET_80
            $accion  = $request->input('accion', 'download'); // download | stream

            // Cargar relaciones necesarias para la impresión
            // ✅ NO cargar 'venta' - usar accessor getVentaAttribute() que devuelve ventas->first()
            $prestamo->load([
                'detalles.prestable',
                'detalles.prestable.condiciones',
                // ✅ CORREGIDO: Cargar almacenes con sus datos completos
                'detalles.almacenes.almacen',
                // ✅ FILTRO: Devoluciones de detalles solo NO anuladas (ANULADA, no ANULADO)
                'detalles.devoluciones' => fn($q) => $q->whereHas('devolucion', fn($subQ) => $subQ->whereNotIn('estado', ['ANULADA', 'CANCELADA'])),
                'cliente',
                'chofer',
                'almacen',
                'ventas', // ✅ Relación many-to-many
                // ✅ FILTRO: Solo devoluciones VÁLIDAS (no ANULADA, no CANCELADA)
                'devoluciones' => fn($q) => $q->whereNotIn('estado', ['ANULADA', 'CANCELADA'])->orderByDesc('fecha_devolucion'),
                'devoluciones.detalles.prestamoEventoDetalle.prestable',
                'devoluciones.detalles.devolucionesAlmacenes.almacen',
                // ✅ NUEVO: Cargar ubicacion con localidad para impresión
                'ubicacion' => fn($q) => $q->with(['direccionCliente.localidad', 'localidad']),
                'ubicaciones' => fn($q) => $q->with(['direccionCliente.localidad', 'localidad']),
            ]);

            // ✅ DEBUG: Mostrar información del préstamo
            \Log::info('📋 [PrestamoEventoController::imprimir] Datos a imprimir', [
                'prestamo_id' => $prestamo->id,
                'cliente' => $prestamo->cliente->nombre ?? 'N/A',
                'estado' => $prestamo->estado,
                'cantidad_detalles' => $prestamo->detalles->count(),
                'devoluciones_validas' => $prestamo->devoluciones->count(),
                'detalles' => $prestamo->detalles->map(function($det) {
                    return [
                        'prestable' => $det->prestable->nombre ?? 'N/A',
                        'cantidad_prestada' => $det->cantidad_prestada,
                        'cantidad_devuelta_validas' => $det->devoluciones->sum('cantidad_devuelta'),
                        'cantidad_dañada_validas' => $det->devoluciones->sum('cantidad_dañada_total'),
                        'total_devolucion_detalles' => $det->devoluciones->count(),
                    ];
                })->toArray(),
            ]);

            // Generar PDF usando el tipo de documento "prestamo_evento"
            $pdf = $this->impresionService->generarPDF('prestamo_evento', $prestamo, $formato);

            $nombreArchivo = "prestamo_evento_{$prestamo->id}_{$formato}.pdf";

            return $accion === 'stream'
                ? $pdf->stream($nombreArchivo)
                : $pdf->download($nombreArchivo);
        } catch (\Exception $e) {
            Log::error('❌ Error generando PDF de préstamo evento', [
                'prestamo_id' => $prestamo->id,
                'error' => $e->getMessage(),
            ]);

            // Si es una llamada API, retornar JSON
            if (request()->wantsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Error al generar PDF: ' . $e->getMessage(),
                ], 500);
            }

            // Si es web, retornar redirección
            return back()->with('error', 'Error al generar PDF: ' . $e->getMessage());
        }
    }

    /**
     * GET /prestamos/eventos/devoluciones/{devolucion}/imprimir
     * Imprimir devolución de evento
     */
    public function imprimirDevolucion(\App\Models\DevolucionEvento $devolucion, Request $request)
    {
        $formato = $request->input('formato', 'A4');      // A4 | TICKET_80
        $accion  = $request->input('accion', 'download'); // download | stream

        // Cargar relaciones necesarias para la impresión
        $devolucion->load([
            'prestamoEvento.cliente',
            'prestamoEvento.almacen',
            'prestamoEvento.ventas',
            'prestamoEvento.chofer',
            'prestamoEvento.detalles.prestable',
            'detalles.prestamoEventoDetalle.prestable',
        ]);

        // Generar PDF usando el tipo de documento "devolucion_evento"
        $pdf = $this->impresionService->generarPDF('devolucion_evento', $devolucion, $formato);

        $nombreArchivo = "devolucion_evento_{$devolucion->id}_{$formato}.pdf";

        return $accion === 'stream'
            ? $pdf->stream($nombreArchivo)
            : $pdf->download($nombreArchivo);
    }
}
