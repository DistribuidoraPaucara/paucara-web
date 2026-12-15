<?php

namespace App\Http\Controllers\Prestamos;

use App\Http\Controllers\Controller;
use App\Models\PrestamoCliente;
use App\Models\PrestamoEvento;
use App\Models\PrestamoProveedor;
use App\Models\PrestableStock;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Inertia\Inertia;

class DashboardController extends Controller
{
    /** Estados en los que el préstamo todavía tiene algo por devolver */
    private const PENDIENTES = ['ACTIVO', 'PARCIALMENTE_DEVUELTO'];

    /** Días hacia adelante que cuentan como "próximo a vencer" */
    private const DIAS_ALERTA = 7;

    /**
     * GET /prestamos/dashboard
     *
     * Las cantidades salen de prestable_stock (todos los almacenes): es lo que
     * realmente está fuera hoy, ya descontadas las devoluciones.
     */
    public function dashboard()
    {
        $hoy = Carbon::today();

        // ── Stock por prestable (sumado entre almacenes) ──
        $porPrestable = PrestableStock::query()
            ->join('prestables', 'prestables.id', '=', 'prestable_stock.prestable_id')
            ->groupBy('prestables.id', 'prestables.nombre', 'prestables.tipo')
            ->selectRaw('prestables.id, prestables.nombre, prestables.tipo,
                COALESCE(SUM(cantidad_disponible),0) AS disponible,
                COALESCE(SUM(cantidad_sin_liquido),0) AS sin_liquido,
                COALESCE(SUM(cantidad_cliente_deudor),0) AS en_clientes,
                COALESCE(SUM(cantidad_evento_deudor),0) AS en_eventos,
                COALESCE(SUM(cantidad_proveedor_acreedor),0) AS debo_proveedores,
                COALESCE(SUM("cantidad_cliente_dañada" + "cantidad_evento_dañada" + "cantidad_proveedor_dañada"),0) AS danadas')
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'nombre' => $r->nombre,
                'tipo' => $r->tipo,
                'disponible' => (int) $r->disponible,
                'sin_liquido' => (int) $r->sin_liquido,
                'en_clientes' => (int) $r->en_clientes,
                'en_eventos' => (int) $r->en_eventos,
                'debo_proveedores' => (int) $r->debo_proveedores,
                'danadas' => (int) $r->danadas,
            ]);

        $suma = fn (string $campo) => (int) $porPrestable->sum($campo);
        $distribucion = [
            'disponible' => $suma('disponible'),
            'sin_liquido' => $suma('sin_liquido'),
            'en_clientes' => $suma('en_clientes'),
            'en_eventos' => $suma('en_eventos'),
            'debo_proveedores' => $suma('debo_proveedores'),
            'danadas' => $suma('danadas'),
        ];

        // ── Préstamos pendientes ──
        $pendientes = fn (string $modelo) => $modelo::query()->whereIn('estado', self::PENDIENTES);

        $resumen = [
            'clientes_activos' => $pendientes(PrestamoCliente::class)->count(),
            'eventos_activos' => $pendientes(PrestamoEvento::class)->count(),
            'proveedores_activos' => $pendientes(PrestamoProveedor::class)->count(),
            // Garantía cobrada que se devuelve al recuperar los envases
            'garantias' => round((float) $pendientes(PrestamoCliente::class)->sum('monto_garantia')
                + (float) $pendientes(PrestamoEvento::class)->sum('monto_garantia'), 2),
            'vencidos' => 0,
            'proximos' => 0,
        ];

        // ── Vencidos y próximos (clientes, eventos y lo que yo debo a proveedores) ──
        $fechas = collect()
            ->merge($this->conFecha(PrestamoCliente::class, ['cliente', 'detalles.prestable'], $hoy, 'cliente'))
            ->merge($this->conFecha(PrestamoEvento::class, ['cliente', 'detalles.prestable'], $hoy, 'evento'))
            ->merge($this->conFecha(PrestamoProveedor::class, ['proveedor', 'detalles.prestable'], $hoy, 'proveedor'));

        $vencidos = $fechas->filter(fn ($p) => $p['dias'] < 0)->sortBy('dias')->values();
        $proximos = $fechas->filter(fn ($p) => $p['dias'] >= 0 && $p['dias'] <= self::DIAS_ALERTA)->sortBy('dias')->values();
        $resumen['vencidos'] = $vencidos->count();
        $resumen['proximos'] = $proximos->count();

        return Inertia::render('prestamos/dashboard', [
            'resumen' => $resumen,
            'distribucion' => $distribucion,
            'por_prestable' => $porPrestable
                ->sortByDesc(fn ($p) => $p['en_clientes'] + $p['en_eventos'] + $p['debo_proveedores'] + $p['disponible'])
                ->take(10)
                ->values(),
            'vencidos' => $vencidos->take(10)->values(),
            'proximos' => $proximos->take(10)->values(),
            'dias_alerta' => self::DIAS_ALERTA,
        ]);
    }

    /**
     * Préstamos pendientes con fecha de devolución hasta DIAS_ALERTA días adelante.
     * dias < 0: vencido hace |dias| días; dias >= 0: faltan dias días.
     *
     * @param  class-string<Model>  $modelo
     */
    private function conFecha(string $modelo, array $con, Carbon $hoy, string $tipo): Collection
    {
        return $modelo::query()
            ->whereIn('estado', self::PENDIENTES)
            ->whereNotNull('fecha_esperada_devolucion')
            ->whereDate('fecha_esperada_devolucion', '<=', $hoy->copy()->addDays(self::DIAS_ALERTA))
            ->with($con)
            ->orderBy('fecha_esperada_devolucion')
            ->limit(50)
            ->get()
            ->map(function ($p) use ($hoy, $tipo) {
                $fecha = Carbon::parse($p->fecha_esperada_devolucion)->startOfDay();
                // Carbon 3: diferencia con signo; entero de días completos
                $dias = (int) round($hoy->diffInDays($fecha));

                $nombre = match ($tipo) {
                    'proveedor' => $p->proveedor?->nombre ?? $p->proveedor?->razon_social ?? 'Proveedor',
                    'evento' => $p->nombre_evento ?: ($p->cliente?->nombre ?? 'Evento'),
                    default => $p->cliente?->nombre ?? 'Cliente',
                };

                return [
                    'id' => $p->id,
                    'tipo' => $tipo,
                    'nombre' => $nombre,
                    'telefono' => $p->telefono_cliente_1 ?? $p->telefono_uno ?? null,
                    'estado' => $p->estado,
                    'fecha' => $fecha->toDateString(),
                    'dias' => $dias,
                    'garantia' => (float) ($p->monto_garantia ?? 0),
                    'items' => $p->detalles
                        ->map(fn ($d) => ['nombre' => $d->prestable?->nombre ?? '—', 'cantidad' => (int) $d->cantidad_prestada])
                        ->values(),
                    'url' => match ($tipo) {
                        'proveedor' => "/prestamos/proveedores/{$p->id}",
                        'evento' => "/prestamos/eventos/{$p->id}",
                        default => "/prestamos/clientes/{$p->id}",
                    },
                ];
            });
    }
}
