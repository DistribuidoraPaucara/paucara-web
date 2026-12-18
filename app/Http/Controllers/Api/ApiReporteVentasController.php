<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ProductosVendidosService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ApiReporteVentasController extends Controller
{
    /**
     * Obtener reporte de productos vendidos en JSON
     * GET /api/reportes/productos-vendidos
     *
     * ✅ MEJORADO: Ahora incluye ventas CON y SIN proforma asociada
     *
     * Query Parameters:
     * - fecha_desde: YYYY-MM-DD (default: hace 30 días)
     * - fecha_hasta: YYYY-MM-DD (default: hoy)
     * - usuario_creador_id: ID del preventista (opcional, usa el usuario actual si es preventista)
     * - todos: 1 = de todos los preventistas (si el usuario puede verlos)
     * - cliente_id: ID del cliente (opcional)
     */
    public function productosVendidos(Request $request): JsonResponse
    {
        $user = auth()->user();
        abort_unless(ProductosVendidosService::puedeVer($user), 403, 'No tienes permiso para ver el reporte de ventas.');

        try {

            // Preparar filtros
            $filtros = [
                'fecha_desde' => $request->filled('fecha_desde') ? $request->date('fecha_desde') : now()->subMonth(),
                'fecha_hasta' => $request->filled('fecha_hasta') ? $request->date('fecha_hasta') : now(),
                'cliente_id' => $request->integer('cliente_id') ?: null,
            ];

            $filtros['preventista_id'] = ProductosVendidosService::preventistaPedido($request, $user);

            // Usar el service para calcular
            $resultado = ProductosVendidosService::obtenerProductosVendidos($filtros);

            // Agregar información adicional
            $resultado['es_preventista'] = $user->hasRole('Preventista');
            // De quién es este reporte; null = de todos
            $resultado['preventista_id'] = $filtros['preventista_id'];
            // Para elegir de quién ver las ventas; vacío = solo las propias
            $resultado['preventistas'] = ProductosVendidosService::puedeVerTodos($user)
                ? ProductosVendidosService::preventistas()->map->only(['id', 'name'])->values()
                : [];

            return response()->json($resultado);

        } catch (\Exception $e) {
            \Log::error('Error en ApiReporteVentasController::productosVendidos', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json([
                'success' => false,
                'status' => 500,
                'code' => 'REPORTE_ERROR',
                'message' => 'Error al generar reporte',
                'error' => [
                    'type' => class_basename($e),
                    'message' => $e->getMessage(),
                ],
            ], 500);
        }
    }
}
