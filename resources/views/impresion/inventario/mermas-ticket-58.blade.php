@extends('impresion.layouts.base-ticket')

@section('titulo', 'Merma ' . ($merma['numero'] ?? '#' . $merma['id']))

@section('contenido')
<div style="font-size: 10px;">
@include('impresion.inventario.mermas-ticket-cuerpo', ['merma' => $merma, 'chico' => true])
</div>
@endsection
