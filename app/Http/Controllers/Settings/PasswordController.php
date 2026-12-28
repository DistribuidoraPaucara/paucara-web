<?php

namespace App\Http\Controllers\Settings;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class PasswordController extends Controller
{
    /**
     * Show the user's password settings page.
     */
    public function edit(): Response
    {
        return Inertia::render('settings/password');
    }

    /**
     * Update the user's password.
     * ✅ MEJORADO (2026-03-17): Cierra la sesión y redirecciona al login después de actualizar
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', Password::defaults(), 'confirmed'],
        ]);

        $user = $request->user();
        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        Log::info('🔐 Contraseña actualizada', [
            'user_id' => $user->id,
            'user_email' => $user->email,
            'timestamp' => now(),
        ]);

        // ✅ NUEVO (2026-03-17): Cerrar sesión después de cambiar contraseña
        \App\Services\BitacoraService::cierreSesion($user, 'cambió su contraseña');
        Auth::logout();

        // ✅ Invalidar la sesión del usuario
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        Log::info('🚪 Sesión cerrada tras cambio de contraseña', [
            'user_id' => $user->id,
        ]);

        // ✅ Redirigir al login con mensaje de éxito
        return redirect()->route('login')->with('status', 'Contraseña actualizada. Por favor, inicia sesión de nuevo.');
    }

    /**
     * API: cambia la contraseña del usuario de la app. Sigue conectado en este
     * teléfono y se cierran sus otras sesiones de la app.
     */
    public function updateApi(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', Password::defaults(), 'confirmed', 'different:current_password'],
        ], [
            'current_password.current_password' => 'La contraseña actual no es correcta.',
            'password.min' => 'La contraseña nueva debe tener al menos :min caracteres.',
            'password.confirmed' => 'Las contraseñas no coinciden.',
            'password.different' => 'La contraseña nueva debe ser distinta de la actual.',
        ]);

        $user = $request->user();
        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        $actual = $user->currentAccessToken();
        $user->tokens()
            ->when($actual?->id, fn ($tokens, $id) => $tokens->where('id', '!=', $id))
            ->delete();

        Log::info('🔐 Contraseña actualizada desde la app', ['user_id' => $user->id]);

        return ApiResponse::success(null, 'Contraseña actualizada');
    }
}
