<?php

use App\Http\Middleware\CanOpenCaja;
use App\Http\Middleware\CheckCajaAbierta;
use App\Http\Middleware\CheckPlatformAccess;
use App\Http\Middleware\CheckUserActive;
use App\Http\Middleware\CheckUserAttributes;
use App\Http\Middleware\ExecutionTracer;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: [
            __DIR__.'/../routes/web.php',
            __DIR__.'/../routes/auth.php',  // ✅ Incluir rutas de autenticación
        ],
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // ✅ Confiar en proxies (necesario para Railway y otros hosts con proxies)
        $middleware->trustProxies(at: '*');

        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(append: [
            ExecutionTracer::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            CheckUserActive::class,
            CheckUserAttributes::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->api(prepend: [
            \Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful::class,
            \Illuminate\Http\Middleware\HandleCors::class,
        ]);

        $middleware->api(append: [
            ExecutionTracer::class,
            CheckUserActive::class,
            CheckUserAttributes::class,
        ]);

        // ✅ Excluir rutas del middleware CSRF
        $middleware->validateCsrfTokens(except: [
            'test-csrf',
            'api/*',  // 🔐 Las APIs usan Sanctum, no CSRF
        ]);

        // Aliases for Spatie Permission middlewares
        $middleware->alias([
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
            'caja.abierta' => CheckCajaAbierta::class,
            'can.open.caja' => CanOpenCaja::class,
            'platform' => CheckPlatformAccess::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Las rutas api/* responden siempre JSON (401 si no hay sesión) en vez de
        // redirigir al login. Así una llamada fetch sin sesión no guarda su URL
        // como destino "intended" y el login no termina mostrando JSON.
        $exceptions->shouldRenderJsonWhen(
            fn ($request) => $request->is('api/*') || $request->expectsJson()
        );

        // Páginas de error con el diseño de la app (Inertia) en vez de las vistas Blade sueltas.
        // 403/404 siempre; 500/503 solo sin APP_DEBUG (en desarrollo se mantiene la traza).
        $exceptions->respond(function (\Symfony\Component\HttpFoundation\Response $response, \Throwable $e, \Illuminate\Http\Request $request) {
            $status = $response->getStatusCode();

            if ($request->is('api/*') || ($request->expectsJson() && ! $request->header('X-Inertia'))) {
                return $response;
            }

            if ($status === 419) {
                return back()->with('error', 'La sesión expiró. Vuelve a intentarlo.');
            }

            $mostrar = in_array($status, [403, 404], true) || (in_array($status, [500, 503], true) && ! config('app.debug'));
            if (! $mostrar) {
                return $response;
            }

            // En 403 se muestra el motivo solo si es un mensaje propio (abort(403, '...') en español)
            $mensaje = null;
            if ($status === 403) {
                $texto = trim($e->getMessage());
                if ($texto !== '' && ! preg_match('/unauthorized|forbidden|does not have|permission|not authorized/i', $texto)) {
                    $mensaje = $texto;
                }
            }

            return \Inertia\Inertia::render('Error', ['status' => $status, 'message' => $mensaje])
                ->toResponse($request)
                ->setStatusCode($status);
        });
    })->create();
