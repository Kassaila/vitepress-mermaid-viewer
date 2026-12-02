import assert from 'node:assert/strict';
import { enhanceSvg, mountViewer } from 'mermaid-viewer';
import { mountViewer as mountCore } from 'mermaid-viewer/core';
import { mermaidRenderer, registerExternalDiagrams } from 'mermaid-viewer/mermaid';

assert.equal(typeof globalThis.document, 'undefined');
assert.equal(typeof globalThis.window, 'undefined');
assert.equal(typeof mountViewer, 'function');
assert.equal(typeof enhanceSvg, 'function');
assert.equal(typeof registerExternalDiagrams, 'function');
assert.equal(typeof mermaidRenderer, 'function');
assert.equal(typeof mountCore, 'function');
