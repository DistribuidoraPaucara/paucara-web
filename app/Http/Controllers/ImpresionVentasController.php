<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\View\View;
use Illuminate\Http\Response;
use App\Models\Empresa;
use App\Services\ImpresionService;

class ImpresionVentasController extends Controller
{
    /**
     * Renderizar venta individual
     */
    public function imprimirIndividual(\App\Models\Venta $venta, Request $request): Response
    {
        try {
            // Obtener empresa del usuario autenticado
            $empresa = auth()->user()->empresa ?? Empresa::first();

            \Log::info('🖨️ [ImpresionVentasController::imprimirIndividual] Generando PDF de venta individual', [
                'venta_id' => $venta->id,
                'empresa_id' => $empresa?->id,
                'formato' => $request->get('formato'),
            ]);

            $formato = $request->get('formato', 'A4');
            $accion = $request->get('accion', 'download');

            $impresionService = app(ImpresionService::class);
            $pdf = $impresionService->imprimirVenta($venta, $formato);

            $nombreArchivo = 'venta-' . $venta->numero . '-' . now()->format('YmdHis') . '.pdf';

            if ($accion === 'download') {
                return $pdf->download($nombreArchivo);
            }

            return $pdf->stream($nombreArchivo);
        } catch (\Exception $e) {
            \Log::error('❌ [ImpresionVentasController::imprimirIndividual] Error', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response("Error al generar el reporte: " . $e->getMessage(), 500);
        }
    }

    /**
     * Renderizar reporte de ventas (batch)
     * Usa plantillas propias para colecciones de ventas (A4 y ticket 80/58 mm)
     */
    public function imprimir(Request $request): Response
    {
        try {
            $ventas = collect(session('ventas_impresion', []));
            $filtros = session('ventas_filtros', []);

            // Obtener empresa del usuario autenticado
            $empresa = auth()->user()->empresa ?? Empresa::first();

            \Log::info('🖨️ [ImpresionVentasController::imprimir] Generando reporte de ventas', [
                'cantidad_ventas' => $ventas->count(),
                'filtros' => $filtros,
                'empresa_id' => $empresa?->id,
            ]);

            $formato = strtoupper($request->get('formato', 'A4'));
            $accion = $request->get('accion', 'download');

            // Limpiar sesión
            session()->forget(['ventas_impresion', 'ventas_filtros']);

            // ✅ Las ventas YA VIENEN ORDENADAS del backend (StockApiController::prepararImpresionVentas)
            $datos = [
                'ventas'    => $ventas,
                'filtros'   => $filtros,
                'empresa'   => $empresa,
                'logo'      => $this->logoBase64($empresa?->logo_principal),
                'resumen'   => $this->resumen($ventas),
                'etiquetas' => $this->etiquetasFiltros($filtros),
                'periodo'   => $this->periodo($filtros),
                'generadoPor' => auth()->user()?->name,
            ];

            if (in_array($formato, ['TICKET_80', 'TICKET_58'], true)) {
                $anchoMm = $formato === 'TICKET_58' ? 58 : 80;
                $html = view('impresion.ventas.reporte-listado-ticket', $datos + ['anchoMm' => $anchoMm])->render();
                $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadHTML($html);
                // Ancho del rollo en puntos (1 mm = 2.8346 pt); alto estimado según cantidad de filas
                $anchoPt = $anchoMm * 2.8346;
                $altoPt = 300 + ($ventas->count() * 27) + (count($datos['resumen']['por_pago']) * 14) + (count($datos['etiquetas']) * 12);
                $pdf->setPaper([0, 0, $anchoPt, max($altoPt, 400)]);
            } else {
                $html = view('impresion.ventas.reporte-listado-a4', $datos)->render();
                $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadHTML($html);
                $pdf->setPaper('a4', 'portrait');
            }

            $nombreArchivo = 'reporte-ventas-' . now()->format('YmdHis') . '.pdf';

            if ($accion === 'download') {
                return $pdf->download($nombreArchivo);
            }

            // Retornar PDF para visualización en navegador
            return $pdf->stream($nombreArchivo);

        } catch (\Exception $e) {
            \Log::error('❌ Error al imprimir reporte de ventas', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response("Error al generar el reporte: " . $e->getMessage(), 500);
        }
    }

    /**
     * Totales del reporte. Las ventas anuladas se cuentan aparte y no suman al monto.
     */
    private function resumen($ventas): array
    {
        $esAnulada = fn($v) => strtoupper((string) data_get($v, 'estadoDocumento.codigo', data_get($v, 'estado_documento.codigo', ''))) === 'ANULADO';

        $validas = $ventas->reject($esAnulada);
        $anuladas = $ventas->filter($esAnulada);
        $monto = (float) $validas->sum(fn($v) => (float) data_get($v, 'total', 0));

        $porPago = $validas
            ->groupBy(fn($v) => data_get($v, 'tipoPago.nombre', data_get($v, 'tipo_pago.nombre')) ?: 'Sin tipo de pago')
            ->map(fn($grupo, $nombre) => [
                'nombre'   => $nombre,
                'cantidad' => $grupo->count(),
                'monto'    => (float) $grupo->sum(fn($v) => (float) data_get($v, 'total', 0)),
            ])
            ->sortByDesc('monto')
            ->values()
            ->all();

        $porUsuario = $validas
            ->groupBy(fn($v) => data_get($v, 'usuario.name') ?: 'Sin usuario')
            ->map(fn($grupo, $nombre) => [
                'nombre'   => $nombre,
                'cantidad' => $grupo->count(),
                'monto'    => (float) $grupo->sum(fn($v) => (float) data_get($v, 'total', 0)),
            ])
            ->sortByDesc('monto')
            ->values()
            ->all();

        return [
            'cantidad'        => $validas->count(),
            'monto'           => $monto,
            'promedio'        => $validas->count() > 0 ? $monto / $validas->count() : 0,
            'anuladas'        => $anuladas->count(),
            'monto_anuladas'  => (float) $anuladas->sum(fn($v) => (float) data_get($v, 'total', 0)),
            'clientes'        => $validas->pluck('cliente_id')->filter()->unique()->count(),
            'por_pago'        => $porPago,
            'por_usuario'     => $porUsuario,
            'moneda'          => data_get($ventas->first(), 'moneda.simbolo') ?: 'Bs',
        ];
    }

    /** Texto del periodo a partir de fecha_desde / fecha_hasta. */
    private function periodo(array $filtros): ?string
    {
        $fmt = fn($f) => $f ? \Carbon\Carbon::parse($f)->format('d/m/Y') : null;
        $desde = $fmt($filtros['fecha_desde'] ?? null);
        $hasta = $fmt($filtros['fecha_hasta'] ?? null);

        if ($desde && $hasta) {
            return $desde === $hasta ? $desde : "{$desde} al {$hasta}";
        }
        if ($desde) {
            return "Desde el {$desde}";
        }
        if ($hasta) {
            return "Hasta el {$hasta}";
        }

        return null;
    }

    /** Filtros aplicados en lenguaje legible (sin fechas ni orden, que se muestran aparte). */
    private function etiquetasFiltros(array $filtros): array
    {
        $etiquetas = [];
        $valor = fn($k) => $filtros[$k] ?? null;

        if ($valor('search')) {
            $etiquetas[] = 'Búsqueda: “' . $valor('search') . '”';
        }
        if ($valor('id')) {
            $etiquetas[] = 'Folio #' . $valor('id');
        }
        if ($valor('numero')) {
            $etiquetas[] = 'Número: ' . $valor('numero');
        }
        if ($valor('id_desde') || $valor('id_hasta')) {
            $etiquetas[] = 'Folios ' . ($valor('id_desde') ?: '…') . ' – ' . ($valor('id_hasta') ?: '…');
        }
        if ($valor('cliente_id') && is_numeric($valor('cliente_id'))) {
            $etiquetas[] = 'Cliente: ' . (\App\Models\Cliente::find($valor('cliente_id'))?->nombre ?? '#' . $valor('cliente_id'));
        }
        if ($valor('estado_documento_id')) {
            $etiquetas[] = 'Estado: ' . (\App\Models\EstadoDocumento::find($valor('estado_documento_id'))?->nombre ?? $valor('estado_documento_id'));
        }
        if ($valor('tipo_pago_id')) {
            $etiquetas[] = 'Pago: ' . (\App\Models\TipoPago::find($valor('tipo_pago_id'))?->nombre ?? $valor('tipo_pago_id'));
        }
        if ($valor('excluir_tipo_pago_id')) {
            $etiquetas[] = 'Pago: todos menos ' . (\App\Models\TipoPago::find($valor('excluir_tipo_pago_id'))?->nombre ?? $valor('excluir_tipo_pago_id'));
        }
        if ($valor('por_cobrar')) {
            $etiquetas[] = $valor('por_cobrar') === 'todas' ? 'Con cuenta por cobrar (incluye pagadas y anuladas)' : 'Por cobrar: con saldo pendiente';
        }
        if ($valor('usuario_id')) {
            $etiquetas[] = 'Creada por: ' . (\App\Models\User::find($valor('usuario_id'))?->name ?? '#' . $valor('usuario_id'));
        }
        if ($valor('preventista_id')) {
            $etiquetas[] = 'Preventista: ' . (\App\Models\User::find($valor('preventista_id'))?->name ?? '#' . $valor('preventista_id'));
        }
        if (in_array($valor('tipo_venta'), ['presencial', 'delivery'], true)) {
            $etiquetas[] = 'Entrega: ' . ucfirst($valor('tipo_venta'));
        }
        if ($valor('mis_ventas') === 'caja') {
            $apertura    = \App\Models\AperturaCaja::with('caja:id,nombre')->find($valor('apertura_caja_id'));
            $etiquetas[] = $apertura
                ? 'Mi caja: ' . ($apertura->caja?->nombre ?? 'caja') . ' · desde ' . \Carbon\Carbon::parse($apertura->fecha)->format('d/m/Y H:i')
                : 'Mi caja (sin caja abierta)';
        } elseif ($valor('mis_ventas') === 'usuario') {
            $etiquetas[] = 'Ventas de: ' . (auth()->user()?->name ?? 'mi usuario');
        }
        if ($valor('monto_min') || $valor('monto_max')) {
            $etiquetas[] = 'Monto ' . ($valor('monto_min') ?: '0') . ' – ' . ($valor('monto_max') ?: '∞');
        }

        return $etiquetas;
    }

    /** Logo de la empresa embebido en base64 (DomPDF no siempre resuelve rutas públicas). */
    private function logoBase64(?string $ruta): ?string
    {
        if (! $ruta) {
            return null;
        }
        if (str_starts_with($ruta, 'data:')) {
            return $ruta;
        }
        $path = public_path(ltrim(parse_url($ruta, PHP_URL_PATH) ?? $ruta, '/'));
        if (! is_file($path)) {
            return null;
        }
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $mime = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif'][$ext] ?? null;

        return $mime ? 'data:' . $mime . ';base64,' . base64_encode(file_get_contents($path)) : null;
    }
}
