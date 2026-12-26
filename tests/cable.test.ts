import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { cable, phones } from "../src/cable.ts";

test("only phones that allowed this computer are connected", () => {
  assert.deepEqual(phones("List of devices attached\r\n52beb4ea\tdevice\r\nR58M\tunauthorized\r\nemulator-5554\toffline\r\n192.168.1.5:5555\tdevice\r\n\r\n"), ["52beb4ea", "192.168.1.5:5555"]);
  assert.deepEqual(phones(""), []);
});

test("without Android's tool, or when switched off, nothing starts", () => {
  const empty = mkdtempSync(tmpdir() + "/pehara-cable-");
  try {
    assert.equal(cable(1, { LOCALAPPDATA: empty, ANDROID_HOME: empty }), null);
    assert.equal(cable(1, { ...process.env, PEHARA_CABLE: "off" }), null);
  } finally { rmSync(empty, { recursive: true, force: true }); }
});
