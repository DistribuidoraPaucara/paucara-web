{{-- Cuerpo común de los tickets de ajuste (80 y 58 mm). Recibe $ajuste y $chico (58 mm). --}}
@php
    $chico = $chico ?? false;
    $lineas = $ajuste['lineas'] ?? [];
    $fechaA = !empty($ajuste['fecha']) ? \Carbon\Carbon::parse($ajuste['fecha']) : null;
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2), '0'), '.');
    $entradas = (float) ($ajuste['entradas'] ?? 0);
    $salidas = (float) ($ajuste['salidas'] ?? 0);
    $neto = $entradas - $salidas;
    $fsTit = $chico ? '12px' : '14px';
    $fsSub = $chico ? '8px' : '11px';
@endphp
<div class="separador"></div>

<div class="center" style="font-weight: bold; font-size: {{ $fsTit }}; letter-spacing: 1px;">AJUSTE DE INVENTARIO</div>
<div class="center" style="font-weight: bold;">{{ $ajuste['numero'] ?? 'S/N' }}</div>
<div class="center">{{ optional($fechaA)->format('d/m/Y H:i') }} &middot; Folio #{{ $ajuste['id'] }}</div>
@if(!empty($ajuste['anulado']))
<div class="center" style="margin-top: 3px; border: 2px solid #000; font-weight: bold;">*** ANULADO ***</div>
@endif

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td style="width: {{ $chico ? '30%' : '32%' }}; vertical-align: top;"><strong>Almacén:</strong></td><td>{{ $ajuste['almacen'] }}</td></tr>
    <tr><td style="vertical-align: top;"><strong>Registró:</strong></td><td>{{ $ajuste['usuario'] }}</td></tr>
    @if(!empty($ajuste['motivo']))
    <tr><td style="vertical-align: top;"><strong>Motivo:</strong></td><td>{!! nl2br(e($ajuste['motivo'])) !!}</td></tr>
    @endif
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr style="border-bottom: 1px solid #000;">
        <td style="font-weight: bold; padding-bottom: 2px;">PRODUCTO</td>
        <td style="font-weight: bold; text-align: right; padding-bottom: 2px;">CANT.</td>
    </tr>
    @foreach($lineas as $i => $l)
    <tr>
        <td style="padding-top: 4px; vertical-align: top;"><strong>{{ $i + 1 }}. {{ $l['producto'] }}</strong></td>
        <td style="padding-top: 4px; text-align: right; vertical-align: top; white-space: nowrap; font-weight: bold;">{{ $l['entrada'] ? '+' : '-' }}{{ $cant($l['cantidad']) }}</td>
    </tr>
    <tr>
        <td colspan="2" style="font-size: {{ $fsSub }}; padding-left: 10px; border-bottom: 1px dotted #999; padding-bottom: 3px;">
            {{ $l['entrada'] ? 'Entrada' : 'Salida' }} &middot; stock {{ $cant($l['antes']) }} &raquo; {{ $cant($l['despues']) }}
            @if(!empty($l['sku'])) &middot; {{ $l['sku'] }}@endif
            @if(!empty($l['lote'])) &middot; Lote {{ $l['lote'] }}@endif
            @if(!empty($l['tipo']))<br>{{ $l['tipo'] }}@endif
        </td>
    </tr>
    @endforeach
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td>Productos</td><td style="text-align: right;">{{ count($lineas) }}</td></tr>
    <tr><td>Entraron</td><td style="text-align: right;">{{ $entradas > 0 ? '+' : '' }}{{ $cant($entradas) }}</td></tr>
    <tr><td>Salieron</td><td style="text-align: right;">{{ $salidas > 0 ? '-' : '' }}{{ $cant($salidas) }}</td></tr>
    <tr>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: {{ $fsTit }};">DIFERENCIA</td>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: {{ $fsTit }}; text-align: right; white-space: nowrap;">{{ $neto > 0 ? '+' : ($neto < 0 ? '-' : '') }}{{ $cant(abs($neto)) }}</td>
    </tr>
</table>

@if(!empty($ajuste['anulado']) && !empty($ajuste['anulacion']['motivo']))
<div class="separador"></div>
<div style="font-size: {{ $fsSub }};"><strong>Anulado:</strong> {{ $ajuste['anulacion']['motivo'] }}</div>
@endif

<div class="separador"></div>
<div class="center" style="font-size: {{ $chico ? '8px' : '10px' }};">Impreso: {{ now()->format('d/m/Y H:i') }}</div>
