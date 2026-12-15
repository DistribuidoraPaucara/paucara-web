{{--
    Error 500 (respaldo). Página autónoma: no usa Vite, base de datos ni sesión,
    para que se muestre aunque falle cualquiera de ellos.
    En producción, las visitas de la app usan la página Inertia "Error" (bootstrap/app.php);
    esta vista queda para cuando eso no es posible.
--}}
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title>500 · Algo salió mal</title>
    <style>
        :root {
            --bg: #f8fafc;
            --grid: rgba(148, 163, 184, .14);
            --ghost: rgba(226, 232, 240, .7);
            --card: rgba(255, 255, 255, .92);
            --border: #e2e8f0;
            --text: #0f172a;
            --muted: #475569;
            --soft: #64748b;
            --accent: #e11d48;
            --accent-bg: #fff1f2;
            --accent-ring: #fecdd3;
            --btn: #0f172a;
            --btn-text: #fff;
            --btn-hover: #1e293b;
            --chip: #f1f5f9;
        }

        @media (prefers-color-scheme: dark) {
            :root {
                --bg: #0b0f14;
                --grid: rgba(148, 163, 184, .07);
                --ghost: rgba(255, 255, 255, .03);
                --card: rgba(16, 21, 28, .92);
                --border: rgba(255, 255, 255, .08);
                --text: #f1f5f9;
                --muted: #94a3b8;
                --soft: #64748b;
                --accent: #fb7185;
                --accent-bg: rgba(244, 63, 94, .1);
                --accent-ring: rgba(244, 63, 94, .25);
                --btn: #f8fafc;
                --btn-text: #0f172a;
                --btn-hover: #e2e8f0;
                --chip: rgba(255, 255, 255, .04);
            }
        }

        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 40px 16px;
            overflow: hidden;
            position: relative;
            font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            background: var(--bg);
            color: var(--text);
            -webkit-font-smoothing: antialiased;
        }

        .grid {
            position: absolute;
            inset: 0;
            pointer-events: none;
            background-image:
                linear-gradient(to right, var(--grid) 1px, transparent 1px),
                linear-gradient(to bottom, var(--grid) 1px, transparent 1px);
            background-size: 40px 40px;
            -webkit-mask-image: radial-gradient(ellipse at center, #000 30%, transparent 75%);
            mask-image: radial-gradient(ellipse at center, #000 30%, transparent 75%);
        }

        .ghost {
            position: absolute;
            pointer-events: none;
            user-select: none;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-weight: 700;
            font-size: min(34vw, 22rem);
            line-height: 1;
            letter-spacing: -.05em;
            color: var(--ghost);
        }

        .card {
            position: relative;
            width: 100%;
            max-width: 32rem;
            padding: 32px;
            border: 1px solid var(--border);
            border-radius: 16px;
            background: var(--card);
            box-shadow: 0 20px 50px -12px rgba(15, 23, 42, .25);
            -webkit-backdrop-filter: blur(8px);
            backdrop-filter: blur(8px);
        }

        .head { display: flex; align-items: center; gap: 12px; }

        .icon {
            width: 48px;
            height: 48px;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 12px;
            background: var(--accent-bg);
            box-shadow: inset 0 0 0 1px var(--accent-ring);
            color: var(--accent);
        }

        .code {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 13px;
            font-weight: 600;
            letter-spacing: .08em;
            color: var(--accent);
        }

        h1 { margin-top: 20px; font-size: 24px; font-weight: 600; letter-spacing: -.02em; }

        p.text { margin-top: 8px; font-size: 14px; line-height: 1.6; color: var(--muted); }

        ul { margin-top: 16px; list-style: none; font-size: 12px; color: var(--soft); }
        ul li { display: flex; gap: 8px; margin-top: 4px; }
        ul li::before { content: ""; width: 4px; height: 4px; margin-top: 7px; flex-shrink: 0; border-radius: 50%; background: var(--soft); }

        .ref {
            margin-top: 16px;
            display: inline-flex;
            gap: 6px;
            padding: 4px 8px;
            border-radius: 6px;
            background: var(--chip);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 11px;
            color: var(--soft);
        }

        .debug {
            margin-top: 16px;
            padding: 10px 12px;
            border: 1px solid var(--accent-ring);
            border-radius: 8px;
            background: var(--accent-bg);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 12px;
            line-height: 1.5;
            color: var(--text);
            word-break: break-word;
            max-height: 180px;
            overflow: auto;
        }
        .debug strong { display: block; margin-bottom: 4px; color: var(--accent); font-family: inherit; }

        .actions { margin-top: 28px; display: flex; flex-wrap: wrap; gap: 8px; }

        .btn {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 8px 16px;
            border-radius: 8px;
            font: inherit;
            font-size: 14px;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            transition: background-color .15s;
        }
        .btn svg { width: 16px; height: 16px; }
        .btn-primary { border: 0; background: var(--btn); color: var(--btn-text); }
        .btn-primary:hover { background: var(--btn-hover); }
        .btn-secondary { border: 1px solid var(--border); background: transparent; color: var(--text); font-weight: 500; }
        .btn-secondary:hover { background: var(--chip); }
        .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

        @media (max-width: 480px) {
            .card { padding: 24px; }
            h1 { font-size: 21px; }
            .btn { flex: 1; justify-content: center; }
        }
    </style>
</head>
<body>
    <div class="grid" aria-hidden="true"></div>
    <span class="ghost" aria-hidden="true">500</span>

    <main class="card">
        <div class="head">
            <span class="icon" aria-hidden="true">
                {{-- server-crash --}}
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 10H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
                    <path d="M6 14H4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2h-2" />
                    <path d="M6 6h.01" /><path d="M6 18h.01" /><path d="m13 6-4 6h6l-4 6" />
                </svg>
            </span>
            <span class="code">ERROR 500</span>
        </div>

        <h1>Algo salió mal</h1>
        <p class="text">
            Ocurrió un error en el servidor y no se pudo completar la acción. Ya quedó registrado.
            Intenta de nuevo en unos segundos.
        </p>

        <ul>
            <li>Si estabas guardando algo, revisa si se guardó antes de repetirlo.</li>
            <li>Si el problema sigue, avisa al administrador con la hora que aparece abajo.</li>
        </ul>

        <span class="ref">Hora: {{ now()->format('d/m/Y H:i:s') }}</span>

        @if(config('app.debug') && isset($exception))
            <div class="debug">
                <strong>{{ class_basename($exception) }}</strong>
                {{ $exception->getMessage() ?: 'Sin mensaje' }}
                <br>{{ str_replace(base_path() . DIRECTORY_SEPARATOR, '', $exception->getFile()) }}:{{ $exception->getLine() }}
            </div>
        @endif

        <div class="actions">
            <button type="button" class="btn btn-primary" onclick="location.reload()">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" />
                    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" />
                </svg>
                Reintentar
            </button>
            <a href="javascript:history.back()" class="btn btn-secondary">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m12 19-7-7 7-7" /><path d="M19 12H5" />
                </svg>
                Volver
            </a>
            <a href="/" class="btn btn-secondary">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                    <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                </svg>
                Ir al inicio
            </a>
        </div>
    </main>
</body>
</html>
