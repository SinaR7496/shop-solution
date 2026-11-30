import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function crmOpenApiResponse() {
  return new Response(
    readFileSync(
      join(process.cwd(), "src/features/crm/api/openapi.yaml"),
      "utf8",
    ),
    {
      headers: {
        "Content-Type": "application/yaml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    },
  );
}
