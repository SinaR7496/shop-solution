// Contract check for the HTTP-seam tests: every response must be documented
// in api/openapi.yaml with this status and match its schema. A small
// validator for the JSON Schema subset the contract uses (type, enum,
// required, properties, additionalProperties: false, items, $ref).
import { readFileSync } from "node:fs";
import { parse } from "yaml";

type Schema = {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  required?: string[];
  properties?: Record<string, Schema>;
  additionalProperties?: boolean;
  items?: Schema;
  minLength?: number;
  maxLength?: number;
};
type ResponseDoc = {
  $ref?: string;
  content?: { "application/json"?: { schema: Schema } };
};

export const contract = parse(
  readFileSync(new URL("../api/openapi.yaml", import.meta.url), "utf8"),
);

function resolve<T extends { $ref?: string }>(node: T): T {
  if (!node.$ref) return node;
  const path = node.$ref.replace(/^#\//, "").split("/");
  return resolve(path.reduce((at, key) => at[key], contract) as T);
}

function typeOf(value: unknown) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value === "number" && Number.isInteger(value)
    ? "integer"
    : typeof value;
}

export function schemaErrors(
  value: unknown,
  schema: Schema,
  at = "$",
): string[] {
  const s = resolve(schema);
  const errors: string[] = [];
  const actual = typeOf(value);
  if (s.type) {
    const allowed = Array.isArray(s.type) ? s.type : [s.type];
    const ok =
      allowed.includes(actual) ||
      (actual === "integer" && allowed.includes("number"));
    if (!ok) return [`${at}: expected ${allowed.join("|")}, got ${actual}`];
  }
  if (s.enum && !s.enum.includes(value))
    errors.push(`${at}: ${JSON.stringify(value)} not in enum`);
  if (actual === "object" && (s.properties || s.required)) {
    const object = value as Record<string, unknown>;
    for (const key of s.required ?? [])
      if (!(key in object)) errors.push(`${at}.${key}: missing`);
    for (const [key, child] of Object.entries(object)) {
      const childSchema = s.properties?.[key];
      if (childSchema)
        errors.push(...schemaErrors(child, childSchema, `${at}.${key}`));
      else if (s.additionalProperties === false)
        errors.push(`${at}.${key}: not in contract`);
    }
  }
  if (actual === "array" && s.items)
    (value as unknown[]).forEach((item, i) =>
      errors.push(...schemaErrors(item, s.items!, `${at}[${i}]`)),
    );
  return errors;
}

// Throws when the response's status or body is not what the contract says
// for this path and method. Returns the parsed body.
export async function conformsToContract(
  path: string,
  method: "get" | "post",
  response: Response,
): Promise<unknown> {
  const operation = contract.paths?.[path]?.[method];
  if (!operation) throw new Error(`${method} ${path} is not in the contract`);
  const doc = operation.responses[String(response.status)] as
    ResponseDoc | undefined;
  if (!doc)
    throw new Error(
      `${method} ${path}: status ${response.status} is not in the contract`,
    );
  const schema = resolve(doc).content?.["application/json"]?.schema;
  const body = await response.clone().json();
  if (schema) {
    const errors = schemaErrors(body, schema);
    if (errors.length)
      throw new Error(
        `${method} ${path} ${response.status}: ${errors.join("; ")}`,
      );
  }
  return body;
}
