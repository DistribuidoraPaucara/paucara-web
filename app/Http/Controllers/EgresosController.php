<?php

namespace App\Http\Controllers;

use App\Models\Egreso;
use App\Models\Empresa;
use App\Models\TipoOperacionCaja;
use App\Models\TipoPago;
use App\Models\User;
use App\Services\ImpresionService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Log;

class EgresosController extends Controller
{
    /**
     * Mostrar listado de egresos con filtros
     */
    public function index(Request $request)
    {
        $filtros = [
            'numero'            => trim((string) $request->input('numero', '')),
            'tipo_operacion_id' => $request->input('tipo_operacion_id'),
            'usuario_id'        => $request->input('usuario_id'),
            'estado_pago'       => $request->input('estado_pago'),
            'fecha_desde'       => $request->input('fecha_desde'),
            'fecha_hasta'       => $request->input('fecha_hasta'),
        ];

        $veTodos   = $this->veTodos();
        $idAnulado = \App\Models\EstadoDocumento::where('codigo', 'ANULADO')->value('id') ?? 0;
        if (! $veTodos) {
            $filtros['usuario_id'] = null;
        }

        $query = Egreso::query()
            ->when(! $veTodos, fn ($q) => $q->where('usuario_id', auth()->id()))
            // Número (parcial) o folio exacto; agrupado para no anular los demás filtros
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
            // Pagadas / Pendientes no incluyen anulados (al anular, estado_pago pasa a PENDIENTE); "ANULADO" los muestra solos
            ->when($filtros['estado_pago'] === 'ANULADO', fn ($q) => $q->where('estado_documento_id', $idAnulado))
            ->when(in_array($filtros['estado_pago'], ['PAGADA', 'PENDIENTE'], true), fn ($q) => $q
                ->where('estado_pago', $filtros['estado_pago'])
                ->where('estado_documento_id', '!=', $idAnulado))
            ->when($filtros['fecha_desde'], fn ($q, $v) => $q->whereDate('fecha', '>=', $v))
            ->when($filtros['fecha_hasta'], fn ($q, $v) => $q->whereDate('fecha', '<=', $v));

        // Resumen del conjunto filtrado (antes de paginar)
        // Resumen del conjunto filtrado: los anulados no suman en montos
        $resumen = (clone $query)->selectRaw(
            'COUNT(*) AS cantidad,
             COUNT(*) FILTER (WHERE estado_documento_id = ?) AS anulados,
             COALESCE(SUM(total) FILTER (WHERE estado_documento_id <> ?), 0) AS total,
             COALESCE(SUM(monto_pendiente) FILTER (WHERE estado_documento_id <> ?), 0) AS pendiente',
            [$idAnulado, $idAnulado, $idAnulado]
        )
            ->first();

        $egresos = $query->with(['tipoOperacion:id,codigo,nombre', 'estadoDocumento', 'usuario:id,name'])
            ->orderByDesc('fecha')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        // Opciones de filtros: tipos de salida y solo los usuarios que registraron egresos
        $tipos_operacion = TipoOperacionCaja::where('activo', true)
            ->where(fn ($q) => $q->where('direccion', 'SALIDA')->orWhereIn('id', Egreso::select('tipo_operacion_caja_id')))
            ->orderBy('nombre')
            ->get(['id', 'codigo', 'nombre']);
        $idsUsuarios = Egreso::distinct()->pluck('usuario_id');
        $usuarios = ! $veTodos ? collect() : User::whereIn('id', $idsUsuarios->all() ?: [0])
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Egresos/Index', [
            'egresos'         => $egresos,
            'tipos_operacion' => $tipos_operacion,
            'usuarios'        => $usuarios,
            'filtros'         => $filtros,
            'resumen'         => [
                'cantidad'  => (int) ($resumen->cantidad ?? 0),
                'anulados'  => (int) ($resumen->anulados ?? 0),
                'total'     => round((float) ($resumen->total ?? 0), 2),
                'pendiente' => round((float) ($resumen->pendiente ?? 0), 2),
            ],
        ]);
    }

    /**
     * Mostrar formulario para crear egreso
     */
    public function create()
    {
        // Solo tipos de salida (gastos, sueldos, anticipos…), sin los especiales de caja
        $tipos_operacion = TipoOperacionCaja::where('activo', true)
            ->where('direccion', 'SALIDA')
            ->whereNotIn('codigo', ['APERTURA', 'CIERRE', 'ANULACION'])
            ->orderBy('nombre')
            ->get(['id', 'codigo', 'nombre']);
        $tipos_pago = TipoPago::where('activo', true)->get();

        // Si el usuario tiene caja abierta, el egreso se descuenta de ella (Api\EgresosController@store)
        $apertura = \App\Models\AperturaCaja::with('caja:id,nombre')
            ->where('user_id', auth()->id())
            ->abiertas()
            ->latest('fecha')
            ->first();

        return Inertia::render('Egresos/Create', [
            'tipos_operacion' => $tipos_operacion,
            'tipos_pago'      => $tipos_pago,
            'caja_abierta'    => $apertura ? [
                'apertura_id' => $apertura->id,
                'caja'        => $apertura->caja?->nombre,
                'desde'       => \Carbon\Carbon::parse($apertura->fecha)->format('d/m H:i'),
            ] : null,
        ]);
    }

    /**
     * Mostrar detalle de un egreso
     */
    public function show(Egreso $egreso)
    {
        $this->autorizarVer($egreso);
        $egreso->load([
            'tipoOperacion',
            'estadoDocumento',
            'usuario',
            'detalles.tipoOperacion',
            'detallesPago.tipoPago'
        ]);

        // Movimientos que el egreso generó en caja (si había caja abierta al registrarlo)
        $movimientos = \App\Models\MovimientoCaja::with(['tipoPago:id,nombre', 'apertura.caja:id,nombre'])
            ->where('egreso_id', $egreso->id)
            ->orderBy('id')
            ->get()
            ->map(fn ($m) => [
                'id'          => $m->id,
                'monto'       => (float) $m->monto,
                'tipo_pago'   => $m->tipoPago?->nombre,
                'caja'        => $m->apertura?->caja?->nombre,
                'apertura_id' => $m->apertura_caja_id,
                'fecha'       => optional($m->fecha)->toIso8601String(),
            ]);

        return Inertia::render('Egresos/Show', [
            'egreso'           => $egreso,
            'movimientos_caja' => $movimientos,
        ]);
    }

    /**
     * Imprimir egreso en PDF
     *
     * @param Egreso $egreso
     * @param Request $request
     * @return \Symfony\Component\HttpFoundation\Response
     */
    public function imprimir(Egreso $egreso, Request $request)
    {
        $this->autorizarVer($egreso);
        Log::info('🖨️ [EgresosController::imprimir] Método llamado', [
            'egreso_id' => $egreso->id,
            'user_id'   => auth()->id(),
            'formato'   => $request->input('formato'),
            'accion'    => $request->input('accion'),
        ]);

        $formato = $request->input('formato', 'A4');      // A4, TICKET_80, TICKET_58
        $accion  = $request->input('accion', 'download'); // download | stream

        try {
            // ✅ Usar ImpresionService para generar PDF
            $impresionService = app(ImpresionService::class);
            $pdf = $impresionService->imprimirEgreso($egreso, $formato);

            // Tickets: el alto crece con el contenido, pero nunca baja del alto estándar (el mismo del ticket
            // de venta). Una hoja más corta que el papel de la impresora se imprime centrada, con un
            // espacio en blanco arriba.
            $anchos = ['TICKET_80' => 227, 'TICKET_58' => 164.41];
            if (isset($anchos[$formato])) {
                try {
                    $medicion = $impresionService->imprimirEgreso($egreso, $formato);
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
                    Log::warning('No se pudo ajustar el alto del ticket de egreso', ['error' => $e->getMessage()]);
                }
            }

            $nombreArchivo = "egreso_{$egreso->numero}_{$formato}.pdf";

            return $accion === 'stream'
                ? $pdf->stream($nombreArchivo)
                : $pdf->download($nombreArchivo);
        } catch (\Exception $e) {
            Log::error('❌ Error generando PDF de egreso', [
                'egreso_id' => $egreso->id,
                'error'     => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Error al generar PDF: ' . $e->getMessage(),
            ], 500);
        }
    }

    /** Sin "egresos.view-all" (p. ej. cajero) cada usuario solo ve sus propios egresos. */
    private function veTodos(): bool
    {
        return (bool) auth()->user()?->can('egresos.view-all');
    }

    private function autorizarVer(Egreso $egreso): void
    {
        abort_unless($this->veTodos() || (int) $egreso->usuario_id === (int) auth()->id(), 403, 'Solo puedes ver tus propios egresos.');
    }
}
