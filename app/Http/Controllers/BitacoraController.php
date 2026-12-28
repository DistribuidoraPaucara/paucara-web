<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\BitacoraService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Activitylog\Models\Activity;

/** Consulta de la bitácora. Es de solo lectura: nadie la edita desde la web. */
class BitacoraController extends Controller
{
    public function index(Request $request): Response
    {
        $filtros = $request->validate([
            'usuario_id' => ['nullable', 'integer'],
            'modulo' => ['nullable', Rule::in(array_keys(BitacoraService::MODULOS))],
            'evento' => ['nullable', Rule::in(array_keys(BitacoraService::EVENTOS))],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d'],
            'buscar' => ['nullable', 'string', 'max:60'],
        ]);

        $registros = Activity::query()
            ->whereIn('log_name', array_keys(BitacoraService::MODULOS))
            ->when($filtros['usuario_id'] ?? null, fn ($q, $id) => $q
                ->where('causer_type', (new User)->getMorphClass())->where('causer_id', $id))
            ->when($filtros['modulo'] ?? null, fn ($q, $m) => $q->where('log_name', $m))
            ->when($filtros['evento'] ?? null, fn ($q, $e) => $q->where('event', $e))
            ->when($filtros['desde'] ?? null, fn ($q, $f) => $q->where('created_at', '>=', "{$f} 00:00:00"))
            ->when($filtros['hasta'] ?? null, fn ($q, $f) => $q->where('created_at', '<=', "{$f} 23:59:59"))
            ->when($filtros['buscar'] ?? null, fn ($q, $t) => $q
                ->where('description', 'ilike', '%' . addcslashes($t, '%_\\') . '%'))
            ->orderByDesc('id')
            ->paginate(50)
            ->withQueryString()
            ->through(fn (Activity $a) => [
                'id' => $a->id,
                'fecha' => $a->created_at->toIso8601String(),
                'usuario' => $a->properties->get('usuario') ?? 'Sistema',
                'modulo' => $a->log_name,
                'evento' => $a->event,
                'descripcion' => $a->description,
                'url' => $this->enlace($a),
                'cambios' => array_values($a->properties->get('cambios') ?? []),
                'datos' => $a->properties->get('datos') ?? [],
                'origen' => $a->properties->get('origen'),
                'ip' => $a->properties->get('ip'),
                'dispositivo' => $a->properties->get('dispositivo'),
            ]);

        return Inertia::render('admin/Bitacora/Index', [
            'registros' => $registros,
            'filtros' => (object) array_filter($filtros),
            // Solo quienes tienen algo registrado
            'usuarios' => User::whereIn('id', Activity::query()->select('causer_id')
                ->where('causer_type', (new User)->getMorphClass()))
                ->orderBy('name')->get(['id', 'name']),
            'modulos' => BitacoraService::MODULOS,
            'eventos' => BitacoraService::EVENTOS,
        ]);
    }

    private function enlace(Activity $a): ?string
    {
        // La confirmación se ve dentro de su venta, aunque se haya eliminado
        if ($a->log_name === 'confirmaciones') {
            return '/ventas/' . $a->properties->get('venta_id');
        }
        if ($a->event === 'eliminado' || ! $a->subject_id) {
            return null;
        }

        return ($a->log_name === 'entregas' ? '/logistica/entregas/' : "/{$a->log_name}/") . $a->subject_id;
    }
}
