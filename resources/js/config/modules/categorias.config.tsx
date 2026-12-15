// Configuration: Categorias module configuration
import type { ModuleConfig } from '@/domain/entities/generic';
import { Tags } from 'lucide-react';
import type { Categoria, CategoriaFormData } from '@/domain/entities/categorias';

export const categoriasConfig: ModuleConfig<Categoria, CategoriaFormData> = {
  // Module identification
  moduleName: 'categorias',
  singularName: 'categoría',
  pluralName: 'categorías',

  // Display configuration
  displayName: 'Categorías',
  description: 'Gestiona las categorías de productos',
  icon: Tags,

  // Table configuration
  tableColumns: [
    { key: 'id', label: 'ID', type: 'number' },
    { key: 'nombre', label: 'Nombre', type: 'text' },
    { key: 'descripcion', label: 'Descripción', type: 'text' },
    { key: 'activo', label: 'Estado', type: 'boolean' },
  ],

  // Form configuration
  formFields: [
    {
      key: 'nombre',
      label: 'Nombre',
      type: 'text',
      required: true,
      placeholder: 'Ej.: Gaseosas, Cervezas, Abarrotes',
      validation: { maxLength: 255 }
    },
    {
      key: 'descripcion',
      label: 'Descripción',
      type: 'textarea',
      placeholder: 'Opcional: qué productos agrupa'
    },
    {
      key: 'activo',
      label: 'Categoría activa',
      type: 'boolean'
    }
  ],

  // Search configuration
  searchableFields: ['nombre', 'descripcion'],
  searchPlaceholder: 'Buscar categorías...',

  // Modern Index filters configuration
  indexFilters: {
    filters: [
      {
        key: 'activo',
        label: 'Estado',
        type: 'boolean',
        placeholder: 'Todos los estados',
        width: 'sm'
      }
    ],
    sortOptions: [
      { value: 'id', label: 'ID' },
      { value: 'nombre', label: 'Nombre' },
      { value: 'created_at', label: 'Fecha creación' },
      { value: 'updated_at', label: 'Última actualización' }
    ],
    defaultSort: { field: 'nombre', direction: 'asc' },
    layout: 'inline'
  },
};
