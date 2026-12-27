import test from "node:test";
import assert from "node:assert/strict";
import { prepareRelease } from "./release.mjs";

function fixture(version = "1.2.3") {
  return {
    packageVersion: version,
    tauriVersion: version,
    cargo:
      '[package]\nname="image-manager"\nversion="' +
      version +
      '"\n[dependencies]',
    lock:
      '[[package]]\nname = "another"\nversion = "1.0.0"\n[[package]]\nname = "image-manager"\nversion = "' +
      version +
      '"\n',
    changelog: [
      "## Unreleased",
      "later",
      "## " + version + " - 2026-12-01",
      "",
      "### Features",
      "- 本地分析",
      "",
      "## 1.2.2",
      "older",
    ].join("\r\n"),
  };
}

for (const suffix of ["", "-beta.1", "-rc.2"]) {
  const version = "1.2.3" + suffix;
  test("Extract bilingual notes for " + version, () => {
    assert.deepEqual(prepareRelease("v" + version, fixture(version)), {
      version,
      prerelease: Boolean(suffix),
      notes: "### Features\n- 本地分析",
    });
  });
}

test("Reject malformed tags and unsupported channels", () => {
  for (const tag of [
    "1.2.3",
    "v01.2.3",
    "v1.2.3-alpha.1",
    "v1.2.3-rc",
    "v1.2.3-beta.01",
    "v1.2.3\nextra",
  ]) {
    assert.throws(() => prepareRelease(tag, fixture()), /Expected v/);
  }
});

test("Require all four version sources to agree", () => {
  for (const key of ["packageVersion", "tauriVersion", "cargo", "lock"]) {
    assert.throws(
      () =>
        prepareRelease("v1.2.3", {
          ...fixture(),
          [key]: fixture("1.2.4")[key],
        }),
      /does not match/,
    );
  }
});

test("Reject missing, empty or duplicate version sections", () => {
  for (const changelog of [
    "## 1.2.30\nother",
    "## 1.2.3\n\n## 1.2.2\nold",
    "## 1.2.3\na\n## 1.2.3\nb",
  ]) {
    assert.throws(
      () => prepareRelease("v1.2.3", { ...fixture(), changelog }),
      /CHANGELOG/,
    );
  }
});
