// Validator for boost-x-daily-20261211-2000. Node 22+, stdlib only, offline.
// Run from the entry directory: node validate-posts.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SLUG = "boost-x-daily-20261211-2000";
const FLOOR = 2130517402744131860n;
const WALLET = "9eL3TdDYvDGrxPqwn7vPt1MQhDGoGXpFmy6sPrL1KoPS";
const CODES = [
  "makefun-squash-cottage-hibiscus",
  "makefun-dairy-quartz-ballad",
  "makefun-bench-quilt-crown",
  "makefun-medal-salad-helmet",
];
// Own posts from the previous round (2026-12-10) — words must not repeat.
const PRIOR_OWN = [
  "Ed Orellana quit insurance IT, built a warehouse tycoon in about a month with Claude Code, and it grossed $49,523 on Steam in two weeks. Since launch, 90 fixes in 17 updates. Launch day was the starting line, not the payday.",
  "Robby Houston doesn't write code. He handed the job to AI agents instead, and Heyron now charges $49 a month per hosted agent — $327,837 verified through Stripe. The skill he never had became the business he runs.",
  "Aaron Francis shipped Solo — software that drives coding agents — and coding agents wrote every line of it. He never opened an IDE; it still sold almost $11K by March 2026. The assembly line assembled itself.",
  "Nobody dreams of shrinking iCloud videos. Daniel Yakobian built a $9.99 app for exactly that — $4,630 in sales in its first 29 days. The boring problems are the ones people pay to make disappear.",
];

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!ok) failures++;
};
const ownWords = (text) =>
  text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/makefun-[a-z]+-[a-z]+-[a-z]+/g, " ")
    .replace(/@\w+/g, " ")
    .replace(/make\.fun/gi, " ")
    .toLowerCase()
    .replace(/[^a-z0-9$ ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
const jaccard = (a, b) => {
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((w) => B.has(w)).length;
  return inter / (A.size + B.size - inter || 1);
};

const draft = readFileSync("DRAFT-POSTS.md", "utf8");
const sections = draft.split(/^## Post /m).slice(1);
check("exactly 4 draft sections", sections.length === 4, `${sections.length}`);
const poolIds = [], texts = [];
for (const [i, s] of sections.entries()) {
  const pool = s.match(/Pool post: https:\/\/x\.com\/makefunai\/status\/(\d+)/)?.[1];
  const block = s.match(/```\n([\s\S]*?)\n```/)?.[1]?.trim() ?? "";
  poolIds.push(pool); texts.push(block);
  check(`post ${i + 1} pool id >= floor`, pool && BigInt(pool) >= FLOOR, pool);
  check(`post ${i + 1} length <= 280`, block.length <= 280, `${block.length} chars`);
  check(`post ${i + 1} carries a play code`, CODES.some((c) => block.includes(c)));
  check(`post ${i + 1} carries @makefunai or make.fun`, /@makefunai|make\.fun/i.test(block));
  check(`post ${i + 1} has own words`, ownWords(block).length >= 8, `${ownWords(block).length} words`);
}
check("pool ids distinct", new Set(poolIds).size === 4);
for (let i = 0; i < 4; i++)
  for (let j = i + 1; j < 4; j++)
    check(`drafts ${i + 1}/${j + 1} words differ`, jaccard(ownWords(texts[i]), ownWords(texts[j])) < 0.8,
      `jaccard ${jaccard(ownWords(texts[i]), ownWords(texts[j])).toFixed(2)}`);
for (let i = 0; i < 4; i++) {
  const worst = Math.max(...PRIOR_OWN.map((p) => jaccard(ownWords(texts[i]), ownWords(p))));
  check(`draft ${i + 1} vs prior-round own posts`, worst < 0.8, `worst jaccard ${worst.toFixed(2)}`);
}

const posts = JSON.parse(readFileSync("POSTS.json", "utf8"));
check("POSTS.json list <= 4", Array.isArray(posts.posts) && posts.posts.length <= 4,
  JSON.stringify(posts.posts));
const readme = readFileSync("README.md", "utf8");
check("README badges", readme.includes(`badge/${SLUG}.svg`) &&
  readme.includes(`badge/${SLUG}/TvvT0712-nb/boost-x-daily-20261211-2000/rank.svg`) &&
  readme.includes(`badge/${SLUG}/TvvT0712-nb/boost-x-daily-20261211-2000/reward.svg`));
check("README bounty link", readme.includes(`https://make.fun/bounty/${SLUG}`));
const owner = JSON.parse(readFileSync(".makefun/owner.json", "utf8"));
check("owner.json wallet", owner.wallet === WALLET);
check("LICENSE is MIT", /MIT License/.test(readFileSync("LICENSE", "utf8")));
const main = readFileSync("main.ts", "utf8");
check("main.ts offline stdlib only", !/fetch\(|https?\.|child_process|eval\(|import\(/.test(main));

// Run main.ts twice on a temporary well-formed list; outputs must match.
const tmp = mkdtempSync(join(tmpdir(), "boost-validate-"));
try {
  copyFileSync("main.ts", join(tmp, "main.ts"));
  const sample = JSON.stringify({ posts: ["https://x.com/TvvTI/status/2131000000000000001"] });
  writeFileSync(join(tmp, "POSTS.json"), sample);
  const outs = [];
  for (let run = 0; run < 2; run++) {
    const outDir = join(tmp, `out${run}`);
    const r = spawnSync(process.execPath, ["main.ts"], {
      cwd: tmp, encoding: "utf8",
      env: { ...process.env, MAKEFUN_BOT_DIR: tmp, MAKEFUN_OUTPUT_DIR: outDir },
    });
    outs.push(r.status === 0 ? readFileSync(join(outDir, "POSTS.json"), "utf8") : `exit ${r.status}: ${r.stderr}`);
  }
  check("main.ts runs twice, identical output", outs[0] === sample && outs[1] === sample);
  // Placeholder in the real POSTS.json must be refused, not faked.
  const r = spawnSync(process.execPath, ["main.ts"], {
    cwd: process.cwd(), encoding: "utf8",
    env: { ...process.env, MAKEFUN_BOT_DIR: process.cwd(), MAKEFUN_OUTPUT_DIR: join(tmp, "real") },
  });
  const placeholder = posts.posts.some((p) => p.includes("<"));
  check("placeholder handling", placeholder ? r.status !== 0 : r.status === 0,
    placeholder ? "placeholder refused as expected" : "live addresses accepted");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
