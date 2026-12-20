import { HttpErrorResponse } from '@angular/common/http';

export interface FieldError {
  field: string;
  message: string;
}

/** Error de la API (Problem Details, RFC 9457) listo para mostrar. */
export interface Problem {
  status: number;
  code: string;
  detail: string;
  fieldErrors: FieldError[];
}

export function toProblem(error: unknown): Problem {
  if (!(error instanceof HttpErrorResponse)) {
    return {
      status: 0,
      code: 'UNEXPECTED',
      detail: 'Ocurrió un error inesperado. Intenta nuevamente.',
      fieldErrors: [],
    };
  }
  if (error.status === 0) {
    return {
      status: 0,
      code: 'OFFLINE',
      detail: 'No pudimos conectarnos. Revisa tu conexión e intenta nuevamente.',
      fieldErrors: [],
    };
  }
  const body = (typeof error.error === 'object' ? error.error : null) as Partial<Problem> | null;
  return {
    status: error.status,
    code: body?.code ?? `HTTP_${error.status}`,
    detail: body?.detail ?? 'El servicio no está disponible. Intenta nuevamente en unos minutos.',
    fieldErrors: Array.isArray(body?.fieldErrors) ? body.fieldErrors : [],
  };
}
