/**
 * Public entry point for error-property-extractor-ts.
 *
 * The package is ESM-only, so every consumer imports named bindings from
 * this module. Re-exporting from core.js keeps the public surface in one
 * place and makes it obvious which names are part of the contract.
 */
export { extractErrorProperties, extractErrorPropertiesWithDetails } from './core.js';
