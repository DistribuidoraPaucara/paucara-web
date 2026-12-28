<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;

class AuthenticatedSessionController extends Controller
{
    /**
     * Show the login page.
     */
    public function create(Request $request): Response
    {
        return Inertia::render('auth/login', [
            'canResetPassword' => Route::has('password.request'),
            'status' => $request->session()->get('status'),
            'vitrina' => $this->vitrina(),
        ]);
    }

    /**
     * Imágenes del panel visual del login: logo de la empresa, banners
     * vigentes y, de respaldo, un mosaico de productos visibles en la app.
     * La página es pública: solo imágenes y nombres, nunca precios ni stock.
     * Se cachea unos minutos para que el login siga siendo rápido.
     */
    private function vitrina(): array
    {
        try {
            return Cache::remember('login_vitrina', now()->addMinutes(10), function () {
                $empresa = \App\Models\Empresa::principal();

                $banners = \App\Models\BannerPublicitario::vigentes()
                    ->orderBy('orden')
                    ->limit(5)
                    ->get(['id', 'titulo', 'descripcion', 'imagen'])
                    ->map(fn ($b) => [
                        'titulo' => $b->titulo,
                        'descripcion' => $b->descripcion,
                        'imagen' => '/storage/' . ltrim($b->imagen, '/'),
                    ])
                    ->values();

                // El mosaico solo hace falta si no hay banners
                $productos = $banners->isEmpty()
                    ? \App\Models\Producto::query()
                        ->where('activo', true)
                        ->where('visible_app', true)
                        ->whereHas('imagenes')
                        ->with(['imagenes' => fn ($q) => $q->orderByDesc('es_principal')->orderBy('orden')])
                        ->inRandomOrder()
                        ->limit(18)
                        ->get(['id', 'nombre'])
                        ->map(fn ($p) => ['nombre' => $p->nombre, 'imagen' => $p->imagenes->first()?->url])
                        ->filter(fn ($p) => $p['imagen'])
                        ->values()
                    : collect();

                return [
                    'empresa' => $empresa?->nombre_comercial ?: $empresa?->razon_social,
                    'logo' => $empresa?->getLogoUrl('principal'),
                    'logo_compacto' => $empresa?->getLogoUrl('compacto'),
                    'banners' => $banners->all(),
                    'productos' => $productos->all(),
                ];
            });
        } catch (\Throwable $e) {
            // El login nunca debe fallar por las imágenes
            Log::warning('No se pudo armar la vitrina del login', ['error' => $e->getMessage()]);

            return ['empresa' => null, 'logo' => null, 'logo_compacto' => null, 'banners' => [], 'productos' => []];
        }
    }

    /**
     * Handle an incoming authentication request.
     */
    public function store(LoginRequest $request): RedirectResponse
    {
        $request->authenticate();

        $request->session()->regenerate();
        \App\Services\BitacoraService::inicioSesion($request->user());

        // 🔍 DEBUG: Verificar qué usuario está autenticado
        $authenticatedUser = auth()->user();
        $sessionId = $request->session()->getId();
        \Illuminate\Support\Facades\Log::info('🔍 [AuthenticatedSessionController] Usuario autenticado:', [
            'user_id' => $authenticatedUser->id,
            'user_name' => $authenticatedUser->name,
            'user_email' => $authenticatedUser->email,
            'session_id' => $sessionId,
        ]);

        // ✅ Generar token SANCTUM para WebSocket
        $token = $authenticatedUser->createToken('api-token')->plainTextToken;

        // 🔍 DEBUG: Verificar el token creado
        $tokenParts = explode('|', $token);
        \Illuminate\Support\Facades\Log::info('🔍 [AuthenticatedSessionController] Token creado:', [
            'token_id' => $tokenParts[0] ?? 'unknown',
            'token_preview' => substr($token, 0, 20) . '...',
            'user_id' => $authenticatedUser->id,
            'session_id' => $sessionId,
        ]);

        // ✅ Guardar el token en sesión para pasarlo al dashboard via Inertia
        $request->session()->put('sanctum_token', $token);

        // ✅ NUEVO: Guardar también el token ID en sesión (para referencia)
        $tokenParts = explode('|', $token);
        $request->session()->put('sanctum_token_id', $tokenParts[0] ?? null);

        // ✅ Hacer que la sesión persista inmediatamente
        $request->session()->save();

        \Illuminate\Support\Facades\Log::info('✅ [AuthenticatedSessionController] Token guardado en sesión y guardado:', [
            'token_preview' => substr($token, 0, 20) . '...',
            'session_id' => $sessionId,
            'has_sanctum_token' => $request->session()->has('sanctum_token'),
        ]);

        // ✅ CAMBIO IMPORTANTE: Redirigir a dashboard-redirect en lugar de dashboard
        // El backend (DashboardService) decidirá a qué dashboard debe ir el usuario
        // basado en sus roles. El frontend NO tiene lógica de negocios.
        return redirect()->intended(route('dashboard-redirect', absolute: false));
    }

    /**
     * Destroy an authenticated session.
     */
    public function destroy(Request $request): RedirectResponse
    {
        // 🔍 DEBUG: Log antes de logout
        \Illuminate\Support\Facades\Log::info('🔍 [AuthenticatedSessionController] Logout iniciado:', [
            'user_id' => auth()->user()?->id,
            'session_id' => $request->session()->getId(),
        ]);

        \App\Services\BitacoraService::cierreSesion($request->user());
        Auth::guard('web')->logout();

        // ✅ Limpiar token Sanctum de la sesión
        $request->session()->forget('sanctum_token');

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // 🔍 DEBUG: Log después de logout
        \Illuminate\Support\Facades\Log::info('🔍 [AuthenticatedSessionController] Logout completado:', [
            'new_session_id' => $request->session()->getId(),
            'sanctum_token_exists' => $request->session()->has('sanctum_token'),
        ]);

        return redirect('/');
    }
}
