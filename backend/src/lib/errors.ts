export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 500,
    readonly code = 'internal_error',
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (m: string, details?: unknown) =>
  new AppError(m, 400, 'bad_request', details);
export const unauthorized = (m = 'Not authenticated') => new AppError(m, 401, 'unauthorized');
export const forbidden = (m = 'Not allowed') => new AppError(m, 403, 'forbidden');
export const notFound = (m = 'Not found') => new AppError(m, 404, 'not_found');
export const conflict = (m: string) => new AppError(m, 409, 'conflict');
