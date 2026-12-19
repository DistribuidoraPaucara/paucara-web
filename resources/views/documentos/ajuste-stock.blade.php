<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Ajuste de Stock</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: DejaVu Sans, sans-serif; color: #1e293b; font-size: 11px; }
        .container { padding: 28px 32px; }

        .header { border-bottom: 2px solid #d97706; padding-bottom: 10px; margin-bottom: 14px; }
        .header td { vertical-align: bottom; }
        .header h1 { font-size: 18px; color: #0f172a; letter-spacing: 0.5px; }
        .header .sub { font-size: 10px; color: #64748b; margin-top: 2px; }
        .header .meta { text-align: right; font-size: 10px; color: #475569; line-height: 1.5; }

        .info { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 14px; }
        .info td { background: #f8fafc; border: 1px solid #e2e8f0; padding: 6px 8px; width: 25%; vertical-align: top; }
        .label { font-size: 8.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 2px; }
        .value { font-size: 11.5px; font-weight: bold; color: #0f172a; }

        .section-title { font-size: 10px; font-weight: bold; color: #92400e; text-transform: uppercase; letter-spacing: 0.6px; margin: 4px 0 5px; }
        .section-title span { color: #64748b; font-weight: normal; text-transform: none; letter-spacing: 0; }

        .tabla { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        .tabla th { font-size: 8.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px; text-align: right; padding: 5px 8px; border-bottom: 1.5px solid #cbd5e1; background: #f8fafc; }
        .tabla th.izq { text-align: left; }
        .tabla td { padding: 4px 8px; border-bottom: 1px solid #f1f5f9; text-align: right; font-family: DejaVu Sans Mono, monospace; }
        .tabla td.izq { text-align: left; font-family: DejaVu Sans, sans-serif; }
        .tabla tr.grupo td { background: #f1f5f9; font-size: 8.5px; font-weight: bold; color: #475569; text-transform: uppercase; letter-spacing: 0.6px; padding: 3px 8px; text-align: left; font-family: DejaVu Sans, sans-serif; }
        .tabla tr.cambio td { background: #fffbeb; }
        .tabla tr.cambio td.izq { font-weight: bold; }
        .antes { color: #64748b; }
        .despues { font-weight: bold; color: #0f172a; }
        .pos { color: #15803d; font-weight: bold; }
        .neg { color: #b91c1c; font-weight: bold; }
        .cero { color: #cbd5e1; }

        .nota { border-left: 3px solid #f59e0b; background: #fffbeb; padding: 6px 8px; margin-bottom: 8px; }
        .nota.gris { border-left-color: #64748b; background: #f8fafc; }
        .nota .label { color: #92400e; }
        .nota.gris .label { color: #475569; }

        .aviso { font-size: 9px; color: #92400e; margin: -8px 0 12px; }

        .firmas { width: 100%; margin-top: 46px; }
        .firmas td { width: 50%; padding: 0 24px; text-align: center; }
        .firmas .linea { border-top: 1px solid #334155; padding-top: 4px; font-size: 9.5px; color: #475569; }

        .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 8.5px; color: #94a3b8; }
    </style>
</head>
<body>
<div class="container">
    <table class="header" width="100%">
        <tr>
            <td>
                <h1>AJUSTE DE STOCK DE PRESTABLES</h1>
                <div class="sub">{{ $empresa }} · Documento de control de inventario</div>
            </td>
            <td class="meta">
                @if(!empty($numero))<strong>{{ $numero }}</strong><br>@endif
                {{ $fecha }}
            </td>
        </tr>
    </table>

    <table class="info">
        <tr>
            <td><div class="label">Prestable</div><div class="value">{{ $prestable_nombre }}</div></td>
            <td><div class="label">Código</div><div class="value">{{ $prestable_codigo }}</div></td>
            <td><div class="label">Almacén</div><div class="value">{{ $almacen }}</div></td>
            <td><div class="label">Usuario</div><div class="value">{{ $usuario }}</div></td>
        </tr>
    </table>

    @foreach($secciones as $seccion)
        <div class="section-title">
            {{ $seccion['titulo'] }}
            @if($seccion['nombre'] !== $prestable_nombre)<span>· {{ $seccion['nombre'] }} ({{ $seccion['codigo'] }})</span>@endif
        </div>
        <table class="tabla">
            <thead>
                <tr>
                    <th class="izq">Columna</th>
                    <th>Antes</th>
                    <th>Después</th>
                    <th>Cambio</th>
                </tr>
            </thead>
            <tbody>
                @php $grupoActual = null; @endphp
                @foreach($seccion['filas'] as $f)
                    @if($f['grupo'] !== $grupoActual)
                        @php $grupoActual = $f['grupo']; @endphp
                        <tr class="grupo"><td colspan="4">{{ $f['grupo'] }}</td></tr>
                    @endif
                    <tr class="{{ $f['cambio'] !== 0 ? 'cambio' : '' }}">
                        <td class="izq">{{ $f['etiqueta'] }}</td>
                        <td class="antes">{{ $f['antes'] }}</td>
                        <td class="despues">{{ $f['despues'] }}</td>
                        <td class="{{ $f['cambio'] > 0 ? 'pos' : ($f['cambio'] < 0 ? 'neg' : 'cero') }}">
                            {{ $f['cambio'] > 0 ? '+' . $f['cambio'] : ($f['cambio'] < 0 ? '−' . abs($f['cambio']) : '—') }}
                        </td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endforeach

    @unless($detalle_completo)
        <p class="aviso">Ajuste registrado antes del detalle completo: solo se conservan disponible, préstamo a clientes y deuda con proveedores.</p>
    @endunless

    @if($motivo)
        <div class="nota">
            <div class="label">Motivo del ajuste</div>
            <div>{{ $motivo }}</div>
        </div>
    @endif

    @if($comentarios)
        <div class="nota gris">
            <div class="label">Comentarios</div>
            <div>{{ $comentarios }}</div>
        </div>
    @endif

    <table class="firmas">
        <tr>
            <td><div class="linea">Responsable del ajuste</div></td>
            <td><div class="linea">Revisado por</div></td>
        </tr>
    </table>

    <div class="footer">Generado automáticamente el {{ now()->format('d/m/Y H:i:s') }}</div>
</div>
</body>
</html>
