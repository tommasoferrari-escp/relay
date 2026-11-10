export class RelayError extends Error {
  constructor(public code: string, public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}
export const bad = (code: string, message: string, extra?: Record<string, unknown>) => new RelayError(code, 400, message, extra);
export const denied = (code: string, message: string, extra?: Record<string, unknown>) => new RelayError(code, 403, message, extra);
export const notFound = (code: string, message: string) => new RelayError(code, 404, message);
export const unauthorized = (message = "Missing or invalid credentials") => new RelayError("unauthorized", 401, message);
export const limited = (code: string, message: string, extra?: Record<string, unknown>) => new RelayError(code, 429, message, extra);
