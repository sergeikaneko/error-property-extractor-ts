# error-property-extractor-ts

Pull the non-standard enumerable properties off an Error instance so they can
be serialised into structured logs.

```js
import {
  extractErrorProperties,
  extractErrorPropertiesWithDetails,
} from 'error-property-extractor-ts';

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

const err = new HttpError(503, 'UPSTREAM', 'gateway down');

// Just the custom fields.
extractErrorProperties(err);
// { status: 503, code: 'UPSTREAM' }

// Everything a log record usually needs in one call.
extractErrorPropertiesWithDetails(err);
// {
//   name: 'HttpError',
//   message: 'gateway down',
//   properties: { status: 503, code: 'UPSTREAM' }
// }
```

## Why this exists

`JSON.stringify(new Error('x'))` yields `{}`. The standard fields (`name`,
`message`, `stack`) are non-enumerable, and any custom fields a subclass adds
are enumerable but get mixed in with the standard ones when you try to log the
whole object. Loggers want the custom fields as a clean, flat bag and the
standard fields handled separately, because the two are queried differently.

This library makes that split explicit. The trade-off is that it is shallow:
values are copied by reference, not deep-cloned. Deep cloning is expensive,
lossy for class instances, and can throw on circular structures, and a
structured logger is going to walk the value anyway. The extractor stays cheap
and predictable.

## The awkward edge

Only *own enumerable* properties are collected. A subclass that puts shared
data on its prototype will not have that data appear in the output, and
`stack` is only included by `extractErrorPropertiesWithDetails` when it is an
own enumerable property of the instance. V8 defines `stack` as a
non-enumerable own property, so in practice it is normally omitted. That is
deliberate: this library reports what is actually enumerable rather than
reaching into descriptors to reconstruct a conventional shape.

## API

### `extractErrorProperties(error)`

Returns a plain object containing the own enumerable string-keyed properties
of `error`, excluding `name`, `message`, and `stack`. Returns `{}` when
`error` is not an object-like value.

### `extractErrorPropertiesWithDetails(error)`

Returns `{ name, message, stack?, properties }`. `name` and `message` are read
through normal property access so subclass overrides are respected. `stack` is
present only when it is an own enumerable property. `properties` is the same
bag returned by `extractErrorProperties`.

Both functions return a properties object with a `null` prototype, so a custom
field named `constructor` or `hasOwnProperty` cannot shadow anything on the
result.

## Design notes

The window stores values eagerly rather than keeping running aggregates. Running
sums drift with floating point over long streams, and recomputing from a small
buffer is cheap enough that the drift is not worth the speed.

