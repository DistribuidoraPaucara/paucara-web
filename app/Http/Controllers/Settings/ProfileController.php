<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request): Response
    {
        $user = $request->user()->loadMissing('empresa:id,nombre_comercial,razon_social');

        return Inertia::render('settings/profile', [
            'mustVerifyEmail' => $user instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            'cuenta' => [
                'usernick' => $user->usernick,
                'empresa' => $user->empresa?->nombre_comercial ?: $user->empresa?->razon_social,
                'roles' => $user->getRoleNames()->values(),
                'creado' => $user->created_at?->toIso8601String(),
                'acceso_web' => (bool) $user->can_access_web,
                'acceso_movil' => (bool) $user->can_access_mobile,
            ],
        ]);
    }

    /**
     * Update the user's profile settings.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->fill($request->validated());

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return to_route('profile.edit');
    }

    /**
     * Cambia la foto de perfil (reemplaza y borra la anterior).
     */
    public function actualizarFoto(Request $request): RedirectResponse
    {
        $request->validate([
            'foto' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:min_width=64,min_height=64'],
        ], [
            'foto.max' => 'La imagen no puede pesar más de 2 MB.',
            'foto.mimes' => 'Usa una imagen JPG, PNG o WEBP.',
            'foto.dimensions' => 'La imagen debe medir al menos 64 × 64 píxeles.',
        ]);

        $user = $request->user();
        $this->eliminarFoto($user->foto_perfil);

        $ruta = $request->file('foto')->store('usuarios/fotos', 'public');
        $user->forceFill(['foto_perfil' => '/storage/' . $ruta])->save();

        return to_route('profile.edit')->with('success', 'Foto de perfil actualizada.');
    }

    /**
     * Quita la foto de perfil: se vuelven a mostrar las iniciales.
     */
    public function quitarFoto(Request $request): RedirectResponse
    {
        $user = $request->user();
        $this->eliminarFoto($user->foto_perfil);
        $user->forceFill(['foto_perfil' => null])->save();

        return to_route('profile.edit')->with('success', 'Foto de perfil eliminada.');
    }

    /** Solo borra archivos subidos desde esta pantalla. */
    private function eliminarFoto(?string $foto): void
    {
        if ($foto && str_starts_with($foto, '/storage/usuarios/fotos/')) {
            Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
        }
    }

    /**
     * Delete the user's account.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();

        // Antes de cerrar la sesión, para que quede el autor
        \App\Services\AuditService::registrarAccesosUsuario($user, \App\Services\AuditService::accesosDe($user), 'eliminar');

        \App\Services\BitacoraService::cierreSesion($user, 'eliminó su cuenta');
        Auth::logout();

        $user->delete();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
