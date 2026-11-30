import "server-only";
import { z } from "zod";
import { SupportError } from "./support.error";

export function supportQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  if (new Set(params.keys()).size !== [...params.keys()].length) {
    throw new SupportError(
      400,
      "INVALID_INPUT",
      "Duplicate query parameters are not allowed.",
    );
  }
  return Object.fromEntries(params);
}

export async function supportJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new SupportError(
      400,
      "INVALID_INPUT",
      "Request body is not valid JSON.",
    );
  }
}

export function supportFailure(error: unknown) {
  if (error instanceof z.ZodError)
    return {
      status: 400,
      code: "INVALID_INPUT",
      message: "Please check the required fields and reference identifiers.",
    };
  if (error instanceof SupportError)
    return {
      status: error.status,
      code: error.code,
      message: error.message,
    };
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "Unable to save or load support data. Please try again later.",
  };
}

export async function supportResponse(
  request: Request,
  run: () => Promise<unknown>,
  status = 200,
) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const url = new URL(request.url);
    const expectedOrigin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
    if (
      request.method !== "GET" &&
      request.headers.get("origin") !== expectedOrigin
    ) {
      throw new SupportError(
        403,
        "FORBIDDEN",
        "The request origin is not allowed.",
      );
    }
    return Response.json({ data: await run() }, { status, headers });
  } catch (error) {
    const { status: failureStatus, ...failure } = supportFailure(error);
    return Response.json(
      { error: failure },
      { status: failureStatus, headers },
    );
  }
}
