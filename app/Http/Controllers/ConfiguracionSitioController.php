<?php

namespace App\Http\Controllers;

use App\Models\BannerPublicitario;
use App\Models\ConfiguracionSitio;
use App\Models\Empresa;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ConfiguracionSitioController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('configuracion-sitio/index', $this->datosPantalla());
    }

    /** La edición es en la misma pantalla; se mantiene la ruta por enlaces viejos */
    public function edit(): Response
    {
        return Inertia::render('configuracion-sitio/index', $this->datosPantalla());
    }

    /**
     * Configuración actual y lo que acompaña al login (para la vista previa):
     * el logo de la empresa de respaldo y los banners vigentes.
     */
    private function datosPantalla(): array
    {
        $empresa = Empresa::principal();

        return [
            'configuracion' => ConfiguracionSitio::actual(),
            'respaldo' => [
                'nombre' => $empresa?->nombre_comercial ?: $empresa?->razon_social,
                'logo' => $empresa?->getLogoUrl('principal'),
            ],
            'banners' => BannerPublicitario::vigentes()
                ->orderBy('orden')
                ->limit(5)
                ->get(['id', 'titulo', 'imagen'])
                ->map(fn ($b) => ['titulo' => $b->titulo, 'imagen' => '/storage/' . ltrim($b->imagen, '/')])
                ->values(),
        ];
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'imagen' => ['nullable', 'image', 'mimes:jpeg,jpg,png,webp', 'max:5120'],
            'quitar_imagen' => ['nullable', 'boolean'],
        ]);
        $quitar = $request->boolean('quitar_imagen') && ! $request->hasFile('imagen');
        unset($data['quitar_imagen']);

        $configuracion = ConfiguracionSitio::actual()
            ?? ConfiguracionSitio::query()->create([
                'nombre' => $data['nombre'],
                'activo' => true,
            ]);

        if ($request->hasFile('imagen')) {
            $this->eliminarImagenAnterior($configuracion->imagen);
            $ruta = $request->file('imagen')->store('configuracion-sitio', 'public');
            $data['imagen'] = '/storage/' . $ruta;
        } elseif ($quitar) {
            // Sin imagen propia el login usa el logo de la empresa
            $this->eliminarImagenAnterior($configuracion->imagen);
            $data['imagen'] = null;
        } else {
            unset($data['imagen']);
        }

        $configuracion->update($data);

        return to_route('configuracion-sitio.index')
            ->with('success', 'La configuración del sitio fue actualizada correctamente.');
    }

    private function eliminarImagenAnterior(?string $imagen): void
    {
        if (! $imagen || ! str_starts_with($imagen, '/storage/configuracion-sitio/')) {
            return;
        }

        Storage::disk('public')->delete(ltrim(str_replace('/storage/', '', $imagen), '/'));
    }
}
