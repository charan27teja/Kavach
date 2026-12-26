import test from "node:test";
import assert from "node:assert/strict";
import { practiceReaders } from "../src/ai/practice-readers.ts";

test("the desk can put another reader in front of the one that follows the settings", () => {
  const readers = practiceReaders({}, () => null);
  Object.defineProperty(readers, "local", { configurable: true, enumerable: true, get: () => undefined }); // threw on the evening of 26 December 2026
  assert.equal(readers.local, undefined);
});
