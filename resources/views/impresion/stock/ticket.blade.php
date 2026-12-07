@php
    $fmt = fn ($n) => number_format((float) $n, 2, '.', ',');
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2, '.', ','), '0'), '.');
    $angosto = $anchoMm <= 58;
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Reporte de stock</title>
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
        .fila td { padding-bottom: 3px; }
    </style>
</head>
<body>
    <div class="center">
        <div class="bold">{{ $empresa->nombre_comercial ?? '' }}</div>
        @if(!empty($empresa->telefono))<div class="chico">Tel. {{ $empresa->telefono }}</div>@endif
    </div>
    <div class="doble"></div>
    <div class="center titulo">REPORTE DE STOCK</div>
    <div class="center chico">Al {{ now()->format('d/m/Y H:i') }}@if($generadoPor) · {{ \Illuminate\Support\Str::limit($generadoPor, 18) }}@endif</div>
    @if(!empty($filtros['orden']))<div class="center chico">Orden: {{ $filtros['orden'] }}</div>@endif
    @if(count($etiquetas))
        <div class="linea"></div>
        @foreach($etiquetas as $e)
            <div class="chico">{{ $e }}</div>
        @endforeach
    @endif

    <div class="linea"></div>
    <table>
        <tr>
            <td class="chico bold">PRODUCTO</td>
            <td class="chico bold right">STOCK</td>
        </tr>
    </table>
    <div class="linea"></div>

    <table>
        @forelse($stock as $s)
            @php
                $reservado = (float) data_get($s, 'cantidad_reservada', 0);
                $lotes = (int) data_get($s, 'lotes_cantidad', 0);
                $vence = data_get($s, 'fecha_vencimiento_proximo');
            @endphp
            <tr class="fila">
                <td>
                    <div class="bold">{{ \Illuminate\Support\Str::limit(data_get($s, 'producto_nombre'), $angosto ? 26 : 36) }}</div>
                    <div class="chico">
                        #{{ data_get($s, 'producto_id') }}
                        @if(empty($filtros['almacen'])) · {{ \Illuminate\Support\Str::limit(data_get($s, 'almacen_nombre'), 14) }}@endif
                        @if($lotes > 1) · {{ $lotes }} lotes @elseif(data_get($s, 'lote')) · L. {{ data_get($s, 'lote') }}@endif
                        @if($vence) · V. {{ $vence }}@endif
                    </div>
                    <div class="chico">Disp. {{ $cant(data_get($s, 'cantidad_disponible', 0)) }}@if($reservado > 0) · Res. {{ $cant($reservado) }}@endif</div>
                </td>
                <td class="right nowrap bold">{{ $cant(data_get($s, 'cantidad', 0)) }}</td>
            </tr>
        @empty
            <tr><td colspan="2" class="center chico" style="padding: 8px 0;">Sin registros para los filtros.</td></tr>
        @endforelse
    </table>

    <div class="doble"></div>
    <table>
        <tr><td>Productos</td><td class="right">{{ number_format($resumen['productos']) }}</td></tr>
        <tr><td>Registros</td><td class="right">{{ number_format($resumen['registros']) }}</td></tr>
        <tr><td>Stock</td><td class="right">{{ $cant($resumen['stock']) }}</td></tr>
        <tr><td>Disponible</td><td class="right">{{ $cant($resumen['disponible']) }}</td></tr>
        <tr><td>Reservado</td><td class="right">{{ $cant($resumen['reservado']) }}</td></tr>
        @if($resumen['sin_stock'] > 0)<tr><td>Sin stock</td><td class="right">{{ number_format($resumen['sin_stock']) }}</td></tr>@endif
    </table>
    <div class="linea"></div>
    <table>
        <tr>
            <td class="bold">VALOR (P. venta)</td>
            <td class="right grande nowrap">Bs {{ $fmt($resumen['valor']) }}</td>
        </tr>
    </table>
    <div class="linea"></div>
    <div class="center chico">Documento de referencia</div>
</body>
</html>
