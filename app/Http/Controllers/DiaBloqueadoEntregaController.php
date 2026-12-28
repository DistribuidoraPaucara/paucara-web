<?php

namespace App\Http\Controllers;

use App\Models\DiaBloqueadoEntrega;
use App\Models\Proforma;
use App\Models\Venta;
use App\Services\Logistica\AvisoDiasBloqueadosService;
use App\Services\Logistica\DiasBloqueadosEntregaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Panel de días en los que no se puede pedir entrega (proformas y ventas).
 */
class DiaBloqueadoEntregaController extends Controller
{
    public function index(AvisoDiasBloqueadosService $avisos): Response
    {
        $bloqueos = DiaBloqueadoEntrega::with('usuario:id,name')->orderBy('fecha_inicio')->get();

        return Inertia::render('logistica/dias-bloqueados', [
            'hoy'    => today()->toDateString(),
            'semana' => $bloqueos->whereNotNull('dia_semana')->pluck('dia_semana')->values(),
            'fechas' => $bloqueos->whereNull('dia_semana')
                ->filter(fn ($b) => $b->fecha_fin->gte(today()))
                ->map(fn ($b) => [
                    'id'           => $b->id,
                    'fecha_inicio' => $b->fecha_inicio->toDateString(),
                    'fecha_fin'    => $b->fecha_fin->toDateString(),
                    'motivo'       => $b->motivo,
                    'usuario'      => $b->usuario?->name,
                    // Lo que ya estaba pedido para esos días y hay que reprogramar
                    'proformas'    => Proforma::whereDate('fecha_entrega_solicitada', '>=', max($b->fecha_inicio, today()))
                        ->whereDate('fecha_entrega_solicitada', '<=', $b->fecha_fin)
                        ->where('tipo_entrega', 'DELIVERY')
                        ->whereHas('estadoLogistica', fn ($q) => $q->where('codigo', 'PENDIENTE'))
                        ->count(),
                    'ventas'       => Venta::whereDate('fecha_entrega_comprometida', '>=', max($b->fecha_inicio, today()))
                        ->whereDate('fecha_entrega_comprometida', '<=', $b->fecha_fin)
                        ->where('requiere_envio', true)
                        ->whereDoesntHave('estadoDocumento', fn ($q) => $q->where('codigo', 'ANULADO'))
                        ->count(),
                ])->values(),
            // Rol => cuántos usuarios activos recibirían el aviso
            'destinatarios' => collect(AvisoDiasBloqueadosService::ROLES)
                ->mapWithKeys(fn ($rol) => [$rol => count($avisos->destinatarios([$rol]))])
                ->filter(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'fecha_inicio' => 'required|date_format:Y-m-d|after_or_equal:today',
            'fecha_fin'    => 'nullable|date_format:Y-m-d|after_or_equal:fecha_inicio',
            'motivo'       => 'nullable|string|max:150',
        ], [
            'fecha_inicio.required'       => 'Elige el día que quieres bloquear.',
            'fecha_inicio.after_or_equal' => 'No se puede bloquear un día que ya pasó.',
            'fecha_fin.after_or_equal'    => 'La fecha final no puede ser anterior a la inicial.',
        ]);
        $datos['fecha_fin'] ??= $datos['fecha_inicio'];

        $seCruza = DiaBloqueadoEntrega::whereNull('dia_semana')
            ->whereDate('fecha_inicio', '<=', $datos['fecha_fin'])
            ->whereDate('fecha_fin', '>=', $datos['fecha_inicio'])
            ->exists();
        if ($seCruza) {
            return back()->withErrors(['fecha_inicio' => 'Alguno de esos días ya está bloqueado.']);
        }

        DiaBloqueadoEntrega::create($datos + ['user_id' => $request->user()->id]);

        return back();
    }

    /** Bloquea o libera un día fijo de la semana. */
    public function semana(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'dia_semana' => 'required|integer|between:0,6',
            'bloqueado'  => 'required|boolean',
        ]);

        if (! $datos['bloqueado']) {
            DiaBloqueadoEntrega::where('dia_semana', $datos['dia_semana'])->delete();

            return back();
        }

        $bloqueados = DiaBloqueadoEntrega::whereNotNull('dia_semana')->where('dia_semana', '!=', $datos['dia_semana'])->count();
        if ($bloqueados >= 6) {
            return back()->withErrors(['dia_semana' => 'Debe quedar al menos un día de la semana con entregas.']);
        }

        DiaBloqueadoEntrega::firstOrCreate(
            ['dia_semana' => $datos['dia_semana']],
            ['user_id' => $request->user()->id],
        );

        return back();
    }

    public function destroy(DiaBloqueadoEntrega $bloqueo): RedirectResponse
    {
        $bloqueo->delete();

        return back();
    }

    /** Avisa a los roles elegidos, en tiempo real, en la campana y por push. */
    public function avisar(Request $request, AvisoDiasBloqueadosService $avisos): RedirectResponse
    {
        $datos = $request->validate([
            'titulo'      => 'required|string|max:100',
            'descripcion' => 'required|string|max:240',
            'roles'       => 'required|array|min:1',
            'roles.*'     => [Rule::in(AvisoDiasBloqueadosService::ROLES)],
        ], [
            'titulo.required'      => 'Escribe un título.',
            'descripcion.required' => 'Escribe el mensaje.',
            'roles.required'       => 'Elige a quién avisar.',
        ]);

        $userIds = $avisos->destinatarios($datos['roles']);
        if (empty($userIds)) {
            return back()->withErrors(['roles' => 'No hay usuarios activos con esos roles.']);
        }

        // Después de responder: el push va dispositivo por dispositivo y puede tardar
        dispatch(fn () => app(AvisoDiasBloqueadosService::class)
            ->enviar($userIds, $datos['titulo'], $datos['descripcion']))->afterResponse();

        return back();
    }

    /** Días bloqueados desde hoy, para los formularios de la web y la app. */
    public function proximos(DiasBloqueadosEntregaService $servicio): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $servicio->proximos()]);
    }
}
