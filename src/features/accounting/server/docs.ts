import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const contractPath = () =>
  join(process.cwd(), "src/features/accounting/contract/openapi.yaml");

/** The shared-app contract, read from its source file (the route is prerendered at build time). */
export async function openApiYamlResponse() {
  const yaml = await readFile(contractPath(), "utf8");
  return new Response(yaml, {
    headers: {
      "Content-Type": "application/yaml; charset=utf-8",
      "Content-Disposition": 'inline; filename="accounting.openapi.yaml"',
    },
  });
}
