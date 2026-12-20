import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Flame,
  BookOpen,
  Users,
  CheckCircle2,
  Library,
  Sparkles,
  Search,
  Trophy,
  Calendar,
  Clock,
  Quote,
  Copy,
  Check,
  X,
  ArrowUpRight,
  Layers,
  Award,
  MessageSquareHeart,
  Pin,
} from "lucide-react";
import { loadChallengeSnapshot } from "../lib/challengeStorage";

const MY_READER_KEY = "utl_my_challenge_reader_id";

function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function formatFullDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ChallengeEndDate(startIso, totalDays = 100) {
  const d = new Date(startIso + "T00:00:00");
  d.setDate(d.getDate() + totalDays - 1);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ----- Reader Detail Modal -----
function ReaderModal({ reader, isPinned, onTogglePin, onClose }) {
  if (!reader) return null;

  const loggedSet = new Set(reader.loggedDays || []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-carbon/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-parchment w-full max-w-3xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-brand-blue text-white px-4 py-4 sm:px-6 sm:py-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide truncate">
                {reader.name}
              </h2>
              {reader.currentStreak >= 5 && (
                <span className="inline-flex items-center gap-1 bg-lime text-carbon text-[11px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full">
                  <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  {reader.currentStreak}d streak
                </span>
              )}
            </div>
            <p className="text-white/75 text-xs font-sans mt-1">
              Up to Day {reader.maxDayNumber} · {reader.daysLoggedCount} day
              {reader.daysLoggedCount !== 1 ? "s" : ""} logged ·{" "}
              {reader.booksCount} book{reader.booksCount !== 1 ? "s" : ""}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => onTogglePin(reader.id)}
              className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition ${
                isPinned
                  ? "bg-lime text-carbon"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
              title="Pin as my reading profile"
            >
              <Pin className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isPinned ? "Pinned as Me" : "This is Me"}
              </span>
              <span className="sm:hidden">{isPinned ? "Me" : "Pin"}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 sm:space-y-6">
          {/* Quick stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Days Logged",
                value: `${reader.daysLoggedCount}/100`,
              },
              {
                label: "Longest Streak",
                value: `${reader.longestStreak} days`,
              },
              {
                label: "Pages Logged",
                value: reader.totalPagesLogged.toLocaleString(),
                sub:
                  reader.equivalentPagesLogged > 0
                    ? `${reader.directPagesLogged.toLocaleString()} print + ${reader.equivalentPagesLogged.toLocaleString()} eq.`
                    : null,
              },
              {
                label: "Books Finished",
                value: reader.booksCompleted,
              },
            ].map((s) => (
              <div
                key={s.label}
                className="bg-white rounded-2xl p-3.5 border border-parchment-dark"
              >
                <p className="text-[11px] uppercase tracking-wider text-carbon-muted font-sans">
                  {s.label}
                </p>
                <p className="font-display text-xl font-extrabold text-carbon mt-0.5">
                  {s.value}
                </p>
                {s.sub && (
                  <p className="text-[10px] font-sans text-carbon-muted mt-0.5">
                    {s.sub}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* 100-Day Completion Grid */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-parchment-dark">
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-carbon">
                100-Day Journey Grid
              </h3>
              <div className="flex items-center gap-3 text-[11px] font-sans text-carbon-muted">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-lime border border-lime-dark inline-block" />
                  Logged
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-red-100 border border-red-200 inline-block" />
                  Skipped
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-parchment inline-block" />
                  Upcoming
                </span>
              </div>
            </div>
            <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
              {Array.from({ length: 100 }, (_, i) => i + 1).map((dayNum) => {
                const isLogged = loggedSet.has(dayNum);
                const isSkipped = !isLogged && dayNum < reader.maxDayNumber;
                return (
                  <div
                    key={dayNum}
                    title={`Day ${dayNum}: ${isLogged ? "Logged" : isSkipped ? "Skipped" : "Upcoming"}`}
                    className={`aspect-square rounded-md flex items-center justify-center text-[10px] font-sans select-none ${
                      isLogged
                        ? "bg-lime text-carbon font-bold border border-lime-dark/60"
                        : isSkipped
                          ? "bg-red-50 text-red-400 border border-red-200/70"
                          : "bg-parchment text-carbon-muted/50"
                    }`}
                  >
                    {dayNum}
                  </div>
                );
              })}
            </div>
          </div>

          {/* What they have read */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-parchment-dark min-w-0">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-carbon mb-3">
              Books Read ({reader.books.length})
            </h3>
            <div className="space-y-2.5">
              {reader.books.map((book) => (
                <div
                  key={book.key}
                  className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 p-3 rounded-xl bg-parchment/60 border border-parchment-dark/70 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-serif font-semibold text-carbon text-sm break-words [overflow-wrap:anywhere]">
                        {book.title}
                      </p>
                      {book.isFinished && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold uppercase px-2 py-0.5 rounded-full bg-lime text-carbon">
                          <CheckCircle2 className="w-3 h-3" />
                          Finished
                        </span>
                      )}
                    </div>
                    {book.author && (
                      <p className="text-xs text-carbon-muted font-sans mt-0.5">
                        by {book.author}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right sm:shrink-0 sm:max-w-[45%] min-w-0 font-sans">
                    <p className="text-xs font-bold text-brand-blue">
                      {book.logsCount} log{book.logsCount !== 1 ? "s" : ""}
                    </p>
                    <p className="text-[11px] text-carbon-muted break-words [overflow-wrap:anywhere]">
                      {book.totalPagesLogged > 0
                        ? `${book.totalPagesLogged} pgs${
                            book.equivalentPagesLogged > 0 &&
                            book.directPagesLogged === 0
                              ? " (eq.)"
                              : ""
                          }`
                        : book.latestProgress || ""}
                    </p>
                    {book.bookTotalPages > 0 && book.equivalentPagesLogged > 0 && (
                      <p className="text-[10px] text-carbon-muted/75">
                        of {book.bookTotalPages}p Goodreads
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Daily Check-ins Timeline */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-parchment-dark min-w-0">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-carbon mb-3">
              Daily Log History ({reader.checkIns.length})
            </h3>
            <div className="space-y-3">
              {reader.checkIns.map((entry) => (
                <div
                  key={entry.id}
                  className="border-l-2 border-brand-blue/40 pl-4 py-1"
                >
                  <div className="flex items-center gap-2 flex-wrap text-xs font-sans">
                    <span className="font-display font-bold uppercase px-2 py-0.5 rounded bg-brand-blue/10 text-brand-blue">
                      Day {entry.allDays.join(", ")}
                    </span>
                    <span className="text-carbon-muted">
                      {formatFullDate(entry.date)}
                    </span>
                    {entry.pagesCount > 0 && (
                      <span className="text-carbon-muted">
                        · {entry.pagesCount} pages
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-1.5 min-w-0">
                    {entry.books.map((b, idx) => (
                      <div key={idx} className="text-sm font-sans break-words [overflow-wrap:anywhere]">
                        <span className="font-medium text-carbon">
                          {b.title}
                        </span>
                        {b.author && (
                          <span className="text-carbon-muted">
                            {" "}
                            by {b.author}
                          </span>
                        )}
                        {b.progress?.raw && (
                          <span className="ml-0 sm:ml-2 mt-1 sm:mt-0 inline-block max-w-full break-words [overflow-wrap:anywhere] text-xs px-2 py-0.5 rounded-full bg-parchment text-carbon-muted">
                            {b.progress.raw}
                            {b.progress.equivalentPages > 0 &&
                              ` (~${b.progress.equivalentPages}p of ${b.progress.bookTotalPages}p)`}
                          </span>
                        )}
                        {b.reflection && (
                          <p className="text-xs font-serif italic text-carbon/75 mt-1 pl-2 border-l border-parchment-dark">
                            “{b.reflection}”
                          </p>
                        )}
                      </div>
                    ))}
                    {entry.generalReflection && (
                      <p className="text-xs font-serif italic text-carbon/75 mt-1">
                        “{entry.generalReflection}”
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ----- Daily Activity Bar Chart -----
function DailyActivityChart({ dailyActivity }) {
  const [metric, setMetric] = useState("checkIns");
  if (!dailyActivity?.length) return null;

  const maxVal = Math.max(
    1,
    ...dailyActivity.map((d) =>
      metric === "checkIns" ? d.checkIns : d.pagesLogged,
    ),
  );

  return (
    <div className="bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
        <div>
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon">
            Daily Group Momentum
          </h3>
          <p className="text-xs text-carbon-muted font-sans mt-0.5">
            Activity across each day of the challenge
          </p>
        </div>

        <div className="flex rounded-xl overflow-hidden border border-parchment-dark text-xs font-sans">
          <button
            type="button"
            onClick={() => setMetric("checkIns")}
            className={`px-3 py-1.5 font-medium transition ${
              metric === "checkIns"
                ? "bg-brand-blue text-white"
                : "bg-white text-carbon-muted hover:bg-parchment"
            }`}
          >
            Check-ins
          </button>
          <button
            type="button"
            onClick={() => setMetric("pagesLogged")}
            className={`px-3 py-1.5 font-medium transition ${
              metric === "pagesLogged"
                ? "bg-brand-blue text-white"
                : "bg-white text-carbon-muted hover:bg-parchment"
            }`}
          >
            Pages Read
          </button>
        </div>
      </div>

      <div className="flex items-end gap-2 h-44 pt-6 overflow-x-auto pb-1">
        {dailyActivity.map((day) => {
          const val = metric === "checkIns" ? day.checkIns : day.pagesLogged;
          const heightPct = Math.max(6, Math.round((val / maxVal) * 100));
          return (
            <div
              key={day.date}
              className="flex-1 min-w-[38px] flex flex-col items-center gap-1.5 group h-full justify-end"
              title={`${formatFullDate(day.date)}: ${day.checkIns} check-ins, ${day.pagesLogged} pages`}
            >
              <span className="text-[11px] font-sans font-bold text-carbon-muted group-hover:text-brand-blue transition">
                {metric === "pagesLogged" && val >= 1000
                  ? `${(val / 1000).toFixed(1)}k`
                  : val}
              </span>
              <div className="w-full flex-1 flex items-end">
                <div
                  className="w-full rounded-t-xl bg-brand-blue/85 group-hover:bg-lime group-hover:border group-hover:border-carbon/20 transition-all duration-200"
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className="text-[10px] font-sans text-carbon-muted whitespace-nowrap">
                {formatShortDate(day.date)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ----- Rules & Format Section -----
const STANDARD_TEMPLATE = `Day 1
Date: DD/MM/YYYY
Book: Book Title by Author Name
Progress: pages X-Y
Quick reflection: `;

function RulesTab() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(STANDARD_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Rule 1 */}
        <div className="bg-white rounded-3xl p-6 border border-parchment-dark">
          <div className="w-10 h-10 rounded-xl bg-carbon text-lime flex items-center justify-center mb-4">
            <BookOpen className="w-5 h-5" />
          </div>
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-brand-blue mb-2">
            1. Pick Your Book & Goal
          </h3>
          <ul className="space-y-2 text-sm font-sans text-carbon/80 leading-relaxed">
            <li>
              <strong>Any book, any genre:</strong> Read UTL’s Book of the
              Month, your current read, or something from your TBR list — big or
              small, fiction or non-fiction.
            </li>
            <li>
              <strong>Set a meaningful target:</strong> Aim for at least 10
              pages a day, or set whatever daily goal works for you (1, 10, or
              100 pages). Consistency over perfection!
            </li>
          </ul>
        </div>

        {/* Rule 2 */}
        <div className="bg-white rounded-3xl p-6 border border-parchment-dark">
          <div className="w-10 h-10 rounded-xl bg-carbon text-lime flex items-center justify-center mb-4">
            <Layers className="w-5 h-5" />
          </div>
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-brand-blue mb-2">
            2. Post Your Daily Progress
          </h3>
          <ul className="space-y-2 text-sm font-sans text-carbon/80 leading-relaxed">
            <li>
              <strong>Keep it in one thread:</strong> Always reply directly to
              your last update message in the WhatsApp group so your journey
              stays neatly threaded.
            </li>
            <li>
              <strong>Multiple books?</strong> List{" "}
              <code className="bg-parchment px-1.5 py-0.5 rounded text-xs">
                Book 1: ...
              </code>{" "}
              and{" "}
              <code className="bg-parchment px-1.5 py-0.5 rounded text-xs">
                Book 2: ...
              </code>{" "}
              in the same update.
            </li>
            <li>
              <strong>Audiobooks or e-books?</strong> Use percentages (
              <code className="bg-parchment px-1.5 py-0.5 rounded text-xs">
                Progress: X-Y%
              </code>
              ).
            </li>
          </ul>
        </div>

        {/* Rule 3 */}
        <div className="bg-white rounded-3xl p-6 border border-parchment-dark">
          <div className="w-10 h-10 rounded-xl bg-carbon text-lime flex items-center justify-center mb-4">
            <Clock className="w-5 h-5" />
          </div>
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-brand-blue mb-2">
            3. Missed a Day or Joined Late?
          </h3>
          <ul className="space-y-2 text-sm font-sans text-carbon/80 leading-relaxed">
            <li>
              <strong>Joined late:</strong> Start at Day 1, regardless of what
              day the rest of the group is on.
            </li>
            <li>
              <strong>Forgot to post:</strong> Reply to your last update with
              the catch-up log whenever you can.
            </li>
            <li>
              <strong>Skipped a day:</strong> Life happens! Don’t reset — just
              reply to your last update and pick up from the next Day number in
              your sequence.
            </li>
          </ul>
        </div>

        {/* Rule 4 */}
        <div className="bg-lavender/50 rounded-3xl p-6 border border-lavender-dark/40">
          <div className="w-10 h-10 rounded-xl bg-brand-blue text-lime flex items-center justify-center mb-4">
            <Trophy className="w-5 h-5" />
          </div>
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-brand-blue mb-2">
            4. Community & Prizes
          </h3>
          <ul className="space-y-2 text-sm font-sans text-carbon/80 leading-relaxed">
            <li>
              <strong>The Prize:</strong> Complete all 100 days, and{" "}
              <strong>5 finishers</strong> will be selected to win a special
              prize!
            </li>
            <li>
              <strong>Keep it cozy:</strong> Share favorite quotes, thoughts,
              and cheer each other on — avoid unrelated forwards or off-topic
              spam.
            </li>
          </ul>
        </div>
      </div>

      {/* Copyable Template */}
      <div className="bg-carbon text-parchment rounded-3xl p-6 md:p-8">
        <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
          <div>
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-lime">
              Standard Check-in Template
            </h3>
            <p className="text-xs text-white/65 font-sans mt-0.5">
              Copy and paste into WhatsApp — reply to your previous update
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-lime text-carbon text-xs font-display font-bold uppercase tracking-wider hover:bg-lime-dark transition"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Template
              </>
            )}
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <pre className="bg-carbon-light rounded-2xl p-4 text-xs font-mono text-parchment/90 overflow-x-auto leading-relaxed">
            {STANDARD_TEMPLATE}
          </pre>
          <div className="bg-carbon-light/60 rounded-2xl p-4 text-xs font-sans text-white/75 space-y-1.5 leading-relaxed">
            <p className="text-lime font-bold uppercase tracking-wider text-[11px]">
              Example
            </p>
            <p>Day 8</p>
            <p>Date: 16/12/2026</p>
            <p>Book: Hangwoman by K.R. Meera</p>
            <p>Progress: pages 10-25</p>
            <p>Quick reflection: Loved the atmospheric opening!</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ----- Leaderboard Section -----
function LeaderboardTab({ readers, onSelectReader }) {
  const [metric, setMetric] = useState("pages");
  const [search, setSearch] = useState("");

  const sorted = useMemo(() => {
    const list = [...readers];
    if (metric === "pages") {
      list.sort(
        (a, b) =>
          b.totalPagesLogged - a.totalPagesLogged ||
          b.daysLoggedCount - a.daysLoggedCount,
      );
    } else if (metric === "days") {
      list.sort(
        (a, b) =>
          b.daysLoggedCount - a.daysLoggedCount ||
          b.totalPagesLogged - a.totalPagesLogged,
      );
    } else if (metric === "streak") {
      list.sort(
        (a, b) =>
          b.longestStreak - a.longestStreak ||
          b.daysLoggedCount - a.daysLoggedCount,
      );
    } else if (metric === "finished") {
      list.sort(
        (a, b) =>
          b.booksCompleted - a.booksCompleted ||
          b.totalPagesLogged - a.totalPagesLogged,
      );
    }
    return list.map((r, idx) => ({ ...r, rank: idx + 1 }));
  }, [readers, metric]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.rawName.toLowerCase().includes(q),
    );
  }, [sorted, search]);

  const podium = sorted.slice(0, 3);

  const metricLabel = (r) => {
    if (metric === "pages") return `${r.totalPagesLogged.toLocaleString()} pgs`;
    if (metric === "days") return `${r.daysLoggedCount} days`;
    if (metric === "streak") return `${r.longestStreak}d streak`;
    return `${r.booksCompleted} finished`;
  };

  return (
    <div className="space-y-6">
      {/* Header & metric pills */}
      <div className="bg-white rounded-2xl p-4 border border-parchment-dark flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: "pages", label: "Most Pages Read" },
              { id: "days", label: "Most Days Logged" },
              { id: "streak", label: "Longest Streak" },
              { id: "finished", label: "Books Finished" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-sans font-semibold transition ${
                  metric === m.id
                    ? "bg-brand-blue text-white"
                    : "bg-parchment text-carbon-muted hover:text-carbon"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] font-sans text-carbon-muted mt-2">
            Includes e-book & audiobook % logs converted to equivalent pages
            using Goodreads page counts.
          </p>
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-carbon-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find reader on board…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-parchment-dark text-base sm:text-sm font-sans focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
          />
        </div>
      </div>

      {/* Top 3 Podium */}
      {!search.trim() && podium.length > 0 && (
        <div className="grid md:grid-cols-3 gap-4">
          {podium.map((r, idx) => {
            const styles = [
              "bg-brand-blue text-white border-brand-blue",
              "bg-lavender/50 text-carbon border-lavender-dark/50",
              "bg-white text-carbon border-parchment-dark",
            ][idx];
            const badgeStyle = [
              "bg-lime text-carbon",
              "bg-brand-blue text-white",
              "bg-carbon text-lime",
            ][idx];
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectReader(r.id)}
                className={`rounded-3xl p-4 sm:p-6 border text-left hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 sm:gap-4 ${styles}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-display font-extrabold uppercase px-3 py-1 rounded-full ${badgeStyle}`}
                  >
                    <Trophy className="w-3.5 h-3.5" />#{r.rank}
                  </span>
                  <span className="text-xs font-sans opacity-75">
                    {r.daysLoggedCount}d · {r.booksCount} book
                    {r.booksCount !== 1 ? "s" : ""}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-xl font-extrabold truncate">
                    {r.name}
                  </h3>
                  <p className="font-display text-3xl font-extrabold mt-1">
                    {metricLabel(r)}
                  </p>
                  {metric === "pages" && r.equivalentPagesLogged > 0 && (
                    <p className="text-xs font-sans opacity-80 mt-1">
                      {r.directPagesLogged.toLocaleString()} print +{" "}
                      {r.equivalentPagesLogged.toLocaleString()} e-book/audio eq.
                    </p>
                  )}
                </div>

                {r.currentBook && (
                  <p className="text-xs font-serif italic opacity-80 truncate">
                    Reading {r.currentBook.title}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Full Ranked Table */}
      <div className="bg-white rounded-3xl border border-parchment-dark overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-parchment-dark bg-parchment/50 text-[11px] font-sans uppercase tracking-wider text-carbon-muted">
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 w-12 sm:w-16">
                  Rank
                </th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4">Reader</th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right">
                  Pages
                </th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden sm:table-cell">
                  Days
                </th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden md:table-cell">
                  Streak
                </th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden md:table-cell">
                  Books
                </th>
                <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden sm:table-cell">
                  Finished
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-parchment-dark/70 text-sm font-sans">
              {filtered.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onSelectReader(r.id)}
                  className="hover:bg-parchment/50 cursor-pointer transition"
                >
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 font-display font-extrabold text-carbon-muted text-xs sm:text-sm">
                    #{r.rank}
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 min-w-0">
                    <p className="font-semibold text-carbon truncate max-w-[170px] sm:max-w-none">
                      {r.name}
                    </p>
                    <p className="text-[11px] text-carbon-muted sm:hidden">
                      {r.daysLoggedCount}d · {r.longestStreak}d streak
                      {r.booksCompleted > 0 && ` · ${r.booksCompleted} fin.`}
                    </p>
                    {r.currentBook && (
                      <p className="text-xs text-carbon-muted truncate max-w-[170px] sm:max-w-[220px]">
                        {r.currentBook.title}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right whitespace-nowrap">
                    <span className="font-display font-bold text-carbon">
                      {r.totalPagesLogged.toLocaleString()}
                    </span>
                    {r.equivalentPagesLogged > 0 && (
                      <span className="block text-[10px] text-brand-blue">
                        +{r.equivalentPagesLogged.toLocaleString()} eq.
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden sm:table-cell text-carbon-muted">
                    {r.daysLoggedCount}
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden md:table-cell text-carbon-muted">
                    {r.longestStreak}d
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden md:table-cell text-carbon-muted">
                    {r.booksCount}
                  </td>
                  <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right hidden sm:table-cell text-carbon-muted">
                    {r.booksCompleted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ----- Main Challenge Page -----
export default function Challenge() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [challengeData, setChallengeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("insights");
  const [heroSearch, setHeroSearch] = useState("");
  const [readerSearch, setReaderSearch] = useState("");
  const [readerSort, setReaderSort] = useState("days");
  const [readerFilter, setReaderFilter] = useState("all");
  const [bookSearch, setBookSearch] = useState("");
  const [bookFilter, setBookFilter] = useState("all");
  const [bookGenreFilter, setBookGenreFilter] = useState("all");
  const [reflectionSearch, setReflectionSearch] = useState("");
  const [pinnedReaderId, setPinnedReaderId] = useState(() => {
    try {
      return localStorage.getItem(MY_READER_KEY) || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    let mounted = true;
    loadChallengeSnapshot().then((res) => {
      if (!mounted) return;
      setChallengeData(res.data);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const selectedReaderId = searchParams.get("reader") || "";

  const setSelectedReader = (id) => {
    if (id) {
      setSearchParams({ reader: id });
    } else {
      setSearchParams({});
    }
  };

  const togglePinReader = (id) => {
    const next = pinnedReaderId === id ? "" : id;
    setPinnedReaderId(next);
    try {
      if (next) localStorage.setItem(MY_READER_KEY, next);
      else localStorage.removeItem(MY_READER_KEY);
    } catch {
      // ignore
    }
  };

  const readers = challengeData?.readers || [];
  const books = challengeData?.books || [];
  const reflections = challengeData?.reflections || [];
  const stats = challengeData?.stats || {};
  const meta = challengeData?.meta || {};
  const bookInsights = challengeData?.bookInsights || {};
  const genreBreakdown = bookInsights.genreBreakdown || [];

  const selectedReader = useMemo(
    () => readers.find((r) => r.id === selectedReaderId) || null,
    [readers, selectedReaderId],
  );

  const pinnedReader = useMemo(
    () => readers.find((r) => r.id === pinnedReaderId) || null,
    [readers, pinnedReaderId],
  );

  const heroMatches = useMemo(() => {
    const q = heroSearch.trim().toLowerCase();
    if (!q) return [];
    return readers
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.rawName.toLowerCase().includes(q) ||
          r.books.some((b) => b.title.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [readers, heroSearch]);

  const filteredReaders = useMemo(() => {
    const q = readerSearch.trim().toLowerCase();
    const list = readers.filter((r) => {
      if (readerFilter === "active" && !r.isActive) return false;
      if (readerFilter === "multi" && r.booksCount < 2) return false;
      if (readerFilter === "finished" && r.booksCompleted < 1) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.rawName.toLowerCase().includes(q) ||
        r.books.some(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            (b.author && b.author.toLowerCase().includes(q)),
        )
      );
    });

    const sorted = [...list];
    if (readerSort === "days") {
      sorted.sort(
        (a, b) =>
          b.daysLoggedCount - a.daysLoggedCount ||
          b.totalPagesLogged - a.totalPagesLogged,
      );
    } else if (readerSort === "pages") {
      sorted.sort((a, b) => b.totalPagesLogged - a.totalPagesLogged);
    } else if (readerSort === "streak") {
      sorted.sort(
        (a, b) =>
          b.longestStreak - a.longestStreak ||
          b.daysLoggedCount - a.daysLoggedCount,
      );
    } else if (readerSort === "books") {
      sorted.sort(
        (a, b) =>
          b.booksCount - a.booksCount ||
          b.booksCompleted - a.booksCompleted,
      );
    } else if (readerSort === "name") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [readers, readerSearch, readerSort, readerFilter]);

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (bookFilter === "shared" && b.readersCount < 2) return false;
      if (bookFilter === "finished" && b.completionsCount < 1) return false;
      if (bookGenreFilter !== "all" && b.genre !== bookGenreFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.author && b.author.toLowerCase().includes(q)) ||
        (b.genre && b.genre.toLowerCase().includes(q)) ||
        b.readers.some((r) => r.name.toLowerCase().includes(q))
      );
    });
  }, [books, bookSearch, bookFilter, bookGenreFilter]);

  const filteredReflections = useMemo(() => {
    const q = reflectionSearch.trim().toLowerCase();
    if (!q) return reflections.slice(0, 30);
    return reflections
      .filter(
        (r) =>
          r.text.toLowerCase().includes(q) ||
          r.bookTitle.toLowerCase().includes(q) ||
          r.readerName.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [reflections, reflectionSearch]);

  if (loading || !challengeData) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-24 text-center">
        <div className="w-10 h-10 border-4 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-sans text-carbon-muted">
          Loading 100 Days of Reading insights…
        </p>
      </div>
    );
  }

  const timeBuckets = stats.timeOfDayBuckets || {
    morning: 0,
    afternoon: 0,
    evening: 0,
    night: 0,
  };
  const totalTimeMsgs =
    timeBuckets.morning +
      timeBuckets.afternoon +
      timeBuckets.evening +
      timeBuckets.night || 1;

  const subTabs = [
    { id: "insights", label: "Group Insights", icon: Sparkles },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    {
      id: "readers",
      label: `Readers (${readers.length})`,
      icon: Users,
    },
    {
      id: "bookshelf",
      label: `Bookshelf (${books.length})`,
      icon: Library,
    },
    { id: "rules", label: "Rules & Format", icon: BookOpen },
  ];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-10 space-y-5 sm:space-y-8">
      {/* ── Hero Banner ── */}
      <section className="bg-brand-blue rounded-3xl p-5 sm:p-6 md:p-10 text-white relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 bg-lime text-carbon text-xs font-display font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                <Flame className="w-3.5 h-3.5" />
                Day {meta.currentChallengeDay || 1} of {meta.totalDays || 100}
              </span>
              {meta.exportDate && (
                <span className="inline-flex items-center gap-1.5 bg-white/15 text-white/90 text-[11px] sm:text-xs font-sans px-3 py-1 rounded-full">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  Synced {meta.exportDate}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl md:text-5xl font-extrabold uppercase tracking-wide leading-tight">
              100 Days of Reading
            </h1>
            <p className="text-white/80 text-sm md:text-base font-sans leading-relaxed">
              Track everything you’ve read, explore what the UTL group is
              reading together, and celebrate daily streaks from our WhatsApp
              reading thread.
            </p>

            {/* 100-Day Progress Bar */}
            <div className="pt-2 max-w-lg">
              <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] sm:text-xs font-sans text-white/75 mb-1.5">
                <span>Started {formatShortDate(meta.challengeStartDate)}</span>
                <span className="font-bold text-lime">
                  {meta.currentChallengeDay || 1}% complete
                </span>
                <span>
                  Ends {ChallengeEndDate(meta.challengeStartDate, meta.totalDays)}
                </span>
              </div>
              <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-lime rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(2, meta.currentChallengeDay || 1))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: Quick Find Your Log */}
          <div className="w-full lg:w-80 bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15 space-y-3">
            {pinnedReader && (
              <button
                type="button"
                onClick={() => setSelectedReader(pinnedReader.id)}
                className="w-full flex items-center justify-between gap-2 bg-lime text-carbon rounded-xl px-3.5 py-2.5 text-left hover:bg-lime-dark transition"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-sans uppercase tracking-wider opacity-75 font-bold">
                    Your Pinned Log
                  </p>
                  <p className="font-display text-sm font-extrabold truncate">
                    {pinnedReader.name} · {pinnedReader.daysLoggedCount}d
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            <div>
              <label className="block text-xs font-display uppercase tracking-wider font-bold text-white/90 mb-1.5">
                Find Your Reading Log
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-carbon-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Name, phone digits, or book…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white text-carbon text-base sm:text-sm font-sans placeholder:text-carbon-muted/60 focus:outline-none focus:ring-2 focus:ring-lime"
                />
              </div>

              {heroMatches.length > 0 && (
                <div className="mt-2 bg-white rounded-xl overflow-hidden divide-y divide-parchment-dark shadow-lg text-carbon">
                  {heroMatches.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedReader(r.id);
                        setHeroSearch("");
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-parchment flex items-center justify-between gap-2 transition"
                    >
                      <span className="text-xs font-sans font-semibold truncate">
                        {r.name}
                      </span>
                      <span className="text-[11px] font-sans text-brand-blue font-bold shrink-0">
                        {r.daysLoggedCount}d · {r.booksCount} bk
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── KPI Summary Cards ── */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          {
            icon: Users,
            label: "Active Readers",
            value: stats.activeReaders || 0,
            sub: stats.totalParticipants
              ? `of ${stats.totalParticipants} joined · updated last 3d`
              : `${stats.multiBookReaders || 0} reading 2+ books`,
          },
          {
            icon: Flame,
            label: "Daily Check-ins",
            value: (stats.totalCheckIns || 0).toLocaleString(),
            sub: "Across the group",
          },
          {
            icon: BookOpen,
            label: "Pages Logged",
            value: (stats.totalPagesLogged || 0).toLocaleString(),
            sub:
              stats.totalEquivalentPagesLogged > 0
                ? `${(stats.totalDirectPagesLogged || 0).toLocaleString()} print + ${stats.totalEquivalentPagesLogged.toLocaleString()} eq.`
                : "+ audiobook/e-book %",
          },
          {
            icon: Library,
            label: "Unique Books",
            value: stats.totalUniqueBooks || 0,
            sub: `${stats.sharedBooksCount || 0} read by 2+ people`,
          },
          {
            icon: Award,
            label: "Books Finished",
            value: stats.totalCompletions || 0,
            sub: "Completed so far",
            spanFullOnMobile: true,
          },
        ].map(({ icon: Icon, label, value, sub, spanFullOnMobile }) => (
          <div
            key={label}
            className={`bg-white rounded-2xl p-3.5 sm:p-5 border border-parchment-dark flex flex-col justify-between ${
              spanFullOnMobile ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
              <span className="text-[10px] sm:text-[11px] font-sans uppercase tracking-wider text-carbon-muted font-semibold">
                {label}
              </span>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-lavender/60 flex items-center justify-center shrink-0">
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-blue" />
              </div>
            </div>
            <div>
              <p className="font-display text-2xl md:text-3xl font-extrabold text-carbon">
                {value}
              </p>
              <p className="text-[11px] font-sans text-carbon-muted mt-0.5 leading-snug">
                {sub}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* ── Sub-navigation Tabs ── */}
      <div className="space-y-2">
        <p className="text-[11px] font-display font-bold uppercase tracking-wider text-carbon-muted px-1 sm:hidden">
          Explore Sections
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-1.5 sm:bg-white sm:border sm:border-parchment-dark sm:rounded-2xl sm:p-1.5">
          {subTabs.map(({ id, label, icon: Icon }, idx) => {
            const isActive = activeTab === id;
            const isLastOdd = idx === subTabs.length - 1 && subTabs.length % 2 === 1;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-2 py-3 px-3.5 sm:py-2.5 sm:px-4 rounded-xl text-sm transition whitespace-nowrap sm:flex-1 ${
                  isLastOdd ? "col-span-2 sm:col-span-1" : ""
                } ${
                  isActive
                    ? "bg-carbon text-lime border border-carbon shadow-sm font-display font-bold uppercase tracking-wide"
                    : "bg-white sm:bg-parchment/50 text-carbon border border-parchment-dark sm:border-transparent hover:bg-lavender/40 hover:text-brand-blue font-sans font-semibold shadow-xs sm:shadow-none"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-lime" : "text-brand-blue"
                  }`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── TAB 1: GROUP INSIGHTS ── */}
      {activeTab === "insights" && (
        <div className="space-y-6">
          <DailyActivityChart dailyActivity={challengeData.dailyActivity} />

          <div className="grid lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Popular Books */}
            <div className="min-w-0 bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon">
                  Trending Books
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("bookshelf")}
                  className="text-xs font-sans font-semibold text-brand-blue hover:underline"
                >
                  View all →
                </button>
              </div>
              <div className="space-y-3">
                {books.slice(0, 6).map((b, idx) => (
                  <div
                    key={b.key}
                    className="flex items-start justify-between gap-3 pb-3 border-b border-parchment-dark/60 last:border-none last:pb-0"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-parchment text-carbon font-display font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-serif font-semibold text-sm text-carbon truncate">
                          {b.title}
                        </p>
                        {b.author && (
                          <p className="text-xs font-sans text-carbon-muted truncate">
                            {b.author}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-sans font-bold px-2.5 py-0.5 rounded-full bg-lavender/60 text-brand-blue shrink-0">
                      {b.readersCount} reader{b.readersCount !== 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Authors */}
            <div className="min-w-0 bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark">
              <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon mb-4">
                Most-Read Authors
              </h3>
              <div className="space-y-3">
                {(challengeData.topAuthors || []).slice(0, 6).map((a, idx) => (
                  <div
                    key={a.name}
                    className="flex items-center justify-between gap-3 pb-3 border-b border-parchment-dark/60 last:border-none last:pb-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-lime/50 text-carbon font-display font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-sans font-semibold text-sm text-carbon truncate">
                          {a.name}
                        </p>
                        <p className="text-[11px] font-sans text-carbon-muted">
                          {a.booksCount} book{a.booksCount !== 1 ? "s" : ""} ·{" "}
                          {a.checkInsCount} check-ins
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-sans font-bold text-carbon shrink-0">
                      {a.readersCount} reader{a.readersCount !== 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Reading Rhythm (Time of Day) */}
            <div className="min-w-0 bg-lavender/40 rounded-3xl p-4 sm:p-6 border border-lavender-dark/40 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-brand-blue mb-1">
                  When the Group Logs
                </h3>
                <p className="text-xs font-sans text-carbon-muted mb-5">
                  Check-in timestamps from the WhatsApp group
                </p>

                <div className="space-y-3.5">
                  {[
                    {
                      label: "Night Owls (9 PM – 5 AM)",
                      count: timeBuckets.night,
                      barColor: "bg-carbon",
                    },
                    {
                      label: "Evening Wind-down (5 – 9 PM)",
                      count: timeBuckets.evening,
                      barColor: "bg-brand-blue",
                    },
                    {
                      label: "Afternoon Readers (12 – 5 PM)",
                      count: timeBuckets.afternoon,
                      barColor: "bg-brand-blue/60",
                    },
                    {
                      label: "Morning Pages (5 AM – 12 PM)",
                      count: timeBuckets.morning,
                      barColor: "bg-lime-dark",
                    },
                  ].map((b) => {
                    const pct = Math.round((b.count / totalTimeMsgs) * 100);
                    return (
                      <div key={b.label}>
                        <div className="flex justify-between text-xs font-sans mb-1">
                          <span className="font-medium text-carbon">
                            {b.label}
                          </span>
                          <span className="font-bold text-carbon">{pct}%</span>
                        </div>
                        <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${b.barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-brand-blue/15 flex items-center justify-between text-xs font-sans">
                <span className="text-carbon-muted">Top Streak Leaders</span>
                <button
                  type="button"
                  onClick={() => setActiveTab("readers")}
                  className="font-bold text-brand-blue hover:underline"
                >
                  See all {readers.length} readers →
                </button>
              </div>
            </div>
          </div>

          {/* Book & Genre Insights */}
          {genreBreakdown.length > 0 && (
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Genre Breakdown */}
              <div className="bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon">
                      Genres We’re Reading
                    </h3>
                    <p className="text-xs font-sans text-carbon-muted mt-0.5">
                      Tap a genre to browse its books
                    </p>
                  </div>
                  <span className="text-xs font-sans font-bold text-brand-blue">
                    {books.length} titles
                  </span>
                </div>

                <div className="space-y-3">
                  {genreBreakdown.map((g) => {
                    const pct = Math.max(
                      4,
                      Math.round((g.booksCount / (books.length || 1)) * 100),
                    );
                    return (
                      <button
                        key={g.genre}
                        type="button"
                        onClick={() => {
                          setBookGenreFilter(g.genre);
                          setBookFilter("all");
                          setActiveTab("bookshelf");
                        }}
                        className="w-full text-left group"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-sans mb-1">
                          <span className="font-semibold text-carbon group-hover:text-brand-blue transition truncate">
                            {g.genre}
                          </span>
                          <span className="text-carbon-muted shrink-0">
                            <strong className="text-carbon">
                              {g.booksCount}
                            </strong>{" "}
                            books · {g.checkInsCount} logs
                          </span>
                        </div>
                        <div className="h-2.5 bg-parchment rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand-blue group-hover:bg-lime-dark rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Format & Completion Highlights */}
              <div className="bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark flex flex-col justify-between gap-5">
                <div>
                  <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon mb-1">
                    Book Formats & Highlights
                  </h3>
                  <p className="text-xs font-sans text-carbon-muted mb-4">
                    How the group tracks and finishes books
                  </p>

                  {/* Format bar */}
                  {(() => {
                    const fb = bookInsights.formatBreakdown || {};
                    const totalFmtLogs =
                      (fb.printLogs || 0) + (fb.percentLogs || 0) || 1;
                    const printPct = Math.round(
                      ((fb.printLogs || 0) / totalFmtLogs) * 100,
                    );
                    const digitalPct = 100 - printPct;
                    return (
                      <div className="bg-parchment/60 rounded-2xl p-3.5 border border-parchment-dark/60 mb-4">
                        <div className="flex items-center justify-between text-xs font-sans mb-2">
                          <span className="font-semibold text-carbon">
                            Print / Page-tracked ({printPct}%)
                          </span>
                          <span className="font-semibold text-brand-blue">
                            E-book / Audio % ({digitalPct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full overflow-hidden flex bg-white">
                          <div
                            className="bg-carbon h-full"
                            style={{ width: `${printPct}%` }}
                          />
                          <div
                            className="bg-brand-blue h-full"
                            style={{ width: `${digitalPct}%` }}
                          />
                        </div>
                        <p className="text-[11px] font-sans text-carbon-muted mt-2">
                          {fb.printBooks || 0} print ·{" "}
                          {(fb.digitalBooks || 0) + (fb.hybridBooks || 0)}{" "}
                          e-book/audiobook titles
                        </p>
                      </div>
                    );
                  })()}

                  {/* Most Logged vs Most Finished */}
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-[11px] font-display font-bold uppercase tracking-wider text-carbon-muted mb-2">
                        Most-Logged Books
                      </p>
                      <div className="space-y-1.5">
                        {(bookInsights.mostLoggedBooks || [])
                          .slice(0, 4)
                          .map((b) => (
                            <div
                              key={b.key}
                              className="flex items-center justify-between gap-2 text-xs font-sans"
                            >
                              <span className="truncate font-medium text-carbon">
                                {b.title}
                              </span>
                              <span className="text-brand-blue font-bold shrink-0">
                                {b.checkInsCount} logs
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-display font-bold uppercase tracking-wider text-carbon-muted mb-2">
                        Recently Finished
                      </p>
                      <div className="space-y-1.5">
                        {(bookInsights.mostFinishedBooks || [])
                          .slice(0, 4)
                          .map((b) => (
                            <div
                              key={b.key}
                              className="flex items-center justify-between gap-2 text-xs font-sans"
                            >
                              <span className="truncate font-medium text-carbon">
                                {b.title}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-lime text-carbon shrink-0">
                                {b.completionsCount}×
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Recent Reflections Stream */}
          <div className="bg-white rounded-3xl p-4 sm:p-6 border border-parchment-dark">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
              <div>
                <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-carbon flex items-center gap-2">
                  <MessageSquareHeart className="w-5 h-5 text-brand-blue shrink-0" />
                  Recent Group Reflections
                </h3>
                <p className="text-xs text-carbon-muted font-sans mt-0.5">
                  Thoughts and favourite lines shared during daily check-ins
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-carbon-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reflectionSearch}
                  onChange={(e) => setReflectionSearch(e.target.value)}
                  placeholder="Filter quotes or books…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-parchment-dark text-base sm:text-xs font-sans focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
                />
              </div>
            </div>

            {filteredReflections.length === 0 ? (
              <p className="text-sm text-carbon-muted font-sans text-center py-8">
                No reflections match your search.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {filteredReflections.slice(0, 12).map((ref) => (
                  <div
                    key={ref.id}
                    className="min-w-0 rounded-2xl p-3.5 sm:p-4 bg-parchment/55 border border-parchment-dark/80 flex flex-col justify-between gap-3"
                  >
                    <p className="font-serif italic text-sm text-carbon/90 leading-relaxed break-words line-clamp-5">
                      <Quote className="w-3.5 h-3.5 text-brand-blue/60 inline mr-1.5 -mt-1" />
                      {ref.text}
                    </p>
                    <div className="pt-2.5 border-t border-parchment-dark/60 space-y-0.5 font-sans">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedReader(ref.readerId)}
                          className="text-xs font-bold text-brand-blue hover:underline truncate"
                        >
                          {ref.readerName}
                        </button>
                        <span className="text-[10px] font-display font-bold uppercase px-2 py-0.5 rounded bg-brand-blue/10 text-brand-blue shrink-0">
                          Day {ref.dayNumber}
                        </span>
                      </div>
                      <p className="text-[11px] text-carbon-muted truncate">
                        {ref.bookTitle}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: LEADERBOARD ── */}
      {activeTab === "leaderboard" && (
        <LeaderboardTab
          readers={readers}
          onSelectReader={(id) => setSelectedReader(id)}
        />
      )}

      {/* ── TAB 3: READERS ("WHAT YOU'VE READ") ── */}
      {activeTab === "readers" && (
        <div className="space-y-4 sm:space-y-5">
          {/* Controls */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-parchment-dark flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-carbon-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={readerSearch}
                onChange={(e) => setReaderSearch(e.target.value)}
                placeholder="Search by reader name, phone digits, or book title…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-parchment-dark text-base sm:text-sm font-sans focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                {[
                  { id: "all", label: `All (${readers.length})` },
                  { id: "active", label: `Active (${stats.activeReaders || 0})` },
                  { id: "multi", label: "2+ Books" },
                  { id: "finished", label: "Finished a Book" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReaderFilter(f.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-sans font-medium transition ${
                      readerFilter === f.id
                        ? "bg-brand-blue text-white"
                        : "bg-parchment text-carbon-muted hover:text-carbon"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <select
                value={readerSort}
                onChange={(e) => setReaderSort(e.target.value)}
                className="w-full sm:w-auto px-3 py-1.5 rounded-xl border border-parchment-dark text-base sm:text-xs font-sans bg-white text-carbon focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
              >
                <option value="days">Sort: Most Days</option>
                <option value="pages">Sort: Most Pages</option>
                <option value="streak">Sort: Longest Streak</option>
                <option value="books">Sort: Most Books</option>
                <option value="name">Sort: Name A–Z</option>
              </select>
            </div>
          </div>

          {/* Grid */}
          {filteredReaders.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-parchment-dark">
              <p className="text-sm font-sans text-carbon-muted">
                No readers matched your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredReaders.map((r) => {
                const loggedSet = new Set(r.loggedDays || []);
                const recentStart = Math.max(
                  1,
                  (meta.currentChallengeDay || 11) - 9,
                );
                const recentRange = Array.from(
                  { length: 10 },
                  (_, i) => recentStart + i,
                );

                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedReader(r.id)}
                    className="w-full min-w-0 bg-white rounded-2xl p-4 sm:p-5 border border-parchment-dark text-left hover:border-brand-blue hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3.5 sm:gap-4 group"
                  >
                    <div className="w-full min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            title={
                              r.isActive
                                ? "Updated in the last 3 days"
                                : "No recent check-in in last 3 days"
                            }
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              r.isActive ? "bg-emerald-500" : "bg-parchment-dark"
                            }`}
                          />
                          <h3 className="font-display text-base sm:text-lg font-extrabold text-carbon group-hover:text-brand-blue transition truncate">
                            {r.name}
                          </h3>
                        </div>
                        <span className="text-xs font-display font-bold px-2.5 py-0.5 rounded-full bg-lime text-carbon shrink-0">
                          {r.daysLoggedCount}d
                        </span>
                      </div>

                      <p className="text-xs font-sans text-carbon-muted mt-1">
                        {r.totalPagesLogged.toLocaleString()} pages ·{" "}
                        {r.booksCount} book{r.booksCount !== 1 ? "s" : ""}
                        {r.booksCompleted > 0 &&
                          ` · ${r.booksCompleted} finished`}
                      </p>

                      {r.currentBook && (
                        <div className="mt-3 p-2.5 rounded-xl bg-parchment/70 border border-parchment-dark/60 min-w-0">
                          <p className="text-[10px] uppercase tracking-wider font-sans text-carbon-muted font-bold">
                            Latest Read
                          </p>
                          <p className="font-serif text-xs font-semibold text-carbon truncate mt-0.5">
                            {r.currentBook.title}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Mini recent streak dots */}
                    <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-parchment-dark/60">
                      <div className="flex items-center gap-1 flex-wrap min-w-0">
                        {recentRange.map((d) => (
                          <span
                            key={d}
                            title={`Day ${d}`}
                            className={`w-2.5 h-2.5 rounded-sm shrink-0 ${
                              loggedSet.has(d)
                                ? "bg-brand-blue"
                                : "bg-parchment-dark/70"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-sans font-semibold text-brand-blue flex items-center gap-0.5 shrink-0">
                        View log
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: GROUP BOOKSHELF ── */}
      {activeTab === "bookshelf" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-4 border border-parchment-dark flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-carbon-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
                placeholder="Search books, authors, or readers…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-parchment-dark text-base sm:text-sm font-sans focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: "all", label: `All (${books.length})` },
                {
                  id: "shared",
                  label: `Read Together (${stats.sharedBooksCount || 0})`,
                },
                { id: "finished", label: "Finished" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setBookFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-sans font-medium transition ${
                    bookFilter === f.id
                      ? "bg-brand-blue text-white"
                      : "bg-parchment text-carbon-muted hover:text-carbon"
                  }`}
                >
                  {f.label}
                </button>
              ))}

              {genreBreakdown.length > 0 && (
                <select
                  value={bookGenreFilter}
                  onChange={(e) => setBookGenreFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-parchment-dark text-base sm:text-xs font-sans bg-white text-carbon focus:outline-none focus:ring-2 focus:ring-brand-blue/30 max-w-full"
                >
                  <option value="all">All Genres</option>
                  {genreBreakdown.map((g) => (
                    <option key={g.genre} value={g.genre}>
                      {g.genre} ({g.booksCount})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {filteredBooks.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-parchment-dark">
              <p className="text-sm font-sans text-carbon-muted">
                No books matched your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {filteredBooks.map((book) => (
                <div
                  key={book.key}
                  className="min-w-0 bg-white rounded-2xl p-4 sm:p-5 border border-parchment-dark flex flex-col justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-base sm:text-lg font-bold text-carbon leading-snug break-words [overflow-wrap:anywhere]">
                          {book.title}
                        </h3>
                        {book.author && (
                          <p className="text-xs font-sans text-carbon-muted mt-0.5 truncate">
                            by {book.author}
                          </p>
                        )}
                        {book.genre && (
                          <span className="inline-block mt-1.5 text-[10px] font-sans font-semibold px-2 py-0.5 rounded-md bg-parchment text-carbon-muted">
                            {book.genre}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[11px] sm:text-xs font-sans font-bold px-2.5 py-0.5 rounded-full bg-lavender/60 text-brand-blue whitespace-nowrap">
                          {book.readersCount} reader
                          {book.readersCount !== 1 ? "s" : ""}
                        </span>
                        {book.completionsCount > 0 && (
                          <span className="text-[10px] font-sans font-bold px-2 py-0.5 rounded-full bg-lime text-carbon whitespace-nowrap">
                            {book.completionsCount} finished
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Reader chips */}
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {book.readers.map((rd) => (
                        <button
                          key={rd.id}
                          type="button"
                          onClick={() => setSelectedReader(rd.id)}
                          className="inline-flex items-center gap-1 text-xs font-sans px-2.5 py-1 rounded-full bg-parchment hover:bg-brand-blue hover:text-white text-carbon transition max-w-full"
                        >
                          <span className="truncate">{rd.name}</span>
                          {rd.isFinished && (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {book.reflections?.[0] && (
                    <p className="text-xs font-serif italic text-carbon/75 bg-parchment/50 rounded-xl px-3 py-2 border border-parchment-dark/60 break-words line-clamp-4">
                      “{book.reflections[0].text}” —{" "}
                      <span className="not-italic font-sans font-semibold">
                        {book.reflections[0].readerName}
                      </span>
                    </p>
                  )}

                  <div className="flex items-center justify-between text-[11px] font-sans text-carbon-muted pt-2 border-t border-parchment-dark/60">
                    <span>
                      {book.checkInsCount} check-in
                      {book.checkInsCount !== 1 ? "s" : ""}
                    </span>
                    {book.totalPagesLogged > 0 && (
                      <span>
                        {book.totalPagesLogged.toLocaleString()} pages logged
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: RULES & FORMAT ── */}
      {activeTab === "rules" && <RulesTab />}

      {/* ── Reader Detail Modal ── */}
      <ReaderModal
        reader={selectedReader}
        isPinned={selectedReader?.id === pinnedReaderId}
        onTogglePin={togglePinReader}
        onClose={() => setSelectedReader("")}
      />
    </div>
  );
}
