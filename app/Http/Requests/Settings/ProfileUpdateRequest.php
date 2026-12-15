<?php

namespace App\Http\Requests\Settings;

use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProfileUpdateRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('usernick')) {
            $nick = preg_replace('/\s+/', '', (string) $this->input('usernick'));
            $this->merge(['usernick' => $nick === '' ? null : $nick]);
        }
    }

    public function messages(): array
    {
        return [
            'usernick.required' => 'Escribe tu usuario.',
            'usernick.min' => 'El usuario debe tener al menos 3 caracteres.',
            'usernick.max' => 'El usuario no puede pasar de 50 caracteres.',
            'usernick.regex' => 'Usa solo letras, números, punto, guion o guion bajo (sin espacios).',
        ];
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],

            // Se usa para iniciar sesión: único sin importar mayúsculas
            'usernick' => [
                $this->user()->usernick ? 'required' : 'nullable',
                'string',
                'min:3',
                'max:50',
                'regex:/^[A-Za-z0-9._-]+$/',
                function (string $attribute, mixed $value, \Closure $fail) {
                    $existe = User::query()
                        ->whereRaw('LOWER(usernick) = ?', [mb_strtolower((string) $value)])
                        ->whereKeyNot($this->user()->id)
                        ->exists();
                    if ($existe) {
                        $fail('Ese usuario ya está en uso.');
                    }
                },
            ],

            'email' => [
                'required',
                'string',
                'lowercase',
                'email',
                'max:255',
                Rule::unique(User::class)->ignore($this->user()->id),
            ],
        ];
    }
}
