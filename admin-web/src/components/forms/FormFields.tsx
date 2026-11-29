import type { ReactElement } from 'react';
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
  type RegisterOptions,
} from 'react-hook-form';
import { Input, Select, Textarea, type SelectOption } from '../ui';

export interface ControlledInputProps<T extends FieldValues> {
  name: FieldPath<T>;
  control: Control<T>;
  label: string;
  placeholder?: string;
  hint?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  rules?: RegisterOptions<T, FieldPath<T>>;
}

export function ControlledInput<T extends FieldValues>({
  name,
  control,
  label,
  placeholder,
  hint,
  type = 'text',
  required,
  disabled,
  rules,
}: ControlledInputProps<T>): ReactElement {
  return (
    <Controller
      name={name}
      control={control}
      rules={rules}
      render={({ field, fieldState }) => (
        <Input
          label={label}
          type={type}
          placeholder={placeholder}
          hint={hint}
          required={required}
          disabled={disabled}
          error={fieldState.error?.message}
          name={field.name}
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          ref={field.ref}
        />
      )}
    />
  );
}

export interface ControlledTextareaProps<T extends FieldValues> {
  name: FieldPath<T>;
  control: Control<T>;
  label: string;
  placeholder?: string;
  hint?: string;
  rows?: number;
  required?: boolean;
  disabled?: boolean;
  rules?: RegisterOptions<T, FieldPath<T>>;
}

export function ControlledTextarea<T extends FieldValues>({
  name,
  control,
  label,
  placeholder,
  hint,
  rows = 4,
  required,
  disabled,
  rules,
}: ControlledTextareaProps<T>): ReactElement {
  return (
    <Controller
      name={name}
      control={control}
      rules={rules}
      render={({ field, fieldState }) => (
        <Textarea
          label={label}
          placeholder={placeholder}
          hint={hint}
          rows={rows}
          required={required}
          disabled={disabled}
          error={fieldState.error?.message}
          name={field.name}
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          ref={field.ref}
        />
      )}
    />
  );
}

export interface ControlledSelectProps<T extends FieldValues> {
  name: FieldPath<T>;
  control: Control<T>;
  label: string;
  options: SelectOption[];
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  rules?: RegisterOptions<T, FieldPath<T>>;
}

export function ControlledSelect<T extends FieldValues>({
  name,
  control,
  label,
  options,
  hint,
  required,
  disabled,
  rules,
}: ControlledSelectProps<T>): ReactElement {
  return (
    <Controller
      name={name}
      control={control}
      rules={rules}
      render={({ field, fieldState }) => (
        <Select
          label={label}
          options={options}
          hint={hint}
          required={required}
          disabled={disabled}
          error={fieldState.error?.message}
          name={field.name}
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          ref={field.ref}
        />
      )}
    />
  );
}
