@php
    $m = $resumen['moneda'];
    $fmt = fn ($n) => number_format((float) $n, 2, '.', ',');
    $angosto = $anchoMm <= 58;
    $estadoDe = fn ($v) => strtoupper((string) data_get($v, 'estadoDocumento.codigo', data_get($v, 'estado_documento.codigo', '')));
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Reporte de ventas</title>
    <style>
        @page { margin: 8px {{ $angosto ? 6 : 9 }}px; }
        * { box-sizing: border-box; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: {{ $angosto ? '7px' : '8px' }}; color: #000; margin: 0; }
        table { border-collapse: collapse; width: 100%; }
        td { vertical-align: top; padding: 1px 0; }
        .center { text-align: center; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
        .nowrap { white-space: nowrap; }
        .chico { font-size: {{ $angosto ? '6px' : '6.5px' }}; }
        .linea { border-top: 1px dashed #000; margin: 4px 0; }
        .doble { border-top: 2px solid #000; margin: 4px 0; }
        .titulo { font-size: {{ $angosto ? '9px' : '10px' }}; font-weight: bold; letter-spacing: 0.5px; }
        .grande { font-size: {{ $angosto ? '10px' : '12px' }}; font-weight: bold; }
        .tachado { text-decoration: line-through; }
    </style>
</head>
<body>
    <div class="center">
        <div class="bold">{{ $empresa->nombre_comercial ?? '' }}</div>
        @if(!empty($empresa->telefono))<div class="chico">Tel. {{ $empresa->telefono }}</div>@endif
    </div>
    <div class="doble"></div>
    <div class="center titulo">REPORTE DE VENTAS</div>
    <div class="center chico">{{ $periodo ?? 'Todas las fechas' }}</div>
    <div class="center chico">Impreso {{ now()->format('d/m/Y H:i') }}@if($generadoPor) · {{ \Illuminate\Support\Str::limit($generadoPor, 18) }}@endif</div>
    @if(count($etiquetas))
        <div class="linea"></div>
        @foreach($etiquetas as $e)
            <div class="chico">{{ $e }}</div>
        @endforeach
    @endif

    <div class="linea"></div>
    <table>
        <tr>
            <td class="chico bold">FOLIO / CLIENTE</td>
            <td class="chico bold right">TOTAL</td>
        </tr>
    </table>
    <div class="linea"></div>

    <table>
        @forelse($ventas as $v)
            @php
                $anulada = $estadoDe($v) === 'ANULADO';
                $fecha = data_get($v, 'created_at') ?? data_get($v, 'fecha');
                $fecha = $fecha ? \Carbon\Carbon::parse($fecha) : null;
            @endphp
            <tr>
                <td>
                    <span class="bold">#{{ data_get($v, 'id') }}</span>
                    <span class="chico">{{ $fecha?->format('d/m H:i') }}{{ $anulada ? ' · ANULADA' : '' }}</span>
                    <div class="chico">{{ \Illuminate\Support\Str::limit(data_get($v, 'cliente.nombre') ?? 'Sin cliente', $angosto ? 24 : 34) }}</div>
                    <div class="chico">{{ data_get($v, 'tipoPago.nombre') ?? data_get($v, 'tipo_pago.nombre') ?? '' }}</div>
                </td>
                <td class="right nowrap bold {{ $anulada ? 'tachado' : '' }}">{{ $fmt(data_get($v, 'total', 0)) }}</td>
            </tr>
        @empty
            <tr><td class="center" colspan="2">Sin ventas para los filtros seleccionados</td></tr>
        @endforelse
    </table>

    <div class="doble"></div>
    <table>
        <tr>
            <td>Ventas válidas</td>
            <td class="right bold">{{ $resumen['cantidad'] }}</td>
        </tr>
        <tr>
            <td>Ticket promedio</td>
            <td class="right">{{ $fmt($resumen['promedio']) }}</td>
        </tr>
        @if($resumen['anuladas'])
            <tr>
                <td>Anuladas ({{ $resumen['anuladas'] }})</td>
                <td class="right tachado">{{ $fmt($resumen['monto_anuladas']) }}</td>
            </tr>
        @endif
    </table>

    @if(count($resumen['por_pago']))
        <div class="linea"></div>
        <div class="chico bold">POR TIPO DE PAGO</div>
        <table>
            @foreach($resumen['por_pago'] as $p)
                <tr>
                    <td>{{ \Illuminate\Support\Str::limit($p['nombre'], $angosto ? 16 : 24) }} <span class="chico">({{ $p['cantidad'] }})</span></td>
                    <td class="right nowrap">{{ $fmt($p['monto']) }}</td>
                </tr>
            @endforeach
        </table>
    @endif

    <div class="doble"></div>
    <table>
        <tr>
            <td class="grande">TOTAL</td>
            <td class="right grande nowrap">{{ $m }} {{ $fmt($resumen['monto']) }}</td>
        </tr>
    </table>
    <div class="center chico" style="margin-top: 4px;">Total sin ventas anuladas</div>
</body>
</html>
