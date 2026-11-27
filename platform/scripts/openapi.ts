import { readFile, writeFile, mkdir } from "node:fs/promises";
import { z } from "zod";
import {
  schemas,
  orderSchema,
  purchaseSchema,
  patchSchema,
} from "../server/catalog.ts";
import { registerSchema } from "../server/auth.ts";
const source = await readFile("server/app.ts", "utf8");
const paths: Record<string, any> = {};
const bodies: Record<string, any> = {
  "/api/auth/register": z.toJSONSchema(registerSchema, {
    io: "input",
    unrepresentable: "any",
  }),
  "/api/auth/login": {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string", format: "email" },
      password: { type: "string" },
    },
  },
  "/api/auth/reset": {
    type: "object",
    required: ["email"],
    properties: { email: { type: "string", format: "email" } },
  },
  "/api/orders": z.toJSONSchema(orderSchema, { io: "input" }),
  "/api/purchases": z.toJSONSchema(purchaseSchema, { io: "input" }),
  "/api/intelligence/ask": {
    type: "object",
    additionalProperties: false,
    required: ["question"],
    properties: { question: { type: "string", minLength: 3, maxLength: 500 } },
  },
  "/api/organization": {
    type: "object",
    required: ["confirmation"],
    properties: { confirmation: { type: "string" } },
  },
  "/api/import/customers": {
    type: "object",
    required: ["csv", "source"],
    properties: {
      csv: { type: "string", maxLength: 500000 },
      source: { type: "string", maxLength: 100 },
    },
  },
  "/api/resources/{resource}": {
    oneOf: Object.entries(schemas).map(([name]) => ({
      $ref: "#/components/schemas/" + name,
    })),
  },
  "/api/resources/{resource}/{id}": z.toJSONSchema(patchSchema, {
    io: "input",
  }),
};
for (const match of source.matchAll(
  /app\.(get|post|patch|delete)\(\s*["']([^"']+)["']/g,
)) {
  const [, method, raw] = match;
  const route = raw.replace(/:([A-Za-z_]+)/g, "{$1}");
  const publicRoute =
    route.startsWith("/api/auth/") ||
    [
      "/api/health",
      "/api/config",
      "/api/openapi",
      "/api/dev/mail",
      "/api/billing/webhook",
    ].includes(route);
  const parameters = [...route.matchAll(/\{(\w+)\}/g)].map((m) => ({
    in: "path",
    name: m[1],
    required: true,
    schema: { type: "string", ...(m[1] === "id" ? { format: "uuid" } : {}) },
  }));
  if (method !== "get")
    parameters.push({
      in: "header",
      name: "Origin",
      required: true,
      schema: { type: "string" },
    } as any);
  if (method !== "get" && !publicRoute)
    parameters.push({
      in: "header",
      name: "X-CSRF-Token",
      required: true,
      schema: { type: "string" },
    } as any);
  if (["/api/orders", "/api/purchases"].includes(route))
    parameters.push({
      in: "header",
      name: "Idempotency-Key",
      required: true,
      schema: { type: "string", format: "uuid" },
    } as any);
  const operation: any = {
    summary: method.toUpperCase() + " " + route,
    operationId: method + route.replaceAll(/[{}\/]/g, "_"),
    security: publicRoute ? [] : [{ cookieAuth: [] }],
    parameters,
    responses: {
      "200": {
        description: "Successful result; creation operations may return 201.",
        content: { "application/json": { schema: { type: "object" } } },
      },
      "400": {
        description: "Invalid input or relationships",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Error" },
          },
        },
      },
      "401": { description: "Sign-in required" },
      "402": { description: "Inactive trial or subscription" },
      "403": { description: "Role, origin or CSRF restriction" },
      "404": { description: "Resource absent or outside assigned scope" },
      "409": { description: "Version, evidence or state conflict" },
      "429": { description: "Request or usage quota exceeded" },
    },
  };
  if (
    (method !== "get" && method !== "delete") ||
    route === "/api/organization"
  )
    operation.requestBody = {
      required: !!bodies[route],
      content: {
        "application/json": { schema: bodies[route] || { type: "object" } },
      },
    };
  (paths[route] ||= {})[method] = operation;
}
await mkdir("docs", { recursive: true });
await writeFile(
  "docs/openapi.json",
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: {
        title: "Datrixon 3 operational API",
        version: "3.0.0-alpha.1",
        description:
          "Bounded, organization-scoped enterprise workflow API. USD cents are integers. Reads are paginated. Mutations require Origin and session CSRF. Role checks and resource ownership are enforced on the server. Provider adapters are not active without credentials.",
      },
      servers: [{ url: "http://127.0.0.1:4310" }],
      paths,
      components: {
        securitySchemes: {
          cookieAuth: { type: "apiKey", in: "cookie", name: "dx_session" },
        },
        schemas: {
          Error: {
            type: "object",
            required: ["error"],
            properties: {
              error: { type: "string" },
              request_id: { type: "string" },
            },
          },
          ...Object.fromEntries(
            Object.entries(schemas).map(([name, schema]) => [
              name,
              z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }),
            ]),
          ),
        },
      },
    },
    null,
    2,
  ),
);
console.log(
  "OpenAPI specification generated for " +
    Object.keys(paths).length +
    " paths.",
);
