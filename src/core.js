/**
 * Core extraction logic for turning an Error instance into a plain object
 * suitable for structured logging (JSON, logfmt, etc.).
 *
 * Design decision: only *own enumerable* properties are collected. That is
 * the same set JSON.stringify would visit, which keeps the output
 * predictable for anyone who has ever serialised an object before. It also
 * deliberately excludes the standard `message` and `stack` fields, because
 * the caller almost always wants to log those separately and duplicating
 * them inside the property bag makes log queries noisy.
 *
 * A second decision: values are copied by reference, not deep-cloned. Deep
 * cloning is expensive, lossy for class instances, and can throw on
 * circular structures. Structured loggers already handle nested values, so
 * the extractor stays cheap and only shallow-copies.
 */

const STANDARD_ERROR_KEYS = new Set(['name', 'message', 'stack']);

/**
 * @param {unknown} value
 * @returns {value is Record<PropertyKey, unknown>}
 */
function isObjectLike(value) {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function')
  );
}

/**
 * Collect the own enumerable string-keyed properties of an object, skipping
 * the standard Error fields.
 *
 * @param {object} target
 * @returns {Record<string, unknown>}
 */
function collectProperties(target) {
  /** @type {Record<string, unknown>} */
  const out = Object.create(null);

  for (const key of Object.keys(target)) {
    if (STANDARD_ERROR_KEYS.has(key)) {
      continue;
    }
    // Reading through a getter is intentional: the caller asked for the
    // current value, not the descriptor. A throwing getter is the caller's
    // problem and should surface rather than be silently swallowed.
    out[key] = /** @type {Record<string, unknown>} */ (target)[key];
  }

  return out;
}

/**
 * Extract non-standard enumerable properties from an Error (or Error
 * subclass) instance.
 *
 * @param {unknown} error
 * @returns {Record<string, unknown>}
 */
export function extractErrorProperties(error) {
  if (!isObjectLike(error)) {
    return {};
  }

  return collectProperties(error);
}

/**
 * Like extractErrorProperties, but also returns the standard fields so a
 * caller can build a complete log record from a single call.
 *
 * `name` and `message` are read via property access (which walks the
 * prototype chain), so subclasses that override them still get the right
 * values. `stack` is only included when it is an own enumerable property of
 * the instance; V8 creates it as an own non-enumerable property, so it is
 * normally absent. That is the honest answer: this library does not go
 * hunting for stack via a descriptor lookup.
 *
 * @param {unknown} error
 * @returns {{ name: string, message: string, stack?: string, properties: Record<string, unknown> }}
 */
export function extractErrorPropertiesWithDetails(error) {
  if (!isObjectLike(error)) {
    return { name: 'Error', message: String(error), properties: {} };
  }

  const name = typeof error.name === 'string' ? error.name : 'Error';
  const message =
    typeof error.message === 'string' ? error.message : String(error.message);

  /** @type {{ name: string, message: string, stack?: string, properties: Record<string, unknown> }} */
  const result = { name, message, properties: collectProperties(error) };

  if (
    Object.prototype.hasOwnProperty.call(error, 'stack') &&
    Object.prototype.propertyIsEnumerable.call(error, 'stack') &&
    typeof error.stack === 'string'
  ) {
    result.stack = error.stack;
  }

  return result;
}
