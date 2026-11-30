import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createSupportTicketSchema,
  supportReplyInputSchema,
  supportReplySchema,
  supportTicketSchema,
} from "../schemas/support.schema";
import {
  customerProfileSchema,
  customerNoteSchema,
  noteInputSchema,
} from "../schemas/customer.schema";
import { customerHistoryEntrySchema } from "../schemas/history.schema";

type Schema = {
  $ref?: string;
  type?: string | string[];
  oneOf?: Schema[];
  const?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: Schema;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
};
type Media = {
  schema: Schema;
  example?: unknown;
  examples?: Record<string, { value: unknown }>;
};
type Response = { $ref?: string; content?: Record<string, Media> };
type Operation = {
  operationId: string;
  description: string;
  requestBody?: { content: Record<string, Media> };
  responses: Record<string, Response>;
};
type Contract = {
  paths: Record<string, Record<string, Operation>>;
  components: {
    schemas: Record<string, Schema>;
    responses: Record<string, Response>;
  };
};
const raw = readFileSync(
  new URL("../api/openapi.yaml", import.meta.url),
  "utf8",
);
const contract = parse(raw) as Contract;
function resolve<T>(value: T & { $ref?: string }): T {
  if (!value.$ref) return value;
  expect(value.$ref).toMatch(/^#\/components\//);
  return value.$ref
    .slice(2)
    .split("/")
    .reduce<unknown>(
      (current, key) => (current as Record<string, unknown>)[key],
      contract,
    ) as T;
}

// Compile only the JSON Schema vocabulary used by this local contract. Runtime
// schemas remain independently authored; examples must satisfy both views.
function contractSchema(input: Schema): z.ZodType {
  const schema = resolve(input);
  if (schema.oneOf)
    return z.union(
      schema.oneOf.map(contractSchema) as [
        z.ZodType,
        z.ZodType,
        ...z.ZodType[],
      ],
    );
  if (schema.const !== undefined) return z.literal(schema.const);
  if (Array.isArray(schema.type))
    return z.union(
      schema.type.map((type) => contractSchema({ ...schema, type })) as [
        z.ZodType,
        z.ZodType,
        ...z.ZodType[],
      ],
    );
  switch (schema.type) {
    case "null":
      return z.null();
    case "string": {
      let value = z.string();
      if (schema.minLength !== undefined) value = value.min(schema.minLength);
      if (schema.maxLength !== undefined) value = value.max(schema.maxLength);
      if (schema.pattern) value = value.regex(new RegExp(schema.pattern));
      if (schema.format === "uuid")
        value = value.refine((text) => z.uuid().safeParse(text).success);
      if (schema.format === "date-time")
        value = value.refine(
          (text) => z.iso.datetime({ offset: true }).safeParse(text).success,
        );
      return value;
    }
    case "integer": {
      let value = z.number().int();
      if (schema.minimum !== undefined) value = value.min(schema.minimum);
      if (schema.maximum !== undefined) value = value.max(schema.maximum);
      return value;
    }
    case "array":
      return z.array(contractSchema(schema.items!));
    case "object": {
      const shape = Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([name, property]) => {
          const value = contractSchema(property);
          return [
            name,
            schema.required?.includes(name) ? value : value.optional(),
          ];
        }),
      );
      return schema.additionalProperties === false
        ? z.strictObject(shape)
        : z.object(shape).passthrough();
    }
    default:
      throw new Error(`Unsupported contract schema: ${JSON.stringify(schema)}`);
  }
}
function examples(media: Media): unknown[] {
  return [
    ...(media.example === undefined ? [] : [media.example]),
    ...Object.values(media.examples ?? {}).map((example) => example.value),
  ];
}
const errorSchema = z.strictObject({
  error: z.strictObject({ code: z.string(), message: z.string() }),
});
const runtimeOutput: Record<string, z.ZodType> = {
  createSupportTicket: supportTicketSchema,
  listCustomerTickets: z.array(supportTicketSchema),
  getSupportTicket: supportTicketSchema,
  createSupportReply: supportReplySchema,
  listSupportReplies: z.array(supportReplySchema),
  listCustomerHistory: z.array(customerHistoryEntrySchema),
  searchCrmCustomers: z.array(customerProfileSchema),
  getCrmCustomer: customerProfileSchema,
  addCustomerNote: customerNoteSchema,
  listCustomerNotes: z.array(customerNoteSchema),
};
const runtimeInput: Record<string, z.ZodType> = {
  createSupportTicket: createSupportTicketSchema,
  createSupportReply: supportReplyInputSchema,
  addCustomerNote: noteInputSchema,
};
const operations = Object.values(contract.paths).flatMap((methods) =>
  Object.entries(methods)
    .filter(([method]) => method === "get" || method === "post")
    .map(([, operation]) => operation),
);

describe("CRM integration contract examples", () => {
  it.each(
    operations.map((operation) => [operation.operationId, operation] as const),
  )(
    "keeps %s examples valid against OpenAPI and runtime Zod",
    (_name, operation) => {
      for (const media of Object.values(operation.requestBody?.content ?? {})) {
        expect(examples(media).length).toBeGreaterThan(0);
        for (const example of examples(media)) {
          expect(contractSchema(media.schema).safeParse(example).success).toBe(
            true,
          );
          expect(
            runtimeInput[operation.operationId].safeParse(example).success,
          ).toBe(true);
        }
      }
      let successExamples = 0;
      for (const [status, responseRef] of Object.entries(operation.responses)) {
        for (const media of Object.values(resolve(responseRef).content ?? {})) {
          for (const example of examples(media)) {
            expect(
              contractSchema(media.schema).safeParse(example).success,
            ).toBe(true);
            const runtime =
              Number(status) < 400
                ? z.strictObject({ data: runtimeOutput[operation.operationId] })
                : errorSchema;
            expect(runtime.safeParse(example).success).toBe(true);
            if (Number(status) < 400) successExamples++;
          }
        }
      }
      expect(successExamples).toBeGreaterThan(0);
    },
  );
  it("uses distinct ticket identities in the list example", () => {
    const response =
      contract.paths["/api/v1/crm/customers/{customerId}/tickets"].get
        .responses["200"];
    const example = resolve(response).content!["application/json"].example;
    const { data } = z
      .object({ data: z.array(supportTicketSchema) })
      .parse(example);
    expect(new Set(data.map((ticket) => ticket.id)).size).toBe(data.length);
  });
  it("documents native own-customer access, exact staff rights and current denial codes", () => {
    expect(raw).not.toMatch(
      /shared customer access is pending|unresolved transport|specs\/finished-tested-erp\/contract-proposal/,
    );
    for (const operation of operations)
      expect(operation.description).toContain("scope: 403");
    expect(
      contract.paths["/api/v1/crm/tickets/{ticketId}/replies"].post.description,
    ).toContain("tickets:reply is mandatory");
    expect(
      contract.paths["/api/v1/crm/customers/{customerId}/notes"].get
        .description,
    ).toContain("customers:read is mandatory");
    expect(
      contract.paths["/api/v1/crm/customers/{customerId}/notes"].post
        .description,
    ).toContain("customer_notes:write is mandatory");
  });
});
