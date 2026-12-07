<?php

namespace App\Http\Controllers;

use App\Models\Empresa;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class ImpresionStockController extends Controller
{
    /**
     * Imprimir listado de stock (PDF A4 o ticket 80/58 mm).
     * Las filas vienen de la sesión (StockApiController::prepararImpresion) en el orden de la tabla.
     */
    public function imprimir(Request $request)
    {
        try {
            // Listados grandes: DomPDF necesita memoria (PHP la restaura al terminar la request)
            ini_set('memory_limit', '3072M');

            $stock = collect(session('stock_impresion', []))->values();
            $filtros = [
                'almacen'      => session('almacen_filtro'),
                'busqueda'     => session('busqueda_filtro'),
                'rango'        => session('rango_stock_filtro'),
                'orden'        => session('ordenamiento_filtro'),
                'solo_con_stock' => (bool) session('solo_con_stock_filtro', false),
            ];

            $empresa = auth()->user()->empresa ?? Empresa::first();
            $formato = strtoupper($request->get('formato', 'A4'));
            $accion = $request->get('accion', 'download');

            session()->forget(['stock_impresion', 'almacen_filtro', 'busqueda_filtro', 'rango_stock_filtro', 'ordenamiento_filtro', 'solo_con_stock_filtro']);

            $datos = [
                'stock'       => $stock,
                'filtros'     => $filtros,
                'etiquetas'   => $this->etiquetasFiltros($filtros),
                'resumen'     => $this->resumen($stock),
                'empresa'     => $empresa,
                'logo'        => $this->logoBase64($empresa?->logo_principal),
                'generadoPor' => auth()->user()?->name,
            ];

            if (in_array($formato, ['TICKET_80', 'TICKET_58'], true)) {
                $anchoMm = $formato === 'TICKET_58' ? 58 : 80;
                $html = view('impresion.stock.ticket', $datos + ['anchoMm' => $anchoMm])->render();
                $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadHTML($html);
                // Ancho del rollo en puntos (1 mm = 2.8346 pt); alto estimado según filas
                $altoPt = 260 + ($stock->count() * 30) + (count($datos['etiquetas']) * 11);
                $pdf->setPaper([0, 0, $anchoMm * 2.8346, max($altoPt, 400)]);
            } else {
                $html = view('impresion.stock.hoja-completa', $datos)->render();
                $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadHTML($html);
                $pdf->setPaper('a4', 'portrait');
            }

            $nombreArchivo = 'reporte-stock-' . now()->format('YmdHis') . '.pdf';

            return $accion === 'stream' ? $pdf->stream($nombreArchivo) : $pdf->download($nombreArchivo);
        } catch (\Exception $e) {
            \Log::error('❌ Error al imprimir reporte de stock', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response('Error al generar el reporte: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Vista previa del listado de stock
     */
    public function preview(Request $request)
    {
        $request->merge(['accion' => 'stream']);

        return $this->imprimir($request);
    }

    /** Totales y desglose por almacén. El valor se calcula a precio de venta. */
    private function resumen(Collection $stock): array
    {
        $valor = fn ($s) => (float) data_get($s, 'cantidad', 0) * (float) data_get($s, 'precio_venta', 0);

        $porAlmacen = $stock
            ->groupBy(fn ($s) => data_get($s, 'almacen_nombre') ?? 'Sin almacén')
            ->map(fn (Collection $filas, $nombre) => [
                'nombre'    => $nombre,
                'registros' => $filas->count(),
                'stock'     => (float) $filas->sum(fn ($s) => (float) data_get($s, 'cantidad', 0)),
                'valor'     => (float) $filas->sum($valor),
            ])
            ->sortByDesc('valor')
            ->values()
            ->all();

        return [
            'registros'   => $stock->count(),
            'productos'   => $stock->pluck('producto_id')->filter()->unique()->count(),
            'stock'       => (float) $stock->sum(fn ($s) => (float) data_get($s, 'cantidad', 0)),
            'disponible'  => (float) $stock->sum(fn ($s) => (float) data_get($s, 'cantidad_disponible', 0)),
            'reservado'   => (float) $stock->sum(fn ($s) => (float) data_get($s, 'cantidad_reservada', 0)),
            'valor'       => (float) $stock->sum($valor),
            'sin_stock'   => $stock->filter(fn ($s) => (float) data_get($s, 'cantidad', 0) <= 0)->count(),
            'por_almacen' => $porAlmacen,
        ];
    }

    private function etiquetasFiltros(array $filtros): array
    {
        $etiquetas = [];
        if (! empty($filtros['almacen'])) {
            $etiquetas[] = 'Almacén: ' . $filtros['almacen'];
        }
        if (! empty($filtros['busqueda'])) {
            $etiquetas[] = 'Búsqueda: "' . $filtros['busqueda'] . '"';
        }
        if (! empty($filtros['rango'])) {
            $etiquetas[] = 'Rango: ' . $filtros['rango'];
        }
        if (! empty($filtros['solo_con_stock'])) {
            $etiquetas[] = 'Solo con stock';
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
