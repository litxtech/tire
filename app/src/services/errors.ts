/** Merkezi API hata tipi. Tüm ağ hataları bu tipe normalize edilir. */
export class ApiError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Beklenmeyen bir hata oluştu';
}
