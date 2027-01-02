/**
 * Where corpora and their reviewed cast files live, and how to read them.
 *
 * Shared because the last time two scripts each kept their own copy of a small
 * convention, the copies drifted: the bake built slot tags its own way and
 * produced a place pool the assembler silently excluded. One source for the
 * filename shape and the cast file, imported by every script that touches them.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import type { BindBundle, FragmentStore } from "../lib/fragments.ts";

export const DIR = "data/fragments";

/**
 * A corpus file: `<sourceId>.<ageBand>.<length>.json`.
 *
 * Matching the shape rather than excluding the known exceptions, so the next
 * companion file added to this directory is skipped without anyone having to
 * remember to exclude it.
 */
export const CORPUS_FILE = /^[a-z0-9-]+\.\d+-\d+\.(short|medium|long)(\.arc)?\.json$/;

export function corpusFiles(): string[] {
  return readdirSync(DIR).filter((f) => CORPUS_FILE.test(f)).sort();
}

export function readCorpus(file: string): FragmentStore {
  return JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
}

/**
 * The reviewed cast file: `{ "introducedAt": "spine:1", "bundles": [ ... ] }`.
 *
 * Hand-authored rather than generated, for the reason `lib/fables.ts` gives
 * about adaptation decisions: naming the concrete objects in a reviewed file
 * makes the judgement checkable in a pull request instead of delegating it to
 * the model on every bake.
 */
export interface BindsFile {
  introducedAt: string;
  bundles: BindBundle[];
}

export function readBinds(sourceId: string): BindsFile {
  const path = `${DIR}/${sourceId}.binds.json`;
  return existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : { introducedAt: "", bundles: [] };
}

/** The placeholder names the cast supplies, which the bake prompt lists. */
export function castKeys(binds: BindsFile): string[] {
  return [...new Set(binds.bundles.flatMap((b) => Object.keys(b)))];
}
