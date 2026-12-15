@extends('impresion.layouts.base-ticket')

@section('titulo', 'Merma ' . ($merma['numero'] ?? '#' . $merma['id']))

@section('contenido')
@include('impresion.inventario.mermas-ticket-cuerpo', ['merma' => $merma, 'chico' => false])
@endsection
