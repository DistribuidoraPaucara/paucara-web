// Configuration: Empresas module configuration
import type { ModuleConfig } from '@/domain/entities/generic';
import type { Empresa, EmpresaFormData } from '@/domain/entities/empresas';
import MapPicker from '@/presentation/components/maps/MapPicker';
import { createElement } from 'react';

export const empresasConfig: ModuleConfig<Empresa, EmpresaFormData> = {
  // Module identification
  moduleName: 'empresas',
  singularName: 'empresa',
  pluralName: 'empresas',

  // Display configuration
  displayName: 'Empresas',
  description: 'Gestiona la información de las empresas',

  // Table configuration
  tableColumns: [
    { key: 'id', label: 'ID', type: 'number' },
    { key: 'nombre_comercial', label: 'Nombre Comercial', type: 'text' },
    { key: 'razon_social', label: 'Razón Social', type: 'text' },
    { key: 'nit', label: 'NIT', type: 'text' },
    { key: 'email', label: 'Correo', type: 'text' },
    { key: 'telefono', label: 'Teléfono', type: 'text' },
    { key: 'es_principal', label: 'Principal', type: 'boolean' },
    { key: 'activo', label: 'Estado', type: 'boolean' },
  ],

  // Form configuration
  formSections: [
    {
      id: 'datos',
      title: 'Datos de la empresa',
      description: 'Identificación y contacto',
      icon: 'FileText',
      accent: 'blue',
      columns: 3,
      gridClassName: 'md:col-span-2 xl:col-span-8',
    },
    {
      id: 'ubicacion',
      title: 'Ubicación',
      description: 'Dirección de la empresa',
      icon: 'MapPin',
      accent: 'sky',
      columns: 2,
      gridClassName: 'md:col-span-2 xl:col-span-4',
    },
    {
      id: 'imagenes',
      title: 'Logos e ícono',
      description: 'Logos hasta 4 MB; favicon hasta 2 MB',
      icon: 'Image',
      accent: 'pink',
      columns: 2,
      gridClassName: 'md:col-span-2 xl:col-span-8',
    },
    {
      id: 'opciones',
      title: 'Opciones',
      description: 'Características y estado',
      icon: 'SlidersHorizontal',
      accent: 'emerald',
      columns: 1,
      gridClassName: 'md:col-span-2 xl:col-span-4',
    },
    {
      id: 'mensajes',
      title: 'Mensajes',
      description: 'Textos para el pie y avisos legales',
      icon: 'MessageSquare',
      accent: 'amber',
      columns: 2,
      gridClassName: 'md:col-span-2 xl:col-span-12',
    },
  ],
  formFields: [
    // Datos básicos
    {
      key: 'nombre_comercial',
      section: 'datos',
      label: 'Nombre Comercial',
      type: 'text',
      required: true,
      placeholder: 'Ingrese el nombre comercial',
      validation: { maxLength: 255 }
    },
    {
      key: 'razon_social',
      section: 'datos',
      label: 'Razón Social',
      type: 'text',
      required: true,
      placeholder: 'Ingrese la razón social',
      validation: { maxLength: 255 }
    },
    {
      key: 'nit',
      section: 'datos',
      label: 'NIT',
      type: 'text',
      placeholder: 'Ingrese el NIT',
      validation: { maxLength: 20 }
    },
    {
      key: 'email',
      section: 'datos',
      label: 'Correo Electrónico',
      type: 'email',
      placeholder: 'correo@empresa.com',
      validation: { maxLength: 255 }
    },
    {
      key: 'telefono',
      section: 'datos',
      label: 'Teléfono',
      type: 'text',
      placeholder: '1234567890',
      validation: { maxLength: 20 }
    },
    {
      key: 'sitio_web',
      section: 'datos',
      label: 'Sitio Web',
      type: 'text',
      placeholder: 'https://www.ejemplo.com',
      validation: { maxLength: 255 }
    },
    {
      key: 'direccion',
      section: 'ubicacion',
      label: 'Dirección',
      type: 'textarea',
      placeholder: 'Ingrese la dirección completa',
      validation: { maxLength: 500 }
    },
    {
      key: 'ciudad',
      section: 'ubicacion',
      label: 'Ciudad',
      type: 'text',
      placeholder: 'Ingrese la ciudad',
      validation: { maxLength: 100 }
    },
    {
      key: 'pais',
      section: 'ubicacion',
      label: 'País',
      type: 'text',
      placeholder: 'Ingrese el país',
      validation: { maxLength: 100 }
    },
    {
      key: 'latitud',
      section: 'ubicacion',
      label: 'Punto de salida de los pedidos',
      type: 'custom',
      colSpan: 2,
      render: ({ formData, updateField, disabled }) =>
        createElement(MapPicker, {
          latitude: formData?.latitud as number | null | undefined,
          longitude: formData?.longitud as number | null | undefined,
          onLocationSelect: (lat: number, lng: number) => {
            updateField?.('latitud', lat || null);
            updateField?.('longitud', lng || null);
          },
          label: 'Punto de salida de los pedidos',
          description: 'Tienda o almacén: desde aquí se calculan las rutas de entrega',
          disabled: Boolean(disabled),
          height: '300px',
        }),
    },

    // Logos
    {
      key: 'logo_principal',
      section: 'imagenes',
      label: 'Logo Principal',
      type: 'file',
      description: 'Sube el logo principal (JPEG, PNG, JPG, GIF - máx 4MB)',
      validation: { maxSize: 4096 }
    },
    {
      key: 'logo_compacto',
      section: 'imagenes',
      label: 'Logo Compacto',
      type: 'file',
      description: 'Sube el logo compacto (JPEG, PNG, JPG, GIF - máx 4MB)',
      validation: { maxSize: 4096 }
    },
    {
      key: 'logo_footer',
      section: 'imagenes',
      label: 'Logo Footer',
      type: 'file',
      description: 'Sube el logo para footer (JPEG, PNG, JPG, GIF - máx 4MB)',
      validation: { maxSize: 4096 }
    },
    {
      key: 'fav_ico',
      section: 'imagenes',
      label: 'Favicon',
      type: 'file',
      description: 'Sube el favicon (ICO, PNG, SVG - máx 2MB)',
      validation: { maxSize: 2048 }
    },

    // Mensajes
    {
      key: 'mensaje_footer',
      section: 'mensajes',
      colSpan: 1,
      label: 'Mensaje Footer',
      type: 'textarea',
      placeholder: 'Ingrese el mensaje para el footer',
      validation: { maxLength: 500 }
    },
    {
      key: 'mensaje_legal',
      section: 'mensajes',
      colSpan: 1,
      label: 'Mensaje Legal',
      type: 'textarea',
      placeholder: 'Ingrese el mensaje legal'
    },

    // Características
    {
      key: 'permite_productos_fraccionados',
      section: 'opciones',
      label: 'Permitir Productos Fraccionados',
      type: 'boolean',
      description: 'Habilita la opción de conversiones de unidades en productos'
    },
    {
      key: 'es_farmacia',
      section: 'opciones',
      label: 'Es Farmacia',
      type: 'boolean',
      description: 'Habilita campos de medicamentos (principio activo, uso de medicación)'
    },
    {
      key: 'imprimir_al_crear_venta',
      section: 'opciones',
      label: 'Imprimir al vender',
      type: 'boolean',
      description: 'Imprime el ticket automáticamente al crear una venta'
    },

    // Estado
    {
      key: 'es_principal',
      section: 'opciones',
      label: 'Empresa Principal',
      type: 'boolean',
      description: 'Solo una empresa puede ser principal'
    },
    {
      key: 'activo',
      section: 'opciones',
      label: 'Empresa Activa',
      type: 'boolean'
    }
  ],

  // Search configuration
  searchableFields: ['nombre_comercial', 'razon_social', 'nit', 'email'],
  searchPlaceholder: 'Buscar empresas...',

  // Modern Index filters configuration
  indexFilters: {
    filters: [
      {
        key: 'activo',
        label: 'Estado',
        type: 'boolean',
        placeholder: 'Todos los estados',
        width: 'sm'
      },
      {
        key: 'es_principal',
        label: 'Principal',
        type: 'boolean',
        placeholder: 'Todas',
        width: 'sm'
      }
    ],
    sortOptions: [
      { value: 'id', label: 'ID' },
      { value: 'nombre_comercial', label: 'Nombre Comercial' },
      { value: 'razon_social', label: 'Razón Social' },
      { value: 'created_at', label: 'Fecha creación' },
      { value: 'updated_at', label: 'Última actualización' }
    ],
    defaultSort: { field: 'nombre_comercial', direction: 'asc' },
    layout: 'inline'
  },
};
