@extends('impresion.layouts.base-ticket')

@section('titulo', 'Ajuste ' . ($ajuste['numero'] ?? '#' . $ajuste['id']))

@section('contenido')

@include('impresion.inventario.ajuste-ticket-cuerpo', ['ajuste' => $ajuste, 'chico' => false])

@endsection
