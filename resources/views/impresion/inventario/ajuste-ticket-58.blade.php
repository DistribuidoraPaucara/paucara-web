@extends('impresion.layouts.base-ticket')

@section('titulo', 'Ajuste ' . ($ajuste['numero'] ?? '#' . $ajuste['id']))

@section('contenido')
<div style="font-size: 10px;">
@include('impresion.inventario.ajuste-ticket-cuerpo', ['ajuste' => $ajuste, 'chico' => true])
</div>
@endsection
