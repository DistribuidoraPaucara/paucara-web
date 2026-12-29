<?php
namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Empresa;
use App\Models\Entrega;
use App\Models\EstadoLogistica;
use App\Models\Localidad;
use App\Models\Proforma;
use App\Models\User;
use App\Services\Logistica\AgrupadorCercania;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class LogisticaController extends Controller
{
    /** Paradas que acepta Google en un recorrido (igual que MAX_PARADAS en Recorrido.tsx) */
    private const MAX_PARADAS = 25;

    /**
     * Dashboard principal de logística
     */
    public function dashboard()
    {
        $user = auth()->user();

        // ✅ NUEVO 2026-03-06: Log para verificar parámetros de entrada
        Log::info('LogisticaController::dashboard - Parámetros recibidos:', [
            'fecha_entrega_solicitada_desde' => request('fecha_entrega_solicitada_desde'),
            'fecha_entrega_solicitada_hasta' => request('fecha_entrega_solicitada_hasta'),
            'todos_los_params'               => request()->query(),
        ]);

        // proformas recientes con paginación y filtros
        // Mostrar TODAS las proformas, no solo APP_EXTERNA
        // ✅ ACTUALIZADO: Cargar roles del usuarioCreador
        // ✅ NUEVO: Cargar venta asociada cuando proforma está convertida
        $query = Proforma::with(['cliente.localidad', 'usuarioCreador.roles', 'usuarioAprobador', 'estadoLogistica', 'direccionSolicitada.localidad', 'venta']);

        // Aplicar filtros desde query params - default a PENDIENTE y APROBADA
        if (request('estado') === 'ABIERTAS') {
            // Abiertas = borrador, pendiente y aprobada (las que cuenta el panorama)
            $query->whereIn('estado_proforma_id', array_filter([
                Proforma::obtenerIdEstado('BORRADOR', 'proforma'),
                Proforma::obtenerIdEstado('PENDIENTE', 'proforma'),
                Proforma::obtenerIdEstado('APROBADA', 'proforma'),
            ]));
        } elseif (request()->has('estado')) {
            if (request('estado') !== 'TODOS') {
                // Filtro específico solicitado
                $estadoCodigo = request('estado');
                $estadoId     = Proforma::obtenerIdEstado($estadoCodigo, 'proforma');
                if ($estadoId) {
                    $query->where('estado_proforma_id', $estadoId);
                }
            }
            // Si estado === 'TODOS', no aplicar filtro (mostrar todos)
        } else {
            // Default: mostrar BORRADOR, PENDIENTE y APROBADA si no se proporciona filtro de estado
            $estadoBorradorId  = Proforma::obtenerIdEstado('BORRADOR', 'proforma');
            $estadoPendienteId = Proforma::obtenerIdEstado('PENDIENTE', 'proforma');
            $estadoAprobadaId  = Proforma::obtenerIdEstado('APROBADA', 'proforma');
            $estadoIds         = array_filter([$estadoBorradorId, $estadoPendienteId, $estadoAprobadaId]);
            if (! empty($estadoIds)) {
                $query->whereIn('estado_proforma_id', $estadoIds);
            }
        }

        // ✅ Búsqueda case-insensitive: ID, número, cliente, CI, teléfono, código_cliente, preventista
        if (request()->has('search') && request('search') !== '') {
            $search = strtolower(request('search'));
            $query->where(function ($q) use ($search) {
                // Búsqueda en ID (solo si es numérico)
                if (is_numeric($search)) {
                    $q->where('id', (int) $search);
                }
                // Búsqueda en número de proforma
                $q->orWhereRaw('LOWER(numero) like ?', ["%{$search}%"])
                // Búsqueda en cliente (nombre, CI, teléfono, código_cliente)
                    ->orWhereHas('cliente', function ($clienteQuery) use ($search) {
                        $clienteQuery->where(function ($innerQuery) use ($search) {
                            $innerQuery->whereRaw('LOWER(nombre) like ?', ["%{$search}%"])
                                ->orWhereRaw('LOWER(nit) like ?', ["%{$search}%"])
                                ->orWhereRaw('LOWER(telefono) like ?', ["%{$search}%"])
                                ->orWhereRaw('LOWER(codigo_cliente) like ?', ["%{$search}%"]);
                        });
                    })
                // Búsqueda en preventista (usuario que creó la proforma)
                    ->orWhereHas('usuarioCreador', function ($preventistaQuery) use ($search) {
                        $preventistaQuery->whereRaw('LOWER(name) like ?', ["%{$search}%"]);
                    });
            });
        }

        // ✅ Filtro por localidad (primero busca en direccionSolicitada, fallback a cliente)
        if (request()->has('localidad_id') && request('localidad_id') !== '' && request('localidad_id') !== '0') {
            $localidadId = request('localidad_id');
            $query->where(function ($q) use ($localidadId) {
                // Buscar en direccionSolicitada.localidad_id
                $q->whereHas('direccionSolicitada', function ($dirQuery) use ($localidadId) {
                    $dirQuery->where('localidad_id', $localidadId);
                })
                // O fallback a cliente.localidad_id si no tiene dirección solicitada
                    ->orWhereDoesntHave('direccionSolicitada')
                    ->whereHas('cliente', function ($clienteQuery) use ($localidadId) {
                        $clienteQuery->where('localidad_id', $localidadId);
                    });
            });
        }

        // ✅ Filtro por tipo de entrega (DELIVERY/PICKUP)
        if (request()->has('tipo_entrega') && request('tipo_entrega') !== '' && request('tipo_entrega') !== 'TODOS') {
            $query->where('tipo_entrega', request('tipo_entrega'));
        }

        // ✅ Filtro por política de pago
        if (request()->has('politica_pago') && request('politica_pago') !== '' && request('politica_pago') !== 'TODOS') {
            $query->where('politica_pago', request('politica_pago'));
        }

        // ✅ Filtro por estado logístico
        if (request()->has('estado_logistica_id') && request('estado_logistica_id') !== '' && request('estado_logistica_id') !== '0') {
            $estadoId = request('estado_logistica_id');
            \Log::info('🔍 [LogisticaController] Filtrando por estado_logistica_id', [
                'estado_logistica_id_recibido' => $estadoId,
                'buscando_en_columna' => 'estado_proforma_id',
                'total_proformas_antes_filtro' => $query->count(),
            ]);

            $query->where('estado_proforma_id', $estadoId);

            \Log::info('📊 [LogisticaController] Resultado después del filtro', [
                'estado_logistica_id' => $estadoId,
                'total_proformas_encontradas' => $query->count(),
            ]);
        }

        // ✅ Filtro por coordinación completada
        if (request()->has('coordinacion_completada') && request('coordinacion_completada') !== '' && request('coordinacion_completada') !== 'TODOS') {
            $valor = request('coordinacion_completada') === 'true' ? 1 : 0;
            $query->where('coordinacion_completada', $valor);
        }

        // ✅ Filtro por usuario aprobador
        if (request()->has('usuario_aprobador_id') && request('usuario_aprobador_id') !== '' && request('usuario_aprobador_id') !== '0') {
            $query->where('usuario_aprobador_id', request('usuario_aprobador_id'));
        }

        // ✅ Filtro por fecha de vencimiento (desde/hasta)
        if (request()->has('fecha_vencimiento_desde') && request('fecha_vencimiento_desde') !== '') {
            $query->where('fecha_vencimiento', '>=', request('fecha_vencimiento_desde'));
        }

        if (request()->has('fecha_vencimiento_hasta') && request('fecha_vencimiento_hasta') !== '') {
            $query->where('fecha_vencimiento', '<=', request('fecha_vencimiento_hasta') . ' 23:59:59');
        }

        // ✅ Filtro por fecha de creación (desde/hasta)
        if (request()->has('fecha_creacion_desde') && request('fecha_creacion_desde') !== '') {
            $query->where('created_at', '>=', request('fecha_creacion_desde'));
        }

        if (request()->has('fecha_creacion_hasta') && request('fecha_creacion_hasta') !== '') {
            $query->where('created_at', '<=', request('fecha_creacion_hasta') . ' 23:59:59');
        }

        // ✅ Filtro por fecha de entrega solicitada (desde/hasta)
        // ✅ MEJORADO 2026-03-06: Asegurar que se filtra por fecha completa (00:00:00 a 23:59:59)
        // ✅ NUEVO: Al abrir el dashboard sin filtros, usar default: ayer-hoy.
        // Si el usuario ya está aplicando búsqueda u otros filtros, no forzar el rango de fechas.
        $fechaEntregaSolicitadaDesde = null;
        $fechaEntregaSolicitadaHasta = null;

        $tieneFechaDesde = request()->filled('fecha_entrega_solicitada_desde');
        $tieneFechaHasta = request()->filled('fecha_entrega_solicitada_hasta');
        $tieneFechaExplicita = $tieneFechaDesde || $tieneFechaHasta;

        $estadoExplicito = request()->filled('estado')
            && request('estado') !== ''
            && request('estado') !== 'TODOS'
            && request('estado') !== 'PENDIENTE';

        $tieneBusquedaOFilros = request()->filled('search')
            || $estadoExplicito
            || request()->hasAny([
                'todas_fechas',
                'localidad_id',
                'tipo_entrega',
                'politica_pago',
                'estado_logistica_id',
                'coordinacion_completada',
                'usuario_aprobador_id',
                'solo_vencidas',
                'fecha_vencimiento_desde',
                'fecha_vencimiento_hasta',
                'fecha_creacion_desde',
                'fecha_creacion_hasta',
                'hora_entrega_solicitada_desde',
                'hora_entrega_solicitada_hasta',
            ]);

        if ($tieneFechaExplicita) {
            if ($tieneFechaDesde) {
                $fechaEntregaSolicitadaDesde = request('fecha_entrega_solicitada_desde');
                if (strlen($fechaEntregaSolicitadaDesde) === 10) {
                    $fechaEntregaSolicitadaDesde .= ' 00:00:00';
                }
                $query->where('fecha_entrega_solicitada', '>=', $fechaEntregaSolicitadaDesde);
            }

            if ($tieneFechaHasta) {
                $fechaEntregaSolicitadaHasta = request('fecha_entrega_solicitada_hasta');
                if (strlen($fechaEntregaSolicitadaHasta) === 10) {
                    $fechaEntregaSolicitadaHasta .= ' 23:59:59';
                }
                $query->where('fecha_entrega_solicitada', '<=', $fechaEntregaSolicitadaHasta);
            }

            Log::info('LogisticaController::dashboard - Aplicando filtro de fecha explícito', [
                'fecha_desde' => $fechaEntregaSolicitadaDesde,
                'fecha_hasta' => $fechaEntregaSolicitadaHasta,
            ]);
        } elseif (! $tieneBusquedaOFilros) {
            $today = now();
            $fechaEntregaSolicitadaDesde = $today->copy()->startOfDay()->format('Y-m-d H:i:s');
            $fechaEntregaSolicitadaHasta = $today->copy()->endOfDay()->format('Y-m-d H:i:s');

            Log::info('LogisticaController::dashboard - SIN filtros explícitos, aplicando default (SOLO HOY)', [
                'fecha_desde' => $fechaEntregaSolicitadaDesde,
                'fecha_hasta' => $fechaEntregaSolicitadaHasta,
            ]);

            $query->where('fecha_entrega_solicitada', '>=', $fechaEntregaSolicitadaDesde);
            $query->where('fecha_entrega_solicitada', '<=', $fechaEntregaSolicitadaHasta);
        } else {
            Log::info('LogisticaController::dashboard - Búsqueda/filros activos, omitiendo rango de fechas por defecto', [
                'search' => request('search'),
                'estado' => request('estado'),
            ]);
        }

        Log::info('LogisticaController::dashboard - Resumen después de filtros de fecha', [
            'fecha_desde'           => $fechaEntregaSolicitadaDesde,
            'fecha_hasta'           => $fechaEntregaSolicitadaHasta,
            'proformas_encontradas' => $query->count(),
            'sql_query'             => $query->toSql(),
        ]);

        // ✅ Filtro por hora de entrega solicitada (desde/hasta)
        $horaDesde = request('hora_entrega_solicitada_desde');
        $horaHasta = request('hora_entrega_solicitada_hasta');

        if ($horaDesde && $horaDesde !== '') {
            // Si desde y hasta son iguales (hora específica), buscar el rango completo de esa hora
            if ($horaDesde === $horaHasta) {
                $horaFin = substr($horaDesde, 0, 5) . ':59'; // Ejemplo: 10:00 → 10:59
                $query->whereBetween('hora_entrega_solicitada', [$horaDesde, $horaFin]);
            } else {
                // Si son diferentes, buscar rango normal
                $query->where('hora_entrega_solicitada', '>=', $horaDesde);
            }
        }

        if ($horaHasta && $horaHasta !== '' && $horaDesde !== $horaHasta) {
            // Solo aplicar "hasta" si es diferente de "desde"
            $query->where('hora_entrega_solicitada', '<=', $horaHasta);
        }

        if (request()->has('solo_vencidas') && request('solo_vencidas') === 'true') {
            // ID 3 = RECHAZADA, ID 4 = CONVERTIDA
            $query->where('fecha_vencimiento', '<', now())
                ->whereNotIn('estado_proforma_id', [3, 4]);
        }

        // ✅ ACTUALIZADO 2026-03-06: Ordenar por fecha_entrega_solicitada para priorizar las más urgentes
        // orden=cercania: primero las más cercanas al almacén; orden=grupos: juntas las cercanas entre sí
        $grupos = [];
        if (request('orden') === 'cercania') {
            $this->ordenarPorCercania($query);
        } elseif (request('orden') === 'grupos') {
            $grupos = $this->ordenarPorGrupos($query);
        }
        $consultaGrupos = clone $query;

        $proformasPaginated = $query
            ->orderBy('fecha_entrega_solicitada', 'asc')  // ✅ Entrega más próxima primero
            ->orderBy('id', 'desc')  // Secondary: ID descendente como tiebreaker
            ->paginate(15); // 15 por página

        $proformasRecientes = [
            'data'         => $proformasPaginated->map(function ($proforma) use ($grupos) {
                return [
                    'id'                              => $proforma->id,
                    'numero'                          => $proforma->numero,
                    'cliente_nombre'                  => $proforma->cliente->nombre ?? 'N/A',
                    'localidad_id'                    => $proforma->direccionSolicitada?->localidad_id ?? $proforma->cliente->localidad_id,
                    'localidad_nombre'                => $proforma->direccionSolicitada?->localidad->nombre ?? $proforma->cliente->localidad->nombre ?? 'N/A',
                    'total'                           => $proforma->subtotal,
                    'fecha'                           => $proforma->fecha,
                    'estado'                          => $proforma->estado,
                    'canal_origen'                    => $proforma->canal_origen,
                    'usuario_creador_nombre'          => $proforma->usuarioCreador->name ?? 'Sistema',
                    // ✅ ACTUALIZADO: Devolver TODOS los roles (no solo el primero)
                    'usuario_creador_roles'           => $proforma->usuarioCreador && $proforma->usuarioCreador->roles->isNotEmpty()
                        ? $proforma->usuarioCreador->roles->pluck('name')->toArray()
                        : [],
                    // ✅ NUEVO: Booleano indicando si es preventista (case-insensitive)
                    'usuario_creador_es_preventista'  => $proforma->usuarioCreador && $proforma->usuarioCreador->roles->isNotEmpty()
                        ? $proforma->usuarioCreador->roles->pluck('name')->map(fn($rol) => strtolower($rol))->contains('preventista')
                        : false,
                    'usuario_aprobador_nombre'        => $proforma->usuarioAprobador->name ?? 'N/A',
                    'fecha_vencimiento'               => $proforma->fecha_vencimiento,
                    // ✅ Nuevos campos de filtro
                    'tipo_entrega'                    => $proforma->tipo_entrega ?? 'N/A',
                    'politica_pago'                   => $proforma->politica_pago ?? 'N/A',
                    // ✅ ACTUALIZADO: Devolver objeto completo estado_logistica con icono, nombre, código, color
                    'estado_logistica'                => $proforma->estadoLogistica ? [
                        'id'     => $proforma->estadoLogistica->id,
                        'codigo' => $proforma->estadoLogistica->codigo,
                        'nombre' => $proforma->estadoLogistica->nombre,
                        'color'  => $proforma->estadoLogistica->color,
                        'icono'  => $proforma->estadoLogistica->icono,
                    ] : null,
                    'estado_logistica_id'             => $proforma->estado_proforma_id,
                    // Solo con orden=grupos: a qué grupo pertenece (null = sin punto en el mapa o recojo en tienda)
                    'grupo'                           => $proforma->tipo_entrega !== 'PICKUP'
                        ? ($grupos[$proforma->direccion_entrega_solicitada_id] ?? null)
                        : null,
                    // Solo al ordenar por cercanía: km en línea recta desde el almacén
                    'distancia_km'                    => $proforma->distancia_km !== null ? round((float) $proforma->distancia_km, 1) : null,
                    'coordinacion_completada'         => (bool) $proforma->coordinacion_completada,
                    // Datos de solicitud
                    'fecha_entrega_solicitada'        => $proforma->fecha_entrega_solicitada,
                    'hora_entrega_solicitada'         => $proforma->hora_entrega_solicitada,
                    'hora_entrega_solicitada_fin'     => $proforma->hora_entrega_solicitada_fin,
                    'direccion_entrega_solicitada_id' => $proforma->direccion_entrega_solicitada_id,
                    'direccionSolicitada'             => $proforma->direccionSolicitada ? [
                        'id'         => $proforma->direccionSolicitada->id,
                        'direccion'  => $proforma->direccionSolicitada->direccion,
                        'latitud'    => $proforma->direccionSolicitada->latitud,
                        'longitud'   => $proforma->direccionSolicitada->longitud,
                        'referencia' => $proforma->direccionSolicitada->referencia,
                        'localidad'  => $proforma->direccionSolicitada->localidad ? [
                            'id'     => $proforma->direccionSolicitada->localidad->id,
                            'nombre' => $proforma->direccionSolicitada->localidad->nombre,
                        ] : null,
                    ] : null,
                    // ✅ NUEVO: Timestamps para mostrar fechas de creación y actualización
                    'created_at'                      => $proforma->created_at,
                    'updated_at'                      => $proforma->updated_at,
                    // ✅ NUEVO: Información de la venta si la proforma fue convertida
                    'venta_id'                        => $proforma->venta?->id,
                    'venta_numero'                    => $proforma->venta?->numero,
                ];
            }),
            'current_page' => $proformasPaginated->currentPage(),
            'last_page'    => $proformasPaginated->lastPage(),
            'per_page'     => $proformasPaginated->perPage(),
            'total'        => $proformasPaginated->total(),
            'from'         => $proformasPaginated->firstItem(),
            'to'           => $proformasPaginated->lastItem(),
            'recorridos'   => $this->recorridosDeGrupos($consultaGrupos, $grupos, $proformasPaginated->getCollection()),
        ];

        // ✅ Obtener lista de localidades para el filtro
        $localidades = Localidad::select('id', 'nombre')
            ->orderBy('nombre', 'asc')
            ->get()
            ->map(function ($localidad) {
                return [
                    'id'     => $localidad->id,
                    'nombre' => $localidad->nombre,
                ];
            });

        // ✅ Obtener usuarios aprobadores (que hayan aprobado proformas)
        $usuariosAprobadores = User::whereIn('id', function ($query) {
            $query->select('usuario_aprobador_id')
                ->from('proformas')
                ->whereNotNull('usuario_aprobador_id')
                ->distinct();
        })
            ->select('id', 'name')
            ->orderBy('name', 'asc')
            ->get()
            ->map(function ($user) {
                return [
                    'id'   => $user->id,
                    'name' => $user->name,
                ];
            });

        // ✅ Obtener estados logísticos disponibles
        $estadosLogistica = EstadoLogistica::whereIn('id', function ($query) {
            $query->select('estado_proforma_id')
                ->from('proformas')
                ->whereNotNull('estado_proforma_id')
                ->distinct();
        })
            ->select('id', 'nombre', 'codigo')
            ->orderBy('nombre', 'asc')
            ->get()
            ->map(function ($estado) {
                return [
                    'id'     => $estado->id,
                    'nombre' => $estado->nombre,
                    'codigo' => $estado->codigo,
                ];
            });

        return Inertia::render('logistica/dashboard', [
            'proformasRecientes'  => $proformasRecientes,
            'localidades'         => $localidades,
            'usuariosAprobadores' => $usuariosAprobadores,
            'estadosLogistica'    => $estadosLogistica,
            'panorama'            => $this->panoramaProformas(),
            'auth' => [
                'user' => $user,
                'roles' => $user->roles->pluck('name')->toArray(),
                // Sin esto, este 'auth' reemplaza al compartido y la barra superior oculta Nueva venta / Caja
                'permissions' => $user->getAllPermissions()->pluck('name')->toArray(),
            ],
        ]);
    }

    /**
     * Ordena por distancia en línea recta desde el almacén.
     * Los recojos en tienda y las direcciones sin punto en el mapa quedan al final.
     */
    private function ordenarPorCercania(\Illuminate\Database\Eloquent\Builder $query): void
    {
        if ($this->agregarDistancia($query)) {
            $query->orderByRaw('distancia_km ASC NULLS LAST');
        }
    }

    /**
     * Junta las proformas cuyas direcciones están cerca entre sí y ordena los grupos como un
     * recorrido desde el almacén. Se calcula sobre todo lo filtrado, no solo la página visible.
     *
     * @return array<int, array{numero: int, cantidad: int, lugares: int, localidad: string|null}> por id de dirección
     */
    private function ordenarPorGrupos(\Illuminate\Database\Eloquent\Builder $query): array
    {
        $cantidades = (clone $query)->toBase()
            ->whereNotNull('direccion_entrega_solicitada_id')
            ->whereRaw("COALESCE(tipo_entrega, '') <> 'PICKUP'")
            ->selectRaw('direccion_entrega_solicitada_id as direccion_id, COUNT(*) as cantidad')
            ->groupBy('direccion_entrega_solicitada_id')
            ->pluck('cantidad', 'direccion_id');

        if (! $this->agregarDistancia($query)) {
            return [];
        }

        $direcciones = DB::table('direcciones_cliente as d')
            ->leftJoin('localidades as l', 'l.id', '=', 'd.localidad_id')
            ->whereIn('d.id', $cantidades->keys())
            ->whereNotNull('d.latitud')
            ->whereNotNull('d.longitud')
            ->where('d.latitud', '<>', 0)
            ->orderBy('d.id')
            ->get(['d.id', 'd.latitud', 'd.longitud', 'l.nombre as localidad'])
            ->keyBy('id');

        $empresa = Empresa::principal();
        $grupos  = (new AgrupadorCercania)->agrupar(
            $direcciones->map(fn ($d) => ['lat' => (float) $d->latitud, 'lng' => (float) $d->longitud])->all(),
            (float) $empresa->latitud,
            (float) $empresa->longitud
        );

        $porDireccion = [];
        foreach ($grupos as $i => $ids) {
            // El grupo lleva el nombre de la localidad que más se repite en sus proformas
            $localidades = [];
            foreach ($ids as $id) {
                if ($nombre = $direcciones[$id]->localidad) {
                    $localidades[$nombre] = ($localidades[$nombre] ?? 0) + $cantidades[$id];
                }
            }
            arsort($localidades);
            $grupo = [
                'numero'    => $i + 1,
                'cantidad'  => (int) $cantidades->only($ids)->sum(),
                'lugares'   => $direcciones->only($ids)->unique(fn ($d) => (float) $d->latitud . ',' . (float) $d->longitud)->count(),
                'localidad' => array_key_first($localidades),
            ];
            foreach ($ids as $id) {
                $porDireccion[$id] = $grupo;
            }
        }

        if ($porDireccion !== []) {
            $query->orderByRaw(
                "CASE WHEN COALESCE(proformas.tipo_entrega, '') <> 'PICKUP'"
                . ' THEN array_position(?::bigint[], proformas.direccion_entrega_solicitada_id::bigint) END ASC NULLS LAST',
                ['{' . implode(',', array_keys($porDireccion)) . '}']
            );
        }

        return $porDireccion;
    }

    /**
     * Puntos de cada grupo visible, completos aunque el grupo siga en otra página, para dibujar su recorrido.
     * Sin las rechazadas (no hay que visitarlas) ni los grupos que superan las paradas que acepta Google.
     *
     * @param  array<int, array{numero: int, lugares: int}>  $grupos  por id de dirección
     * @return array<int, array<int, array<string, mixed>>> por número de grupo
     */
    private function recorridosDeGrupos(\Illuminate\Database\Eloquent\Builder $query, array $grupos, \Illuminate\Support\Collection $visibles): array
    {
        $numeros = $visibles
            ->reject(fn ($p) => $p->tipo_entrega === 'PICKUP')
            ->map(fn ($p) => $grupos[$p->direccion_entrega_solicitada_id]['numero'] ?? null)
            ->filter()->unique()->all();
        $direcciones = array_keys(array_filter(
            $grupos,
            fn ($g) => $g['lugares'] <= self::MAX_PARADAS && in_array($g['numero'], $numeros, true)
        ));
        if ($direcciones === []) {
            return [];
        }

        return $query->setEagerLoads([])
            ->with(['cliente:id,nombre,telefono', 'direccionSolicitada:id,direccion,latitud,longitud'])
            ->whereIn('direccion_entrega_solicitada_id', $direcciones)
            ->whereRaw("COALESCE(tipo_entrega, '') <> 'PICKUP'")
            ->where('estado_proforma_id', '<>', Proforma::obtenerIdEstado('RECHAZADA', 'proforma') ?? 0)
            ->orderBy('fecha_entrega_solicitada')
            ->orderByDesc('id')
            ->get()
            ->groupBy(fn ($p) => $grupos[$p->direccion_entrega_solicitada_id]['numero'])
            ->map(fn ($lista) => $lista->map(fn ($p) => [
                'id'        => $p->id,
                'numero'    => $p->numero,
                'cliente'   => $p->cliente->nombre ?? 'N/A',
                'telefono'  => $p->cliente->telefono ?? null,
                'direccion' => $p->direccionSolicitada->direccion,
                'latitud'   => (float) $p->direccionSolicitada->latitud,
                'longitud'  => (float) $p->direccionSolicitada->longitud,
            ])->values()->all())
            ->all();
    }

    /** Agrega distancia_km; devuelve false si la empresa no tiene su punto en el mapa */
    private function agregarDistancia(\Illuminate\Database\Eloquent\Builder $query): bool
    {
        $empresa = Empresa::principal();
        if ($empresa?->latitud === null || $empresa?->longitud === null) {
            return false;
        }

        $distancia = DB::table('direcciones_cliente as d')
            ->selectRaw(
                '6371 * 2 * ASIN(LEAST(1, SQRT('
                . 'POWER(SIN(RADIANS(d.latitud::float8 - ?) / 2), 2)'
                . ' + COS(RADIANS(?)) * COS(RADIANS(d.latitud::float8)) * POWER(SIN(RADIANS(d.longitud::float8 - ?) / 2), 2))))',
                [(float) $empresa->latitud, (float) $empresa->latitud, (float) $empresa->longitud]
            )
            ->whereColumn('d.id', 'proformas.direccion_entrega_solicitada_id')
            ->whereRaw("COALESCE(proformas.tipo_entrega, '') <> 'PICKUP'")
            ->where('d.latitud', '<>', 0);

        $query->select('proformas.*')
            ->selectSub($distancia, 'distancia_km');

        return true;
    }

    /**
     * Panorama de proformas abiertas (borrador, pendiente, aprobada), independiente de los filtros de la tabla:
     * totales, vencidas, entregas de hoy / atrasadas y proformas recibidas por día (últimos 14 días).
     */
    private function panoramaProformas(): array
    {
        try {
            $abiertas = array_values(array_filter([
                Proforma::obtenerIdEstado('BORRADOR', 'proforma'),
                Proforma::obtenerIdEstado('PENDIENTE', 'proforma'),
                Proforma::obtenerIdEstado('APROBADA', 'proforma'),
            ]));
            $hoy = now()->startOfDay();
            $base = fn () => Proforma::query()->whereIn('estado_proforma_id', $abiertas);
            $resumen = fn ($q) => ['cantidad' => (int) $q->count(), 'monto' => round((float) $q->sum('total'), 2)];

            // Proformas recibidas por día (últimos 14 días, todos los estados) y cómo terminaron
            $convertida = Proforma::obtenerIdEstado('CONVERTIDA', 'proforma');
            $rechazada = Proforma::obtenerIdEstado('RECHAZADA', 'proforma');
            $desde = $hoy->copy()->subDays(13);
            $porDia = Proforma::query()
                ->where('created_at', '>=', $desde)
                ->selectRaw(
                    'DATE(created_at) as dia, COUNT(*) as cantidad, COALESCE(SUM(total), 0) as monto,'
                    . ' SUM(CASE WHEN estado_proforma_id = ? THEN 1 ELSE 0 END) as convertidas,'
                    . ' SUM(CASE WHEN estado_proforma_id = ? THEN 1 ELSE 0 END) as rechazadas',
                    [$convertida ?? 0, $rechazada ?? 0]
                )
                ->groupByRaw('DATE(created_at)')
                ->get()
                ->keyBy(fn ($r) => substr((string) $r->dia, 0, 10));

            $serie = [];
            for ($d = $desde->copy(); $d->lte($hoy); $d->addDay()) {
                $fila = $porDia->get($d->toDateString());
                $cantidad = (int) ($fila->cantidad ?? 0);
                $convertidas = (int) ($fila->convertidas ?? 0);
                $rechazadas = (int) ($fila->rechazadas ?? 0);
                $serie[] = [
                    'dia' => $d->toDateString(),
                    'cantidad' => $cantidad,
                    'convertidas' => $convertidas,
                    'rechazadas' => $rechazadas,
                    'abiertas' => max(0, $cantidad - $convertidas - $rechazadas),
                    'monto' => round((float) ($fila->monto ?? 0), 2),
                ];
            }

            return [
                'abiertas' => $resumen($base()),
                'vencidas' => $resumen($base()->where('fecha_vencimiento', '<', now())), // mismo criterio que el filtro "Solo vencidas"
                'hoy' => $resumen($base()->whereDate('fecha_entrega_solicitada', $hoy)),
                'atrasadas' => $resumen($base()->whereDate('fecha_entrega_solicitada', '<', $hoy)),
                'serie' => $serie,
            ];
        } catch (\Throwable $e) {
            Log::warning('No se pudo calcular el panorama de proformas', ['error' => $e->getMessage()]);

            return [];
        }
    }

    /**
     * Página de seguimiento de entrega (DEPRECATED)
     * Esta ruta sigue existiendo para compatibilidad pero debería usar /logistica/entregas/{id} en su lugar
     */
    public function seguimiento(Entrega $entrega)
    {
        $entrega->load(['ventas.cliente', 'ubicacionesTracking' => function ($query) {
            $query->orderBy('created_at', 'desc');
        }]);

        $primeraVenta = $entrega->ventas?->first();
        $cliente      = $primeraVenta?->cliente;

        $entregaData = [
            'id'                    => $entrega->id,
            'numero_referencia'     => $primeraVenta?->numero ?? 'N/A',
            'estado'                => $entrega->estado,
            'fecha_programada'      => $entrega->fecha_programada?->format('Y-m-d H:i'),
            'fecha_entrega'         => $entrega->fecha_entrega?->format('Y-m-d H:i'),
            'cliente_nombre'        => $cliente?->nombre ?? 'N/A',
            'historial_ubicaciones' => $entrega->ubicacionesTracking->map(function ($item) {
                return [
                    'fecha'     => $item->created_at->format('Y-m-d H:i'),
                    'latitud'   => $item->latitud,
                    'longitud'  => $item->longitud,
                    'precicion' => $item->presicion,
                ];
            }),
        ];

        return Inertia::render('logistica/seguimiento', [
            'entrega' => $entregaData,
        ]);
    }
}
