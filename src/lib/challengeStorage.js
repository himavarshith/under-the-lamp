import { supabase } from "./supabase";
import defaultAliases from "../data/defaultAliases.json";
import defaultBookPageCounts from "../data/bookPageCounts.json";

const LOCAL_STORAGE_KEY = "utl_challenge_snapshot_v1";
const LOCAL_ALIASES_KEY = "utl_challenge_aliases_v1";
const LOCAL_PAGE_COUNTS_KEY = "utl_challenge_book_pages_v1";

export const CHALLENGE_TABLE_SQL = `create table if not exists challenge_snapshots (
  id text primary key default 'latest',
  payload jsonb not null,
  aliases jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table challenge_snapshots enable row level security;

create policy "Public read challenge_snapshots"
  on challenge_snapshots for select using (true);

create policy "Public insert challenge_snapshots"
  on challenge_snapshots for insert with check (true);

create policy "Public update challenge_snapshots"
  on challenge_snapshots for update using (true);`;

export function loadLocalAliases() {
  try {
    const raw = localStorage.getItem(LOCAL_ALIASES_KEY);
    return { ...defaultAliases, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...defaultAliases };
  }
}

export function saveLocalAliases(aliases) {
  try {
    localStorage.setItem(LOCAL_ALIASES_KEY, JSON.stringify(aliases || {}));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalBookPageCounts() {
  try {
    const raw = localStorage.getItem(LOCAL_PAGE_COUNTS_KEY);
    return { ...defaultBookPageCounts, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...defaultBookPageCounts };
  }
}

export function saveLocalBookPageCounts(bookPageCounts) {
  try {
    localStorage.setItem(
      LOCAL_PAGE_COUNTS_KEY,
      JSON.stringify(bookPageCounts || {}),
    );
  } catch {
    // ignore quota errors
  }
}

export async function loadChallengeSnapshot() {
  // 1. Try Supabase first so everyone gets the latest synced export
  try {
    const { data, error } = await supabase
      .from("challenge_snapshots")
      .select("payload, aliases, updated_at")
      .eq("id", "latest")
      .maybeSingle();

    if (!error && data?.payload) {
      return {
        data: data.payload,
        aliases: { ...defaultAliases, ...(data.aliases || {}) },
        bookPageCounts: {
          ...defaultBookPageCounts,
          ...(data.payload?.meta?.bookPageCounts || {}),
        },
        source: "supabase",
        updatedAt: data.updated_at,
      };
    }
  } catch {
    // fall through to local / bundled
  }

  // 2. Check local browser override (useful right after admin upload if DB table not created yet)
  try {
    const localRaw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (parsed?.payload) {
        return {
          data: parsed.payload,
          aliases: { ...defaultAliases, ...(parsed.aliases || {}) },
          bookPageCounts: {
            ...defaultBookPageCounts,
            ...(parsed.payload?.meta?.bookPageCounts || {}),
          },
          source: "local",
          updatedAt: parsed.updatedAt || null,
        };
      }
    }
  } catch {
    // fall through
  }

  // 3. Fallback to bundled snapshot parsed from chat.md (lazy-loaded)
  const { default: bundledChallengeData } = await import(
    "../data/challengeData.json"
  );
  return {
    data: bundledChallengeData,
    aliases: loadLocalAliases(),
    bookPageCounts: loadLocalBookPageCounts(),
    source: "bundled",
    updatedAt: bundledChallengeData?.meta?.generatedAt || null,
  };
}

export async function saveChallengeSnapshot(
  payload,
  aliases = {},
  bookPageCounts = {},
) {
  const now = new Date().toISOString();
  saveLocalAliases(aliases);
  saveLocalBookPageCounts(bookPageCounts);

  const enrichedPayload = {
    ...payload,
    meta: {
      ...(payload.meta || {}),
      bookPageCounts,
    },
  };

  try {
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        payload: enrichedPayload,
        aliases,
        updatedAt: now,
      }),
    );
  } catch {
    // ignore storage limits
  }

  try {
    const { error } = await supabase.from("challenge_snapshots").upsert(
      {
        id: "latest",
        payload: enrichedPayload,
        aliases,
        updated_at: now,
      },
      { onConflict: "id" },
    );

    if (error) {
      const missingTable =
        /relation .*challenge_snapshots.* does not exist|could not find the table/i.test(
          error.message || "",
        );
      return {
        ok: false,
        savedLocally: true,
        missingTable,
        error: error.message,
      };
    }

    return { ok: true, savedLocally: true, missingTable: false, error: null };
  } catch (err) {
    return {
      ok: false,
      savedLocally: true,
      missingTable: false,
      error: err?.message || "Unknown Supabase error",
    };
  }
}
