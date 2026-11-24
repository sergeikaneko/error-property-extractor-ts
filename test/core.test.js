import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractErrorProperties,
  extractErrorPropertiesWithDetails,
} from '../src/index.js';

test('extracts custom enumerable properties from an Error subclass', () => {
  class HttpError extends Error {
    constructor(status, code, message) {
      super(message);
      this.name = 'HttpError';
      this.status = status;
      this.code = code;
    }
  }

  const err = new HttpError(503, 'UPSTREAM', 'gateway down');
  const props = extractErrorProperties(err);
  assert.deepEqual({ ...props }, {
    status: 503,
    code: 'UPSTREAM',
  });
});

test('omits name, message and stack even when they are enumerable', () => {
  const err = new Error('boom');
  // Force the standard fields to be enumerable own properties. The extractor
  // must still filter them out.
  Object.defineProperty(err, 'message', {
    value: 'boom',
    enumerable: true,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(err, 'name', {
    value: 'Error',
    enumerable: true,
    configurable: true,
    writable: true,
  });
  err.stack = 'fake stack';
  Object.defineProperty(err, 'stack', {
    value: 'fake stack',
    enumerable: true,
    configurable: true,
    writable: true,
  });
  err.context = { requestId: 'abc' };

  const props = extractErrorProperties(err);
  assert.deepEqual({ ...props }, {
    context: { requestId: 'abc' },
  });
});

test('returns an empty object for non-object inputs', () => {
  assert.deepEqual(extractErrorProperties(undefined), {});
  assert.deepEqual(extractErrorProperties(null), {});
  assert.deepEqual(extractErrorProperties('nope'), {});
  assert.deepEqual(extractErrorProperties(42), {});
});

test('returns an empty object for a plain Error with no custom fields', () => {
  const props = extractErrorProperties(new Error('plain'));
  assert.deepEqual({ ...props }, {});
});

test('does not walk the prototype chain', () => {
  class BaseError extends Error {
    constructor(message) {
      super(message);
      this.name = 'BaseError';
    }
  }
  // A prototype-level enumerable property must not leak into the result.
  BaseError.prototype.sharedField = 'shared';

  const err = new BaseError('proto test');
  err.ownField = 'own';

  const props = extractErrorProperties(err);
  assert.deepEqual({ ...props }, { ownField: 'own' });
});

test('preserves falsy values rather than dropping them', () => {
  const err = new Error('falsy');
  err.zero = 0;
  err.empty = '';
  err.no = false;
  err.nil = null;

  const props = extractErrorProperties(err);
  assert.deepEqual({ ...props }, {
    zero: 0,
    empty: '',
    no: false,
    nil: null,
  });
});

test('reads values through getters at extraction time', () => {
  const err = new Error('getter');
  let reads = 0;
  Object.defineProperty(err, 'lazy', {
    enumerable: true,
    configurable: true,
    get() {
      reads += 1;
      return 'computed';
    },
  });

  assert.deepEqual({ ...extractErrorProperties(err) }, { lazy: 'computed' });
  assert.equal(reads, 1);
});

test('withDetails returns standard fields plus custom properties', () => {
  class ValidationError extends Error {
    constructor(field, message) {
      super(message);
      this.name = 'ValidationError';
      this.field = field;
    }
  }

  const err = new ValidationError('email', 'invalid email');
  const details = extractErrorPropertiesWithDetails(err);
  assert.deepEqual(
    { ...details, properties: { ...details.properties } },
    {
      name: 'ValidationError',
      message: 'invalid email',
      properties: { field: 'email' },
    },
  );
});

test('withDetails omits stack when it is not an own enumerable property', () => {
  const err = new Error('no stack');
  // V8 defines stack as a non-enumerable own property. Normalise that here
  // so the test does not depend on the engine's internal descriptor layout.
  Object.defineProperty(err, 'stack', {
    value: 'hidden',
    enumerable: false,
    configurable: true,
    writable: true,
  });
  err.extra = 1;

  const details = extractErrorPropertiesWithDetails(err);
  assert.equal(details.name, 'Error');
  assert.equal(details.message, 'no stack');
  assert.equal(Object.prototype.hasOwnProperty.call(details, 'stack'), false);
  assert.deepEqual({ ...details.properties }, { extra: 1 });
});

test('withDetails includes stack when it is an own enumerable property', () => {
  const err = new Error('with stack');
  Object.defineProperty(err, 'stack', {
    value: 'trace here',
    enumerable: true,
    configurable: true,
    writable: true,
  });

  const details = extractErrorPropertiesWithDetails(err);
  assert.equal(details.stack, 'trace here');
});

test('withDetails handles non-object inputs without throwing', () => {
  assert.deepEqual(extractErrorPropertiesWithDetails(null), {
    name: 'Error',
    message: 'null',
    properties: {},
  });
  assert.deepEqual(extractErrorPropertiesWithDetails(7), {
    name: 'Error',
    message: '7',
    properties: {},
  });
});

test('the returned properties object has no prototype', () => {
  const err = new Error('proto-free');
  err.a = 1;

  const props = extractErrorProperties(err);
  assert.equal(Object.getPrototypeOf(props), null);
  assert.deepEqual({ ...props }, { a: 1 });
});
