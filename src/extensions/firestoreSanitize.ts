const NESTED_ARRAY_MARKER = '__yuzuNestedArray';

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object') return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively prepares plain JS objects and arrays for Firestore writes:
 * - Strips undefined object properties, functions, and symbols
 * - Converts non-finite numbers and undefined array elements to null
 * - Converts Date instances to ISO strings
 * - Wraps arrays nested directly inside arrays as `{ __yuzuNestedArray: [...] }`
 *   because Firestore rejects nested arrays (e.g. VisualNode `table` `rows: string[][]`)
 * - Preserves non-plain Firestore sentinel instances (`FieldValue`, `Timestamp`, etc.)
 */
export function sanitizeForFirestoreDeep<T>(
  val: T,
  isOpaque?: (v: unknown) => boolean
): T {
  if (val === undefined || typeof val === 'function' || typeof val === 'symbol') {
    return undefined as unknown as T;
  }
  if (typeof val === 'number') {
    return (Number.isFinite(val) ? val : null) as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => {
      const cleaned = sanitizeForFirestoreDeep(item, isOpaque);
      if (cleaned === undefined) return null;
      if (Array.isArray(cleaned)) {
        return { [NESTED_ARRAY_MARKER]: cleaned };
      }
      return cleaned;
    }) as unknown as T;
  }
  if (val && typeof val === 'object') {
    if (isOpaque?.(val)) {
      return val;
    }
    if (val instanceof Date) {
      return val.toISOString() as unknown as T;
    }
    if (!isPlainObject(val)) {
      // Preserve Firestore FieldValue / Timestamp instances without recursing into internals
      return val;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      const cleaned = sanitizeForFirestoreDeep(v, isOpaque);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out as T;
  }
  return val;
}

/**
 * Recursively restores `{ __yuzuNestedArray: [...] }` wrappers back into native JS nested arrays
 * when reading extension payloads back from Firestore.
 */
export function decodeFirestoreDataDeep<T>(
  val: T,
  isOpaque?: (v: unknown) => boolean
): T {
  if (Array.isArray(val)) {
    return val.map((item) => decodeFirestoreDataDeep(item, isOpaque)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    if (isOpaque?.(val) || !isPlainObject(val)) {
      return val;
    }
    const keys = Object.keys(val);
    if (
      keys.length === 1 &&
      keys[0] === NESTED_ARRAY_MARKER &&
      Array.isArray(val[NESTED_ARRAY_MARKER])
    ) {
      return decodeFirestoreDataDeep(val[NESTED_ARRAY_MARKER], isOpaque) as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = decodeFirestoreDataDeep(v, isOpaque);
    }
    return out as T;
  }
  return val;
}
