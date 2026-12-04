import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const LOCAL_KEY = "mochi-maze-scores";
let client = null;

export const isOnline = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

async function getClient() {
  if (!isOnline()) return null;
  if (!client) {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return client;
}

function localLoad() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || []; } catch { return []; }
}
function localSave(list) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
}

/** Save one score. Returns the saved row ({id, nickname, score, stage}). */
export async function submitScore(nickname, score, stage) {
  const sb = await getClient();
  if (sb) {
    const { data, error } = await sb
      .from("scores")
      .insert({ nickname, score, stage })
      .select("id, nickname, score, stage")
      .single();
    if (error) throw error;
    return data;
  }
  const row = { id: `${Date.now()}-${Math.random()}`, nickname, score, stage };
  const list = localLoad();
  list.push(row);
  list.sort((a, b) => b.score - a.score);
  localSave(list.slice(0, 50));
  return row;
}

/** Top 10 scores, highest first. */
export async function topScores() {
  const sb = await getClient();
  if (sb) {
    const { data, error } = await sb
      .from("scores")
      .select("id, nickname, score, stage")
      .order("score", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(10);
    if (error) throw error;
    return data;
  }
  return localLoad().slice(0, 10);
}
