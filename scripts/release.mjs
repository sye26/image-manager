import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function prepareRelease(
  tag,
  { packageVersion, tauriVersion, cargo, lock, changelog },
) {
  const match =
    /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(-(?:beta|rc)\.(?:0|[1-9]\d*))?)$/.exec(
      tag,
    );
  if (!match) throw Error("Expected vX.Y.Z, vX.Y.Z-beta.N or vX.Y.Z-rc.N");
  const [, version, preview] = match;
  const crate = lock
    .split(/^\[\[package\]\]\s*$/m)
    .find((block) => /^name = "image-manager"$/m.test(block));
  const versions = {
    "package.json": packageVersion,
    "tauri.conf.json": tauriVersion,
    "Cargo.toml": cargo
      .split(/^\[package\]\s*$/m)[1]
      ?.split(/^\[/m)[0]
      .match(/^version\s*=\s*"([^"]+)"/m)?.[1],
    "Cargo.lock": crate?.match(/^version = "([^"]+)"$/m)?.[1],
  };
  for (const [file, actual] of Object.entries(versions)) {
    if (actual !== version)
      throw Error(file + " version " + actual + " does not match " + tag);
  }
  const sections = changelog.replaceAll("\r\n", "\n").split(/^## +/m).slice(1);
  const matches = sections.filter(
    (section) => section.split(/\s/, 1)[0] === version,
  );
  const notes = matches[0]?.split("\n").slice(1).join("\n").trim();
  if (matches.length !== 1 || !notes)
    throw Error("Expected one nonempty CHANGELOG.md section for " + version);
  return { version, prerelease: Boolean(preview), notes };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const read = (file) =>
    readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const result = prepareRelease(process.argv[2], {
    packageVersion: JSON.parse(read("package.json")).version,
    tauriVersion: JSON.parse(read("src-tauri/tauri.conf.json")).version,
    cargo: read("src-tauri/Cargo.toml"),
    lock: read("src-tauri/Cargo.lock"),
    changelog: read("CHANGELOG.md"),
  });
  if (process.argv[3] === "--manifest") {
    const { version, notes } = result;
    const directory = "src-tauri/target/distribution/" + version + "/";
    const file = "ImageManager-" + version + "-windows-x64-setup.exe";
    const signature = read(directory + file + ".sig").trim();
    if (!signature) throw Error("Missing updater signature");
    const url =
      "https://github.com/sye26/image-manager/releases/download/v" +
      version +
      "/" +
      file;
    const manifest = {
      version,
      notes,
      platforms: { "windows-x86_64": { url, signature } },
    };
    writeFileSync(
      new URL("../" + directory + "latest.json", import.meta.url),
      JSON.stringify(manifest, null, 2) + "\n",
    );
  } else if (process.env.GITHUB_OUTPUT) {
    writeFileSync("release-notes.md", result.notes + "\n");
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      "version=" + result.version + "\nprerelease=" + result.prerelease + "\n",
    );
  }
  console.log(result.notes);
}
