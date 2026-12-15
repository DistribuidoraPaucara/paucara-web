<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\EntregaReporteService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;

class EntregaReporteController extends Controller
{
    public function __construct(private EntregaReporteService $entregaReporteService)
    {
    }

    /**
     * Reporte de confirmaciones de entrega por chofer
     * GET /api/choferes/{chofer}/entregas-reporte
     *
     * Filtra confirmaciones desde el día 1 del mes hasta hoy, del usuario registrador
     * Agrupa productos por venta entregada con estados válidos (COMPLETA|DEVOLUCION_PARCIAL)
     */
    public function choferEntregas(int $chofer, Request $request): JsonResponse
    {
        try {
            $choferModel = User::findOrFail($chofer);

            // Obtener reporte de confirmaciones
            $reporte = $this->entregaReporteService->generarReporteConfirmaciones(
                $chofer,
                $request->input('fecha_desde'),
                $request->input('fecha_hasta')
            );

            return response()->json([
                'success' => true,
                'data' => [
                    'chofer' => [
                        'id' => $choferModel->id,
                        'nombre' => $choferModel->name,
                        'email' => $choferModel->email,
                    ],
                    'filtros' => $reporte['filtros'],
                    'resumen' => $reporte['resumen'],
                    'productos_resumen' => $reporte['productos_resumen'],
                    'productos_por_venta' => $reporte['productos_por_venta'],
                    'rechazos' => $reporte['rechazos'],
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error obteniendo reporte',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * PDF del reporte de entregas por chofer con los mismos filtros de la pantalla
     * GET /logistica/reportes/chofer-entregas/imprimir
     *   ?chofer_id=&fecha_desde=&fecha_hasta=&busqueda=&contenido=completo|ventas|productos&formato=A4|TICKET_80&accion=stream|download
     */
    public function imprimirChoferEntregas(Request $request)
    {
        $validated = $request->validate([
            'chofer_id' => 'required|integer|exists:users,id',
            'fecha_desde' => 'required|date',
            'fecha_hasta' => 'required|date|after_or_equal:fecha_desde',
            'busqueda' => 'nullable|string|max:100',
            'contenido' => 'nullable|in:completo,ventas,productos',
            'formato' => 'nullable|in:A4,TICKET_80',
            'accion' => 'nullable|in:stream,download',
        ]);

        $contenido = $validated['contenido'] ?? 'completo';
        $formato = $validated['formato'] ?? 'A4';
        $accion = $validated['accion'] ?? 'stream';
        $busqueda = trim((string) ($validated['busqueda'] ?? ''));

        try {
            $chofer = User::findOrFail($validated['chofer_id']);
            $reporte = $this->entregaReporteService->generarReporteConfirmaciones(
                $chofer->id,
                $validated['fecha_desde'],
                $validated['fecha_hasta']
            );

            $ventas = collect($reporte['productos_por_venta']);
            $rechazos = collect($reporte['rechazos']['ventas'] ?? []);
            // Lo principal es la cantidad física entregada (los combos ya vienen expandidos en sus componentes)
            $productos = collect($reporte['productos_resumen'])->sortByDesc('cantidad_total')->values();

            // Misma búsqueda que la pantalla: venta, cliente, NIT o producto / producto o SKU
            if ($busqueda !== '') {
                $q = mb_strtolower($busqueda);
                $contiene = fn($valor) => $valor !== null && str_contains(mb_strtolower((string) $valor), $q);
                $ventas = $ventas->filter(fn($v) => $contiene($v['numero_venta'] ?? null)
                    || $contiene($v['cliente']['nombre'] ?? null)
                    || $contiene($v['cliente']['nit'] ?? null)
                    || collect($v['productos'] ?? [])->contains(fn($p) => $contiene($p['nombre'] ?? null)))->values();
                $productos = $productos->filter(fn($p) => $contiene($p['nombre'] ?? null) || $contiene($p['sku'] ?? null))->values();
                $rechazos = $rechazos->filter(fn($v) => $contiene($v['numero_venta'] ?? null)
                    || $contiene($v['cliente']['nombre'] ?? null)
                    || $contiene($v['cliente']['nit'] ?? null))->values();
            }

            $empresa = auth()->user()->empresa ?? \App\Models\Empresa::first();

            $datos = [
                'empresa' => $empresa,
                'logo_principal_base64' => $this->logoToBase64($empresa?->logo_principal),
                'chofer' => ['id' => $chofer->id, 'nombre' => $chofer->name, 'email' => $chofer->email],
                'fecha_desde' => $validated['fecha_desde'],
                'fecha_hasta' => $validated['fecha_hasta'],
                'busqueda' => $busqueda,
                'contenido' => $contenido,
                'resumen' => $reporte['resumen'],
                'ventas' => $ventas,
                'productos' => $productos,
                'rechazos' => $rechazos,
                'rechazos_por_tipo' => $rechazos->groupBy('tipo_label')->map->count(),
                'totales' => [
                    'ventas' => $ventas->count(),
                    'total_venta' => $ventas->sum('total_venta'),
                    'devuelto' => $ventas->sum('monto_devuelto'),
                    'unidades' => $productos->sum('cantidad_total'),
                    'en_combos' => $productos->sum(fn($p) => $p['cantidad_en_combos'] ?? 0),
                    'neto' => $productos->sum('valor_total'),
                    'rechazos' => $rechazos->count(),
                    'rechazos_monto' => $rechazos->sum('total_venta'),
                ],
                'fecha_impresion' => now(),
                'usuario' => auth()->user()->name ?? null,
            ];

            $vista = $formato === 'TICKET_80'
                ? 'impresion.reportes.chofer-entregas-80'
                : 'impresion.reportes.chofer-entregas-a4';

            $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadHTML(view($vista, $datos)->render());
            if ($formato === 'TICKET_80') {
                // 80 mm de ancho; alto según las líneas impresas (≈14 pt por línea con fuente de 10px) para no dejar papel en blanco
                $lineas = 34
                    + (in_array($contenido, ['completo', 'productos'])
                        ? $productos->count() * 2 + $productos->filter(fn($p) => ($p['cantidad_en_combos'] ?? 0) > 0)->count() + 6
                        : 0)
                    + (in_array($contenido, ['completo', 'ventas']) ? $ventas->count() * 2 + 6 : 0)
                    + (in_array($contenido, ['completo', 'ventas']) && $rechazos->isNotEmpty() ? $rechazos->count() * 2 + 4 : 0);
                $pdf->setPaper([0, 0, 226.77, max(400, $lineas * 14)], 'portrait');
            } else {
                $pdf->setPaper('A4', 'portrait');
            }

            $nombre = 'entregas-' . \Illuminate\Support\Str::slug($chofer->name) . "-{$validated['fecha_desde']}_{$validated['fecha_hasta']}.pdf";

            return $accion === 'download' ? $pdf->download($nombre) : $pdf->stream($nombre);
        } catch (\Exception $e) {
            Log::error('Error imprimiendo reporte de entregas por chofer', ['error' => $e->getMessage()]);

            return response('Error al generar el reporte: ' . $e->getMessage(), 500);
        }
    }

    /** Logo como data URI para que DomPDF lo incruste sin acceder a la red */
    private function logoToBase64(?string $logoUrl): ?string
    {
        if (!$logoUrl) {
            return null;
        }
        if (str_starts_with($logoUrl, 'data:')) {
            return $logoUrl;
        }
        $ruta = public_path(ltrim(parse_url($logoUrl, PHP_URL_PATH) ?? $logoUrl, '/'));
        if (!is_file($ruta)) {
            return null;
        }
        $ext = strtolower(pathinfo($ruta, PATHINFO_EXTENSION));
        $mime = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'svg' => 'image/svg+xml', 'webp' => 'image/webp'][$ext] ?? 'image/png';

        return 'data:' . $mime . ';base64,' . base64_encode(file_get_contents($ruta));
    }
}
