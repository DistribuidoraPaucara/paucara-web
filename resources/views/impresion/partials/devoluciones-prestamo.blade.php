{{-- Devoluciones vigentes del préstamo: cuándo se registraron y cuánto dinero se entregó. Recibe $prestamo; opcionales: $letra, $textoGarantia y $textoDanos --}}
@php
    $devolucionesVigentes = $prestamo->devoluciones
        ->reject(fn($d) => in_array($d->estado, ['ANULADA', 'CANCELADA']))
        ->sortBy('id');
@endphp
@foreach($devolucionesVigentes as $dev)
    <div style="border-top: 1px dashed #000; margin-top: 3px; padding-top: 3px; font-size: {{ $letra ?? '12px' }}; text-align: left;">
        <strong>Devolución #{{ $dev->id }}</strong><br>
        Registrada: <strong>{{ optional($dev->created_at)->format('d/m/Y H:i') ?? 'N/D' }}</strong><br>
        @if($dev->fecha_devolucion && $dev->created_at && ! $dev->fecha_devolucion->isSameDay($dev->created_at))
            Fecha de devolución: {{ $dev->fecha_devolucion->format('d/m/Y') }}<br>
        @endif
        @if($prestamo->monto_garantia > 0)
            {{ $textoGarantia ?? 'Garantía entregada al cliente' }}: <strong>Bs {{ number_format($dev->monto_garantia_devuelta_total ?? 0, 2) }}</strong><br>
        @endif
        @if($dev->monto_cobrado_daño_total > 0)
            {{ $textoDanos ?? 'Cobrado por daños' }}: <strong>Bs {{ number_format($dev->monto_cobrado_daño_total, 2) }}</strong><br>
        @endif
    </div>
@endforeach
