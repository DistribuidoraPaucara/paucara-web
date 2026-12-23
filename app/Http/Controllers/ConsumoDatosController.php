<?php

namespace App\Http\Controllers;

use App\Models\ConsumoDatosDiario;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Consumo de internet de la app móvil por teléfono.
 * La app envía los últimos días (POST /api/consumo-datos) y la web los muestra
 * con la misma estimación de megas por día que ve el usuario en la app.
 */
class ConsumoDatosController extends Controller
{
    /** 1 MB = 1.000.000 bytes, igual que en la app */
    private const BYTES_POR_MB = 1_000_000;

    /** Por debajo de esto se considera que la app no se usó ese día */
    private const MINIMO_DIA_CON_USO = 100_000;

    /** Margen sobre el día de mayor consumo */
    private const MARGEN = 1.2;

    private const DIAS = 30;

    /**
     * Recibe los totales diarios de un teléfono. Cada día reemplaza al anterior:
     * Android da el acumulado del día, así que reenviar no duplica.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'dispositivo_id'      => 'required|string|max:64',
            'modelo'              => 'nullable|string|max:120',
            'app_version'         => 'nullable|string|max:30',
            'movil_confiable'     => 'boolean',
            'dias'                => 'required|array|min:1|max:31',
            'dias.*.fecha'        => 'required|date_format:Y-m-d',
            'dias.*.movil'        => 'required|integer|min:0',
            'dias.*.wifi'         => 'required|integer|min:0',
            'dias.*.bajada'       => 'required|integer|min:0',
            'dias.*.subida'       => 'required|integer|min:0',
        ]);

        // Fechas fuera de rango (reloj del teléfono mal puesto) se ignoran
        $manana = now()->addDay()->toDateString();
        $limite = now()->subDays(self::DIAS + 5)->toDateString();
        $ahora = now();

        $filas = collect($validated['dias'])
            ->filter(fn ($d) => $d['fecha'] <= $manana && $d['fecha'] >= $limite)
            ->unique('fecha')
            ->map(fn ($d) => [
                'dispositivo_id'  => $validated['dispositivo_id'],
                'user_id'         => $request->user()->id,
                'fecha'           => $d['fecha'],
                'movil_bytes'     => $d['movil'],
                'wifi_bytes'      => $d['wifi'],
                'bajada_bytes'    => $d['bajada'],
                'subida_bytes'    => $d['subida'],
                'movil_confiable' => $validated['movil_confiable'] ?? true,
                'modelo'          => $validated['modelo'] ?? null,
                'app_version'     => $validated['app_version'] ?? null,
                'reportado_at'    => $ahora,
                'created_at'      => $ahora,
                'updated_at'      => $ahora,
            ])
            ->values()
            ->all();

        if ($filas) {
            ConsumoDatosDiario::upsert(
                $filas,
                ['dispositivo_id', 'fecha'],
                ['user_id', 'movil_bytes', 'wifi_bytes', 'bajada_bytes', 'subida_bytes',
                    'movil_confiable', 'modelo', 'app_version', 'reportado_at', 'updated_at'],
            );
        }

        return response()->json(['success' => true, 'guardados' => count($filas)]);
    }

    /**
     * Un renglón por teléfono con lo que consumió en los últimos 30 días.
     */
    public function index()
    {
        $hoy = now()->startOfDay();
        $desde = $hoy->copy()->subDays(self::DIAS - 1);

        $registros = ConsumoDatosDiario::query()
            ->whereDate('fecha', '>=', $desde->toDateString())
            ->orderBy('fecha')
            ->get();

        // El último envío de cada teléfono dice a quién pertenece hoy y qué modelo es
        $ultimos = ConsumoDatosDiario::query()
            ->select('dispositivo_id', 'user_id', 'modelo', 'app_version', 'movil_confiable', 'reportado_at')
            ->whereIn('id', ConsumoDatosDiario::query()
                ->select(DB::raw('MAX(id)'))
                ->whereIn('dispositivo_id', $registros->pluck('dispositivo_id')->unique()->all() ?: [''])
                ->groupBy('dispositivo_id'))
            ->with(['usuario:id,name', 'usuario.roles:id,name'])
            ->get()
            ->keyBy('dispositivo_id');

        $telefonos = $registros->groupBy('dispositivo_id')
            ->map(fn (Collection $dias, string $id) => $this->resumir($id, $dias, $ultimos->get($id), $hoy, $desde))
            ->sortByDesc('recomendado_mb')
            ->values();

        return Inertia::render('admin/ConsumoDatos/Index', [
            'telefonos' => $telefonos,
            'dias'      => self::DIAS,
            'hoy'       => $hoy->toDateString(),
        ]);
    }

    private function resumir(string $id, Collection $registros, ?ConsumoDatosDiario $ultimo, Carbon $hoy, Carbon $desde): array
    {
        $porFecha = $registros->keyBy(fn ($r) => $r->fecha->toDateString());

        // Del más reciente al más antiguo, con los días sin envío en cero
        $dias = [];
        for ($f = $hoy->copy(); $f->gte($desde); $f->subDay()) {
            $r = $porFecha->get($f->toDateString());
            $dias[] = [
                'fecha' => $f->toDateString(),
                'movil' => (int) ($r?->movil_bytes ?? 0),
                'wifi'  => (int) ($r?->wifi_bytes ?? 0),
            ];
        }

        $totalHoy = $dias[0]['movil'] + $dias[0]['wifi'];
        $completos = collect(array_slice($dias, 1))
            ->map(fn ($d) => $d['movil'] + $d['wifi'])
            ->filter(fn ($t) => $t >= self::MINIMO_DIA_CON_USO)
            ->values();
        // Mientras no haya un día terminado se usa el de hoy
        $base = $completos->isNotEmpty()
            ? $completos
            : collect($totalHoy >= self::MINIMO_DIA_CON_USO ? [$totalHoy] : []);

        $pico = (int) $base->max();
        $recomendado = $base->isEmpty()
            ? 0
            : (int) (ceil(max($pico, $totalHoy) * self::MARGEN / self::BYTES_POR_MB / 10) * 10);

        $usuario = $ultimo?->usuario;

        return [
            'dispositivo_id'  => $id,
            'usuario'         => $usuario ? [
                'id'    => $usuario->id,
                'name'  => $usuario->name,
                'roles' => $usuario->roles->pluck('name')->values(),
            ] : null,
            'modelo'          => $ultimo?->modelo,
            'app_version'     => $ultimo?->app_version,
            'movil_confiable' => (bool) ($ultimo?->movil_confiable ?? true),
            'reportado_at'    => $ultimo?->reportado_at?->toIso8601String(),
            'hoy'             => $totalHoy,
            'promedio'        => $base->isEmpty() ? 0 : (int) round($base->avg()),
            'pico'            => $pico,
            'dias_con_uso'    => $completos->count(),
            'total_movil'     => array_sum(array_column($dias, 'movil')),
            'total_wifi'      => array_sum(array_column($dias, 'wifi')),
            'recomendado_mb'  => $recomendado,
            'dias'            => $dias,
        ];
    }
}
