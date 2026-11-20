/**
 * RFC 8785 JSON Canonicalization Scheme (JCS), restricted profile for COTALLY offer metadata:
 *  - objects: keys sorted by UTF-16 code units (RFC 8785 §3.2.3), no duplicates
 *  - strings: ECMAScript JSON.stringify serialisation (identical to RFC 8785 §3.2.2.2)
 *  - numbers: ONLY safe integers are permitted. Floats, NaN, Infinity, -0 and unsafe integers are
 *    rejected so that every implementation agrees byte-for-byte without number formatting edge cases.
 *  - booleans / null as literals; `undefined`, functions, symbols, bigint rejected.
 *
 * The output is the exact UTF-8 byte sequence hashed into the on-chain offerHash.
 */
export class CanonicalizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CanonicalizationError";
  }
}

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

function compareUtf16(a: string, b: string): number {
  // JS string comparison operators compare UTF-16 code units, exactly as RFC 8785 requires.
  return a < b ? -1 : a > b ? 1 : 0;
}

export function canonicalize(value: unknown, path = "$"): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "string":
      if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)) {
        throw new CanonicalizationError(`${path}: lone surrogate in string`);
      }
      return JSON.stringify(value);
    case "number":
      if (!Number.isSafeInteger(value) || Object.is(value, -0)) {
        throw new CanonicalizationError(`${path}: only safe integers are allowed (got ${String(value)})`);
      }
      return String(value);
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map((v, i) => canonicalize(v, `${path}[${i}]`)).join(",")}]`;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) {
        throw new CanonicalizationError(`${path}: only plain objects are allowed`);
      }
      const entries = Object.entries(value as Record<string, unknown>);
      for (const [k, v] of entries) {
        if (v === undefined) throw new CanonicalizationError(`${path}.${k}: undefined is not JSON`);
      }
      entries.sort(([a], [b]) => compareUtf16(a, b));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v, `${path}.${k}`)}`).join(",")}}`;
    }
    default:
      throw new CanonicalizationError(`${path}: unsupported type ${typeof value}`);
  }
}

/**
 * Parse JSON text and require that it is ALREADY canonical. This rejects duplicate keys (JSON.parse keeps
 * the last one, so re-serialisation would differ), whitespace, unsorted keys and non-integer numbers.
 */
export function parseCanonical(text: string): JsonValue {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CanonicalizationError("not valid JSON");
  }
  const again = canonicalize(parsed);
  if (again !== text) throw new CanonicalizationError("JSON text is not in canonical (RFC 8785) form");
  return parsed as JsonValue;
}
