<?php

namespace App\Http\Controllers;

use App\Models\RespuestaWhatsapp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Lo que los clientes responden al número de avisos. Se contesta desde el WhatsApp de la empresa. */
class RespuestaWhatsappController extends Controller
{
    public function index(Request $request): Response
    {
        $todas = $request->boolean('todas');

        return Inertia::render('whatsapp/respuestas', [
            'todas' => $todas,
            'pendientes' => RespuestaWhatsapp::whereNull('atendido_en')->count(),
            'respuestas' => RespuestaWhatsapp::with(['cliente:id,nombre', 'mensaje', 'atendidoPor:id,name'])
                ->when(! $todas, fn ($q) => $q->whereNull('atendido_en'))
                ->orderByDesc('recibido_en')
                ->orderByDesc('id')
                ->paginate(50)
                ->withQueryString()
                ->through(fn (RespuestaWhatsapp $r) => [
                    'id' => $r->id,
                    'texto' => $r->texto,
                    'recibido_en' => $r->recibido_en->toIso8601String(),
                    'telefono' => $r->telefono,
                    'nombre' => $r->cliente?->nombre ?? $r->nombre ?? 'Sin nombre',
                    'cliente_id' => $r->cliente_id,
                    'aviso' => $r->mensaje ? [
                        'tipo' => $r->mensaje->tipo,
                        'numero' => $r->mensaje->parametros[1] ?? null,
                        'venta_id' => $r->mensaje->venta_id,
                    ] : null,
                    'atendido_en' => $r->atendido_en?->toIso8601String(),
                    'atendido_por' => $r->atendidoPor?->name,
                ]),
        ]);
    }

    /** Marca esta respuesta y las anteriores de la misma persona; las que lleguen después siguen pendientes. */
    public function atender(Request $request, RespuestaWhatsapp $respuesta): RedirectResponse
    {
        RespuestaWhatsapp::where('remitente', $respuesta->remitente)
            ->where('id', '<=', $respuesta->id)
            ->whereNull('atendido_en')
            ->update(['atendido_en' => now(), 'atendido_por' => $request->user()->id]);

        return back();
    }
}
