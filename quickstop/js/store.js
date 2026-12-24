// Persistência local (localStorage). Os dados vivem apenas neste dispositivo.
import { DEFAULT_LIMIT, toPoints, totals, resultFor } from "./game.js";

const KEY = "quickstop.v1";
const VERSION = 1;

function emptyState() {
  return { version: VERSION, settings: { defaultLimit: DEFAULT_LIMIT }, players: [], games: [] };
}

function normalize(data) {
  const s = emptyState();
  if (!data || typeof data !== "object") return s;
  s.settings = { ...s.settings, ...(data.settings || {}) };
  s.players = Array.isArray(data.players) ? data.players : [];
  s.games = Array.isArray(data.games) ? data.games : [];
  for (const g of s.games) {
    g.rounds ||= [];
    g.draft ||= {};
    g.limit ||= DEFAULT_LIMIT;
  }
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : emptyState();
  } catch {
    return emptyState();
  }
}

let state = load();
const listeners = new Set();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error("[QuickStop] Falha ao gravar", e);
  }
}

function commit() {
  save();
  for (const fn of listeners) fn(state);
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const getState = () => state;
export const getGame = (id) => state.games.find((g) => g.id === id) || null;

export function activeGames() {
  return state.games.filter((g) => g.status === "active").sort((a, b) => b.updatedAt - a.updatedAt);
}

export function finishedGames() {
  return state.games.filter((g) => g.status === "finished").sort((a, b) => b.finishedAt - a.finishedAt);
}

/** Jogadores conhecidos, mais recentes primeiro. */
export function knownPlayers() {
  return [...state.players].sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0) || a.name.localeCompare(b.name));
}

export function findPlayerByName(name) {
  const key = name.trim().toLocaleLowerCase("pt");
  return state.players.find((p) => p.name.toLocaleLowerCase("pt") === key) || null;
}

/** Devolve o jogador do registo com este nome, criando-o se não existir. */
function ensurePlayer(name, id) {
  let p = (id && state.players.find((x) => x.id === id)) || findPlayerByName(name);
  if (!p) {
    p = { id: uid(), name: name.trim(), lastUsedAt: 0, timesPlayed: 0 };
    state.players.push(p);
  }
  return p;
}

/** entries: [{ id?, name }] */
export function createGame(entries, limit) {
  const now = Date.now();
  const players = entries.map((e) => {
    const p = ensurePlayer(e.name, e.id);
    p.lastUsedAt = now;
    p.timesPlayed = (p.timesPlayed || 0) + 1;
    return { id: p.id, name: p.name };
  });
  const game = {
    id: uid(),
    createdAt: now,
    updatedAt: now,
    finishedAt: null,
    status: "active",
    limit: toPoints(limit) || state.settings.defaultLimit || DEFAULT_LIMIT,
    players,
    rounds: [],
    draft: {},
    result: null,
  };
  state.games.push(game);
  commit();
  return game;
}

/** Atualiza o rascunho da ronda em curso (só jogos ativos). Não notifica para não re-renderizar inputs. */
export function setDraft(gameId, playerId, value) {
  const g = getGame(gameId);
  if (!g || g.status !== "active") return;
  const v = value === "" || value == null ? "" : toPoints(value);
  if (v === "" ) delete g.draft[playerId];
  else g.draft[playerId] = v;
  g.updatedAt = Date.now();
  save();
}

export function clearDraft(gameId) {
  const g = getGame(gameId);
  if (!g || g.status !== "active") return;
  g.draft = {};
  g.updatedAt = Date.now();
  commit();
}

/** Fecha a ronda em curso. A partir daqui é imutável. Devolve o jogo. */
export function submitRound(gameId) {
  const g = getGame(gameId);
  if (!g || g.status !== "active") return g;
  const scores = {};
  for (const p of g.players) scores[p.id] = toPoints(g.draft[p.id]);
  const now = Date.now();
  g.rounds.push(Object.freeze({ n: g.rounds.length + 1, scores: Object.freeze(scores), submittedAt: now }));
  g.draft = {};
  g.updatedAt = now;
  const result = resultFor(g, totals(g));
  if (result) {
    g.status = "finished";
    g.finishedAt = now;
    g.result = result;
  }
  commit();
  return g;
}

export function deleteGame(gameId) {
  state.games = state.games.filter((g) => g.id !== gameId);
  commit();
}

export function forgetPlayer(playerId) {
  state.players = state.players.filter((p) => p.id !== playerId);
  commit();
}

export function setDefaultLimit(limit) {
  const v = toPoints(limit);
  if (v > 0) {
    state.settings.defaultLimit = v;
    commit();
  }
}

export function exportJSON() {
  return JSON.stringify({ app: "quickstop", exportedAt: new Date().toISOString(), ...state }, null, 2);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.games) || !Array.isArray(data.players)) {
    throw new Error("Ficheiro inválido");
  }
  state = normalize(data);
  commit();
}

export function resetAll() {
  state = emptyState();
  commit();
}
