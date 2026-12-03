import { createHash } from "node:crypto";

function ordenar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordenar);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(o)
        .sort()
        .filter((k) => o[k] !== undefined)
        .map((k) => [k, ordenar(o[k])]),
    );
  }
  return v;
}

/** SHA-256 (hex, 16 primeiros caracteres) do JSON do item com chaves ordenadas. */
export function hashItem(obj: unknown): string {
  const json = JSON.stringify(ordenar(obj)) ?? "null";
  return createHash("sha256").update(json).digest("hex").slice(0, 16);
}
