@php
    $bs = fn($v) => number_format((float) $v, 2, ',', '.');
    $cant = fn($v) => rtrim(rtrim(number_format((float) $v, 2, ',', '.'), '0'), ',');
    $fecha = fn($f) => \Carbon\Carbon::parse($f)->format('d/m/Y');
    $verVentas = in_array($contenido, ['completo', 'ventas']);
    $verProductos = in_array($contenido, ['completo', 'productos']);
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Entregas - {{ $chofer['nombre'] }}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        @page { margin: 3mm; }
        body { font-family: 'DejaVu Sans Mono', 'Courier New', monospace; font-size: 10px; line-height: 1.3; color: #000; }
        .c { text-align: center; }
        .r { text-align: right; }
        .b { font-weight: bold; }
        .sep { border-top: 1px dashed #000; margin: 5px 0; }
        .sep2 { border-top: 1px solid #000; margin: 5px 0; }
        table { width: 100%; border-collapse: collapse; }
        td { padding: 1px 0; vertical-align: top; }
        .h { font-size: 12px; font-weight: bold; }
        .mini { font-size: 9px; }
    </style>
</head>
<body>
    <div class="c h">{{ $empresa->nombre_comercial ?? '' }}</div>
    @if(!empty($empresa?->telefono))<div class="c mini">Cel: {{ $empresa->telefono }}</div>@endif
    <div class="sep2"></div>
    <div class="c b">ENTREGAS POR CHOFER</div>
    <div class="sep"></div>
    <table>
        <tr><td>Chofer:</td><td class="r b">{{ $chofer['nombre'] }}</td></tr>
        <tr><td>Desde:</td><td class="r">{{ $fecha($fecha_desde) }}</td></tr>
        <tr><td>Hasta:</td><td class="r">{{ $fecha($fecha_hasta) }}</td></tr>
        @if($busqueda !== '')<tr><td>Búsqueda:</td><td class="r">{{ $busqueda }}</td></tr>@endif
        <tr><td>Impreso:</td><td class="r">{{ $fecha_impresion->format('d/m/Y H:i') }}</td></tr>
    </table>
    <div class="sep"></div>
    <table>
        <tr><td>Ventas entregadas</td><td class="r b">{{ $totales['ventas'] }}</td></tr>
        @if($busqueda === '')
            <tr><td class="mini">&nbsp; Completas / con devolución</td><td class="r mini">{{ $resumen['confirmaciones_completas'] }} / {{ $resumen['devoluciones_parciales'] }}</td></tr>
        @endif
        <tr><td>Rechazos</td><td class="r b">{{ $totales['rechazos'] }}@if($totales['rechazos'] > 0) · {{ $bs($totales['rechazos_monto']) }}@endif</td></tr>
        <tr><td>Total vendido (Bs)</td><td class="r">{{ $bs($totales['total_venta']) }}</td></tr>
        <tr><td>Devuelto (Bs)</td><td class="r">{{ $bs($totales['devuelto']) }}</td></tr>
        <tr><td class="b">Neto entregado (Bs)</td><td class="r b">{{ $bs($totales['neto']) }}</td></tr>
        <tr><td>Unidades</td><td class="r">{{ $cant($totales['unidades']) }}</td></tr>
        @if($totales['en_combos'] > 0)
            <tr><td class="mini">&nbsp; sueltas / en combos</td><td class="r mini">{{ $cant($totales['unidades'] - $totales['en_combos']) }} / {{ $cant($totales['en_combos']) }}</td></tr>
        @endif
    </table>

    @if($verProductos)
        <div class="sep2"></div>
        <div class="b">PRODUCTOS ({{ $productos->count() }})</div>
        <div class="sep"></div>
        <table>
            @forelse($productos as $p)
                <tr><td colspan="2">{{ $p['nombre'] }}</td></tr>
                <tr>
                    @php $enCombos = (float) ($p['cantidad_en_combos'] ?? 0); @endphp
                    <td class="mini">&nbsp; <b>{{ $cant($p['cantidad_total']) }}</b> {{ $p['unidad_medida'] }}@if($enCombos > 0)<br>&nbsp; ({{ $cant($p['cantidad_total'] - $enCombos) }} sueltas + {{ $cant($enCombos) }} combo)@endif</td>
                    <td class="r">{{ $bs($p['valor_total']) }}</td>
                </tr>
            @empty
                <tr><td>Sin productos</td></tr>
            @endforelse
        </table>
        <div class="sep"></div>
        <table><tr><td class="b">TOTAL Bs</td><td class="r b">{{ $bs($totales['neto']) }}</td></tr></table>
    @endif

    @if($verVentas)
        <div class="sep2"></div>
        <div class="b">VENTAS ({{ $ventas->count() }})</div>
        <div class="sep"></div>
        <table>
            @forelse($ventas as $v)
                <tr>
                    <td>{{ $v['numero_venta'] }}@if(!empty($v['reemplaza']))<br><span class="mini">reemplaza {{ $v['reemplaza']['numero_venta'] }}</span>@endif</td>
                    <td class="r">{{ $bs($v['total_venta']) }}</td>
                </tr>
                <tr>
                    <td class="mini" colspan="2">
                        &nbsp; {{ \Illuminate\Support\Str::limit($v['cliente']['nombre'] ?? '—', 30) }}
                        · {{ \Carbon\Carbon::parse($v['confirmado_en'])->format('d/m H:i') }}
                        @if($v['tipo_confirmacion'] !== 'COMPLETA') · DEV {{ $bs($v['monto_devuelto']) }}@endif
                    </td>
                </tr>
            @empty
                <tr><td>Sin ventas</td></tr>
            @endforelse
        </table>
        <div class="sep"></div>
        <table><tr><td class="b">TOTAL VENDIDO Bs</td><td class="r b">{{ $bs($totales['total_venta']) }}</td></tr></table>

        @if($rechazos->isNotEmpty())
            <div class="sep2"></div>
            <div class="b">RECHAZOS ({{ $rechazos->count() }})</div>
            <div class="sep"></div>
            <table>
                @foreach($rechazos as $v)
                    <tr>
                        <td>{{ $v['numero_venta'] }}</td>
                        <td class="r">{{ $bs($v['total_venta']) }}</td>
                    </tr>
                    <tr>
                        <td class="mini" colspan="2">
                            &nbsp; {{ \Illuminate\Support\Str::limit($v['cliente']['nombre'] ?? '—', 30) }}
                            · {{ \Carbon\Carbon::parse($v['confirmado_en'])->format('d/m H:i') }} · {{ mb_strtoupper($v['tipo_label']) }}
                        </td>
                    </tr>
                @endforeach
            </table>
            <div class="sep"></div>
            <table><tr><td class="b">SIN ENTREGAR Bs</td><td class="r b">{{ $bs($totales['rechazos_monto']) }}</td></tr></table>
        @endif
    @endif

    <div class="sep"></div>
    <div class="c mini">Cantidades netas (descontadas las devoluciones)</div>
</body>
</html>
