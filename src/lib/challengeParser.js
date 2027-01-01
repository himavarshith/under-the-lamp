// Pure JS parser & analytics builder for UTL 100 Days of Reading WhatsApp exports.
// Supports both Markdown exports (chat.md) and standard WhatsApp .txt exports.

const MONTHS = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export const CHALLENGE_START_ISO = "2026-11-20";
export const CHALLENGE_TOTAL_DAYS = 100;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toIsoDate(year, monthIdx, day) {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function parseMonthHeaderDate(str) {
  if (!str) return null;
  const m = str
    .trim()
    .match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (!m) return null;
  const mon = MONTHS[m[1].toLowerCase()];
  if (mon === undefined) return null;
  return toIsoDate(Number(m[3]), mon, Number(m[2]));
}

function parseFlexibleDate(raw, fallbackIso) {
  if (!raw) return fallbackIso;
  const fallbackYear = fallbackIso
    ? Number(fallbackIso.slice(0, 4))
    : 2026;

  // Strip common prefix like "Date:" / "Dates:" / "Date."
  const cleaned = raw
    .replace(/^dates?\s*[:\-–.]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  // If it's a date range like "23rd Nov to 5th Dec", prefer the end date
  const rangeSplit = cleaned.split(/\s+(?:to|and|&|[-–])\s+/i);
  if (rangeSplit.length > 1) {
    const lastPart = rangeSplit[rangeSplit.length - 1].trim();
    if (/[A-Za-z]{3}|[\/.]/.test(lastPart)) {
      const endIso = parseFlexibleDate(lastPart, null);
      if (endIso) return endIso;
    }
  }

  // DD/MM/YYYY or DD/MM/YY or DD.MM.YYYY or DD-MM-YYYY (with optional spaces around /)
  const dmy = cleaned.match(
    /(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2,4})/,
  );
  if (dmy) {
    let day = Number(dmy[1]);
    let mon = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    // Guard against swapped MM/DD if month > 12
    if (mon > 12 && day <= 12) {
      [day, mon] = [mon, day];
    }
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      // Guard against misparsed years from typos like "05/06/07/08/09-12/26" or "12/05/12"
      if (year < 2025 || year > 2027) {
        return fallbackIso || toIsoDate(2026, mon - 1, day);
      }
      return toIsoDate(year, mon - 1, day);
    }
  }

  // "20 Nov" / "20 November 2026" / "20th Nov"
  const dMon = cleaned.match(
    /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)(?:\s*,?\s*(\d{2,4}))?/,
  );
  if (dMon) {
    const mon = MONTHS[dMon[2].toLowerCase()];
    if (mon !== undefined) {
      let year = dMon[3] ? Number(dMon[3]) : fallbackYear;
      if (year < 100) year += 2000;
      return toIsoDate(year, mon, Number(dMon[1]));
    }
  }

  // "Nov 24" / "November 24, 2026"
  const monD = cleaned.match(
    /([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{2,4}))?/,
  );
  if (monD) {
    const mon = MONTHS[monD[1].toLowerCase()];
    if (mon !== undefined) {
      let year = monD[3] ? Number(monD[3]) : fallbackYear;
      if (year < 100) year += 2000;
      return toIsoDate(year, mon, Number(monD[2]));
    }
  }

  return fallbackIso;
}

function parseTimeToHour(timeStr) {
  if (!timeStr) return null;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const ampm = m[3]?.toUpperCase();
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  return h;
}

// Parse raw export text into unified message objects:
// { dateIso, time, hour, sender, lines }
function tokenizeMessages(rawText) {
  const lines = rawText.split(/\r?\n/);

  // Detect format: Markdown export (`# WhatsApp Chat Export` / `## Month D, YYYY` / `[4:51 PM] **Sender:**`)
  const isMarkdown = lines.some(
    (l) =>
      /^##\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}/.test(l) ||
      /^\[\d{1,2}:\d{2}\s*[AP]M\]\s+\*\*.+?:\*\*/.test(l),
  );

  const messages = [];
  let currentDateIso = CHALLENGE_START_ISO;
  let cur = null;

  if (isMarkdown) {
    for (const line of lines) {
      const dateMatch = line.match(/^## (.+)$/);
      if (dateMatch) {
        const parsed = parseMonthHeaderDate(dateMatch[1]);
        if (parsed) currentDateIso = parsed;
        continue;
      }

      const msgMatch = line.match(
        /^\[(\d{1,2}:\d{2}\s*[AP]M)\]\s+\*\*(.+?):\*\*\s*(.*)$/,
      );
      if (msgMatch) {
        if (cur) messages.push(cur);
        cur = {
          dateIso: currentDateIso,
          time: msgMatch[1].trim(),
          hour: parseTimeToHour(msgMatch[1]),
          sender: msgMatch[2].trim(),
          lines: [msgMatch[3]],
        };
        continue;
      }

      const sysMatch = line.match(/^\[(\d{1,2}:\d{2}\s*[AP]M)\]\s+__(.*)$/);
      if (sysMatch) {
        if (cur) messages.push(cur);
        cur = null;
        continue;
      }

      if (cur) {
        cur.lines.push(line);
      }
    }
    if (cur) messages.push(cur);
  } else {
    // Standard WhatsApp .txt export formats:
    // 1) "20/11/2026, 4:51 pm - Sender: Message"
    // 2) "[20/11/2026, 4:51:22 PM] Sender: Message"
    const txtRe1 =
      /^(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)\s+-\s+([^:]+?):\s*(.*)$/i;
    const txtRe2 =
      /^\[(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\]\s+([^:]+?):\s*(.*)$/;

    for (const line of lines) {
      const cleanedLine = line.replace(/^\u200E/, "");
      const m = cleanedLine.match(txtRe1) || cleanedLine.match(txtRe2);
      if (m) {
        if (cur) messages.push(cur);
        const dateIso = parseFlexibleDate(m[1], CHALLENGE_START_ISO);
        cur = {
          dateIso,
          time: m[2].trim(),
          hour: parseTimeToHour(m[2]),
          sender: m[3].trim(),
          lines: [m[4]],
        };
      } else if (cur) {
        cur.lines.push(line);
      }
    }
    if (cur) messages.push(cur);
  }

  return messages;
}

function stripQuotedReply(msgLines) {
  let start = 0;
  while (start < msgLines.length && msgLines[start].trim() === "") start++;
  if (start < msgLines.length && msgLines[start].startsWith("> _")) {
    let i = start;
    while (i < msgLines.length) {
      const trimmedEnd = msgLines[i].trimEnd();
      if (trimmedEnd.endsWith("_") && (i > start || msgLines[i].trim().length > 3)) {
        return msgLines.slice(i + 1).join("\n").trim();
      }
      i++;
    }
  }
  return msgLines.join("\n").trim();
}

function isRuleOrTemplateMessage(body) {
  return (
    /Rules & How It Works/i.test(body) ||
    /Standard Format\s*:/i.test(body) ||
    /How It Works/i.test(body) ||
    /Book Title by Author Name/i.test(body) ||
    /pages X-Y/i.test(body) ||
    /\[group-history message\]|\[message_history_notice message\]/i.test(body)
  );
}

// Extract day numbers from a "Day ..." line, e.g.:
// "Day 5", "Day: 8", "Day 3 & 4", "Day 1,2,3", "Day 2-3", "Day1 and Day2", "Day - 10"
function parseDayHeader(line) {
  const clean = line
    .replace(/[*_`~]/g, "")
    .trim()
    .replace(/^date\s+(\d{1,3})\s*$/i, "Day $1");
  // Match leading "Day" / "Days" followed by numbers separated by &, and, comma, dash
  const m = clean.match(
    /^days?\s*[:\-–#]?\s*(\d{1,3})(?:\s*(?:,|&|and|-|–)\s*(?:days?\s*[:\-–#]?\s*)?(\d{1,3}))*(?:\s*(?:,|&|and|-|–)\s*(?:days?\s*[:\-–#]?\s*)?(\d{1,3}))?/i,
  );
  if (!m) return null;

  // Extract all numbers before any parenthetical note
  const headPart = clean.split(/[(\n]/)[0];
  // Check if it's a range like "Day 2-3" vs "Day - 10"
  const rangeMatch = headPart.match(/^days?\s*[:#]?\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\b/i);
  const nums = [];
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (b >= a && b - a <= 30) {
      for (let d = a; d <= b; d++) nums.push(d);
    } else {
      nums.push(a);
    }
  } else {
    const matches = headPart.match(/\d{1,3}/g);
    if (matches) {
      for (const s of matches) {
        const n = Number(s);
        if (n >= 1 && n <= 120) nums.push(n);
      }
    }
  }

  if (!nums.length) return null;
  return {
    primaryDay: nums[nums.length - 1],
    allDays: [...new Set(nums)],
  };
}

// Split a single message body into 1 or more day blocks if someone posted multiple Day N logs in one message
function splitIntoDayBlocks(body) {
  const cleaned = body
    .replace(/^\[(?:Image|Video|Audio|Document|Sticker|GIF)\]\s*/i, "")
    .trim();
  const lines = cleaned.split(/\r?\n/);

  const dayStartIndices = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].replace(/[*_`]/g, "").trim();
    const nextT = (lines[i + 1] || "").replace(/[*_`]/g, "").trim();
    if (
      /^days?\s*[:\-–#]?\s*\d{1,3}\b/i.test(t) ||
      (/^date\s+\d{1,3}\s*$/i.test(t) && /^dates?\s*[:\-–.]/i.test(nextT))
    ) {
      dayStartIndices.push(i);
    }
  }

  if (!dayStartIndices.length) return [];

  const blocks = [];
  for (let idx = 0; idx < dayStartIndices.length; idx++) {
    const start = dayStartIndices[idx];
    const end =
      idx + 1 < dayStartIndices.length
        ? dayStartIndices[idx + 1]
        : lines.length;
    blocks.push(lines.slice(start, end).join("\n").trim());
  }
  return blocks;
}

function hasCompletionCue(raw) {
  if (!raw) return false;
  const text = raw.trim();
  if (
    /\b(?:not|never|yet\s+to|almost|nearly|half)\s+(?:be\s+)?(?:finish(?:ed)?|complet(?:ed|e)|done|over|(?:the\s+)?end)\b/i.test(
      text,
    )
  ) {
    return false;
  }
  return (
    /\b(?:finish(?:ed)?|complet(?:ed|e)|done|finit[o]?|fin\.?|concluded|wrapped\s+up|last\s+page)\b/i.test(
      text,
    ) ||
    /100\s*%/.test(text) ||
    /(?:^|[\s(\[,;\-–—])\s*(?:the\s+)?end(?:ed)?\b(?!\s*(?:of\b|at\b|on\b|up\b|ing))/i.test(
      text,
    ) ||
    /\bend\s+of\s+(?:the\s+)?book\b/i.test(text) ||
    /\b(?:(?:the\s+)?book\s+(?:is\s+)?over|is\s+over)\b|\(\s*over\s*\)/i.test(
      text,
    )
  );
}

export function parseProgressText(raw) {
  if (!raw) return null;
  const text = raw.trim();
  const isFinished = hasCompletionCue(text);

  // Percentage range: "40%-45%", "0% - 7%", "0-10%", "60-82%", "83%-end"
  const pctToEnd = text.match(
    /(\d+(?:\.\d+)?)\s*%\s*(?:[-–]+|to\b)\s*(?:the\s+)?(?:end|finish(?:ed)?|complet(?:ed|e))\b/i,
  );
  if (pctToEnd) {
    const start = Number(pctToEnd[1]);
    return {
      raw: text,
      type: "percent",
      start,
      end: 100,
      delta: Math.max(0, Math.round((100 - start) * 10) / 10),
      pagesCount: 0,
      isFinished: true,
    };
  }

  const pctRange = text.match(
    /(\d+(?:\.\d+)?)\s*%?\s*(?:[-–]+|to\b)\s*(\d+(?:\.\d+)?)\s*%/i,
  );
  if (pctRange) {
    const start = Number(pctRange[1]);
    const end = Number(pctRange[2]);
    return {
      raw: text,
      type: "percent",
      start,
      end,
      delta: Math.max(0, Math.round((end - start) * 10) / 10),
      pagesCount: 0,
      isFinished: isFinished || end >= 100,
    };
  }

  // Page range: "10-25", "170 - 180", "31 to 52", "Pg 11 - 195", "p. 100-124", "Page 1to 80"
  // Checked before pctSingle so "264-286 (100% - Completed)" prefers the explicit page range
  const pageRange = text.match(
    /(?:pages?|pg\.?|p\.?)?\s*(\d{1,4})\s*(?:[-–]+|to\b)\s*(?:pages?|pg\.?|p\.?)?\s*(\d{1,4})\b/i,
  );
  if (pageRange) {
    const start = Number(pageRange[1]);
    let end = Number(pageRange[2]);
    // Expand 2-digit shorthand end pages like "130-50" -> "130-150", "346-67" -> "346-367", "601-50" -> "601-650"
    if (end < start && start >= 100 && end >= 10 && end < 100) {
      const expanded = Math.floor(start / 100) * 100 + end;
      if (expanded > start && expanded - start <= 150) {
        end = expanded;
      }
    }
    if (end >= start && end - start <= 2000) {
      // Standard convention: 0-10 = 10, 1-25 = 25, 10-25 = 16
      const pagesCount =
        start <= 1 ? Math.max(1, end) : Math.max(1, end - start + 1);
      return {
        raw: text,
        type: "pages",
        start,
        end,
        delta: pagesCount,
        pagesCount,
        isFinished,
      };
    }
  }

  // Single percentage: "33%", "5%"
  const pctSingle = text.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctSingle) {
    const val = Number(pctSingle[1]);
    return {
      raw: text,
      type: "percent",
      start: null,
      end: val,
      delta: 0,
      pagesCount: 0,
      isFinished: isFinished || val >= 100,
    };
  }

  // "Prologue - Page 7" or "start - page 15"
  const prologueRange = text.match(/(?:prologue|start|intro).*?(\d{1,4})/i);
  if (prologueRange) {
    const end = Number(prologueRange[1]);
    return {
      raw: text,
      type: "pages",
      start: 1,
      end,
      delta: end,
      pagesCount: end,
      isFinished,
    };
  }

  // Explicit single page count: "15 pages", "let's say 7", "pages: 20", or "55 (Finished)" (not "312-end")
  const singlePages =
    text.match(/\b(\d{1,4})\s*(?:pages?|pgs?)\b/i) ||
    (isFinished
      ? text.match(/^\s*(\d{1,4})\s*(?:\(|(?:finish|complet|done|finit))/i)
      : null);
  if (singlePages) {
    const count = Number(singlePages[1]);
    if (count > 0 && count <= 1000) {
      return {
        raw: text,
        type: "pages",
        start: null,
        end: count,
        delta: count,
        pagesCount: count,
        isFinished,
      };
    }
  }

  return {
    raw: text,
    type: isFinished ? "finished" : "text",
    start: null,
    end: null,
    delta: 0,
    pagesCount: 0,
    isFinished,
  };
}

function splitTitleAndAuthor(rawBook) {
  let cleaned = rawBook
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Strip trailing inline "(pages X-Y)" or "(X-Y)"
  let inlineProgress = null;
  const inlineMatch = cleaned.match(
    /\(([^)]*(?:pages?|pg|%|to|\d+\s*[-–]\s*\d+)[^)]*)\)\s*$/i,
  );
  if (inlineMatch) {
    inlineProgress = inlineMatch[1].trim();
    cleaned = cleaned.slice(0, inlineMatch.index).trim();
  }

  // Also strip trailing "Progress: ..." or "Pages: ..." if someone forgot a newline
  const trailingProg = cleaned.match(
    /\s+(?:progress|pages?)\s*[:\-]\s*(.+)$/i,
  );
  if (trailingProg) {
    inlineProgress = trailingProg[1].trim();
    cleaned = cleaned.slice(0, trailingProg.index).trim();
  }

  // Strip trailing emojis or punctuation
  cleaned = cleaned
    .replace(/^[‘“"']+|[’”"'.\s]+$/g, "")
    .trim();

  // Split "Title by Author" (split at the last " by " so titles like "Division by Zero by Ted Chiang" work)
  const byMatch = cleaned.match(/^(.+)\s+\bby\b\s+(.+)$/i);
  if (byMatch) {
    return {
      title: byMatch[1].replace(/^[‘“"']+|[’”"'.\s]+$/g, "").trim(),
      author: cleanAuthorName(byMatch[2]),
      inlineProgress,
    };
  }

  // Split "Title - Author" (with spaces around dash)
  const dashMatch = cleaned.match(/^(.+?)\s+[-–—]\s+([A-Z][^0-9]{2,40})$/);
  if (dashMatch) {
    return {
      title: dashMatch[1].trim(),
      author: cleanAuthorName(dashMatch[2]),
      inlineProgress,
    };
  }

  // Handle "Author's Title" like "N.K. Jemisin's The Fifth Season" (skip titles starting with "The/A/An")
  const possMatch = cleaned.match(/^([A-Z][A-Za-z.\s]{2,30})'s\s+(.+)$/);
  if (possMatch && !/^(?:the|a|an)\s+/i.test(possMatch[1])) {
    return {
      title: possMatch[2].trim(),
      author: cleanAuthorName(possMatch[1]),
      inlineProgress,
    };
  }

  // Split "Title, Author" when comma is followed by 1-4 name-like words (no digits)
  const commaMatch = cleaned.match(
    /^(.{4,}?),\s+([\p{L}][\p{L}\p{M}.\s]{2,35})$/u,
  );
  if (commaMatch && commaMatch[2].trim().split(/\s+/).length <= 4) {
    return {
      title: commaMatch[1].trim(),
      author: cleanAuthorName(commaMatch[2]),
      inlineProgress,
    };
  }

  return {
    title: cleaned,
    author: "",
    inlineProgress,
  };
}

function cleanAuthorName(author) {
  if (!author) return "";
  return author
    .replace(/\((?:re-?read|audiobook|ebook|e-book|kindle)\)/gi, "")
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, "")
    .replace(/^[(\s]+|[).\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CANONICAL_BOOK_KEYS = {
  belonging: "belonging a journey of love",
  "bandit queen": "bandit queens",
  "taipel story": "taipei story",
  "fahrenheit 45q": "fahrenheit 451",
  "malagalalli madumagalu": "malegalalli madumagalu",
  "perfume a story of a murderer": "perfume the story of a murderer",
  "perfume story of a murderer": "perfume the story of a murderer",
  "gentlemen from moscow": "gentleman in moscow",
  "suicidal empathy dying to be kind": "suicidal empathy",
  "atlas of heart": "atlas of the heart",
  "animal farm re read": "animal farm",
  "drive your plough over the bones of the dead": "drive your plow over the bones of the dead",
  "there is no antimemetics division": "there is no anti memetics divison",
  "papilan part 1": "papilan",
  "papilan part 2": "papilan 2",
  "papilan2": "papilan 2",
};

function normalizeBookKey(title) {
  const key = title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/^(the|a|an)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return CANONICAL_BOOK_KEYS[key] || key;
}

function cleanReflectionText(raw) {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^>\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !cleaned ||
    /^(?:skipped(?:\s+today)?|none|nil|n\/?a|na|nothing|no\s+reflection|-+|\.+)$/i.test(
      cleaned,
    )
  ) {
    return null;
  }
  return cleaned;
}

function parseDayBlock(blockText, fallbackDateIso) {
  const lines = blockText.split(/\r?\n/);
  const dayInfo = parseDayHeader(lines[0]);
  if (!dayInfo) return null;

  let entryDate = fallbackDateIso;
  const books = [];
  let currentBook = null;
  let expectingBookTitle = false;
  let generalReflection = null;
  let capturingReflectionTarget = null; // "book" | "general"

  const ensureBook = () => {
    if (!currentBook) {
      currentBook = {
        title: "",
        author: "",
        progress: null,
        reflection: null,
      };
    }
  };

  const commitBook = () => {
    if (currentBook && currentBook.title) {
      const { _rawMulti, ...cleanBook } = currentBook;
      books.push(cleanBook);
    }
    currentBook = null;
    expectingBookTitle = false;
  };

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) {
      capturingReflectionTarget = null;
      continue;
    }

    let stripped = line.replace(/^[*_]+|[*_]+$/g, "").trim();

    // Handle merged typo like "Date 28Nobook malegalalli madumagalu"
    const mergedDateBook = stripped.match(/^date\s+(\d{1,2}\s*[a-z]{2,3})book\s+(.+)$/i);
    if (mergedDateBook) {
      entryDate = parseFlexibleDate(mergedDateBook[1], fallbackDateIso);
      stripped = `Book: ${mergedDateBook[2]}`;
    }

    // Handle typo like "Move 28" for "Nov 28"
    if (/^move\s+\d{1,2}\b/i.test(stripped)) {
      entryDate = parseFlexibleDate(stripped.replace(/^move/i, "Nov"), fallbackDateIso);
      capturingReflectionTarget = null;
      continue;
    }

    // 1. Date line (with or without colon/space/period, e.g. "Date: 23/11/2026", "Date. 17/12/26", or "Date8/12/26")
    if (/^dates?(?:\s*[:\-–.]|\s*(?=\d)|\s+(?=jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.test(stripped)) {
      entryDate = parseFlexibleDate(stripped, fallbackDateIso);
      capturingReflectionTarget = null;
      continue;
    }
    // Standalone short date line like "Nov 24" or "24/11/2026"
    if (
      /^(?:\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s*\d{2,4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:\s*\d{2,4})?)$/i.test(
        stripped,
      )
    ) {
      entryDate = parseFlexibleDate(stripped, fallbackDateIso);
      capturingReflectionTarget = null;
      continue;
    }

    // 2. Book / Article / Newsletter label with title on next line, e.g. "Book 1:"
    if (/^(?:books?(?:\s*\d+)?|article|newsletter|reading|manga|audiobook)\s*[:\-–]?\s*$/i.test(stripped)) {
      commitBook();
      expectingBookTitle = true;
      capturingReflectionTarget = null;
      continue;
    }

    // 2b. Book / Article / Newsletter line with inline title
    const bookMatch = stripped.match(
      /^(books?(?:\s*\d+)?|article|newsletter|reading|manga|audiobook)\s*[:\-–]\s*(.+)$/i,
    );
    if (bookMatch) {
      commitBook();
      const isPluralBooks = /^books\b/i.test(bookMatch[1]);
      const parsed = splitTitleAndAuthor(bookMatch[2]);
      currentBook = {
        title: parsed.title,
        author: parsed.author,
        progress: parsed.inlineProgress
          ? parseProgressText(parsed.inlineProgress)
          : null,
        reflection: null,
        _rawMulti:
          isPluralBooks && bookMatch[2].includes(",") ? bookMatch[2] : null,
      };
      expectingBookTitle = false;
      capturingReflectionTarget = null;
      continue;
    }
    // "Book <title>" without colon, e.g. "Book malegalalli madumagalu by kuvempu" (skip "Book finished"/"Book completed")
    const bookNoColon = stripped.match(
      /^book\s+(?!\d+\s*[:\-–]?$|(?:finished|completed|done|over)\s*$)([A-Za-z0-9'"‘“].+)$/i,
    );
    if (bookNoColon) {
      commitBook();
      const parsed = splitTitleAndAuthor(bookNoColon[1]);
      currentBook = {
        title: parsed.title,
        author: parsed.author,
        progress: parsed.inlineProgress
          ? parseProgressText(parsed.inlineProgress)
          : null,
        reflection: null,
      };
      expectingBookTitle = false;
      capturingReflectionTarget = null;
      continue;
    }

    // If previous line was "Book 1:", treat this line as the book title
    if (expectingBookTitle) {
      const parsed = splitTitleAndAuthor(stripped);
      currentBook = {
        title: parsed.title,
        author: parsed.author,
        progress: parsed.inlineProgress
          ? parseProgressText(parsed.inlineProgress)
          : null,
        reflection: null,
      };
      expectingBookTitle = false;
      capturingReflectionTarget = null;
      continue;
    }

    // 3. Progress / Pages line
    const progMatch = stripped.match(
      /^(?:progress|pages?|pgs?)\s*[:\-–]\s*(.+)$/i,
    );
    if (progMatch) {
      ensureBook();
      if (currentBook._rawMulti && progMatch[1].includes(",")) {
        const bookParts = currentBook._rawMulti
          .split(/\s*,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        const progParts = progMatch[1]
          .split(/\s*,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (bookParts.length > 1 && bookParts.length === progParts.length) {
          for (let bi = 0; bi < bookParts.length; bi++) {
            const pBook = splitTitleAndAuthor(bookParts[bi]);
            books.push({
              title: pBook.title,
              author: pBook.author,
              progress: parseProgressText(progParts[bi]),
              reflection: null,
            });
          }
          currentBook = null;
          capturingReflectionTarget = null;
          continue;
        }
      }
      currentBook.progress = parseProgressText(progMatch[1]);
      capturingReflectionTarget = null;
      continue;
    }
    // "Pages 1-136", "Progress 42-148 (end of book)", or "Progress page 1-38" without colon
    const pagesNoColon = stripped.match(
      /^(?:progress\s+((?:(?:pages?|pg\.?|p\.?)\s*)?\d+.*)|(pages?\s+\d+.*))$/i,
    );
    if (pagesNoColon) {
      ensureBook();
      currentBook.progress = parseProgressText(pagesNoColon[1] || pagesNoColon[2]);
      capturingReflectionTarget = null;
      continue;
    }
    // "Prologue - Page 7"
    if (/^(?:prologue|chapter|ch\.?)\s*[-–\d]/i.test(stripped)) {
      ensureBook();
      currentBook.progress = parseProgressText(stripped);
      capturingReflectionTarget = null;
      continue;
    }

    // 4. Reflection / Thoughts / Note line
    const reflMatch = stripped.match(
      /^(?:quick\s*reflection(?:\s*\/\s*[^:]+)?|reflection|thoughts?|quote|fav(?:ourite)?\s*line|notes?|takeaway)\s*[:\-–]\s*(.*)$/i,
    );
    if (reflMatch) {
      const reflText = cleanReflectionText(reflMatch[1]);
      if (currentBook) {
        currentBook.reflection = reflText;
        capturingReflectionTarget = "book";
      } else {
        generalReflection = reflText;
        capturingReflectionTarget = "general";
      }
      continue;
    }

    // Continuation of multi-line reflection
    if (capturingReflectionTarget === "book" && currentBook) {
      currentBook.reflection = cleanReflectionText(
        currentBook.reflection
          ? `${currentBook.reflection} ${stripped}`
          : stripped,
      );
      continue;
    }
    if (capturingReflectionTarget === "general") {
      generalReflection = cleanReflectionText(
        generalReflection ? `${generalReflection} ${stripped}` : stripped,
      );
      continue;
    }

    // 5. Unlabeled book line (e.g. "Humbolts gift", "Belonging by Sonia Gandhi", or "Papilan2 226-end")
    if (
      !currentBook &&
      !/^(missed|sorry|note|ps\b|correction|finished|completed|done|happy\s+new\s+year)/i.test(stripped) &&
      stripped.length >= 2 &&
      stripped.length <= 140
    ) {
      const trailingEndProg = stripped.match(
        /^(.+?)\s+(\d{1,4}\s*[-–]\s*(?:\d{1,4}|end))\s*$/i,
      );
      if (trailingEndProg) {
        const parsed = splitTitleAndAuthor(trailingEndProg[1]);
        currentBook = {
          title: parsed.title,
          author: parsed.author,
          progress: parseProgressText(trailingEndProg[2]),
          reflection: null,
        };
      } else {
        const parsed = splitTitleAndAuthor(stripped);
        currentBook = {
          title: parsed.title,
          author: parsed.author,
          progress: parsed.inlineProgress
            ? parseProgressText(parsed.inlineProgress)
            : null,
          reflection: null,
        };
      }
      continue;
    }

    // 6. Unlabeled numeric range right after a book with no progress yet, or standalone "finished"/"completed"/"book finished"
    if (
      currentBook &&
      /^(?:book\s+)?(?:finished|completed|done)(?:\s+.*)?$/i.test(stripped) &&
      stripped.length <= 35
    ) {
      if (!currentBook.progress) {
        currentBook.progress = parseProgressText(stripped);
      } else {
        currentBook.progress = { ...currentBook.progress, isFinished: true };
      }
      continue;
    }
    if (
      currentBook &&
      !currentBook.progress &&
      /^\d{1,4}\s*[-–to]+\s*(?:\d{1,4}|end)\s*%?$/i.test(stripped)
    ) {
      currentBook.progress = parseProgressText(stripped);
      continue;
    }
  }

  commitBook();

  // Attach general reflection if only one book and it has no reflection
  if (generalReflection && books.length === 1 && !books[0].reflection) {
    books[0].reflection = generalReflection;
  }

  return {
    dayInfo,
    entryDate,
    books,
    generalReflection,
  };
}

function computeStreaks(loggedDayNumbers) {
  if (!loggedDayNumbers.length) return { currentStreak: 0, longestStreak: 0 };
  const sorted = [...new Set(loggedDayNumbers)].sort((a, b) => a - b);
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }
  return { currentStreak: run, longestStreak: longest };
}

function isoDateDiffDays(startIso, endIso) {
  const s = new Date(startIso + "T00:00:00Z");
  const e = new Date(endIso + "T00:00:00Z");
  return Math.floor((e - s) / 86400000) + 1;
}

function inferBookGenre(key, title, author, bookGenres = {}) {
  if (bookGenres[key]) return bookGenres[key];
  const hay = `${title} ${author || ""}`.toLowerCase();
  if (/(newsletter|substack|article|magazine|magzine|databricks|azure|rag\b|\bai\b)/.test(hay)) {
    return "Short Stories, Graphic & Articles";
  }
  if (/(murder|detective|guilty|patient|housemaid|thriller|malice|agatha christie)/.test(hay)) {
    return "Mystery & Thriller";
  }
  if (/(sci-?fi|fantasy|mistborn|bobiverse|sanderson|jemisin|bradbury|asimov)/.test(hay)) {
    return "Sci-Fi & Fantasy";
  }
  if (/(horror|haunting|ghost|cunning folk)/.test(hay)) {
    return "Horror & Gothic";
  }
  if (/(memoir|ethics|psychology|theory|biography|subconscious|einstein|non-?fiction)/.test(hay)) {
    return "Non-Fiction & Memoir";
  }
  return "Literary & Contemporary Fiction";
}

function makeNameHelpers(aliases = {}) {
  const digitAliases = {};
  for (const [k, v] of Object.entries(aliases || {})) {
    const digits = k.replace(/\D/g, "");
    if (digits.length >= 7 && v) digitAliases[digits] = v;
  }

  const formatFirstName = (name) => {
    const raw = name.trim();
    if (/^\+?\d[\d\s\-()]{6,}$/.test(raw)) return raw;
    const cleaned = raw
      .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, "")
      .replace(/\(.*?\)/g, "")
      .replace(/^(?:dr|mr|mrs|ms|prof)\.?\s+/i, "")
      .replace(/\s+(?:100|utl|pes)$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const first = cleaned.split(/\s+/)[0] || raw;
    if (/^[A-Za-z]/.test(first)) {
      return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
    }
    return first;
  };

  const resolveDisplayName = (rawSender) => {
    let resolved = rawSender.trim();
    if (aliases[rawSender]) {
      resolved = aliases[rawSender].trim();
    } else {
      const digits = rawSender.replace(/\D/g, "");
      if (digits.length >= 7 && digitAliases[digits]) {
        resolved = digitAliases[digits].trim();
      }
    }
    return formatFirstName(resolved);
  };

  return { resolveDisplayName };
}

function makeBookPageLookup(bookPageCounts = {}) {
  const normalizedPageCounts = {};
  for (const [k, v] of Object.entries(bookPageCounts || {})) {
    const normKey = normalizeBookKey(k);
    const totalPages = typeof v === "number" ? v : v?.totalPages;
    if (normKey && totalPages > 0) {
      normalizedPageCounts[normKey] = {
        totalPages: Number(totalPages),
        source: typeof v === "object" && v?.source ? v.source : "Goodreads",
      };
    }
  }

  return (title) => {
    const key = normalizeBookKey(title);
    if (!key) return null;
    if (normalizedPageCounts[key]) return normalizedPageCounts[key];
    for (const [pk, pv] of Object.entries(normalizedPageCounts)) {
      if (key === pk || (key.length > 6 && pk.includes(key))) {
        return pv;
      }
    }
    return null;
  };
}

function aggregateChallengeSnapshot(
  rawReaders,
  metaInput,
  { aliases = {}, bookPageCounts = {}, bookGenres = {}, unparsedMessages = [] } = {},
) {
  const { resolveDisplayName } = makeNameHelpers(aliases);
  const lookupBookPages = makeBookPageLookup(bookPageCounts);

  const dailyMap = new Map();
  const timeOfDayBuckets = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const globalBooksMap = new Map();
  const missingPageCountBooksMap = new Map();
  const reflections = [];
  const readers = [];
  let latestMessageDate = metaInput.latestActivityDate || CHALLENGE_START_ISO;

  for (const rawReader of rawReaders) {
    if (!rawReader.checkIns?.length) continue;

    const rawSender = rawReader.rawName;
    const displayName = resolveDisplayName(rawSender);
    const isPhone = /^\+?\d[\d\s\-()]{6,}$/.test(displayName);
    const readerId =
      rawReader.id ||
      rawSender
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const checkIns = rawReader.checkIns.map((c, idx) => ({
      ...c,
      seq: c.seq ?? idx,
      actDate: c.actDate || c.date || c.postedDate,
      directPagesCount:
        c.directPagesCount ??
        (c.books || []).reduce(
          (sum, b) =>
            sum + (b.progress?.type === "pages" ? b.progress.pagesCount || 0 : 0),
          0,
        ),
    }));

    // Sort chronologically first so sequential % logs compute deltas accurately
    checkIns.sort(
      (a, b) =>
        a.dayNumber - b.dayNumber ||
        a.date.localeCompare(b.date) ||
        a.seq - b.seq,
    );

    const loggedDaysSet = new Set();
    const booksMap = new Map();
    const lastPctEndByBook = new Map();

    for (const checkIn of checkIns) {
      for (const d of checkIn.allDays || [checkIn.dayNumber]) {
        loggedDaysSet.add(d);
      }

      const postDate = checkIn.postedDate || checkIn.date;
      if (postDate && postDate > latestMessageDate) {
        latestMessageDate = postDate;
      }

      const hr = parseTimeToHour(checkIn.time);
      if (hr !== null) {
        if (hr >= 5 && hr <= 11) timeOfDayBuckets.morning++;
        else if (hr >= 12 && hr <= 16) timeOfDayBuckets.afternoon++;
        else if (hr >= 17 && hr <= 20) timeOfDayBuckets.evening++;
        else timeOfDayBuckets.night++;
      }

      let eqPagesForCheckIn = 0;

      for (const b of checkIn.books) {
        if (!b.title) continue;
        const key = normalizeBookKey(b.title);
        if (!key) continue;

        let pctDelta = 0;
        let hasPct = false;
        if (b.progress?.type === "percent") {
          hasPct = true;
          if (b.progress.start !== null && b.progress.end !== null) {
            pctDelta = Math.max(0, b.progress.end - b.progress.start);
            lastPctEndByBook.set(
              key,
              Math.max(lastPctEndByBook.get(key) ?? 0, b.progress.end),
            );
          } else if (b.progress.end !== null) {
            if (lastPctEndByBook.has(key)) {
              const prev = lastPctEndByBook.get(key);
              pctDelta = Math.max(0, b.progress.end - prev);
              lastPctEndByBook.set(key, Math.max(prev, b.progress.end));
            } else {
              pctDelta = b.progress.end <= 20 ? b.progress.end : 0;
              lastPctEndByBook.set(key, b.progress.end);
            }
          }
        } else if (
          b.progress?.type === "finished" &&
          lastPctEndByBook.has(key)
        ) {
          const prev = lastPctEndByBook.get(key);
          if (prev < 100) {
            hasPct = true;
            pctDelta = 100 - prev;
            lastPctEndByBook.set(key, 100);
          }
        }

        let bookEqPages = 0;
        if (hasPct) {
          const pageInfo = lookupBookPages(b.title);
          if (pageInfo?.totalPages > 0) {
            bookEqPages = Math.round((pctDelta / 100) * pageInfo.totalPages);
            b.progress.pctDelta = Math.round(pctDelta * 10) / 10;
            b.progress.equivalentPages = bookEqPages;
            b.progress.bookTotalPages = pageInfo.totalPages;
            b.progress.pageSource = pageInfo.source;
          } else if (!missingPageCountBooksMap.has(key)) {
            missingPageCountBooksMap.set(key, {
              key,
              title: b.title,
              author: b.author || "",
            });
          }
        }

        eqPagesForCheckIn += bookEqPages;

        if (!booksMap.has(key)) {
          booksMap.set(key, {
            key,
            title: b.title,
            author: b.author,
            logsCount: 0,
            directPagesLogged: 0,
            equivalentPagesLogged: 0,
            totalPagesLogged: 0,
            printLogsCount: 0,
            percentLogsCount: 0,
            bookTotalPages: lookupBookPages(b.title)?.totalPages || null,
            latestProgress: null,
            isFinished: false,
            lastReadDate: checkIn.date,
            lastReadDayNumber: checkIn.dayNumber,
            lastReadSeq: checkIn.seq,
            reflections: [],
          });
        }
        const rb = booksMap.get(key);
        rb.logsCount++;
        if (b.progress?.type === "pages") rb.printLogsCount++;
        if (b.progress?.type === "percent") rb.percentLogsCount++;
        if (!rb.author && b.author) rb.author = b.author;
        if (b.title.length > rb.title.length && !b.title.includes("(")) {
          rb.title = b.title;
        }
        const directPages =
          b.progress?.type === "pages" ? b.progress.pagesCount || 0 : 0;
        rb.directPagesLogged += directPages;
        rb.equivalentPagesLogged += bookEqPages;
        rb.totalPagesLogged += directPages + bookEqPages;
        if (b.progress) {
          rb.latestProgress = b.progress.raw;
          if (b.progress.isFinished) rb.isFinished = true;
        }
        if (checkIn.date > rb.lastReadDate) rb.lastReadDate = checkIn.date;
        if (checkIn.dayNumber > rb.lastReadDayNumber) {
          rb.lastReadDayNumber = checkIn.dayNumber;
        }
        if (checkIn.seq > rb.lastReadSeq) rb.lastReadSeq = checkIn.seq;
        if (b.reflection) {
          rb.reflections.push({
            dayNumber: checkIn.dayNumber,
            date: checkIn.date,
            text: b.reflection,
          });
        }
      }

      checkIn.equivalentPagesCount = eqPagesForCheckIn;
      checkIn.pagesCount = checkIn.directPagesCount + eqPagesForCheckIn;

      const actDate = checkIn.actDate;
      if (!dailyMap.has(actDate)) {
        dailyMap.set(actDate, {
          date: actDate,
          checkIns: 0,
          readersSet: new Set(),
          pagesLogged: 0,
        });
      }
      const dayBucket = dailyMap.get(actDate);
      dayBucket.checkIns++;
      dayBucket.readersSet.add(readerId);
      dayBucket.pagesLogged += checkIn.pagesCount;
    }

    // Sort check-ins newest first for display
    checkIns.sort(
      (a, b) =>
        b.dayNumber - a.dayNumber ||
        b.date.localeCompare(a.date) ||
        b.seq - a.seq,
    );

    const loggedDays = [...loggedDaysSet].sort((a, b) => a - b);
    const { currentStreak, longestStreak } = computeStreaks(loggedDays);
    const books = [...booksMap.values()].sort(
      (a, b) =>
        b.lastReadDate.localeCompare(a.lastReadDate) ||
        b.lastReadDayNumber - a.lastReadDayNumber ||
        (a.isFinished === b.isFinished ? 0 : a.isFinished ? 1 : -1) ||
        b.lastReadSeq - a.lastReadSeq ||
        b.logsCount - a.logsCount,
    );
    const directPagesLogged = checkIns.reduce(
      (sum, c) => sum + c.directPagesCount,
      0,
    );
    const equivalentPagesLogged = checkIns.reduce(
      (sum, c) => sum + c.equivalentPagesCount,
      0,
    );
    const totalPagesLogged = directPagesLogged + equivalentPagesLogged;
    const booksCompleted = books.filter((b) => b.isFinished).length;
    const lastActivityDate = checkIns.reduce(
      (max, c) => ((c.postedDate || c.date) > max ? c.postedDate || c.date : max),
      "",
    );

    readers.push({
      id: readerId,
      rawName: rawSender,
      name: displayName,
      isPhone,
      lastActivityDate,
      isActive: false,
      daysLoggedCount: loggedDays.length,
      maxDayNumber: loggedDays[loggedDays.length - 1] || 0,
      loggedDays,
      currentStreak,
      longestStreak,
      totalCheckIns: checkIns.length,
      directPagesLogged,
      equivalentPagesLogged,
      totalPagesLogged,
      booksCount: books.length,
      booksCompleted,
      currentBook: books[0] || null,
      books,
      checkIns,
    });

    for (const b of books) {
      if (!globalBooksMap.has(b.key)) {
        globalBooksMap.set(b.key, {
          key: b.key,
          title: b.title,
          author: b.author,
          genre: inferBookGenre(b.key, b.title, b.author, bookGenres),
          readersMap: new Map(),
          checkInsCount: 0,
          printLogsCount: 0,
          percentLogsCount: 0,
          totalPagesLogged: 0,
          completionsCount: 0,
          reflections: [],
        });
      }
      const gb = globalBooksMap.get(b.key);
      if (!gb.author && b.author) gb.author = b.author;
      if (b.title.length > gb.title.length && !b.title.includes("(")) {
        gb.title = b.title;
      }
      gb.checkInsCount += b.logsCount;
      gb.printLogsCount += b.printLogsCount || 0;
      gb.percentLogsCount += b.percentLogsCount || 0;
      gb.totalPagesLogged += b.totalPagesLogged;
      if (b.isFinished) gb.completionsCount++;
      gb.readersMap.set(readerId, {
        id: readerId,
        name: displayName,
        isFinished: b.isFinished,
        logsCount: b.logsCount,
        latestProgress: b.latestProgress,
      });
      for (const refl of b.reflections) {
        const item = {
          id: `${readerId}-${b.key}-${refl.dayNumber}-${refl.date}`,
          readerId,
          readerName: displayName,
          bookKey: b.key,
          bookTitle: gb.title,
          author: gb.author,
          dayNumber: refl.dayNumber,
          date: refl.date,
          text: refl.text,
        };
        gb.reflections.push(item);
        reflections.push(item);
      }
    }
  }

  readers.sort(
    (a, b) =>
      b.daysLoggedCount - a.daysLoggedCount ||
      b.totalPagesLogged - a.totalPagesLogged ||
      a.name.localeCompare(b.name),
  );

  const books = [...globalBooksMap.values()]
    .map((gb) => ({
      key: gb.key,
      title: gb.title,
      author: gb.author,
      genre: gb.genre,
      readersCount: gb.readersMap.size,
      readers: [...gb.readersMap.values()],
      checkInsCount: gb.checkInsCount,
      printLogsCount: gb.printLogsCount,
      percentLogsCount: gb.percentLogsCount,
      totalPagesLogged: gb.totalPagesLogged,
      completionsCount: gb.completionsCount,
      reflections: gb.reflections
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    }))
    .sort(
      (a, b) =>
        b.readersCount - a.readersCount ||
        b.checkInsCount - a.checkInsCount ||
        a.title.localeCompare(b.title),
    );

  const genreMap = new Map();
  let printBooks = 0;
  let digitalBooks = 0;
  let hybridBooks = 0;
  let printLogs = 0;
  let percentLogs = 0;

  for (const b of books) {
    if (b.printLogsCount > 0 && b.percentLogsCount > 0) hybridBooks++;
    else if (b.percentLogsCount > 0) digitalBooks++;
    else printBooks++;

    printLogs += b.printLogsCount;
    percentLogs += b.percentLogsCount;

    if (!genreMap.has(b.genre)) {
      genreMap.set(b.genre, {
        genre: b.genre,
        booksCount: 0,
        readersSet: new Set(),
        checkInsCount: 0,
        pagesLogged: 0,
      });
    }
    const g = genreMap.get(b.genre);
    g.booksCount++;
    g.checkInsCount += b.checkInsCount;
    g.pagesLogged += b.totalPagesLogged;
    for (const rd of b.readers) g.readersSet.add(rd.id);
  }

  const genreBreakdown = [...genreMap.values()]
    .map((g) => ({
      genre: g.genre,
      booksCount: g.booksCount,
      readersCount: g.readersSet.size,
      checkInsCount: g.checkInsCount,
      pagesLogged: g.pagesLogged,
    }))
    .sort(
      (a, b) =>
        b.booksCount - a.booksCount || b.checkInsCount - a.checkInsCount,
    );

  const mostLoggedBooks = [...books]
    .sort((a, b) => b.checkInsCount - a.checkInsCount)
    .slice(0, 6)
    .map((b) => ({
      key: b.key,
      title: b.title,
      author: b.author,
      genre: b.genre,
      checkInsCount: b.checkInsCount,
      readersCount: b.readersCount,
    }));

  const mostFinishedBooks = [...books]
    .filter((b) => b.completionsCount > 0)
    .sort(
      (a, b) =>
        b.completionsCount - a.completionsCount ||
        b.checkInsCount - a.checkInsCount,
    )
    .slice(0, 6)
    .map((b) => ({
      key: b.key,
      title: b.title,
      author: b.author,
      completionsCount: b.completionsCount,
    }));

  const bookInsights = {
    genreBreakdown,
    formatBreakdown: {
      printBooks,
      digitalBooks,
      hybridBooks,
      printLogs,
      percentLogs,
    },
    mostLoggedBooks,
    mostFinishedBooks,
  };

  reflections.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.dayNumber - a.dayNumber,
  );

  const seenReflFeed = new Set();
  const uniqueReflections = [];
  for (const item of reflections) {
    const sig = `${item.readerId}|${item.bookKey}|${item.text.toLowerCase()}`;
    if (seenReflFeed.has(sig)) continue;
    seenReflFeed.add(sig);
    uniqueReflections.push(item);
  }

  const dailyActivity = [...dailyMap.values()]
    .filter((d) => d.date >= CHALLENGE_START_ISO)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      checkIns: d.checkIns,
      uniqueReaders: d.readersSet.size,
      pagesLogged: d.pagesLogged,
    }));

  const authorMap = new Map();
  for (const b of books) {
    if (!b.author) continue;
    const normAuthor = b.author.toLowerCase().replace(/[^a-z]/g, "").trim();
    if (!normAuthor) continue;
    if (!authorMap.has(normAuthor)) {
      authorMap.set(normAuthor, {
        name: b.author,
        readersSet: new Set(),
        booksCount: 0,
        checkInsCount: 0,
      });
    }
    const a = authorMap.get(normAuthor);
    a.booksCount++;
    a.checkInsCount += b.checkInsCount;
    for (const rd of b.readers) a.readersSet.add(rd.id);
  }
  const topAuthors = [...authorMap.values()]
    .map((a) => ({
      name: a.name,
      readersCount: a.readersSet.size,
      booksCount: a.booksCount,
      checkInsCount: a.checkInsCount,
    }))
    .sort(
      (a, b) =>
        b.readersCount - a.readersCount || b.checkInsCount - a.checkInsCount,
    )
    .slice(0, 10);

  const cutoffDate = new Date(latestMessageDate + "T00:00:00Z");
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 3);
  const activeCutoffIso = cutoffDate.toISOString().slice(0, 10);

  for (const r of readers) {
    r.isActive = Boolean(
      r.lastActivityDate && r.lastActivityDate >= activeCutoffIso,
    );
  }

  const activeReaders = readers.filter((r) => r.isActive).length;
  const totalCheckIns = readers.reduce((s, r) => s + r.totalCheckIns, 0);
  const totalDirectPagesLogged = readers.reduce(
    (s, r) => s + r.directPagesLogged,
    0,
  );
  const totalEquivalentPagesLogged = readers.reduce(
    (s, r) => s + r.equivalentPagesLogged,
    0,
  );
  const totalPagesLogged = totalDirectPagesLogged + totalEquivalentPagesLogged;
  const totalCompletions = readers.reduce((s, r) => s + r.booksCompleted, 0);
  const multiBookReaders = readers.filter((r) => r.booksCount > 1).length;
  const currentChallengeDay = Math.min(
    CHALLENGE_TOTAL_DAYS,
    Math.max(1, isoDateDiffDays(CHALLENGE_START_ISO, latestMessageDate)),
  );

  return {
    meta: {
      groupName: metaInput.groupName || "100 Days of Reading ‘26-‘27 by UTL",
      exportDate: metaInput.exportDate || latestMessageDate,
      challengeStartDate: CHALLENGE_START_ISO,
      totalDays: CHALLENGE_TOTAL_DAYS,
      currentChallengeDay,
      earliestActivityDate: metaInput.earliestActivityDate || CHALLENGE_START_ISO,
      isPartialExport: Boolean(metaInput.isPartialExport),
      latestActivityDate: latestMessageDate,
      activeCutoffDate: activeCutoffIso,
      generatedAt: new Date().toISOString(),
    },
    stats: {
      activeReaders,
      totalParticipants: readers.length,
      totalCheckIns,
      totalDirectPagesLogged,
      totalEquivalentPagesLogged,
      totalPagesLogged,
      totalUniqueBooks: books.length,
      totalCompletions,
      multiBookReaders,
      sharedBooksCount: books.filter((b) => b.readersCount > 1).length,
      timeOfDayBuckets,
    },
    dailyActivity,
    topAuthors,
    bookInsights,
    readers,
    books,
    reflections: uniqueReflections.slice(0, 150),
    unparsedMessages,
    missingPageCountBooks: [...missingPageCountBooksMap.values()],
  };
}

const PRATYUSH_DAY_SHIFTS = {
  "2026-12-02": { from: 12, to: 13 },
  "2026-12-03": { from: 13, to: 14 },
  "2026-12-04": { from: 14, to: 15 },
  "2026-12-05": { from: 15, to: 16 },
  "2026-12-06": { from: 16, to: 17 },
  "2026-12-07": { from: 17, to: 18 },
  "2026-12-08": { from: 18, to: 19 },
};

function applyCheckInCorrections(readerId, checkIn) {
  if (!checkIn) return checkIn;

  // Normalize any misparsed out-of-range dates (e.g. 2007/2008/2012 or pre-challenge typos) back to postedDate
  if (
    checkIn.date &&
    checkIn.postedDate &&
    (checkIn.date < CHALLENGE_START_ISO || checkIn.date > "2027-06-01")
  ) {
    const fixedDate =
      readerId === "91-99864-82382" && checkIn.dayNumber === 13 && checkIn.date === "2026-11-02"
        ? "2026-12-02"
        : checkIn.postedDate;
    checkIn = { ...checkIn, date: fixedDate, actDate: fixedDate };
  }

  // Mohit (+91 63660 97776) duplicated 6/12 on Day 18 and shifted Day 19 to 7/12 (skipping 8/12)
  if (readerId === "91-63660-97776") {
    const hasFineBalance = (checkIn.books || []).some(
      (b) => normalizeBookKey(b.title) === "fine balance",
    );
    if (hasFineBalance && checkIn.dayNumber === 18 && checkIn.date === "2026-12-06") {
      return {
        ...checkIn,
        date: "2026-12-07",
        actDate: "2026-12-07",
      };
    }
    if (hasFineBalance && checkIn.dayNumber === 19 && checkIn.date === "2026-12-07") {
      return {
        ...checkIn,
        date: "2026-12-08",
        actDate: "2026-12-08",
      };
    }
  }
  // Pratyush Neogi duplicated Day 12 (on 2026-12-02) and jumped Day 18 -> Day 20
  if (readerId === "pratyush-neogi") {
    const shift = PRATYUSH_DAY_SHIFTS[checkIn.date];
    if (shift && checkIn.dayNumber === shift.from) {
      return {
        ...checkIn,
        dayNumber: shift.to,
        allDays: [shift.to],
      };
    }
  }
  // Duplicate-day shifts for readers who posted the same Day N twice on consecutive days and later skipped a day to catch up (idempotent)
  if (readerId === "girish") {
    const progSigs = (checkIn.books || []).map((b) => b.progress?.raw || "").join("|");
    if (checkIn.postedDate === "2026-11-20" && checkIn.dayNumber === 28) {
      return { ...checkIn, dayNumber: 1, allDays: [1], date: "2026-11-20", actDate: "2026-11-20" };
    }
    if (checkIn.postedDate >= "2026-12-14") {
      if (/300-335/.test(progSigs)) {
        return { ...checkIn, dayNumber: 26, allDays: [26], date: "2026-12-15", actDate: "2026-12-15" };
      }
      if (/170-180/.test(progSigs)) {
        return { ...checkIn, dayNumber: 27, allDays: [27], date: "2026-12-16", actDate: "2026-12-16" };
      }
      if (/180-190/.test(progSigs)) {
        return { ...checkIn, dayNumber: 28, allDays: [28], date: "2026-12-17", actDate: "2026-12-17" };
      }
    }
  }
  if (readerId === "91-97421-89908") {
    // Mridula: Day 3 posted on both 2026-11-22 & 2026-11-23, skipping Day 6
    if (checkIn.dayNumber === 3 && checkIn.date === "2026-11-23") {
      return { ...checkIn, dayNumber: 4, allDays: [4] };
    }
    if (checkIn.dayNumber === 4 && checkIn.date === "2026-11-24") {
      return { ...checkIn, dayNumber: 5, allDays: [5] };
    }
    if (checkIn.dayNumber === 5 && checkIn.date === "2026-11-25") {
      return { ...checkIn, dayNumber: 6, allDays: [6] };
    }
  }
  if (readerId === "91-97415-11105") {
    // Rohini: jumped Day 2 -> Day 4 on 2026-11-23, then duplicated Day 6 on 2026-11-25 & 2026-11-26
    if (checkIn.dayNumber === 4 && checkIn.date === "2026-11-23") {
      return { ...checkIn, dayNumber: 3, allDays: [3] };
    }
    if (checkIn.dayNumber === 5 && checkIn.date === "2026-11-24") {
      return { ...checkIn, dayNumber: 4, allDays: [4] };
    }
    if (checkIn.dayNumber === 6 && checkIn.date === "2026-11-25") {
      return { ...checkIn, dayNumber: 5, allDays: [5] };
    }
  }
  if (readerId === "vedika-100" && checkIn.dayNumber === 10 && checkIn.postedDate === "2026-11-30") {
    return { ...checkIn, dayNumber: 11, allDays: [11], date: "2026-11-30", actDate: "2026-11-30" };
  }
  if (readerId === "saye-sharan-utl" && checkIn.dayNumber === 3 && checkIn.date === "2026-11-23") {
    return { ...checkIn, dayNumber: 4, allDays: [4] };
  }
  if (readerId === "venkat-utl" && checkIn.dayNumber === 3 && checkIn.postedDate === "2026-11-24") {
    return { ...checkIn, dayNumber: 4, allDays: [4], date: "2026-11-24", actDate: "2026-11-24" };
  }
  // Karthick copied Day 21's completed Trimalchios Feat line onto Day 22
  if (readerId === "karthick" && checkIn.dayNumber === 22) {
    const books = (checkIn.books || []).filter(
      (b) => !/trimalchio/i.test(b.title || ""),
    );
    if (books.length !== (checkIn.books || []).length) {
      const directPagesCount = books.reduce(
        (sum, b) => sum + (b.progress?.type === "pages" ? b.progress.pagesCount || 0 : 0),
        0,
      );
      return { ...checkIn, books, directPagesCount, pagesCount: directPagesCount + (checkIn.equivalentPagesCount || 0) };
    }
  }
  // Trishna copied Theo of Golden 252-262 onto Day 2 alongside Finished
  if (readerId === "91-98403-78225" && checkIn.dayNumber === 2 && (checkIn.books || []).some((b) => /theo of golden/i.test(b.title))) {
    const books = (checkIn.books || []).filter(
      (b) => !(/theo of golden/i.test(b.title) && b.progress?.raw === "252-262"),
    );
    if (books.length !== (checkIn.books || []).length) {
      const directPagesCount = books.reduce(
        (sum, b) => sum + (b.progress?.type === "pages" ? b.progress.pagesCount || 0 : 0),
        0,
      );
      return { ...checkIn, books, directPagesCount, pagesCount: directPagesCount + (checkIn.equivalentPagesCount || 0) };
    }
  }
  // Ratna (+91 99676 97694) finished Anxious People on Day 8 (2026-11-27) at page 390
  if (
    readerId === "91-99676-97694" &&
    checkIn.dayNumber === 8 &&
    checkIn.date === "2026-11-27"
  ) {
    const books = (checkIn.books || []).map((b) =>
      normalizeBookKey(b.title) === "anxious people" && b.progress
        ? { ...b, progress: { ...b.progress, isFinished: true } }
        : b,
    );
    return { ...checkIn, books };
  }
  // Abhi logs single bare numbers as total page count for short stories, essays & articles (not bookmarks)
  if (readerId === "abhi") {
    let changed = false;
    const books = (checkIn.books || []).map((b) => {
      if (b.progress?.type === "text" && !b.progress.pagesCount && b.progress.raw) {
        const m = b.progress.raw
          .trim()
          .match(/^(?:let'?s\s+say\s+)?(\d{1,3})\b(?!\s*%)/i);
        if (m) {
          const count = Number(m[1]);
          if (count > 0 && count <= 500) {
            changed = true;
            return {
              ...b,
              progress: {
                ...b.progress,
                type: "pages",
                start: null,
                end: count,
                delta: count,
                pagesCount: count,
              },
            };
          }
        }
      }
      return b;
    });
    if (changed) {
      const directPagesCount = books.reduce(
        (sum, b) =>
          sum + (b.progress?.type === "pages" ? b.progress.pagesCount || 0 : 0),
        0,
      );
      return {
        ...checkIn,
        books,
        directPagesCount,
        pagesCount: directPagesCount + (checkIn.equivalentPagesCount || 0),
      };
    }
  }
  return checkIn;
}

export function parseChallengeExport(
  rawText,
  aliases = {},
  bookPageCounts = {},
  bookGenres = {},
) {
  const headerLines = rawText.split(/\r?\n/).slice(0, 10);
  let groupName = "100 Days of Reading ‘26-‘27 by UTL";
  let exportDate = null;

  for (const l of headerLines) {
    const g = l.match(/^#\s*WhatsApp Chat Export:\s*(.+)$/i);
    if (g) groupName = g[1].trim();
    const e = l.match(/^Export date:\s*(.+)$/i);
    if (e) exportDate = e[1].trim();
  }

  const messages = tokenizeMessages(rawText);
  const readerMap = new Map();
  const seenBlockKeys = new Set();
  const unparsedMessages = [];

  let latestMessageDate = CHALLENGE_START_ISO;
  let earliestMessageDate = null;

  for (const msg of messages) {
    if (msg.dateIso > latestMessageDate) latestMessageDate = msg.dateIso;
    if (!earliestMessageDate || msg.dateIso < earliestMessageDate) {
      earliestMessageDate = msg.dateIso;
    }

    const body = stripQuotedReply(msg.lines);
    if (!body || isRuleOrTemplateMessage(body)) continue;

    const blocks = splitIntoDayBlocks(body);
    if (!blocks.length) {
      if (/(progress|pages)\s*[:\-]/i.test(body) && body.length < 600) {
        unparsedMessages.push({
          sender: msg.sender,
          dateIso: msg.dateIso,
          time: msg.time,
          preview: body.slice(0, 220),
        });
      }
      continue;
    }

    const rawSender = msg.sender;
    if (!readerMap.has(rawSender)) {
      readerMap.set(rawSender, {
        id: rawSender
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
        rawName: rawSender,
        checkIns: [],
      });
    }
    const reader = readerMap.get(rawSender);

    for (const blockText of blocks) {
      const parsed = parseDayBlock(blockText, msg.dateIso);
      if (!parsed) continue;

      const { dayInfo, entryDate, books, generalReflection } = parsed;
      const blockSig = `${rawSender}|${dayInfo.primaryDay}|${entryDate}|${books
        .map((b) => `${normalizeBookKey(b.title)}:${b.progress?.raw || ""}`)
        .join(",")}`;
      if (seenBlockKeys.has(blockSig)) continue;
      seenBlockKeys.add(blockSig);

      let checkInDirectPages = 0;
      for (const b of books) {
        if (b.progress?.type === "pages" && b.progress?.pagesCount) {
          checkInDirectPages += b.progress.pagesCount;
        }
      }

      const actDate = entryDate || msg.dateIso;
      const corrected = applyCheckInCorrections(reader.id, {
        id: `${reader.id}-${dayInfo.primaryDay}-${entryDate}-${reader.checkIns.length}`,
        seq: reader.checkIns.length,
        dayNumber: dayInfo.primaryDay,
        allDays: dayInfo.allDays,
        date: entryDate,
        postedDate: msg.dateIso,
        actDate,
        time: msg.time,
        books,
        generalReflection,
        directPagesCount: checkInDirectPages,
        equivalentPagesCount: 0,
        pagesCount: checkInDirectPages,
      });
      reader.checkIns.push(corrected);
    }
  }

  const isPartialExport = Boolean(
    earliestMessageDate && earliestMessageDate > "2026-11-21",
  );

  return aggregateChallengeSnapshot(
    [...readerMap.values()],
    {
      groupName,
      exportDate,
      earliestActivityDate: earliestMessageDate || CHALLENGE_START_ISO,
      latestActivityDate: latestMessageDate,
      isPartialExport,
    },
    { aliases, bookPageCounts, bookGenres, unparsedMessages },
  );
}

export function mergeChallengeData(
  baseData,
  incomingData,
  aliases = {},
  bookPageCounts = {},
  bookGenres = {},
) {
  if (!baseData?.readers?.length) return incomingData;
  if (!incomingData?.readers?.length) return baseData;

  const readerMap = new Map();

  const checkInKey = (c) => {
    const booksSig = (c.books || [])
      .map((b) => `${normalizeBookKey(b.title)}:${b.progress?.raw || ""}`)
      .join(",");
    return `${c.dayNumber}|${c.date}|${booksSig}`;
  };

  for (const r of baseData.readers) {
    const key = r.rawName || r.id;
    const map = new Map();
    for (const c of r.checkIns || []) {
      const cloned = structuredClone ? structuredClone(c) : JSON.parse(JSON.stringify(c));
      const fixed = applyCheckInCorrections(r.id, cloned);
      map.set(checkInKey(fixed), fixed);
    }
    readerMap.set(key, {
      id: r.id,
      rawName: r.rawName || r.name,
      checkInsByKey: map,
    });
  }

  for (const r of incomingData.readers) {
    const key = r.rawName || r.id;
    if (!readerMap.has(key)) {
      readerMap.set(key, {
        id: r.id,
        rawName: r.rawName || r.name,
        checkInsByKey: new Map(),
      });
    }
    const target = readerMap.get(key);
    for (const c of r.checkIns || []) {
      const cloned = structuredClone ? structuredClone(c) : JSON.parse(JSON.stringify(c));
      const fixed = applyCheckInCorrections(r.id, cloned);
      target.checkInsByKey.set(checkInKey(fixed), fixed);
    }
  }

  const mergedRawReaders = [...readerMap.values()].map((r) => ({
    id: r.id,
    rawName: r.rawName,
    checkIns: [...r.checkInsByKey.values()],
  }));

  const latestActivityDate =
    (incomingData.meta?.latestActivityDate || "") >
    (baseData.meta?.latestActivityDate || "")
      ? incomingData.meta.latestActivityDate
      : baseData.meta?.latestActivityDate;

  return aggregateChallengeSnapshot(
    mergedRawReaders,
    {
      groupName: incomingData.meta?.groupName || baseData.meta?.groupName,
      exportDate: incomingData.meta?.exportDate || baseData.meta?.exportDate,
      earliestActivityDate:
        baseData.meta?.earliestActivityDate || CHALLENGE_START_ISO,
      latestActivityDate,
      isPartialExport: false,
    },
    {
      aliases,
      bookPageCounts,
      bookGenres,
      unparsedMessages: incomingData.unparsedMessages || [],
    },
  );
}
