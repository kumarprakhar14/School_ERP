import type { UploadFileInput } from '../types/domain';

export interface FormDataLike {
  append(name: string, value: unknown): void;
}

export const MULTIPART_HEADERS = {
  'Content-Type': 'multipart/form-data',
} as const;

/**
 * Creates a platform FormData instance without referencing DOM types in tsconfig.
 */
export function createFormData(): FormDataLike {
  const ctor = (globalThis as { FormData?: new () => FormDataLike }).FormData;
  if (!ctor) {
    throw new Error('Global FormData is not available in this runtime');
  }
  return new ctor();
}

/**
 * Appends either a React Native `{ uri, name, type }` file descriptor or a Blob/File.
 */
export function appendFilePart(
  formData: FormDataLike,
  fieldName: string,
  file: UploadFileInput | null | undefined
): void {
  if (!file) return;
  formData.append(fieldName, file);
}

/**
 * Appends scalar/JSON fields to FormData without mangling nested objects.
 */
export function appendScalarFields(
  formData: FormDataLike,
  fields: Record<string, unknown>
): void {
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'object') {
      formData.append(key, JSON.stringify(value));
    } else {
      formData.append(key, String(value));
    }
  }
}
