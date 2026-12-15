@extends('impresion.layouts.base-ticket')

@section('titulo', 'Cierre de Caja #' . $apertura->id)

@section('contenido')
<div class="separador"></div>

{{-- Título --}}
<div class="center bold" style="font-size: 10px;">CIERRE DE CAJA</div>
<div class="center">#{{ $apertura->id }}</div>
<div class="center" style="margin-top: 3px; font-size: 7px;">
    {{ now()->format('d/m/Y H:i') }}
</div>

<div class="separador"></div>

{{-- Información de la caja --}}
<div style="font-size: 7px;">
    <div><strong>Caja:</strong> {{ $apertura->caja->nombre }}</div>
    <div><strong>Responsable:</strong> {{ $usuario->name }}</div>
</div>

<div class="separador"></div>

{{-- Período --}}
<div style="font-size: 6px;">
    <div><strong>Apertura:</strong> {{ $apertura->fecha->format('d/m/Y H:i') }}</div>
    @if($cierre)
    <div><strong>Cierre:</strong> {{ $cierre->created_at->format('d/m/Y H:i') }}</div>
    @endif
</div>

<div class="separador"></div>

{{-- Resumen financiero --}}
<div class="totales">
    @php
    // ✅ 2026-12-09: el esperado impreso es el GUARDADO en el cierre (coincide con la diferencia).
    // Transferencias/QR se muestran aparte: se verifican en el banco, no se cuentan.
    $esperadoCierre = (float) ($cierre->monto_esperado ?? ($efectivoEsperado['total'] ?? 0));
    $qrNeto = (float) ($efectivoEsperado['no_efectivo']['neto'] ?? 0);
    $qrIncluidoEnEsperado = abs($qrNeto) >= 0.01
        && abs($esperadoCierre - (float) ($efectivoEsperado['total_general'] ?? 0)) < 0.01
        && abs($esperadoCierre - (float) ($efectivoEsperado['total'] ?? 0)) >= 0.01;
    // Total esperado = efectivo + transferencias/QR (guardado en el cierre; si no, se calcula)
    $totalEsperado = $cierre->monto_total_esperado !== null
        ? (float) $cierre->monto_total_esperado
        : ($qrIncluidoEnEsperado ? $esperadoCierre : $esperadoCierre + $qrNeto);
    // Parte en efectivo (en cierres antiguos el esperado guardado incluía QR)
    $efectivoParte = $qrIncluidoEnEsperado ? $esperadoCierre - $qrNeto : $esperadoCierre;
@endphp
<table style="width: 100%; font-size: 7px;">
        <tr>
            <td>Apertura:</td>
            <td class="right"><strong>{{ number_format($apertura->monto_apertura, 2) }}</strong></td>
        </tr>
        <tr>
            <td>Ingresos:</td>
            <td class="right">{{ number_format($totalIngresos, 2) }}</td>
        </tr>
        <tr>
            <td>Egresos:</td>
            <td class="right">-{{ number_format($totalEgresos, 2) }}</td>
        </tr>
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000; background: #fff3c4;">
            <td><strong>TOTAL ESPERADO:</strong></td>
            <td class="right"><strong>{{ number_format($totalEsperado, 2) }}</strong></td>
        </tr>
        <tr>
            <td>&nbsp;Efectivo{{ $qrIncluidoEnEsperado ? '*' : '' }}:</td>
            <td class="right">{{ number_format($efectivoParte, 2) }}</td>
        </tr>
        <tr>
            <td>&nbsp;+ Transf/QR:</td>
            <td class="right">{{ number_format($qrNeto, 2) }}</td>
        </tr>
        <tr style="border-top: 1px solid #000;">
            <td><strong>Efvo contado:</strong></td>
            <td class="right"><strong>{{ number_format($cierre->monto_real, 2) }}</strong></td>
        </tr>
    </table>
    @if($qrIncluidoEnEsperado)
    <div style="font-size: 6px;">* Cierre anterior: incluye Transf/QR</div>
    @endif
</div>

<div class="separador"></div>

{{-- Diferencia --}}
<div class="center" style="font-size: 8px; font-weight: bold;">
    @if($cierre->diferencia == 0)
    <div style="color: #000;">✓ DIFERENCIA: 0.00</div>
    @elseif($cierre->diferencia > 0)
    <div style="color: #000;">↑ SOBRANTE: {{ number_format($cierre->diferencia, 2) }}</div>
    @else
    <div style="color: #000;">↓ FALTANTE: {{ number_format(abs($cierre->diferencia), 2) }}</div>
    @endif
</div>

<div class="separador"></div>

{{-- Rango de Ventas por IDs --}}
@if($rangoVentasIds['minId'] && $rangoVentasIds['maxId'] && $rangoVentasIds['totalVentas'] > 0)
<div style="font-size: 6px; text-align: center;">
    <strong>RANGO VENTAS (IDs)</strong>
    <div style="margin-top: 1px; font-size: 5px;">
        #{{ $rangoVentasIds['minId'] }} → #{{ $rangoVentasIds['maxId'] }} ({{ $rangoVentasIds['totalVentas'] }} vtas)
    </div>
</div>

<div class="separador"></div>
@endif

{{-- Rango de Fechas --}}
<div style="font-size: 6px; text-align: center;">
    <strong>RANGO DE FECHAS</strong>
    @if($primeraVenta)
    <div style="margin-top: 1px; font-size: 5px;">V: {{ $primeraVenta->format('d/m H:i') }} - {{ $ultimaVenta->format('H:i') }}</div>
    @else
    <div style="margin-top: 1px; font-size: 5px; color: #999;">Sin ventas</div>
    @endif
    @if($primerMovimiento)
    <div style="font-size: 5px;">M: {{ $primerMovimiento->format('d/m H:i') }} - {{ $ultimoMovimiento->format('H:i') }}</div>
    @endif
</div>

<div class="separador"></div>

{{-- Resumen por Tipos de Pago --}}
<div style="font-size: 6px; text-align: center;">
    <strong>MOV. POR TIPO PAGO</strong>
    @php
    $totalPagos = 0;
    $totalCantidadPagos = 0;
    @endphp
    @foreach($ventasPorTipoPago as $tipoPago => $resumen)
    @php
    $totalPagos += $resumen['total'];
    $totalCantidadPagos += $resumen['cantidad'];
    @endphp
    <div style="font-size: 5px; margin-top: 1px;">
        {{ substr($tipoPago, 0, 8) }}: {{ $resumen['cantidad'] }} - {{ number_format($resumen['total'], 2) }}
    </div>
    @endforeach

    {{-- Sumatoria Total --}}
    <div style="border-top: 1px solid #000; margin-top: 1px; padding-top: 1px; font-size: 5px; font-weight: bold;">
        TOTAL: {{ $totalCantidadPagos }} - {{ number_format($totalPagos, 2) }}
    </div>
</div>

<div class="separador"></div>

{{-- Resumen por Tipos de Operación --}}
@if($movimientosAgrupados->count() > 0)
<div style="font-size: 6px; text-align: center;">
    <strong>MOV. POR TIPO</strong>
    @php
    $totalMovimientos = 0;
    $totalCantidadMovs = 0;
    @endphp
    @foreach($movimientosAgrupados as $tipoOp => $movs)
    @php
        $total = $movs->sum('monto');
        $cantidad = $movs->count();
        $totalMovimientos += $total;
        $totalCantidadMovs += $cantidad;
    @endphp
    <div style="font-size: 5px; margin-top: 1px;">
        {{ substr($tipoOp, 0, 10) }}: {{ $cantidad }} - {{ number_format(abs($total), 2) }}
    </div>
    @endforeach

    {{-- Sumatoria Total --}}
    <div style="border-top: 1px solid #000; margin-top: 1px; padding-top: 1px; font-size: 5px; font-weight: bold;">
        TOTAL: {{ $totalCantidadMovs }} - {{ number_format(abs($totalMovimientos), 2) }}
    </div>
</div>

<div class="separador"></div>
@endif

@if($cierre->observaciones)
<div style="font-size: 6px;">
    <strong>Obs:</strong><br>
    {{ Str::limit($cierre->observaciones, 100) }}
</div>

<div class="separador"></div>
@endif

@php
    $ve = $ventasEntregas ?? null;
    $veT = $ve['totales'] ?? null;
    $veC = $ve['conciliacion'] ?? null;
    $veHay = $veT && ($veT['ventas'] ?? 0) > 0;
    if ($veHay) {
        $veTransf = (float) $veT['transferencia'] + (float) $veT['otros'];
        $veCobrado = (float) $veT['efectivo'] + $veTransf;
        $veCuadra = abs((float) ($veC['diferencia'] ?? 0)) < 0.01;
        $veNoRecibido = max(0, (float) ($veC['efectivo_no_recibido'] ?? 0));
        $veMotivos = collect($veC['ventas_con_diferencia'] ?? [])->pluck('motivos')->flatten()->countBy();
    }
@endphp
@if($veHay)
{{-- Ventas en entregas (referencial) --}}
<div class="center bold" style="font-size: 7px;">VENTAS EN ENTREGAS (ref.)</div>
<table style="width: 100%; font-size: 7px;">
    <tr><td>{{ $veT['ventas'] }} vtas · {{ $veT['entregas'] }} entr.</td><td class="right">{{ number_format($veT['total'], 2) }}</td></tr>
    <tr><td>Efectivo conf.:</td><td class="right">{{ number_format($veT['efectivo'], 2) }}</td></tr>
    <tr><td>Transf/QR:</td><td class="right">{{ number_format($veTransf, 2) }}</td></tr>
    <tr><td>Crédito:</td><td class="right">{{ number_format($veT['credito'], 2) }}</td></tr>
    <tr><td>Por cobrar:</td><td class="right">{{ number_format($veT['por_cobrar'], 2) }}</td></tr>
    <tr style="border-top: 1px solid #000;"><td><strong>Total cobrado:</strong></td><td class="right"><strong>{{ number_format($veCobrado, 2) }}</strong></td></tr>
    <tr><td>Conciliación:</td><td class="right"><strong>{{ $veCuadra ? 'CUADRA' : 'NO CUADRA' }}</strong></td></tr>
</table>
<div class="separador"></div>
@endif

{{-- Moneda --}}
<div class="center" style="font-size: 6px;">
    <strong>Moneda: BOB</strong>
</div>

<div class="separador"></div>

<div class="center" style="font-size: 5px; margin-top: 3px;">
    <div>{{ is_string($usuario) ? $usuario : $usuario->name }}</div>
</div>

@endsection
