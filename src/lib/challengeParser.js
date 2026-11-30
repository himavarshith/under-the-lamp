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

  // Strip common prefix like "Date:"
  const cleaned = raw
    .replace(/^date\s*[:\-–]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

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
  const clean = line.replace(/[*_`~]/g, "").trim();
  // Match leading "Day" followed by numbers separated by &, and, comma, dash
  const m = clean.match(
    /^day\s*[:\-–#]?\s*(\d{1,3})(?:\s*(?:,|&|and|-|–)\s*(?:day\s*[:\-–#]?\s*)?(\d{1,3}))*(?:\s*(?:,|&|and|-|–)\s*(?:day\s*[:\-–#]?\s*)?(\d{1,3}))?/i,
  );
  if (!m) return null;

  // Extract all numbers before any parenthetical note
  const headPart = clean.split(/[(\n]/)[0];
  // Check if it's a range like "Day 2-3" vs "Day - 10"
  const rangeMatch = headPart.match(/^day\s*[:#]?\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\b/i);
  const nums = [];
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (b >= a && b - a <= 10) {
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
  const cleaned = body.replace(/^\[Image\]\s*/i, "").trim();
  const lines = cleaned.split(/\r?\n/);

  const dayStartIndices = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].replace(/[*_`]/g, "").trim();
    if (/^day\s*[:\-–#]?\s*\d{1,3}\b/i.test(t)) {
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

function parseProgressText(raw) {
  if (!raw) return null;
  const text = raw.trim();
  const isFinished =
    /\b(finish(?:ed)?|complet(?:ed|e)|done|fin\.?|100\s*%|to end)\b/i.test(
      text,
    );

  // Percentage range: "40%-45%", "0% - 7%", "0-10%", "60-82%", "83%-end"
  const pctToEnd = text.match(
    /(\d+(?:\.\d+)?)\s*%\s*[-–to]+\s*(?:end|finish(?:ed)?|complet(?:ed|e))\b/i,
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
    /(\d+(?:\.\d+)?)\s*%?\s*(?:[-–]+|\bto\b)\s*(\d+(?:\.\d+)?)\s*%/i,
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

  // Page range: "10-25", "170 - 180", "31 to 52", "Pg 11 - 195", "p. 100-124"
  const pageRange = text.match(
    /(?:pages?|pg\.?|p\.?)?\s*(\d{1,4})\s*(?:[-–]+|\bto\b)\s*(?:pages?|pg\.?|p\.?)?\s*(\d{1,4})\b/i,
  );
  if (pageRange) {
    const start = Number(pageRange[1]);
    const end = Number(pageRange[2]);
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

  // Explicit single page count: "15 pages", "let's say 7", "pages: 20"
  const singlePages = text.match(/\b(\d{1,4})\s*(?:pages?|pgs?)\b/i);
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

  // Split "Title by Author" (use last " by " unless author has "by"?)
  const byMatch = cleaned.match(/^(.+?)\s+\bby\b\s+(.+)$/i);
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

  // Handle "Author's Title" like "N.K. Jemisin's The Fifth Season"
  const possMatch = cleaned.match(/^([A-Z][A-Za-z.\s]{2,30})'s\s+(.+)$/);
  if (possMatch) {
    return {
      title: possMatch[2].trim(),
      author: cleanAuthorName(possMatch[1]),
      inlineProgress,
    };
  }

  // Split "Title, Author" when comma is followed by 1-4 name-like words (no digits)
  const commaMatch = cleaned.match(
    /^(.{4,}?),\s+([A-Za-z][A-Za-z.\s]{2,35})$/,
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
    .replace(/[.\s]+$/, "")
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
};

function normalizeBookKey(title) {
  const key = title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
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
      books.push(currentBook);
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

    // 1. Date line (with or without colon, e.g. "Date: 23/11/2026" or "Date 23/11/26")
    if (/^date(?:\s*[:\-–]|\s+(?=\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.test(stripped)) {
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
    if (/^(?:book(?:\s*\d+)?|article|newsletter|reading|manga|audiobook)\s*[:\-–]?\s*$/i.test(stripped)) {
      commitBook();
      expectingBookTitle = true;
      capturingReflectionTarget = null;
      continue;
    }

    // 2b. Book / Article / Newsletter line with inline title
    const bookMatch = stripped.match(
      /^(?:book(?:\s*\d+)?|article|newsletter|reading|manga|audiobook)\s*[:\-–]\s*(.+)$/i,
    );
    if (bookMatch) {
      commitBook();
      const parsed = splitTitleAndAuthor(bookMatch[1]);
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
    // "Book <title>" without colon, e.g. "Book malegalalli madumagalu by kuvempu"
    const bookNoColon = stripped.match(/^book\s+(?!\d+\s*[:\-–]?$)([A-Za-z0-9'"‘“].+)$/i);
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
      currentBook.progress = parseProgressText(progMatch[1]);
      capturingReflectionTarget = null;
      continue;
    }
    // "Pages 1-136" or "Pages 31 to 52" without colon
    const pagesNoColon = stripped.match(/^(pages?\s+\d+.*)$/i);
    if (pagesNoColon) {
      ensureBook();
      currentBook.progress = parseProgressText(pagesNoColon[1]);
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

    // 5. Unlabeled book line (e.g. "Humbolts gift" or "Belonging by Sonia Gandhi")
    if (
      !currentBook &&
      !/^(missed|sorry|note|ps\b|correction)/i.test(stripped) &&
      stripped.length >= 2 &&
      stripped.length <= 140
    ) {
      const parsed = splitTitleAndAuthor(stripped);
      currentBook = {
        title: parsed.title,
        author: parsed.author,
        progress: parsed.inlineProgress
          ? parseProgressText(parsed.inlineProgress)
          : null,
        reflection: null,
      };
      continue;
    }

    // 6. Unlabeled numeric range right after a book with no progress yet
    if (
      currentBook &&
      !currentBook.progress &&
      /^\d{1,4}\s*[-–to]+\s*\d{1,4}\s*%?$/i.test(stripped)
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

export function parseChallengeExport(
  rawText,
  aliases = {},
  bookPageCounts = {},
  bookGenres = {},
) {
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

  const lookupBookPages = (title) => {
    const key = normalizeBookKey(title);
    if (!key) return null;
    if (normalizedPageCounts[key]) return normalizedPageCounts[key];
    // Handle minor spelling/article variants in title
    for (const [pk, pv] of Object.entries(normalizedPageCounts)) {
      if (key === pk || (key.length > 6 && pk.includes(key))) {
        return pv;
      }
    }
    return null;
  };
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
  const dailyMap = new Map();
  const timeOfDayBuckets = {
    morning: 0, // 5-11
    afternoon: 0, // 12-16
    evening: 0, // 17-20
    night: 0, // 21-4
  };

  let latestMessageDate = CHALLENGE_START_ISO;

  for (const msg of messages) {
    if (msg.dateIso > latestMessageDate) latestMessageDate = msg.dateIso;

    const body = stripQuotedReply(msg.lines);
    if (!body || isRuleOrTemplateMessage(body)) continue;

    const blocks = splitIntoDayBlocks(body);
    if (!blocks.length) {
      // Flag messages that look like someone tried to log progress without "Day N"
      if (
        /(progress|pages)\s*[:\-]/i.test(body) &&
        body.length < 600
      ) {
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
    const displayName = resolveDisplayName(rawSender);
    const isPhone = /^\+?\d[\d\s\-()]{6,}$/.test(displayName);

    if (!readerMap.has(rawSender)) {
      readerMap.set(rawSender, {
        id: rawSender
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
        rawName: rawSender,
        name: displayName,
        isPhone,
        checkIns: [],
        loggedDaysSet: new Set(),
        booksMap: new Map(),
      });
    }
    const reader = readerMap.get(rawSender);

    // Track time-of-day bucket once per message
    if (msg.hour !== null) {
      if (msg.hour >= 5 && msg.hour <= 11) timeOfDayBuckets.morning++;
      else if (msg.hour >= 12 && msg.hour <= 16) timeOfDayBuckets.afternoon++;
      else if (msg.hour >= 17 && msg.hour <= 20) timeOfDayBuckets.evening++;
      else timeOfDayBuckets.night++;
    }

    for (const blockText of blocks) {
      const parsed = parseDayBlock(blockText, msg.dateIso);
      if (!parsed) continue;

      const { dayInfo, entryDate, books, generalReflection } = parsed;
      const blockSig = `${rawSender}|${dayInfo.primaryDay}|${entryDate}|${books
        .map((b) => `${normalizeBookKey(b.title)}:${b.progress?.raw || ""}`)
        .join(",")}`;
      if (seenBlockKeys.has(blockSig)) continue;
      seenBlockKeys.add(blockSig);

      for (const d of dayInfo.allDays) {
        reader.loggedDaysSet.add(d);
      }

      let checkInDirectPages = 0;
      for (const b of books) {
        if (b.progress?.type === "pages" && b.progress?.pagesCount) {
          checkInDirectPages += b.progress.pagesCount;
        }
      }

      const actDate = entryDate || msg.dateIso;
      const checkIn = {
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
      };
      reader.checkIns.push(checkIn);

      // Daily activity aggregation (pages added after %->page conversion below)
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
      dayBucket.readersSet.add(rawSender);
    }
  }

  // Second pass: resolve sequential % deltas, Goodreads page equivalents, and build aggregates
  const globalBooksMap = new Map();
  const missingPageCountBooksMap = new Map();
  const reflections = [];
  const readers = [];

  for (const r of readerMap.values()) {
    if (!r.checkIns.length) continue;

    // Sort chronologically first so sequential % logs compute deltas accurately
    r.checkIns.sort(
      (a, b) =>
        a.dayNumber - b.dayNumber ||
        a.date.localeCompare(b.date) ||
        a.seq - b.seq,
    );

    const lastPctEndByBook = new Map();

    for (const checkIn of r.checkIns) {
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
              // First check-in for this book: credit if starting near 0% (<=20%), else treat as baseline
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

        // Per-reader book aggregation
        if (!r.booksMap.has(key)) {
          r.booksMap.set(key, {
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
            reflections: [],
          });
        }
        const rb = r.booksMap.get(key);
        rb.logsCount++;
        if (b.progress?.type === "pages") rb.printLogsCount++;
        if (b.progress?.type === "percent") rb.percentLogsCount++;
        if (!rb.author && b.author) rb.author = b.author;
        if (b.title.length > rb.title.length && !rb.title.includes("(")) {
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
      const dayBucket = dailyMap.get(checkIn.actDate);
      if (dayBucket) dayBucket.pagesLogged += checkIn.pagesCount;
    }

    // Sort check-ins newest first for display
    r.checkIns.sort(
      (a, b) =>
        b.dayNumber - a.dayNumber ||
        b.date.localeCompare(a.date) ||
        b.seq - a.seq,
    );

    const loggedDays = [...r.loggedDaysSet].sort((a, b) => a - b);
    const { currentStreak, longestStreak } = computeStreaks(loggedDays);
    const books = [...r.booksMap.values()].sort(
      (a, b) => b.logsCount - a.logsCount,
    );
    const directPagesLogged = r.checkIns.reduce(
      (sum, c) => sum + c.directPagesCount,
      0,
    );
    const equivalentPagesLogged = r.checkIns.reduce(
      (sum, c) => sum + c.equivalentPagesCount,
      0,
    );
    const totalPagesLogged = directPagesLogged + equivalentPagesLogged;
    const booksCompleted = books.filter((b) => b.isFinished).length;
    const lastActivityDate = r.checkIns.reduce(
      (max, c) => (c.postedDate > max ? c.postedDate : max),
      "",
    );

    readers.push({
      id: r.id,
      rawName: r.rawName,
      name: r.name,
      isPhone: r.isPhone,
      lastActivityDate,
      isActive: false, // computed below once latestMessageDate is finalized
      daysLoggedCount: loggedDays.length,
      maxDayNumber: loggedDays[loggedDays.length - 1] || 0,
      loggedDays,
      currentStreak,
      longestStreak,
      totalCheckIns: r.checkIns.length,
      directPagesLogged,
      equivalentPagesLogged,
      totalPagesLogged,
      booksCount: books.length,
      booksCompleted,
      currentBook: books[0] || null,
      books,
      checkIns: r.checkIns,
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
      gb.readersMap.set(r.id, {
        id: r.id,
        name: r.name,
        isFinished: b.isFinished,
        logsCount: b.logsCount,
        latestProgress: b.latestProgress,
      });
      for (const refl of b.reflections) {
        const item = {
          id: `${r.id}-${b.key}-${refl.dayNumber}-${refl.date}`,
          readerId: r.id,
          readerName: r.name,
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

  // Genre & Format Insights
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

  // Deduplicate identical reflections by the same reader on the same book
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

  // Author leaderboard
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
      groupName,
      exportDate: exportDate || latestMessageDate,
      challengeStartDate: CHALLENGE_START_ISO,
      totalDays: CHALLENGE_TOTAL_DAYS,
      currentChallengeDay,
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
