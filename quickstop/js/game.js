// Regras puras do Quick Stop (sem acesso a DOM nem a armazenamento).
// Pontos são penalizações: quem chega ao limite perde, ganha quem tem menos.

export const DEFAULT_LIMIT = 40;

/** Converte qualquer entrada num inteiro >= 0 (vazio/ inválido -> 0). */
export function toPoints(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Totais das rondas submetidas: { [playerId]: total } */
export function totals(game) {
  const t = {};
  for (const p of game.players) t[p.id] = 0;
  for (const r of game.rounds) {
    for (const p of game.players) t[p.id] += toPoints(r.scores[p.id]);
  }
  return t;
}

/** Totais previstos se a ronda em rascunho fosse submetida agora. */
export function projectedTotals(game) {
  const t = totals(game);
  for (const p of game.players) t[p.id] += toPoints(game.draft?.[p.id]);
  return t;
}

/**
 * Resultado para um conjunto de totais, ou null se ninguém chegou ao limite.
 * loserIds: quem tem o total mais alto (>= limite). winnerIds: total mais baixo.
 */
export function resultFor(game, t) {
  const values = game.players.map((p) => t[p.id]);
  const max = Math.max(...values);
  if (max < game.limit) return null;
  const min = Math.min(...values);
  return {
    loserIds: game.players.filter((p) => t[p.id] === max).map((p) => p.id),
    winnerIds: game.players.filter((p) => t[p.id] === min).map((p) => p.id),
  };
}

/** Classificação (menos pontos primeiro). Empates partilham a posição. */
export function standings(game, t = totals(game)) {
  const rows = game.players
    .map((p) => ({ ...p, total: t[p.id] }))
    .sort((a, b) => a.total - b.total);
  let pos = 0;
  let prev = null;
  rows.forEach((r, i) => {
    if (r.total !== prev) pos = i + 1;
    r.position = pos;
    prev = r.total;
  });
  return rows;
}

/** Estatísticas agregadas por jogador (id do registo de jogadores). */
export function playerStats(games, knownPlayers) {
  const stats = new Map();
  const get = (id, name) => {
    if (!stats.has(id)) {
      stats.set(id, { id, name, games: 0, finished: 0, wins: 0, losses: 0, rounds: 0, points: 0 });
    }
    return stats.get(id);
  };
  for (const g of games) {
    for (const p of g.players) {
      const s = get(p.id, p.name);
      s.games += 1;
      for (const r of g.rounds) {
        s.rounds += 1;
        s.points += toPoints(r.scores[p.id]);
      }
      if (g.status === "finished" && g.result) {
        s.finished += 1;
        if (g.result.winnerIds.includes(p.id)) s.wins += 1;
        if (g.result.loserIds.includes(p.id)) s.losses += 1;
      }
    }
  }
  // Usar o nome atual do registo, se existir.
  for (const kp of knownPlayers) if (stats.has(kp.id)) stats.get(kp.id).name = kp.name;
  return [...stats.values()]
    .map((s) => ({ ...s, avg: s.rounds ? s.points / s.rounds : 0 }))
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.games - a.games || a.name.localeCompare(b.name));
}
