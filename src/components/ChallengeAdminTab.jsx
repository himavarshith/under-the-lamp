import { useState, useEffect, useRef } from "react";
import {
  Flame,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Download,
  Copy,
  Check,
  Users,
  Sparkles,
  BookOpen,
} from "lucide-react";
import {
  mergeChallengeData,
  parseChallengeExport,
} from "../lib/challengeParser";
import defaultBookGenres from "../data/bookGenres.json";
import {
  CHALLENGE_TABLE_SQL,
  loadChallengeSnapshot,
  loadLocalAliases,
  loadLocalBookPageCounts,
  saveChallengeSnapshot,
} from "../lib/challengeStorage";

async function lookupBookPageCount(title, author) {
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
    // fallback to Google Books
  }
  try {
    const res = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=3`,
    );
    if (res.ok) {
      const json = await res.json();
      const pages = json?.items?.find(
        (i) => i.volumeInfo?.pageCount > 0,
      )?.volumeInfo?.pageCount;
      if (pages) return { totalPages: pages, source: "Google Books" };
    }
  } catch {
    // ignore
  }
  return null;
}

export default function ChallengeAdminTab() {
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState("");
  const [aliases, setAliases] = useState(() => loadLocalAliases());
  const [bookPageCounts, setBookPageCounts] = useState(() =>
    loadLocalBookPageCounts(),
  );
  const [lookingUpPages, setLookingUpPages] = useState(false);
  const [currentSnapshot, setCurrentSnapshot] = useState(null);
  const [rawParsed, setRawParsed] = useState(null);
  const [mergeMode, setMergeMode] = useState("auto"); // 'auto' | 'merge' | 'replace'
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [missingTable, setMissingTable] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [aliasFilter, setAliasFilter] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    loadChallengeSnapshot().then((res) => {
      setCurrentSnapshot(res);
      if (res.aliases && Object.keys(res.aliases).length) {
        setAliases(res.aliases);
      }
      if (res.bookPageCounts && Object.keys(res.bookPageCounts).length) {
        setBookPageCounts(res.bookPageCounts);
      }
    });
  }, []);

  const runParse = (
    text,
    nextAliases = aliases,
    nextPageCounts = bookPageCounts,
    nextMergeMode = mergeMode,
  ) => {
    if (!text.trim()) {
      setRawParsed(null);
      setPreview(null);
      return;
    }
    const parsed = parseChallengeExport(
      text,
      nextAliases,
      nextPageCounts,
      defaultBookGenres,
    );
    setRawParsed(parsed);
    const shouldMerge =
      currentSnapshot?.data &&
      (nextMergeMode === "merge" ||
        (nextMergeMode === "auto" && parsed.meta.isPartialExport));
    setPreview(
      shouldMerge
        ? mergeChallengeData(
            currentSnapshot.data,
            parsed,
            nextAliases,
            nextPageCounts,
            defaultBookGenres,
          )
        : parsed,
    );
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setRawText(text);
    setStatusMsg(null);
    runParse(text, aliases, bookPageCounts);
  };

  const handleAliasChange = (rawSender, value) => {
    const next = { ...aliases };
    if (value.trim()) next[rawSender] = value;
    else delete next[rawSender];
    setAliases(next);
    if (rawText.trim()) {
      runParse(rawText, next, bookPageCounts);
    }
  };

  const handlePageCountChange = (book, pagesStr) => {
    const num = Number(pagesStr);
    const next = { ...bookPageCounts };
    if (num > 0) {
      next[book.key] = {
        title: book.title,
        author: book.author || "",
        totalPages: num,
        source: "Manual / Goodreads",
      };
    } else {
      delete next[book.key];
    }
    setBookPageCounts(next);
    if (rawText.trim()) {
      runParse(rawText, aliases, next);
    }
  };

  const handleAutoLookupMissing = async () => {
    const missing = preview?.missingPageCountBooks || [];
    if (!missing.length) return;
    setLookingUpPages(true);
    const next = { ...bookPageCounts };
    for (const b of missing) {
      const found = await lookupBookPageCount(b.title, b.author);
      if (found) {
        next[b.key] = {
          title: b.title,
          author: b.author || "",
          totalPages: found.totalPages,
          source: found.source,
        };
      }
    }
    setBookPageCounts(next);
    setLookingUpPages(false);
    if (rawText.trim()) {
      runParse(rawText, aliases, next);
    }
  };

  const handlePublish = async () => {
    const payload = preview;
    if (!payload) return;
    setSaving(true);
    setStatusMsg(null);
    setMissingTable(false);

    const res = await saveChallengeSnapshot(payload, aliases, bookPageCounts);
    setSaving(false);

    if (res.ok) {
      setStatusMsg({
        type: "success",
        text: `Published! ${payload.stats.activeReaders} readers and ${payload.stats.totalCheckIns} check-ins are now live.`,
      });
      setCurrentSnapshot({
        data: payload,
        aliases,
        bookPageCounts,
        source: "supabase",
        updatedAt: new Date().toISOString(),
      });
    } else if (res.missingTable) {
      setMissingTable(true);
      setStatusMsg({
        type: "warn",
        text: "Saved in this browser for preview, but the Supabase table `challenge_snapshots` hasn't been created yet.",
      });
    } else {
      setStatusMsg({
        type: "warn",
        text: `Saved locally for preview. Supabase sync note: ${res.error}`,
      });
    }
  };

  const handleDownloadJson = () => {
    const dataToSave = preview || currentSnapshot?.data;
    if (!dataToSave) return;
    const blob = new Blob([JSON.stringify(dataToSave, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "challengeData.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(CHALLENGE_TABLE_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  const activeData = preview || currentSnapshot?.data;
  const sendersForAlias = (activeData?.readers || []).filter((r) => {
    if (!aliasFilter.trim()) {
      return r.isPhone || r.rawName === "You" || Boolean(aliases[r.rawName]);
    }
    const q = aliasFilter.toLowerCase();
    return (
      r.rawName.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Current Live Status */}
      {currentSnapshot?.data && (
        <div className="bg-lavender/40 rounded-xl p-5 border border-lavender-dark/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-display font-bold uppercase tracking-wider text-brand-blue">
              Currently Live ({currentSnapshot.source})
            </p>
            <p className="text-sm font-sans text-carbon mt-1">
              Synced: <strong>{currentSnapshot.data.meta?.exportDate}</strong>{" "}
              · Day {currentSnapshot.data.meta?.currentChallengeDay} ·{" "}
              {currentSnapshot.data.stats?.activeReaders} readers ·{" "}
              {currentSnapshot.data.stats?.totalCheckIns} check-ins
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-parchment-dark text-xs font-sans font-semibold text-carbon hover:bg-parchment transition shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </button>
        </div>
      )}

      {/* Upload / Paste Export */}
      <div className="bg-white rounded-xl p-6 border border-parchment-dark space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="font-display text-lg flex items-center gap-2 uppercase font-bold">
            <Flame className="w-4 h-4 text-brand-blue" />
            Sync WhatsApp Chat Export
          </h3>
          <span className="text-xs text-carbon-muted font-sans">
            Supports <code className="bg-parchment px-1 rounded">chat.md</code>{" "}
            or WhatsApp{" "}
            <code className="bg-parchment px-1 rounded">.txt</code>
          </span>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileUpload(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-parchment-dark hover:border-brand-blue rounded-xl p-6 text-center cursor-pointer transition bg-parchment/30"
        >
          <Upload className="w-6 h-6 text-brand-blue mx-auto mb-2" />
          <p className="text-sm font-sans font-medium text-carbon">
            {fileName
              ? `Loaded: ${fileName}`
              : "Drop your latest chat.md (or .txt) export here, or click to browse"}
          </p>
          <p className="text-xs text-carbon-muted font-sans mt-1">
            Parsed right in your browser — quotes & rules messages are
            automatically excluded
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.txt,text/markdown,text/plain"
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
        </div>

        <details className="text-xs font-sans">
          <summary className="cursor-pointer text-carbon-muted hover:text-carbon font-medium">
            Or paste export text manually
          </summary>
          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              runParse(e.target.value, aliases);
            }}
            rows={6}
            placeholder="Paste WhatsApp chat export contents here…"
            className="mt-2 w-full px-3 py-2 rounded-lg border border-parchment-dark font-mono text-xs focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
          />
        </details>

        {/* Parse Preview */}
        {preview && (
          <div className="pt-4 border-t border-parchment-dark space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-blue" />
                  <span className="font-display text-sm uppercase font-bold">
                    Preview Ready — {preview.meta.exportDate}
                  </span>
                </div>
                {rawParsed?.meta?.isPartialExport && (
                  <div className="flex items-center gap-2 text-xs font-sans text-carbon-muted flex-wrap">
                    <span>
                      Export starts {rawParsed.meta.earliestActivityDate}:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMergeMode("merge");
                        runParse(rawText, aliases, bookPageCounts, "merge");
                      }}
                      className={`px-2 py-0.5 rounded font-semibold ${
                        mergeMode !== "replace"
                          ? "bg-brand-blue text-white"
                          : "bg-parchment text-carbon-muted"
                      }`}
                    >
                      Merge with history
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMergeMode("replace");
                        runParse(rawText, aliases, bookPageCounts, "replace");
                      }}
                      className={`px-2 py-0.5 rounded font-semibold ${
                        mergeMode === "replace"
                          ? "bg-brand-blue text-white"
                          : "bg-parchment text-carbon-muted"
                      }`}
                    >
                      Replace all
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handlePublish}
                disabled={saving}
                className="bg-lime hover:bg-lime-dark disabled:opacity-60 text-carbon font-display font-bold uppercase tracking-wider px-5 py-2.5 rounded-xl text-sm transition"
              >
                {saving ? "Publishing…" : "Publish to 100 Days Tab"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "Challenge Day", val: preview.meta.currentChallengeDay },
                { label: "Readers", val: preview.stats.activeReaders },
                { label: "Check-ins", val: preview.stats.totalCheckIns },
                {
                  label: "Pages",
                  val: preview.stats.totalPagesLogged.toLocaleString(),
                },
                { label: "Books", val: preview.stats.totalUniqueBooks },
              ].map((m) => (
                <div
                  key={m.label}
                  className="bg-parchment/60 rounded-lg p-3 text-center"
                >
                  <p className="text-[11px] text-carbon-muted font-sans uppercase">
                    {m.label}
                  </p>
                  <p className="font-display text-xl font-extrabold text-carbon">
                    {m.val}
                  </p>
                </div>
              ))}
            </div>

            {preview.missingPageCountBooks?.length > 0 && (
              <div className="bg-lavender/40 border border-lavender-dark/40 rounded-xl p-4 space-y-3 text-xs font-sans">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 font-semibold text-brand-blue">
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {preview.missingPageCountBooks.length} %-logged title(s)
                      without a page count
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoLookupMissing}
                    disabled={lookingUpPages}
                    className="px-3 py-1 rounded-lg bg-brand-blue text-white font-semibold hover:bg-brand-blue-dark disabled:opacity-50 transition"
                  >
                    {lookingUpPages ? "Looking up…" : "Auto-fetch Page Counts"}
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {preview.missingPageCountBooks.map((b) => (
                    <div
                      key={b.key}
                      className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 border border-parchment-dark"
                    >
                      <span className="flex-1 truncate font-medium text-carbon">
                        {b.title}
                      </span>
                      <input
                        type="number"
                        min="1"
                        max="3000"
                        value={bookPageCounts[b.key]?.totalPages || ""}
                        onChange={(e) =>
                          handlePageCountChange(b, e.target.value)
                        }
                        placeholder="Pages"
                        className="w-20 px-2 py-1 rounded border border-parchment-dark text-xs text-right"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {preview.unparsedMessages?.length > 0 && (
              <details className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs font-sans">
                <summary className="cursor-pointer font-semibold text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {preview.unparsedMessages.length} message(s) had
                  Pages/Progress without a “Day N” header
                </summary>
                <div className="mt-2 space-y-2 max-h-48 overflow-y-auto">
                  {preview.unparsedMessages.map((u, idx) => (
                    <div
                      key={idx}
                      className="bg-white rounded p-2 border border-amber-100"
                    >
                      <p className="font-bold text-carbon">
                        {u.sender} ({u.dateIso})
                      </p>
                      <p className="text-carbon-muted whitespace-pre-wrap">
                        {u.preview}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        {statusMsg && (
          <div
            className={`rounded-xl p-3.5 text-sm font-sans flex items-start gap-2.5 ${
              statusMsg.type === "success"
                ? "bg-lime/30 text-carbon border border-lime-dark/40"
                : "bg-amber-50 text-amber-900 border border-amber-200"
            }`}
          >
            {statusMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {missingTable && (
          <div className="bg-carbon text-parchment rounded-xl p-4 space-y-2.5 text-xs font-sans">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-lime uppercase tracking-wider">
                One-time Supabase Setup SQL
              </p>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-lime text-carbon font-bold"
              >
                {copiedSql ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy SQL
                  </>
                )}
              </button>
            </div>
            <p className="text-white/75">
              Run this once in your Supabase SQL Editor, then click Publish
              again:
            </p>
            <pre className="bg-carbon-light rounded-lg p-3 overflow-x-auto text-[11px] font-mono text-white/90">
              {CHALLENGE_TABLE_SQL}
            </pre>
          </div>
        )}
      </div>

      {/* Name / Phone Alias Mapper */}
      {activeData && (
        <div className="bg-white rounded-xl p-6 border border-parchment-dark space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base flex items-center gap-2 uppercase font-bold">
                <Users className="w-4 h-4 text-brand-blue" />
                Participant Name Aliases (Optional)
              </h3>
              <p className="text-xs text-carbon-muted font-sans mt-0.5">
                Give friendly display names to unsaved phone numbers or “You” —
                re-upload your chat export or edit below and re-publish.
              </p>
            </div>
            <input
              type="text"
              value={aliasFilter}
              onChange={(e) => setAliasFilter(e.target.value)}
              placeholder="Search all readers…"
              className="px-3 py-1.5 rounded-lg border border-parchment-dark text-xs font-sans focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
            />
          </div>

          {sendersForAlias.length === 0 ? (
            <p className="text-xs text-carbon-muted font-sans">
              No matching readers.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {sendersForAlias.map((r) => (
                <div
                  key={r.rawName}
                  className="flex items-center gap-2 bg-parchment/40 rounded-lg px-3 py-2 border border-parchment-dark/60"
                >
                  <span className="text-xs font-mono text-carbon-muted truncate w-36 shrink-0">
                    {r.rawName}
                  </span>
                  <input
                    type="text"
                    value={aliases[r.rawName] || ""}
                    onChange={(e) =>
                      handleAliasChange(r.rawName, e.target.value)
                    }
                    placeholder="Display name…"
                    className="flex-1 min-w-0 px-2.5 py-1 rounded border border-parchment-dark bg-white text-xs font-sans focus:outline-none focus:ring-1 focus:ring-brand-blue"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
