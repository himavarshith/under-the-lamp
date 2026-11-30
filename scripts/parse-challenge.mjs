import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mergeChallengeData,
  parseChallengeExport,
} from "../src/lib/challengeParser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const forceReplace = args.includes("--replace");
const forceMerge = args.includes("--merge");
const inputPath =
  args.find((a) => !a.startsWith("--")) || "c:\\Users\\HimaV\\Downloads\\chat.md";
const outPath = path.join(rootDir, "src", "data", "challengeData.json");
const aliasesPath = path.join(rootDir, "src", "data", "defaultAliases.json");
const pageCountsPath = path.join(rootDir, "src", "data", "bookPageCounts.json");
const genresPath = path.join(rootDir, "src", "data", "bookGenres.json");

if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}

const defaultAliases = fs.existsSync(aliasesPath)
  ? JSON.parse(fs.readFileSync(aliasesPath, "utf8"))
  : {};
const bookPageCounts = fs.existsSync(pageCountsPath)
  ? JSON.parse(fs.readFileSync(pageCountsPath, "utf8"))
  : {};
const bookGenres = fs.existsSync(genresPath)
  ? JSON.parse(fs.readFileSync(genresPath, "utf8"))
  : {};

const rawText = fs.readFileSync(inputPath, "utf8");
let parsed = parseChallengeExport(
  rawText,
  defaultAliases,
  bookPageCounts,
  bookGenres,
);

const shouldMerge =
  !forceReplace &&
  (forceMerge || parsed.meta.isPartialExport) &&
  fs.existsSync(outPath);

if (shouldMerge) {
  const existing = JSON.parse(fs.readFileSync(outPath, "utf8"));
  console.log(
    `Detected partial export (from ${parsed.meta.earliestActivityDate}). Merging with existing history...`,
  );
  parsed = mergeChallengeData(
    existing,
    parsed,
    defaultAliases,
    bookPageCounts,
    bookGenres,
  );
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(parsed, null, 2), "utf8");

console.log("Parsed challenge export successfully:");
console.log("  Group:", parsed.meta.groupName);
console.log("  Export date:", parsed.meta.exportDate);
console.log("  Current challenge day:", parsed.meta.currentChallengeDay);
console.log(
  "  Active readers:",
  parsed.stats.activeReaders,
  `(of ${parsed.stats.totalParticipants} total)`,
);
console.log("  Total check-ins:", parsed.stats.totalCheckIns);
console.log(
  "  Total pages logged:",
  parsed.stats.totalPagesLogged,
  `(${parsed.stats.totalDirectPagesLogged} print + ${parsed.stats.totalEquivalentPagesLogged} e-book/audio eq.)`,
);
console.log("  Unique books:", parsed.stats.totalUniqueBooks);
console.log("  Books finished:", parsed.stats.totalCompletions);
console.log("  Unparsed candidates:", parsed.unparsedMessages.length);
console.log(
  "  Missing page counts:",
  parsed.missingPageCountBooks.map((b) => b.title),
);
console.log("  Top 5 books:");
for (const b of parsed.books.slice(0, 5)) {
  console.log(
    `    - ${b.title}${b.author ? ` by ${b.author}` : ""} (${b.readersCount} reader(s), ${b.checkInsCount} logs)`,
  );
}
console.log("  Top 5 readers:");
for (const r of parsed.readers.slice(0, 5)) {
  console.log(
    `    - ${r.name}: ${r.daysLoggedCount} days, ${r.totalPagesLogged} pages, ${r.booksCount} book(s)`,
  );
}
