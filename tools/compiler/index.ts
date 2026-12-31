import { parseArgs } from "node:util";
import { THEMES, TOKEN_KEYS, type ThemeSpec } from "../../themes/index.ts";
import { encodeAllLangs } from "./bytecode/encode.ts";
import { type DetectData, loadDetectModel } from "./detect.ts";
import {
  assertHex,
  assertUnique,
  type CompileInput,
  type GeneratedFile,
} from "./emit/common.ts";
import { generateGo } from "./emit/go.ts";
import { generateRust } from "./emit/rust.ts";
import { generateTS } from "./emit/ts.ts";
import { generateZig } from "./emit/zig.ts";
import { loadGrammars } from "./grammars.ts";
import type { LangMeta } from "./ir.ts";
import { assertValidLangs } from "./lower/index.ts";

function checkSpecs(
  publicLangs: readonly LangMeta[],
  themes: readonly ThemeSpec[],
  detect: DetectData,
): void {
  assertUnique(themes, "theme");
  for (const th of themes) {
    assertHex(th.bg, `theme ${th.name} bg`);
    assertHex(th.fg, `theme ${th.name} fg`);
    assertHex(th.numbers, `theme ${th.name} numbers`);
    for (const key of TOKEN_KEYS) {
      assertHex(th.tokens[key], `theme ${th.name} token ${key}`);
    }
  }
  assertUnique(publicLangs, "lang");
  const seenNames = new Map<string, string>();
  const seenFilenames = new Map<string, string>();
  const seenExts = new Map<string, string>();
  for (const lang of publicLangs) {
    seenNames.set(lang.name.toLowerCase(), lang.name);
  }
  for (const lang of publicLangs) {
    for (const a of (lang as { readonly aliases?: readonly string[] }).aliases ?? []) {
      const key = a.toLowerCase();
      const prev = seenNames.get(key);
      if (prev) {
        throw new Error(`duplicate name/alias ${JSON.stringify(a)} in ${prev} and ${lang.name}`);
      }
      seenNames.set(key, lang.name);
    }
    for (const f of lang.filenames ?? []) {
      if (f.length === 0 || f !== f.toLowerCase() || /[\s/\\]/.test(f)) {
        throw new Error(
          `${lang.name}: filename ${JSON.stringify(f)} must be non-empty lowercase without whitespace or path separators`,
        );
      }
      let key = f;
      if (f.includes("*")) {
        if (!f.endsWith(".*") || f.length <= 2 || f.slice(0, -2).includes("*") || f.endsWith("..*")) {
          throw new Error(
            `${lang.name}: filename pattern ${JSON.stringify(f)} must be an exact name or "prefix.*"`,
          );
        }
        key = f.slice(0, -1); // "prefix."
      } else if (f.endsWith(".")) {
        throw new Error(`${lang.name}: filename ${JSON.stringify(f)} cannot end with "."`);
      }
      const prev = seenFilenames.get(key);
      if (prev) {
        throw new Error(`duplicate filename ${JSON.stringify(f)} in ${prev} and ${lang.name}`);
      }
      seenFilenames.set(key, lang.name);
    }
    for (const ext of lang.extensions ?? []) {
      if (
        ext.length === 0 ||
        ext.startsWith(".") ||
        ext.endsWith(".") ||
        ext.includes("..") ||
        ext.includes("*") ||
        /[\s/\\]/.test(ext) ||
        ext !== ext.toLowerCase()
      ) {
        throw new Error(
          `${lang.name}: extension ${JSON.stringify(ext)} must be lowercase without leading/trailing dots, whitespace, wildcards, or path separators`,
        );
      }
      const prev = seenExts.get(ext);
      if (prev) {
        throw new Error(`duplicate extension ${JSON.stringify(ext)} in ${prev} and ${lang.name}`);
      }
      seenExts.set(ext, lang.name);
    }
  }
  const detectSet = new Set(detect.langs);
  const missingInDetect = publicLangs
    .map((l) => l.name)
    .filter((name) => !detectSet.has(name));
  if (missingInDetect.length > 0) {
    console.warn(
      `[warn] grammars not yet in tools/detect/model.json: ${missingInDetect.join(", ")} (retrain via tools/detect)`,
    );
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { check: { type: "boolean", default: false } },
  });

  const vmLangs = await loadGrammars();
  const publicLangs: readonly LangMeta[] = vmLangs.filter((l) => !l.internal);
  const detect = loadDetectModel();

  checkSpecs(publicLangs, THEMES, detect);
  assertValidLangs(vmLangs);

  const bundle = encodeAllLangs(vmLangs);
  const input: CompileInput = {
    bundle,
    publicLangs,
    themes: THEMES,
    detect,
  };
  const outputs: GeneratedFile[] = [
    ...generateGo(input),
    ...generateRust(input),
    ...generateTS(input),
    ...generateZig(input),
  ];

  if (values.check) {
    const stale: string[] = [];
    for (const [path, want] of outputs) {
      try {
        if ((await Bun.file(path).text()) !== want) stale.push(path);
      } catch {
        stale.push(`${path} (missing)`);
      }
    }
    if (stale.length > 0) {
      console.error(
        `generated files out of date (${stale.join(", ")}); run \`just gen\``,
      );
      process.exit(1);
    }
    return;
  }

  for (const [path, content] of outputs) {
    await Bun.write(path, content);
  }
}

await main();
