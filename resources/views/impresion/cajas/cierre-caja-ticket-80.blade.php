@extends('impresion.layouts.base-ticket')

@section('titulo', 'Cierre de Caja #' . $apertura->id)

@section('contenido')
@php
    $__ingEf = collect(data_get($efectivoEsperado ?? [], 'efectivo.ingresos_por_tipo', []));
    $__ingNo = collect(data_get($efectivoEsperado ?? [], 'no_efectivo.ingresos_por_tipo', []));
    $__esPago = fn ($r) => in_array(data_get($r, 'codigo'), ['PAGO', 'PAGO_CREDITO', 'COBRO_CREDITO'], true);
    $cxcEfectivo = (float) $__ingEf->filter($__esPago)->sum('total');
    $cxcOtros = (float) $__ingNo->filter($__esPago)->sum('total');
    if (! $__ingEf->count() && ! $__ingNo->count()) { $cxcEfectivo = (float) ($montoPagosCreditos ?? 0); }
@endphp
<div class="separador mb-2"></div>

{{-- ✅ TÍTULO PRINCIPAL --}}
<div class="bold center">CIERRE DE CAJA</div>
<div class="center">Cierre Caja Folio #{{ $cierre->id }}</div>
<div class="center" style="margin-top: 1px;">
    {{ now()->format('d/m/Y H:i') }}
</div>
<div class="separador"></div>
{{-- ✅ RANGO DE VENTAS --}}
@if($rangoVentasIds['minId'] && $rangoVentasIds['maxId'] && $rangoVentasIds['totalVentas'] > 0)
<div style="margin-bottom: 2px;">
    <small>Ventas: {{ $rangoVentasIds['minId'] }} - {{ $rangoVentasIds['maxId'] }}</small>
</div>
<div class="separador"></div>
@endif

<div class="separador"></div>

{{-- ✅ INFORMACIÓN DE LA CAJA --}}
<table style="width: 100%; border-collapse: collapse;">
    <tbody>
        <tr>
            <td style="text-align: left; padding: 1px 0; font-weight: bold;">Caja:</td>
            <td style="text-align: right; padding: 1px 0;">{{ $apertura->caja->nombre }}</td>
        </tr>
        <tr>
            <td style="text-align: left; padding: 1px 0; font-weight: bold;">Apertura:</td>
            <td style="text-align: right; padding: 1px 0;">#{{ $apertura->id }}</td>
        </tr>
        <tr>
            <td style="text-align: left; padding: 1px 0; font-weight: bold;">Responsable:</td>
            <td style="text-align: right; padding: 1px 0;">{{ substr($usuario->name, 0, 20) }}</td>
        </tr>
        <tr>
            <td style="text-align: left; padding: 1px 0; font-weight: bold;">Apertura:</td>
            <td style="text-align: right; padding: 1px 0;">{{ $apertura->fecha->format('d/m H:i') }}</td>
        </tr>
        @if($cierre)
        <tr>
            <td style="text-align: left; padding: 1px 0; font-weight: bold;">Cierre:</td>
            <td style="text-align: right; padding: 1px 0;">{{ $cierre->created_at->format('d/m H:i') }}</td>
        </tr>
        @endif
    </tbody>
</table>

<div class="separador"></div>



{{-- ✅ VENTAS APROBADAS POR TIPO DE PAGO (INCLUYENDO CEROS) --}}
@if($ventasPorTipoPagoCompleto && count($ventasPorTipoPagoCompleto) > 0)
<div class="center" style="margin-bottom: 2px; font-weight: bold;">
    VENTAS
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px;">
    <tbody>
        @php
        $totalVentasDesglose = 0;
        $totalCantidadDesglose = 0;
        @endphp
        @foreach($ventasPorTipoPagoCompleto as $tipo => $resumen)
        @php
        $totalVentasDesglose += $resumen['total'];
        $totalCantidadDesglose += $resumen['cantidad'];
        @endphp
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">{{ str_contains(mb_strtoupper($tipo), 'TRANSF') || str_contains(mb_strtoupper($tipo), 'QR') ? 'Transf./QR' : mb_substr($tipo, 0, 12) }}</td>
            <td style="text-align: center; padding: 1px 0;">{{ $resumen['cantidad'] }}</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($resumen['total'], 2) }}</td>
        </tr>
        @endforeach
        @php
        // Agregar ventas a crédito al total
        $cantidadCreditos = $cantidadVentasCredito ?? 0;
        if($sumatorialVentasCredito && $sumatorialVentasCredito > 0) {
        $totalVentasDesglose += $sumatorialVentasCredito;
        $totalCantidadDesglose += $cantidadCreditos;
        }
        @endphp
        @if($sumatorialVentasCredito && $sumatorialVentasCredito > 0)
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">Crédito</td>
            <td style="text-align: center; padding: 1px 0;">{{ $cantidadCreditos }}</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($sumatorialVentasCredito, 2) }}</td>
        </tr>
        @endif
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000; font-weight: bold; background: #f0f0f0;">
            <td style="text-align: left; padding: 1px 0;">TOTAL VENTAS</td>
            <td style="text-align: center; padding: 1px 0;">{{ $totalCantidadDesglose }}</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($totalVentasDesglose, 2) }}</td>
        </tr>
    </tbody>
</table>

<div class="separador"></div>
@endif


{{-- ✅ TOTAL PAGOS DE CRÉDITO RECIBIDOS (SIMPLIFICADO) --}}

<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px;">
    <tbody>
        <tr style="border-top: 1px solid #000;">
            <td style="text-align: left; padding: 1px 0;">CXC Efectivo</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($cxcEfectivo, 2) }}</td>
        </tr>
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000;">
            <td style="text-align: left; padding: 1px 0;">CXC Transf./QR</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($cxcOtros, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000; font-weight: bold; background: #f0f0f0;">
            <td style="text-align: left; padding: 1px 0;">TOTAL CXC</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($cxcEfectivo + $cxcOtros, 2) }}</td>
        </tr>
    </tbody>
</table>

<div class="separador"></div>


{{-- ✅ VENTAS ANULADAS (OPCIÓN 3) --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px;">
    <tbody>
        <tr>
            <td style="text-align: left; padding: 1px 0;">Ventas anuladas:</td>
            <td style="text-align: right; padding: 1px 0;">
                {{ number_format($sumatorialVentasAnuladas, 2) }}
            </td>
        </tr>
        <tr>
            <td style="text-align: left; padding: 1px 0;">Devuelto en efectivo:</td>
            <td style="text-align: right; padding: 1px 0;">
                {{ number_format($sumatorialVentasAnuladas, 2) }}
            </td>
        </tr>

    </tbody>
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px; border-bottom: 1px solid #000;">
    <tbody>
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000;">
            <td style="text-align: left; padding: 1px 0;">Ventas Total Factura:</td>
            <td style="text-align: right; padding: 1px 0;">0</td>
        </tr>
        <tr style="border-top: 1px solid #000 font-weight: bold;">
            <td style="text-align: left; padding: 1px 0;">Ventas Total Sin Factura:</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($totalVentasDesglose, 2) }}</td>
        </tr>

    </tbody>
</table>

<div class="separador"></div>


<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px;">
    <tbody>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">+ CXC Efectivo</td>
            <td style="text-align: right; padding: 1px 0;">+{{ number_format($cxcEfectivo, 2) }}</td>
        </tr>

        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000; font-weight: bold; background: #ffe6e6;">
            <td style="text-align: left; padding: 1px 0;">- TOTAL EGRESOS:</td>
            <td style="text-align: right; padding: 1px 0;">-{{ number_format($totalEgresos ?? 0, 2) }}</td>
        </tr>
    </tbody>
</table>

<div class="separador"></div>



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
{{-- ✅ RESUMEN FINANCIERO --}}

<table style="width: 100%; border-collapse: collapse;">
    <tbody>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0; ">Apertura (efectivo):</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($apertura->monto_apertura, 2) }}</td>
        </tr>
        <tr style="border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; background: #fff3c4; font-size: 1.15em;">
            <td style="text-align: left; padding: 2px 0;">TOTAL ESPERADO:</td>
            <td style="text-align: right; padding: 2px 0;">{{ number_format($totalEsperado, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0; padding-left: 6px;">Efectivo (cajón){{ $qrIncluidoEnEsperado ? '*' : '' }}:</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($efectivoParte, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
            <td style="text-align: left; padding: 1px 0; padding-left: 6px;">+ Transf./QR (banco):</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($qrNeto, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000; font-weight: bold;">
            <td style="text-align: left; padding: 1px 0;">Efectivo contado (cajón):</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($cierre->monto_real, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000; font-weight: bold;">
            <td style="text-align: left; padding: 1px 0;">Diferencia efectivo:</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($cierre->diferencia, 2) }}</td>
        </tr>
        @if($qrIncluidoEnEsperado)
        <tr><td colspan="2" style="font-size: 7px; padding: 1px 0;">* Cierre anterior: el esperado guardado incluía Transf/QR</td></tr>
        @endif

    </tbody>
</table>

<div class="separador"></div>
<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px; border-bottom: 1px solid #000;">
    <tbody>
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000; font-weight: bold; background: #f0f0f0;">

            <td style="text-align: left; padding: 1px 0;">Ventas Totales:</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($totalVentasDesglose, 2) }}</td>
        </tr>

    </tbody>
</table>

<div class="separador"></div>


{{-- ✅ OBSERVACIONES --}}
@if($cierre->observaciones)
<div style="">
    <strong>Obs:</strong><br>
    {{ Str::limit($cierre->observaciones, 120) }}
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
{{-- ✅ VENTAS DE ESTA CAJA EN ENTREGAS (referencial) --}}
<div class="bold center">VENTAS EN ENTREGAS <span style="font-weight: normal; font-size: 0.85em;">(referencial)</span></div>
<table style="width: 100%; border-collapse: collapse; margin-bottom: 2px;">
    <tbody>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">{{ $veT['ventas'] }} ventas · {{ $veT['entregas'] }} entregas</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veT['total'], 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">Efectivo confirmado</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veT['efectivo'], 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">Transf./QR</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veTransf, 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">Crédito</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veT['credito'], 2) }}</td>
        </tr>
        <tr style="border-bottom: 1px dotted #ccc;">
            <td style="text-align: left; padding: 1px 0;">Por cobrar</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veT['por_cobrar'], 2) }}</td>
        </tr>
        <tr style="border-top: 1px solid #000; border-bottom: 1px solid #000; font-weight: bold; background: #f0f0f0;">
            <td style="text-align: left; padding: 1px 0;">TOTAL COBRADO</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veCobrado, 2) }}</td>
        </tr>
        <tr>
            <td style="text-align: left; padding: 1px 0;">Conciliación con caja</td>
            <td style="text-align: right; padding: 1px 0; font-weight: bold;">{{ $veCuadra ? 'CUADRA' : 'NO CUADRA ' . number_format($veC['diferencia'], 2) }}</td>
        </tr>
        @if($veNoRecibido > 0)
        <tr>
            <td style="text-align: left; padding: 1px 0;">Efvo. cobrado por QR/pend.</td>
            <td style="text-align: right; padding: 1px 0;">{{ number_format($veNoRecibido, 2) }}</td>
        </tr>
        @endif
    </tbody>
</table>
<div class="separador"></div>
@endif

{{-- ✅ MONEDA Y USUARIO --}}
<div class="center" style="">
    <strong>Moneda: BOB</strong>
</div>

<div class="separador"></div>

<div class="center" style="margin-top: 2px; ">
    <div>{{ is_string($usuario) ? $usuario : $usuario->name }}</div>
</div>
@endsection
