<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

class CheckUserActive
{
    /**
     * Corta el paso si el usuario, su cliente o su empleado están desactivados.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = Auth::user();
        $motivo = $user?->motivoSinAcceso();

        // Cerrar la sesión de la app se permite siempre
        if ($motivo === null || $request->is('api/logout')) {
            return $next($request);
        }

        Log::warning('❌ [CheckUserActive] Usuario sin acceso', [
            'user_id' => $user->id,
            'motivo' => $motivo,
            'is_api' => $request->is('api/*'),
            'request_path' => $request->path(),
        ]);

        // Con token no hay sesión que cerrar: se rechaza cada petición, y si
        // le devuelven el acceso puede seguir con el mismo token.
        if ($request->is('api/*')) {
            return response()->json([
                'success' => false,
                'message' => $motivo,
                'error' => $motivo,
                'status' => 'unauthorized',
            ], 401);
        }

        \App\Services\BitacoraService::cierreSesion($user, 'acceso desactivado');
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // El login muestra los errores del campo 'email'
        return redirect()->route('login')
            ->with('error', $motivo)
            ->withErrors(['email' => $motivo]);
    }
}
