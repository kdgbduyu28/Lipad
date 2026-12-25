// No test may reach the network. Code that calls fetch gets a stand-in from its own
// test; anything else is refused here and fails the test, even if the code under test
// swallows the error.
import { afterEach, beforeEach, expect, vi } from 'vitest';

let leaked: string[] = [];

beforeEach(() => {
  leaked = [];
  vi.stubGlobal('fetch', (input: string | URL | Request) => {
    leaked.push(input instanceof Request ? input.url : String(input));
    return Promise.reject(new Error('Tests must not use the network'));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  expect(leaked, 'requests a test did not expect').toEqual([]);
});
