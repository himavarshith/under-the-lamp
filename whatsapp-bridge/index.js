import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pino from "pino";
import qrcode from "qrcode-terminal";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import { createClient } from "@supabase/supabase-js";
import {
  mergeChallengeData,
  parseChallengeExport,
} from "../src/lib/challengeParser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Load bridge .env first, then project root .env
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config({ path: path.join(rootDir, ".env") });

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://wzwzeylfwetlzscqafbx.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_KEY) {
  console.error(
    "Missing SUPABASE_SERVICE_ROLE_KEY or VITE_SUPABASE_ANON_KEY in .env",
  );
  process.exit(1);
}

const GROUP_NAME_FILTER = (
  process.env.WA_GROUP_NAME || "100 Days of Reading ‘26-‘27"
)
  .toLowerCase()
  .replace(/[‘’']/g, "");
const TARGET_GROUP_JID = process.env.WA_GROUP_JID || "";
const AUTH_DIR = process.env.WA_AUTH_DIR || path.join(__dirname, ".auth");
const SYNC_LOCAL_JSON = process.env.SYNC_LOCAL_JSON === "true";
const TIMEZONE = process.env.WA_TIMEZONE || "Asia/Kolkata";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const defaultAliases = JSON.parse(
  fs.readFileSync(path.join(rootDir, "src/data/defaultAliases.json"), "utf8"),
);
const defaultPageCounts = JSON.parse(
  fs.readFileSync(path.join(rootDir, "src/data/bookPageCounts.json"), "utf8"),
);
const bookGenres = JSON.parse(
  fs.readFileSync(path.join(rootDir, "src/data/bookGenres.json"), "utf8"),
);
const localDataPath = path.join(rootDir, "src/data/challengeData.json");

// Serialize read-merge-write operations so concurrent messages don't race
let syncQueue = Promise.resolve();
let activeGroupJid = TARGET_GROUP_JID;

const lidMapPath = path.join(__dirname, ".lid-map.json");
const SEED_LID_MAP = {
  "262882197512420@lid": "Likhitha",
  "216904522289245@lid": "+91 63660 97776",
  "63715940536477@lid": "Pratyush Neogi",
  "127444765925459@lid": "+91 94804 30275",
  "64081113428198@lid": "+91 82971 28899",
  "224566727155861@lid": "Girish",
  "101279690965140@lid": "Karthick",
  "240277868560627@lid": "Rhea Miranda",
  "239942676521047@lid": "+91 98408 29100",
};

const jidToSenderMap = new Map(Object.entries(SEED_LID_MAP));
if (fs.existsSync(lidMapPath)) {
  try {
    const saved = JSON.parse(fs.readFileSync(lidMapPath, "utf8"));
    for (const [k, v] of Object.entries(saved)) jidToSenderMap.set(k, v);
  } catch {
    // ignore corrupt cache
  }
}

function saveLidMapping(lid, rawName) {
  if (!lid || !rawName) return;
  const norm = normalizeJidKey(lid);
  jidToSenderMap.set(lid, rawName);
  jidToSenderMap.set(norm, rawName);
  try {
    const obj = {};
    for (const [k, v] of jidToSenderMap.entries()) obj[k] = v;
    fs.writeFileSync(lidMapPath, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // ignore
  }
}

function extractMessageText(message) {
  if (!message) return "";
  const inner =
    message.editedMessage?.message ||
    message.ephemeralMessage?.message ||
    message.viewOnceMessage?.message ||
    message.viewOnceMessageV2?.message ||
    message;

  return (
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    inner.documentMessage?.caption ||
    ""
  ).trim();
}

function jidToPhoneString(jid) {
  if (!jid || typeof jid !== "string") return "";
  if (jid.endsWith("@lid") || !jid.endsWith("@s.whatsapp.net")) return "";
  const userPart = jid.split("@")[0].split(":")[0];
  if (/^\d{7,15}$/.test(userPart)) {
    return `+${userPart}`;
  }
  return "";
}

function normalizeJidKey(jid) {
  if (!jid || typeof jid !== "string") return "";
  const [user, server] = jid.split("@");
  if (!user || !server) return jid;
  return `${user.split(":")[0]}@${server}`;
}

function getLidKey(msg) {
  const candidates = [
    msg.key?.participant,
    msg.key?.participantLid,
    msg.key?.senderLid,
    msg.participant,
  ].filter(Boolean);
  const lid = candidates.find((j) => j.endsWith("@lid"));
  return lid ? normalizeJidKey(lid) : "";
}

function resolveRawSender(msg) {
  if (msg.key?.fromMe) return { rawSender: "You", isUnresolvedLid: false, lidKey: "" };

  const pnCandidates = [
    msg.key?.participantPn,
    msg.key?.senderPn,
    msg.key?.participantAlt,
    msg.key?.participant,
    msg.participant,
  ].filter(Boolean);

  for (const jid of pnCandidates) {
    const phone = jidToPhoneString(jid);
    if (phone) return { rawSender: phone, isUnresolvedLid: false, lidKey: "" };
  }

  const lidCandidates = [
    msg.key?.participant,
    msg.key?.participantLid,
    msg.key?.senderLid,
    msg.participant,
  ].filter(Boolean);

  for (const jid of lidCandidates) {
    const norm = normalizeJidKey(jid);
    if (jidToSenderMap.has(jid)) {
      return { rawSender: jidToSenderMap.get(jid), isUnresolvedLid: false, lidKey: norm };
    }
    if (jidToSenderMap.has(norm)) {
      return { rawSender: jidToSenderMap.get(norm), isUnresolvedLid: false, lidKey: norm };
    }
  }

  const lidKey = getLidKey(msg);
  if (msg.pushName?.trim()) {
    return { rawSender: msg.pushName.trim(), isUnresolvedLid: Boolean(lidKey), lidKey };
  }
  return { rawSender: lidKey || "Unknown", isUnresolvedLid: true, lidKey };
}

function matchExistingReader(basePayload, pushName, parsedBooks) {
  const readers = basePayload?.readers || [];
  if (!readers.length) return null;

  // 1. Try matching pushName to an existing reader (exact rawName or unique first name)
  if (pushName) {
    const cleanPush = pushName.trim().toLowerCase();
    const exactRaw = readers.find(
      (r) => (r.rawName || "").toLowerCase() === cleanPush,
    );
    if (exactRaw) return exactRaw.rawName;

    const firstToken = cleanPush
      .replace(/^(?:dr|mr|mrs|ms|prof)\.?\s+/i, "")
      .split(/\s+/)[0];
    const nameMatches = readers.filter(
      (r) => r.name.toLowerCase() === firstToken,
    );
    if (nameMatches.length === 1) return nameMatches[0].rawName;
  }

  // 2. Try unique book continuity match (only if 1 existing reader reads any of these books)
  for (const b of parsedBooks || []) {
    const titleLower = (b.title || "").toLowerCase().trim();
    if (!titleLower || titleLower.length < 4) continue;
    const bookReaders = readers.filter((r) =>
      (r.books || []).some(
        (rb) => rb.title.toLowerCase().trim() === titleLower,
      ),
    );
    if (bookReaders.length === 1) {
      return bookReaders[0].rawName;
    }
  }

  return null;
}

function formatForParser(timestampSec, rawSender, text) {
  const ms =
    typeof timestampSec === "number"
      ? timestampSec * 1000
      : Number(timestampSec || Date.now() / 1000) * 1000;
  const dt = new Date(ms);

  const dateHeader = dt.toLocaleDateString("en-US", {
    timeZone: TIMEZONE,
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const timeStr = dt.toLocaleTimeString("en-US", {
    timeZone: TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return {
    exportDateLabel: `${dateHeader} at ${timeStr}`,
    markdown: [
      "# WhatsApp Chat Export: Live Sync",
      `Export date: ${dateHeader} at ${timeStr}`,
      "",
      `## ${dateHeader}`,
      `[${timeStr}] **${rawSender}:** ${text}`,
    ].join("\n"),
  };
}

async function lookupMissingPageCount(title, author) {
  const q = encodeURIComponent(`${title} ${author || ""}`.trim());
  try {
    const res = await fetch(
      `https://openlibrary.org/search.json?q=${q}&limit=3&fields=title,number_of_pages_median`,
    );
    if (res.ok) {
      const json = await res.json();
      const pages = json?.docs?.find((d) => d.number_of_pages_median > 0)
        ?.number_of_pages_median;
      if (pages) return { totalPages: pages, source: "Open Library" };
    }
  } catch {
    // ignore
  }
  return null;
}

async function loadBaseSnapshot() {
  try {
    const { data, error } = await supabase
      .from("challenge_snapshots")
      .select("payload, aliases")
      .eq("id", "latest")
      .maybeSingle();

    if (!error && data?.payload) {
      return {
        payload: data.payload,
        aliases: { ...defaultAliases, ...(data.aliases || {}) },
        pageCounts: {
          ...defaultPageCounts,
          ...(data.payload?.meta?.bookPageCounts || {}),
        },
      };
    }
  } catch {
    // fall through
  }

  const localPayload = fs.existsSync(localDataPath)
    ? JSON.parse(fs.readFileSync(localDataPath, "utf8"))
    : null;

  return {
    payload: localPayload,
    aliases: { ...defaultAliases },
    pageCounts: { ...defaultPageCounts },
  };
}

async function processIncomingMessage(msg) {
  const remoteJid = msg.key?.remoteJid;
  if (!remoteJid || !remoteJid.endsWith("@g.us")) return;
  if (activeGroupJid && remoteJid !== activeGroupJid) return;

  const text = extractMessageText(msg.message);
  if (!text) return;

  let { rawSender, isUnresolvedLid, lidKey } = resolveRawSender(msg);
  let { markdown, exportDateLabel } = formatForParser(
    msg.messageTimestamp,
    rawSender,
    text,
  );

  // Quick pre-parse to check if this message is a Day N log
  const preCheck = parseChallengeExport(
    markdown,
    defaultAliases,
    defaultPageCounts,
    bookGenres,
  );
  if (!preCheck.readers.length) return;

  syncQueue = syncQueue.then(async () => {
    const base = await loadBaseSnapshot();

    if (isUnresolvedLid) {
      const matchedRaw = matchExistingReader(
        base.payload,
        msg.pushName,
        preCheck.readers[0]?.checkIns?.[0]?.books,
      );
      if (matchedRaw) {
        rawSender = matchedRaw;
        if (lidKey) saveLidMapping(lidKey, matchedRaw);
        ({ markdown, exportDateLabel } = formatForParser(
          msg.messageTimestamp,
          rawSender,
          text,
        ));
      } else if (!msg.pushName?.trim() || /^\d+@lid$/.test(rawSender)) {
        console.warn(
          `[Skipped Unmapped LID] ${lidKey || rawSender} (pushName: "${msg.pushName || ""}") — add mapping to whatsapp-bridge/.lid-map.json to sync: "${text.slice(0, 80)}..."`,
        );
        return;
      }
    }

    // Auto-fetch page counts if a new %-logged book appears
    const nextPageCounts = { ...base.pageCounts };
    const incomingCheck = parseChallengeExport(
      markdown,
      base.aliases,
      nextPageCounts,
      bookGenres,
    );
    for (const mb of incomingCheck.missingPageCountBooks || []) {
      const found = await lookupMissingPageCount(mb.title, mb.author);
      if (found) {
        nextPageCounts[mb.key] = {
          title: mb.title,
          author: mb.author || "",
          totalPages: found.totalPages,
          source: found.source,
        };
      }
    }

    const incoming = parseChallengeExport(
      markdown,
      base.aliases,
      nextPageCounts,
      bookGenres,
    );

    const merged = base.payload
      ? mergeChallengeData(
          base.payload,
          incoming,
          base.aliases,
          nextPageCounts,
          bookGenres,
        )
      : incoming;

    merged.meta = {
      ...(merged.meta || {}),
      exportDate: exportDateLabel,
      bookPageCounts: nextPageCounts,
    };

    const { error } = await supabase.from("challenge_snapshots").upsert(
      {
        id: "latest",
        payload: merged,
        aliases: base.aliases,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

    if (error) {
      console.error(
        `[Sync Error] Could not upsert to Supabase: ${error.message}`,
      );
      if (/challenge_snapshots/i.test(error.message)) {
        console.error(
          "Make sure you have run the challenge_snapshots SQL from supabase/schema.sql in your Supabase SQL Editor.",
        );
      }
      return;
    }

    if (SYNC_LOCAL_JSON) {
      fs.writeFileSync(localDataPath, JSON.stringify(merged, null, 2), "utf8");
    }

    const r = incoming.readers[0];
    console.log(
      `[Synced] ${r.name} (Day ${r.maxDayNumber}, +${r.totalPagesLogged} pgs) -> Total check-ins: ${merged.stats.totalCheckIns}`,
    );
  });

  await syncQueue;
}

async function startBridge() {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
    syncFullHistory: false,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("\nScan this QR code with WhatsApp (Linked Devices):\n");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "open") {
      console.log("\nConnected to WhatsApp!");
      try {
        const groups = await sock.groupFetchAllParticipating();
        const groupList = Object.values(groups);

        const normalizeSubject = (s) =>
          (s || "").toLowerCase().replace(/[‘’']/g, "");

        let matched = TARGET_GROUP_JID
          ? groupList.find((g) => g.id === TARGET_GROUP_JID)
          : groupList.find((g) =>
              normalizeSubject(g.subject).includes(GROUP_NAME_FILTER),
            ) ||
            groupList.find(
              (g) =>
                normalizeSubject(g.subject).includes("100 days of reading") &&
                normalizeSubject(g.subject).includes("26"),
            );

        if (matched) {
          activeGroupJid = matched.id;
          let mappedCount = 0;
          for (const p of matched.participants || []) {
            const phone = jidToPhoneString(p.jid || p.phoneNumber || p.id);
            if (phone) {
              mappedCount++;
              for (const key of [p.id, p.lid]) {
                if (key) {
                  jidToSenderMap.set(key, phone);
                  jidToSenderMap.set(normalizeJidKey(key), phone);
                }
              }
            }
          }
          console.log(
            `Listening to group: "${matched.subject}" (${matched.id}) · ${matched.participants?.length || 0} members (${mappedCount} phone-mapped)`,
          );
        } else {
          console.warn(
            `Could not find a group matching "${TARGET_GROUP_JID || GROUP_NAME_FILTER}". Available groups:`,
          );
          for (const g of groupList) {
            console.log(`  - ${g.subject} (${g.id})`);
          }
        }
      } catch (err) {
        console.error("Failed to fetch group metadata:", err.message);
      }
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(
        `Connection closed (code ${statusCode}). ${
          shouldReconnect ? "Reconnecting in 3s…" : "Logged out — delete .auth and restart to re-scan QR."
        }`,
      );
      if (shouldReconnect) {
        setTimeout(startBridge, 3000);
      }
    }
  });

  sock.ev.on("chats.phoneNumberShare", ({ lid, jid }) => {
    const phone = jidToPhoneString(jid);
    if (phone && lid) {
      jidToSenderMap.set(lid, phone);
      jidToSenderMap.set(normalizeJidKey(lid), phone);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    for (const msg of messages) {
      try {
        await processIncomingMessage(msg);
      } catch (err) {
        console.error("[Message Error]", err);
      }
    }
  });
}

startBridge();
