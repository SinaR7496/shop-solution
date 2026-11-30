export class SupportError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export function supportNotFound(): never {
  throw new SupportError(
    404,
    "NOT_FOUND",
    "The requested record was not found.",
  );
}
