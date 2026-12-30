<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | SIN (Servicio de Impuestos Nacionales) - Bolivia
    |--------------------------------------------------------------------------
    |
    | Configuración para la integración con el Sistema de Facturación
    | Electrónica del SIN de Bolivia.
    |
    */
    'sin' => [
        'api_url' => env('SIN_API_URL', 'https://pilotosiatservicios.impuestos.gob.bo/v2/FacturacionCodigos'),
        'nit_emisor' => env('SIN_NIT_EMISOR'),
        'codigo_punto_venta' => env('SIN_CODIGO_PUNTO_VENTA', 0),
        'codigo_sucursal' => env('SIN_CODIGO_SUCURSAL', 0),
        'token' => env('SIN_TOKEN'),
        'ambiente' => env('SIN_AMBIENTE', 'piloto'), // piloto o produccion
        'modalidad' => env('SIN_MODALIDAD', 1),       // 1=Electronico, 2=Computarizada
    ],

    /*
    |--------------------------------------------------------------------------
    | Google Maps API
    |--------------------------------------------------------------------------
    |
    | Configuración para Google Maps API utilizada para geocodificación,
    | visualización de mapas, cálculo de rutas y logística.
    |
    */
    'google_maps' => [
        'api_key' => env('GOOGLE_MAPS_API_KEY'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Notificaciones recurrentes
    |--------------------------------------------------------------------------
    |
    | Clave compartida con el servidor de sockets (socketpaucara-s) para
    | ejecutar las notificaciones recurrentes. Debe ser la misma en ambos .env
    |
    */
    // Avisos al cliente por WhatsApp (API oficial de Meta). Apagado mientras WHATSAPP_ENABLED no sea true.
    'whatsapp' => [
        'enabled' => env('WHATSAPP_ENABLED', false),
        'version' => env('WHATSAPP_API_VERSION', 'v27.0'),
        'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
        'token' => env('WHATSAPP_TOKEN'),
        'app_secret' => env('WHATSAPP_APP_SECRET'),
        'verify_token' => env('WHATSAPP_VERIFY_TOKEN'),
        // Con un número aquí, todos los avisos van a ese número y no a los clientes
        'numero_prueba' => env('WHATSAPP_NUMERO_PRUEBA'),
        'idioma' => env('WHATSAPP_IDIOMA', 'es'),
        'plantillas' => [
            'recibido' => env('WHATSAPP_PLANTILLA_RECIBIDO', 'pedido_recibido'),
            'aceptado' => env('WHATSAPP_PLANTILLA_ACEPTADO', 'pedido_aceptado'),
            'no_aceptado' => env('WHATSAPP_PLANTILLA_NO_ACEPTADO', 'pedido_no_aceptado'),
            'en_camino' => env('WHATSAPP_PLANTILLA_EN_CAMINO', 'pedido_en_camino'),
            'entregado' => env('WHATSAPP_PLANTILLA_ENTREGADO', 'pedido_entregado'),
            'entregado_pdf' => env('WHATSAPP_PLANTILLA_ENTREGADO_PDF', 'pedido_entregado_pdf'),
            'rechazado' => env('WHATSAPP_PLANTILLA_RECHAZADO', 'pedido_rechazado'),
            'no_encontrado' => env('WHATSAPP_PLANTILLA_NO_ENCONTRADO', 'pedido_no_encontrado'),
        ],
        // Adjunta el comprobante al aviso de entregado. Encender cuando Meta apruebe su plantilla.
        'comprobante_pdf' => env('WHATSAPP_COMPROBANTE_PDF', false),
    ],

    'notificaciones' => [
        'api_key' => env('NOTIFICACIONES_API_KEY'),
    ],

    /*
    |--------------------------------------------------------------------------
    | PDF to Image Service (Python)
    |--------------------------------------------------------------------------
    |
    | Configuración para el servicio de conversión PDF → Imagen
    | Usa un servicio Python remoto para mejor calidad y compresión
    | Fallback automático a ImageMagick si el servicio no está disponible
    |
    */
    'pdf_image' => [
        'enabled' => env('PDF_IMAGE_SERVICE_ENABLED', false),
        'url' => env('PDF_IMAGE_SERVICE_URL', null),
        'dpi' => env('PDF_IMAGE_DPI', 150),
        'quality' => env('PDF_IMAGE_QUALITY', 85),
        'format' => env('PDF_IMAGE_FORMAT', 'jpeg'),
        'optimize' => env('PDF_IMAGE_OPTIMIZE', true),
        'timeout' => env('PDF_IMAGE_TIMEOUT', 60),
    ],

];
