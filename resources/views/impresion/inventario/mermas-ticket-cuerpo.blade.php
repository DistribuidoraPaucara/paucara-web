{{-- Cuerpo común de los tickets de merma (80 y 58 mm). Recibe $merma y $chico (58 mm). --}}
@php
    $chico = $chico ?? false;
    $detM = $merma['detalles'] ?? [];
    $fechaM = !empty($merma['fecha']) ? \Carbon\Carbon::parse($merma['fecha']) : null;
    $totalM = (float) ($merma['costo_total'] ?? 0);
    $num = fn ($n, $d = 2) => number_format((float) $n, $d);
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2), '0'), '.');
    $sinHistorico = collect($detM)->contains(fn ($d) => empty($d['costo_historico']));
    $fsTit = $chico ? '12px' : '14px';
    $fsSub = $chico ? '8px' : '11px';
@endphp
<div class="separador"></div>

<div class="center" style="font-weight: bold; font-size: {{ $fsTit }}; letter-spacing: 1px;">MERMA DE INVENTARIO</div>
<div class="center" style="font-weight: bold;">{{ $merma['numero'] ?? 'S/N' }}</div>
<div class="center">{{ optional($fechaM)->format('d/m/Y H:i') }} &middot; Folio #{{ $merma['id'] }}</div>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td style="width: {{ $chico ? '30%' : '32%' }}; vertical-align: top;"><strong>Tipo:</strong></td><td>{{ $merma['tipo_label'] ?? $merma['tipo_merma'] ?? '-' }}</td></tr>
    <tr><td style="vertical-align: top;"><strong>Almacén:</strong></td><td>{{ $merma['almacen']['nombre'] ?? '-' }}</td></tr>
    <tr><td style="vertical-align: top;"><strong>Registró:</strong></td><td>{{ $merma['usuario']['name'] ?? 'Sistema' }}</td></tr>
    @if(!empty($merma['motivo']))
    <tr><td style="vertical-align: top;"><strong>Motivo:</strong></td><td>{!! nl2br(e($merma['motivo'])) !!}</td></tr>
    @endif
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr style="border-bottom: 1px solid #000;">
        <td style="font-weight: bold; padding-bottom: 2px;">PRODUCTO</td>
        <td style="font-weight: bold; text-align: right; padding-bottom: 2px;">Bs</td>
    </tr>
    @foreach($detM as $i => $d)
    <tr>
        <td style="padding-top: 4px; vertical-align: top;"><strong>{{ $i + 1 }}. {{ $d['producto']['nombre'] ?? '-' }}</strong></td>
        <td style="padding-top: 4px; text-align: right; vertical-align: top; white-space: nowrap; font-weight: bold;">{{ $num($d['costo_total']) }}{{ empty($d['costo_historico']) ? '*' : '' }}</td>
    </tr>
    <tr>
        <td colspan="2" style="font-size: {{ $fsSub }}; padding-left: 10px; border-bottom: 1px dotted #999; padding-bottom: 3px;">
            {{ $cant($d['cantidad']) }} {{ $d['producto']['unidad'] ?? 'u' }} x {{ $num($d['costo_unitario']) }}
            @if(!empty($d['producto']['sku'])) &middot; {{ $d['producto']['sku'] }}@endif
            @if(count($d['lotes'] ?? []))
                <br>Lote: {{ collect($d['lotes'])->map(fn ($l) => $l['lote'] . ' (' . $cant($l['cantidad']) . ')')->implode(', ') }}
            @endif
        </td>
    </tr>
    @endforeach
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td>Productos</td><td style="text-align: right;">{{ count($detM) }}</td></tr>
    <tr><td>Unidades perdidas</td><td style="text-align: right;">{{ $cant($merma['total_unidades'] ?? 0) }}</td></tr>
    <tr>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: {{ $fsTit }};">COSTO TOTAL</td>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: {{ $fsTit }}; text-align: right; white-space: nowrap;">Bs {{ $num($totalM) }}</td>
    </tr>
</table>

<div style="margin-top: 3px; font-size: {{ $fsSub }};"><strong>Son:</strong> {{ \App\Helpers\FormatHelper::montoEnLetras($totalM) }}</div>

@if($sinHistorico)
<div style="margin-top: 3px; font-size: {{ $fsSub }};">* Costo actual: no se guardó el costo al registrar.</div>
@endif

@if(!empty($merma['observaciones']))
<div class="separador"></div>
<div style="font-size: {{ $chico ? '9px' : '11px' }};"><strong>Obs.:</strong><br>{!! nl2br(e($merma['observaciones'])) !!}</div>
@endif

<div class="separador"></div>
<div class="center" style="font-size: {{ $chico ? '8px' : '10px' }};">Impreso: {{ now()->format('d/m/Y H:i') }}</div>
