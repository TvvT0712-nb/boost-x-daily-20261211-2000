// Entry program for boost-x-daily-20261211-2000 (Node 22+, stdlib only).
// The posts named in POSTS.json are the entry; this program only validates
// that list and copies it unchanged into the output directory, so two runs
// write identical bytes. No network, no clock, no files outside the repo
// and the output directory.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const repoDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const raw = readFileSync(join(repoDir, "POSTS.json"), "utf8");
const parsed: unknown = JSON.parse(raw);
if (typeof parsed !== "object" || parsed === null || !("posts" in parsed)) {
  throw new Error('POSTS.json must be an object with a "posts" list');
}
const posts = (parsed as { posts: unknown }).posts;
if (!Array.isArray(posts) || posts.length < 1 || posts.length > 4) {
  throw new Error("POSTS.json must list between 1 and 4 post addresses");
}
const addressPattern =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[^/\s]+\/status\/[0-9]+([?#].*)?$/;
const ids = new Set<string>();
for (const post of posts) {
  if (typeof post !== "string" || !addressPattern.test(post)) {
    throw new Error(`not an X post address: ${String(post)}`);
  }
  const id = post.match(/\/status\/([0-9]+)/)?.[1] ?? post;
  if (ids.has(id)) throw new Error(`post listed twice: ${post}`);
  ids.add(id);
}

mkdirSync(outputDir, { recursive: true });
const outputPath = join(outputDir, "POSTS.json");
writeFileSync(outputPath, raw, "utf8");
if (readFileSync(outputPath, "utf8") !== raw) {
  throw new Error("output POSTS.json differs from the repository copy");
}
