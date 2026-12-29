<?php

namespace App\Http\Controllers;

use App\Models\AperturaCaja;
use App\Models\DetalleIngreso;
use App\Models\EstadoDocumento;
use App\Models\Ingreso;
use App\Models\MovimientoCaja;
use App\Models\TipoOperacionCaja;
use App\Models\TipoPago;
use App\Models\User;
use App\Services\ImpresionService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

/**
 * Ingresos manuales de caja: mismo flujo que Egresos, en sentido contrario.
 * Cada línea se cobra en efectivo y/o transferencia/QR; con caja abierta se crea un
 * movimiento_caja POSITIVO por cada medio (ingreso_id para trazabilidad).
 */
class IngresosController extends Controller
{
    /**
     * Tipos que no se registran a mano: los especiales de caja y los que genera el sistema
     * (VENTA y PAGO de cuota/crédito vienen de ventas y cuentas por cobrar; uno manual inflaría el cierre).
     */
    private const TIPOS_EXCLUIDOS = ['APERTURA', 'CIERRE', 'ANULACION', 'VENTA', 'PAGO'];

    public function index(Request $request)
    {
        $filtros = [
            'numero'            => trim((string) $request->input('numero', '')),
            'tipo_operacion_id' => $request->input('tipo_operacion_id'),
            'usuario_id'        => $request->input('usuario_id'),
            'estado'            => $request->input('estado'), // VIGENTE | ANULADO
            'fecha_desde'       => $request->input('fecha_desde'),
            'fecha_hasta'       => $request->input('fecha_hasta'),
        ];

        $idAnulado = EstadoDocumento::where('codigo', 'ANULADO')->value('id');
        $veTodos   = $this->veTodos();
        if (! $veTodos) {
            $filtros['usuario_id'] = null;
        }

        $query = Ingreso::query()
            ->when(! $veTodos, fn ($q) => $q->where('usuario_id', Auth::id()))
            ->when($filtros['numero'] !== '', function ($q) use ($filtros) {
                $q->where(function ($w) use ($filtros) {
                    $w->where('numero', 'ilike', "%{$filtros['numero']}%");
                    if (ctype_digit(ltrim($filtros['numero'], '#'))) {
                        $w->orWhere('id', (int) ltrim($filtros['numero'], '#'));
                    }
                });
            })
            ->when($filtros['tipo_operacion_id'], fn ($q, $v) => $q->where('tipo_operacion_caja_id', $v))
            ->when($filtros['usuario_id'], fn ($q, $v) => $q->where('usuario_id', $v))
            ->when($filtros['estado'] === 'ANULADO', fn ($q) => $q->where('estado_documento_id', $idAnulado))
            ->when($filtros['estado'] === 'VIGENTE', fn ($q) => $q->where('estado_documento_id', '!=', $idAnulado))
            ->when($filtros['fecha_desde'], fn ($q, $v) => $q->whereDate('fecha', '>=', $v))
            ->when($filtros['fecha_hasta'], fn ($q, $v) => $q->whereDate('fecha', '<=', $v));

        // Resumen del conjunto filtrado; los anulados no suman
        $resumen = (clone $query)
            ->selectRaw(
                'COUNT(*) AS cantidad,
                 COALESCE(SUM(CASE WHEN estado_documento_id = ? THEN 0 ELSE total END), 0) AS total,
                 COALESCE(SUM(CASE WHEN estado_documento_id = ? THEN 0 ELSE total_efectivo END), 0) AS efectivo,
                 COALESCE(SUM(CASE WHEN estado_documento_id = ? THEN 0 ELSE total_transferencia END), 0) AS transferencia',
                [$idAnulado ?? 0, $idAnulado ?? 0, $idAnulado ?? 0]
            )
            ->first();

        $ingresos = $query->with(['tipoOperacion:id,codigo,nombre', 'estadoDocumento:id,codigo,nombre', 'usuario:id,name'])
            ->orderByDesc('fecha')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        $tipos_operacion = TipoOperacionCaja::where('activo', true)
            ->where(fn ($q) => $q->where(fn ($e) => $e->where('direccion', 'ENTRADA')->whereNotIn('codigo', self::TIPOS_EXCLUIDOS))
                ->orWhereIn('id', Ingreso::select('tipo_operacion_caja_id')))
            ->orderBy('nombre')
            ->get(['id', 'codigo', 'nombre']);
        $idsUsuarios = Ingreso::distinct()->pluck('usuario_id');
        $usuarios = ! $veTodos ? collect() : User::whereIn('id', $idsUsuarios->all() ?: [0])->orderBy('name')->get(['id', 'name']);

        return Inertia::render('Ingresos/Index', [
            'ingresos'        => $ingresos,
            'tipos_operacion' => $tipos_operacion,
            'usuarios'        => $usuarios,
            'filtros'         => $filtros,
            'resumen'         => [
                'cantidad'      => (int) ($resumen->cantidad ?? 0),
                'total'         => round((float) ($resumen->total ?? 0), 2),
                'efectivo'      => round((float) ($resumen->efectivo ?? 0), 2),
                'transferencia' => round((float) ($resumen->transferencia ?? 0), 2),
            ],
        ]);
    }

    public function create()
    {
        // Todos los tipos de ENTRADA registrados en tipo_operacion_caja (igual que egresos con SALIDA)
        $tipos_operacion = TipoOperacionCaja::where('activo', true)
            ->where('direccion', 'ENTRADA')
            ->whereNotIn('codigo', self::TIPOS_EXCLUIDOS)
            ->orderBy('nombre')
            ->get(['id', 'codigo', 'nombre']);

        $apertura = $this->cajaAbierta();

        return Inertia::render('Ingresos/Create', [
            'tipos_operacion' => $tipos_operacion,
            'caja_abierta'    => $apertura ? [
                'apertura_id' => $apertura->id,
                'caja'        => $apertura->caja?->nombre,
                'desde'       => Carbon::parse($apertura->fecha)->format('d/m H:i'),
            ] : null,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'descripcion'                        => 'nullable|string|max:255',
            'observaciones'                      => 'nullable|string',
            'detalles'                           => 'required|array|min:1',
            'detalles.*.concepto'                => 'required|string|max:255',
            'detalles.*.tipo_operacion_caja_id'  => [
                'required',
                \Illuminate\Validation\Rule::exists('tipo_operacion_caja', 'id')
                    ->where('direccion', 'ENTRADA')
                    ->whereNotIn('codigo', self::TIPOS_EXCLUIDOS),
            ],
            'detalles.*.monto_efectivo'          => 'nullable|numeric|min:0',
            'detalles.*.monto_transferencia'     => 'nullable|numeric|min:0',
        ], [
            'detalles.*.concepto.required'               => 'Escribe un concepto',
            'detalles.*.tipo_operacion_caja_id.required' => 'Elige el tipo',
            'detalles.*.tipo_operacion_caja_id.exists'   => 'Tipo no permitido para ingresos manuales',
        ]);

        $errores = [];
        foreach ($validated['detalles'] as $i => $d) {
            if ((float) ($d['monto_efectivo'] ?? 0) + (float) ($d['monto_transferencia'] ?? 0) <= 0) {
                $errores["detalles.$i.monto_efectivo"] = ['Ingresa un monto'];
            }
        }
        if ($errores) {
            return response()->json(['success' => false, 'message' => 'Hay líneas sin monto', 'errors' => $errores], 422);
        }

        try {
            $ingreso = DB::transaction(function () use ($validated) {
                $efectivoId = TipoPago::where('codigo', 'EFECTIVO')->value('id');
                $transfId   = TipoPago::where('codigo', 'TRANSFERENCIA/QR')->value('id');
                $apertura   = $this->cajaAbierta();

                $totEf = 0.0;
                $totQr = 0.0;
                foreach ($validated['detalles'] as $d) {
                    $totEf += (float) ($d['monto_efectivo'] ?? 0);
                    $totQr += (float) ($d['monto_transferencia'] ?? 0);
                }

                $ingreso = Ingreso::create([
                    'numero'                 => 'TMP-' . uniqid(),
                    'tipo_operacion_caja_id' => $validated['detalles'][0]['tipo_operacion_caja_id'],
                    'estado_documento_id'    => EstadoDocumento::obtenerEstadoAprobado(),
                    'usuario_id'             => Auth::id(),
                    'fecha'                  => today(),
                    'descripcion'            => $validated['descripcion'] ?? null,
                    'total'                  => $totEf + $totQr,
                    'total_efectivo'         => $totEf,
                    'total_transferencia'    => $totQr,
                    'observaciones'          => $validated['observaciones'] ?? null,
                ]);
                $ingreso->update(['numero' => 'INGR' . now()->format('Ymd') . '-' . str_pad((string) $ingreso->id, 4, '0', STR_PAD_LEFT)]);

                foreach ($validated['detalles'] as $d) {
                    $ef = (float) ($d['monto_efectivo'] ?? 0);
                    $qr = (float) ($d['monto_transferencia'] ?? 0);

                    DetalleIngreso::create([
                        'ingreso_id'             => $ingreso->id,
                        'tipo_operacion_caja_id' => $d['tipo_operacion_caja_id'],
                        'concepto'               => $d['concepto'],
                        'monto_efectivo'         => $ef,
                        'monto_transferencia'    => $qr,
                        'subtotal'               => $ef + $qr,
                    ]);

                    if (! $apertura) {
                        continue;
                    }
                    foreach ([[$ef, $efectivoId], [$qr, $transfId]] as [$monto, $tipoPagoId]) {
                        if ($monto > 0 && $tipoPagoId) {
                            MovimientoCaja::create([
                                'caja_id'           => $apertura->caja_id,
                                'user_id'           => Auth::id(),
                                'apertura_caja_id'  => $apertura->id,
                                'fecha'             => now(),
                                'monto'             => $monto, // Positivo: ENTRADA
                                'observaciones'     => "Detalle: {$d['concepto']} (Ingreso #{$ingreso->numero})",
                                'numero_documento'  => $ingreso->numero,
                                'tipo_operacion_id' => $d['tipo_operacion_caja_id'],
                                'tipo_pago_id'      => $tipoPagoId,
                                'ingreso_id'        => $ingreso->id,
                            ]);
                        }
                    }
                }

                if (! $apertura) {
                    Log::warning('[IngresosController::store] Ingreso sin caja abierta: no se crearon movimientos', [
                        'user_id' => Auth::id(), 'ingreso_id' => $ingreso->id,
                    ]);
                }

                \App\Services\BitacoraService::completar($ingreso);

                return $ingreso;
            });

            return response()->json([
                'success'    => true,
                'message'    => 'Ingreso registrado',
                'ingreso_id' => $ingreso->id,
                'numero'     => $ingreso->numero,
                'total'      => $ingreso->total,
            ], 201);
        } catch (\Throwable $e) {
            Log::error('[IngresosController::store] Error al registrar ingreso', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => 'Error al registrar el ingreso: ' . $e->getMessage()], 500);
        }
    }

    public function show(Ingreso $ingreso)
    {
        $this->autorizarVer($ingreso);
        $ingreso->load(['tipoOperacion', 'estadoDocumento', 'usuario', 'detalles.tipoOperacion']);

        $movimientos = MovimientoCaja::with(['tipoPago:id,nombre', 'apertura.caja:id,nombre'])
            ->where('ingreso_id', $ingreso->id)
            ->orderBy('id')
            ->get()
            ->map(fn ($m) => [
                'id'          => $m->id,
                'monto'       => (float) $m->monto,
                'tipo_pago'   => $m->tipoPago?->nombre,
                'caja'        => $m->apertura?->caja?->nombre,
                'apertura_id' => $m->apertura_caja_id,
            ]);

        return Inertia::render('Ingresos/Show', [
            'ingreso'          => $ingreso,
            'movimientos_caja' => $movimientos,
        ]);
    }

    public function anular(Ingreso $ingreso): JsonResponse
    {
        $this->autorizarVer($ingreso);
        if ($ingreso->estadoDocumento?->codigo === 'ANULADO') {
            return response()->json(['success' => false, 'message' => 'El ingreso ya está anulado'], 422);
        }

        $estadoAnulado = EstadoDocumento::where('codigo', 'ANULADO')->value('id');

        DB::transaction(function () use ($ingreso, $estadoAnulado) {
            $ingreso->update(['estado_documento_id' => $estadoAnulado]);
            // Quita el dinero de la caja: se eliminan los movimientos que generó
            MovimientoCaja::where('ingreso_id', $ingreso->id)->delete();
        });

        Log::info('[IngresosController::anular] Ingreso anulado', ['ingreso_id' => $ingreso->id, 'user_id' => Auth::id()]);

        return response()->json(['success' => true, 'message' => 'Ingreso anulado']);
    }

    public function imprimir(Ingreso $ingreso, Request $request)
    {
        $this->autorizarVer($ingreso);
        $formato = $request->input('formato', 'A4');
        $accion  = $request->input('accion', 'download');

        try {
            $servicio = app(ImpresionService::class);
            $generar  = function () use ($servicio, $ingreso, $formato) {
                $ingreso->load(['tipoOperacion', 'estadoDocumento', 'usuario', 'detalles.tipoOperacion']);

                return $servicio->generarPDF('ingreso', $ingreso, $formato);
            };
            $pdf = $generar();

            // Tickets: el alto crece con el contenido, sin bajar del mínimo
            $anchos = ['TICKET_80' => 227, 'TICKET_58' => 164.41];
            if (isset($anchos[$formato])) {
                try {
                    $medicion = $generar();
                    $medicion->setPaper([0, 0, $anchos[$formato], 6000]);
                    $dompdf = $medicion->getDomPDF();
                    $alto   = 0;
                    $dompdf->setCallbacks([[
                        'event' => 'end_frame',
                        'f'     => function ($frame) use (&$alto) {
                            $caja = $frame->get_border_box();
                            if (is_numeric($caja['y']) && is_numeric($caja['h'])) {
                                $alto = max($alto, (float) $caja['y'] + (float) $caja['h']);
                            }
                        },
                    ]]);
                    $dompdf->render();
                    if ($alto > 0) {
                        $pdf->setPaper([0, 0, $anchos[$formato], max(\App\Services\ImpresionService::ALTO_MINIMO_TICKET[$formato], ceil($alto) + 15)]);
                    }
                } catch (\Throwable $e) {
                    Log::warning('No se pudo ajustar el alto del ticket de ingreso', ['error' => $e->getMessage()]);
                }
            }

            $nombre = "ingreso_{$ingreso->numero}_{$formato}.pdf";

            return $accion === 'stream' ? $pdf->stream($nombre) : $pdf->download($nombre);
        } catch (\Throwable $e) {
            Log::error('Error generando PDF de ingreso', ['ingreso_id' => $ingreso->id, 'error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => 'Error al generar PDF: ' . $e->getMessage()], 500);
        }
    }

    /** Sin "ingresos.view-all" (p. ej. cajero) cada usuario solo ve sus propios ingresos. */
    private function veTodos(): bool
    {
        return (bool) Auth::user()?->can('ingresos.view-all');
    }

    private function autorizarVer(Ingreso $ingreso): void
    {
        abort_unless($this->veTodos() || (int) $ingreso->usuario_id === (int) Auth::id(), 403, 'Solo puedes ver tus propios ingresos.');
    }

    private function cajaAbierta(): ?AperturaCaja
    {
        return AperturaCaja::with('caja:id,nombre')
            ->where('user_id', Auth::id())
            ->abiertas()
            ->latest('fecha')
            ->first();
    }
}
