// Vistas e interação. Router por hash: #/, #/novo[/<jogoId>], #/jogo/<id>, #/historico, #/stats, #/definicoes
import * as S from "./store.js";
import { totals, projectedTotals, resultFor, standings, playerStats, toPoints } from "./game.js";

const $app = document.getElementById("app");

// ---------- utilitários ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dateFmt = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtDate = (ts) => (ts ? dateFmt.format(ts) : "");
const names = (players) => players.map((p) => p.name).join(", ");
const listFmt = new Intl.ListFormat("pt-PT", { type: "conjunction" });
const namesOf = (g, ids) => listFmt.format(g.players.filter((p) => ids.includes(p.id)).map((p) => p.name));
const loses = (ids) => (ids.length > 1 ? "perdem" : "perde");
const lower = (s) => s.trim().toLocaleLowerCase("pt");

function level(total, limit) {
  const r = total / limit;
  if (r >= 1) return "over";
  if (r >= 0.9) return "danger";
  if (r >= 0.75) return "warn";
  return "ok";
}

const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  up: '<path d="M18 15l-6-6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
  home: '<path d="M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 3"/>',
  chart: '<path d="M3 21h18M6 17v-5M11 17V7M16 17v-8M21 17V4"/>',
  gear: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a7 7 0 0 1 4 7"/>',
};
const icon = (n) =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

// ---------- diálogo e toast ----------
export function confirmDialog({ title, body = "", okText = "OK", cancelText = "Cancelar", danger = false }) {
  const dlg = document.getElementById("dlg");
  dlg.innerHTML = `<form method="dialog" class="dlg">
      <h2>${esc(title)}</h2>
      <div class="dlg-body">${body}</div>
      <div class="dlg-actions">
        <button class="btn ghost" value="cancel">${esc(cancelText)}</button>
        <button class="btn ${danger ? "danger" : "primary"}" value="ok">${esc(okText)}</button>
      </div>
    </form>`;
  dlg.returnValue = "";
  return new Promise((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), { once: true });
    dlg.showModal();
  });
}

let toastTimer;
export function toast(msg, action) {
  const el = document.getElementById("toast");
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ""}`;
  if (action) {
    el.querySelector("button").onclick = () => {
      el.classList.remove("show");
      action.onClick();
    };
  }
  el.classList.add("show");
  clearTimeout(toastTimer);
  if (!action?.sticky) toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

// ---------- estado da vista ----------
let newGame = null; // { key, players: [{ id?, name }], limit }
let currentGameId = null;
let lastHash = null;
let focusAfterRender = null;

// ---------- componentes ----------
function navBar(current) {
  const tab = (href, ic, label, key) =>
    `<a href="${href}" class="tab ${current === key ? "active" : ""}" ${current === key ? 'aria-current="page"' : ""}>${icon(ic)}<span>${label}</span></a>`;
  return `<nav class="tabbar">
    ${tab("#/", "home", "Início", "home")}
    ${tab("#/historico", "history", "Histórico", "historico")}
    ${tab("#/stats", "chart", "Estatísticas", "stats")}
    ${tab("#/definicoes", "gear", "Definições", "definicoes")}
  </nav>`;
}

function gameCard(g, { actions = false } = {}) {
  const t = totals(g);
  const draftCount = Object.keys(g.draft || {}).length;
  const meta =
    g.status === "active"
      ? `Ronda ${g.rounds.length + 1}${draftCount ? ' · <span class="badge">rascunho</span>' : ""} · ${fmtDate(g.updatedAt)}`
      : `${g.rounds.length} rondas · ${fmtDate(g.finishedAt)}`;
  const chips = standings(g, t)
    .map((p) => {
      let cls = level(p.total, g.limit);
      if (g.result?.winnerIds.includes(p.id)) cls = "win";
      else if (g.result?.loserIds.includes(p.id)) cls = "lose";
      return `<span class="score-chip ${cls}">${esc(p.name)} <b>${p.total}</b></span>`;
    })
    .join("");
  return `<article class="card game-card">
      <a class="card-main" href="#/jogo/${g.id}">
        <div class="card-head">
          <span class="status ${g.status}">${g.status === "active" ? "Em curso" : "Terminado"}</span>
          <span class="muted small">${meta}</span>
        </div>
        <div class="score-chips">${chips}</div>
      </a>
      ${
        actions
          ? `<div class="card-actions">
              ${
                g.status === "active"
                  ? `<a class="btn small" href="#/jogo/${g.id}">${icon("play")} Continuar</a>`
                  : `<a class="btn small" href="#/novo/${g.id}">${icon("repeat")} Jogar de novo</a>`
              }
              <button class="icon-btn danger" data-action="delete-game" data-id="${g.id}" aria-label="Apagar jogo">${icon("trash")}</button>
            </div>`
          : ""
      }
    </article>`;
}

function roundsTable(g, title = "Rondas submetidas") {
  if (!g.rounds.length) return "";
  const t = totals(g);
  const head = g.players.map((p) => `<th>${esc(p.name)}</th>`).join("");
  const body = g.rounds
    .map((r) => `<tr><td class="muted">${r.n}</td>${g.players.map((p) => `<td>${toPoints(r.scores[p.id])}</td>`).join("")}</tr>`)
    .join("");
  const foot = g.players.map((p) => `<th class="${level(t[p.id], g.limit)}">${t[p.id]}</th>`).join("");
  return `<h2 class="section-title">${icon("lock")} ${title}</h2>
    <div class="table-wrap"><table class="rounds">
      <thead><tr><th>#</th>${head}</tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><th>Total</th>${foot}</tr></tfoot>
    </table></div>`;
}

// ---------- vistas ----------
function viewHome() {
  const active = S.activeGames();
  const finished = S.finishedGames();
  const last = S.getState().games.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const body = `
    <a class="btn primary big block" href="#/novo">${icon("plus")} Novo jogo</a>
    ${
      last
        ? `<a class="btn ghost block" href="#/novo/${last.id}">${icon("repeat")} <span class="ellipsis">Mesmos jogadores: ${esc(names(last.players))}</span></a>`
        : ""
    }
    <h2 class="section-title">Jogos em curso</h2>
    ${active.length ? `<div class="cards">${active.map((g) => gameCard(g)).join("")}</div>` : `<p class="empty">Sem jogos em curso.</p>`}
    ${
      finished.length
        ? `<h2 class="section-title">Últimos jogos</h2>
           <div class="cards">${finished.slice(0, 3).map((g) => gameCard(g)).join("")}</div>
           <a class="link-more" href="#/historico">Ver histórico completo</a>`
        : ""
    }
    ${
      !active.length && !finished.length
        ? `<div class="intro card">
             <p><b>Como funciona</b></p>
             <ol>
               <li>Cria um jogo e adiciona os jogadores.</li>
               <li>Em cada ronda, escreve os pontos de cada um. Podes corrigir à vontade.</li>
               <li>Carrega em <b>Submeter ronda</b> — a partir daí essa ronda fica bloqueada.</li>
               <li>Quem chegar aos 40 pontos perde. Ganha quem tiver menos.</li>
             </ol>
           </div>`
        : ""
    }`;
  return { title: "Quick Stop", body, nav: "home", logo: true };
}

function recentGroups(max = 5) {
  const seen = new Set();
  const out = [];
  for (const g of S.getState().games.slice().sort((a, b) => b.updatedAt - a.updatedAt)) {
    const key = g.players.map((p) => p.id).sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(g);
    if (out.length >= max) break;
  }
  return out;
}

function currentName(p) {
  return S.getState().players.find((x) => x.id === p.id)?.name || p.name;
}

function playersFromGame(g) {
  return g.players.map((p) => ({ id: p.id, name: currentName(p) }));
}

function viewNewGame(fromId) {
  if (!newGame || newGame.key !== location.hash) {
    const from = fromId && S.getGame(fromId);
    newGame = {
      key: location.hash,
      players: from ? playersFromGame(from) : [],
      limit: from ? from.limit : S.getState().settings.defaultLimit,
    };
  }
  const sel = newGame.players;
  const selIds = new Set(sel.map((p) => p.id).filter(Boolean));
  const selNames = new Set(sel.map((p) => lower(p.name)));
  const known = S.knownPlayers().filter((p) => !selIds.has(p.id) && !selNames.has(lower(p.name)));
  const groups = recentGroups(5);

  const list = sel
    .map(
      (p, i) => `<li>
        <span class="num">${i + 1}</span>
        <span class="name">${esc(p.name)}</span>
        <button class="icon-btn" data-action="move" data-i="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">${icon("up")}</button>
        <button class="icon-btn" data-action="move" data-i="${i}" data-d="1" ${i === sel.length - 1 ? "disabled" : ""} aria-label="Descer">${icon("down")}</button>
        <button class="icon-btn" data-action="remove-sel" data-i="${i}" aria-label="Remover ${esc(p.name)}">${icon("x")}</button>
      </li>`
    )
    .join("");

  const body = `
    <form class="add-row" data-form="add-player" autocomplete="off">
      <input id="new-name" name="name" type="text" placeholder="Nome do jogador" autocapitalize="words" enterkeyhint="done" maxlength="24" aria-label="Nome do jogador">
      <button class="btn primary" type="submit" aria-label="Adicionar jogador">${icon("plus")}</button>
    </form>

    ${sel.length ? `<ol class="selected-list">${list}</ol>` : `<p class="empty">Adiciona pelo menos 2 jogadores.</p>`}
    ${sel.length > 1 ? `<button class="btn ghost small" data-action="shuffle">${icon("shuffle")} Baralhar ordem</button>` : ""}

    ${
      known.length
        ? `<h2 class="section-title">Jogadores anteriores</h2>
           <div class="chips">${known.map((p) => `<button class="chip" data-action="add-known" data-id="${p.id}">${icon("plus")} ${esc(p.name)}</button>`).join("")}</div>`
        : ""
    }
    ${
      groups.length
        ? `<h2 class="section-title">Grupos recentes</h2>
           <div class="group-list">${groups
             .map(
               (g) => `<button class="group-btn" data-action="use-group" data-id="${g.id}">
                  ${icon("users")}<span class="ellipsis">${esc(names(playersFromGame(g)))}</span><small class="muted">${fmtDate(g.updatedAt)}</small>
                </button>`
             )
             .join("")}</div>`
        : ""
    }

    <h2 class="section-title">Limite de pontos</h2>
    <div class="limit-row">
      <input type="text" inputmode="numeric" pattern="[0-9]*" data-field="limit" value="${newGame.limit}" aria-label="Limite de pontos">
      <span class="muted small">Quem chegar a este valor perde.</span>
    </div>`;

  const footer = `<button class="btn primary block" data-action="start" ${sel.length < 2 ? "disabled" : ""}>
      ${icon("play")} Começar jogo${sel.length ? ` · ${sel.length} ${sel.length === 1 ? "jogador" : "jogadores"}` : ""}
    </button>`;
  return { title: "Novo jogo", back: "#/", body, footer };
}

function viewGame(g) {
  if (g.status === "finished") return viewResult(g);
  const t = totals(g);
  const roundN = g.rounds.length + 1;
  const n = g.players.length;
  const rows = g.players
    .map((p, i) => {
      const d = g.draft[p.id];
      return `<li class="prow" data-pid="${p.id}">
        <div class="prow-head">
          <span class="pname">${esc(p.name)}</span>
          <span class="pleft small" data-left></span>
          <span class="ptotal"><b>${t[p.id]}</b><span class="proj" data-preview></span></span>
        </div>
        <div class="bar"><span class="bar-cur" data-bar></span><span class="bar-proj" data-bar-proj></span></div>
        <div class="pctrl">
          <button class="qbtn" data-action="set" data-v="0" aria-label="Zero pontos para ${esc(p.name)}">0</button>
          <button class="sbtn" data-action="step" data-v="-1" aria-label="Menos 1 para ${esc(p.name)}">${icon("minus")}</button>
          <input class="pinput" data-draft="${p.id}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3"
            enterkeyhint="${i === n - 1 ? "done" : "next"}" placeholder="–" value="${d ?? ""}" aria-label="Pontos de ${esc(p.name)} nesta ronda">
          <button class="sbtn" data-action="step" data-v="1" aria-label="Mais 1 para ${esc(p.name)}">${icon("plus")}</button>
          <button class="qbtn" data-action="step" data-v="5" aria-label="Mais 5 para ${esc(p.name)}">+5</button>
        </div>
      </li>`;
    })
    .join("");

  const body = `
    <div class="round-head">
      <span class="round-label">Ronda ${roundN}</span>
      <span class="muted small">Limite ${g.limit} pts · editável até submeter</span>
    </div>
    <ul class="prows">${rows}</ul>
    <div class="alert" data-warn hidden></div>
    ${roundsTable(g)}`;

  const footer = `
    <button class="btn ghost" data-action="clear-draft">Limpar</button>
    <button class="btn primary grow" data-action="submit-round">${icon("lock")} Submeter ronda ${roundN}</button>`;

  const actions = `<button class="icon-btn" data-action="delete-game" data-id="${g.id}" aria-label="Apagar jogo">${icon("trash")}</button>`;
  return { title: "Jogo em curso", back: "#/", body, footer, actions, after: () => refreshGame(g) };
}

function refreshGame(g) {
  const t = totals(g);
  const pt = projectedTotals(g);
  for (const p of g.players) {
    const row = $app.querySelector(`.prow[data-pid="${p.id}"]`);
    if (!row) continue;
    const d = toPoints(g.draft[p.id]);
    const cur = Math.min(100, (t[p.id] / g.limit) * 100);
    const proj = Math.min(100, (pt[p.id] / g.limit) * 100);
    row.querySelector("[data-preview]").textContent = d ? ` → ${pt[p.id]}` : "";
    row.querySelector("[data-bar]").style.width = `${cur}%`;
    const pb = row.querySelector("[data-bar-proj]");
    pb.style.left = `${cur}%`;
    pb.style.width = `${Math.max(0, proj - cur)}%`;
    row.dataset.level = level(pt[p.id], g.limit);
    row.classList.toggle("has-draft", p.id in g.draft);
    const left = g.limit - pt[p.id];
    row.querySelector("[data-left]").textContent = left > 0 ? `faltam ${left}` : `chega aos ${g.limit}!`;
  }
  const res = resultFor(g, pt);
  const warn = $app.querySelector("[data-warn]");
  if (res) {
    warn.hidden = false;
    warn.innerHTML = `${icon("alert")}<span>Com esta ronda o jogo termina: <b>${esc(namesOf(g, res.loserIds))}</b> ${loses(res.loserIds)}.</span>`;
  } else {
    warn.hidden = true;
  }
}

function viewResult(g) {
  const t = totals(g);
  const st = standings(g, t);
  const { winnerIds, loserIds } = g.result;
  const minT = Math.min(...Object.values(t));
  const maxT = Math.max(...Object.values(t));
  const list = st
    .map((p) => {
      const cls = winnerIds.includes(p.id) ? "win" : loserIds.includes(p.id) ? "lose" : "";
      const pct = Math.min(100, (p.total / g.limit) * 100);
      return `<li class="${cls}">
        <span class="pos">${p.position}º</span>
        <span class="name">${esc(p.name)}</span>
        <span class="bar small"><span class="bar-cur" style="width:${pct}%"></span></span>
        <b>${p.total}</b>
      </li>`;
    })
    .join("");
  const body = `
    <section class="result-hero">
      <div class="hero-emoji" aria-hidden="true">🏆</div>
      <p class="hero-label">${winnerIds.length > 1 ? "Vencedores" : "Vencedor"}</p>
      <p class="hero-name">${esc(namesOf(g, winnerIds))}</p>
      <p class="muted">${minT} pontos · ${g.rounds.length} rondas</p>
      <p class="loser-line">💥 ${esc(namesOf(g, loserIds))} ${loserIds.length > 1 ? "chegaram" : "chegou"} a ${maxT} pontos</p>
    </section>
    <ol class="standings">${list}</ol>
    <div class="stack">
      <button class="btn primary block" data-action="rematch" data-id="${g.id}">${icon("repeat")} Revanche (mesmos jogadores)</button>
      <a class="btn ghost block" href="#/novo/${g.id}">${icon("users")} Mudar jogadores</a>
    </div>
    ${roundsTable(g, "Rondas")}
    <p class="muted small center">Jogo de ${fmtDate(g.createdAt)} · terminado ${fmtDate(g.finishedAt)}</p>`;
  const actions = `<button class="icon-btn" data-action="delete-game" data-id="${g.id}" aria-label="Apagar jogo">${icon("trash")}</button>`;
  return { title: "Resultado", back: "#/", body, actions };
}

function viewHistory() {
  const active = S.activeGames();
  const finished = S.finishedGames();
  const body = `
    ${active.length ? `<h2 class="section-title">Em curso</h2><div class="cards">${active.map((g) => gameCard(g, { actions: true })).join("")}</div>` : ""}
    <h2 class="section-title">Terminados</h2>
    ${
      finished.length
        ? `<div class="cards">${finished.map((g) => gameCard(g, { actions: true })).join("")}</div>`
        : `<p class="empty">Ainda não há jogos terminados.</p>`
    }`;
  return { title: "Histórico", body, nav: "historico" };
}

function viewStats() {
  const st = S.getState();
  const stats = playerStats(st.games, st.players);
  const finished = st.games.filter((g) => g.status === "finished");
  const rounds = st.games.reduce((a, g) => a + g.rounds.length, 0);
  const body = stats.length
    ? `
    <div class="kpis">
      <div class="kpi"><b>${finished.length}</b><span>jogos terminados</span></div>
      <div class="kpi"><b>${rounds}</b><span>rondas jogadas</span></div>
      <div class="kpi"><b>${stats.length}</b><span>jogadores</span></div>
    </div>
    <div class="table-wrap"><table class="stats">
      <thead><tr><th>Jogador</th><th title="Jogos">Jogos</th><th title="Vitórias">V</th><th title="Derrotas (chegou ao limite)">D</th><th title="Média de pontos por ronda">Média</th></tr></thead>
      <tbody>${stats
        .map(
          (s) => `<tr>
            <td class="name">${esc(s.name)}</td>
            <td>${s.games}</td>
            <td class="win">${s.wins}</td>
            <td class="lose">${s.losses}</td>
            <td>${s.avg.toFixed(1).replace(".", ",")}</td>
          </tr>`
        )
        .join("")}</tbody>
    </table></div>
    <p class="muted small">V = vitórias (menos pontos no fim). D = derrotas (chegou ao limite). Média = pontos por ronda.</p>`
    : `<p class="empty">As estatísticas aparecem depois do primeiro jogo.</p>`;
  return { title: "Estatísticas", body, nav: "stats" };
}

function viewSettings() {
  const st = S.getState();
  const known = S.knownPlayers();
  const body = `
    <section class="card pad">
      <h2 class="card-title">Limite por omissão</h2>
      <div class="limit-row">
        <input type="text" inputmode="numeric" pattern="[0-9]*" data-field="default-limit" value="${st.settings.defaultLimit}" aria-label="Limite por omissão">
        <span class="muted small">Usado ao criar jogos novos.</span>
      </div>
    </section>

    <section class="card pad">
      <h2 class="card-title">Cópia de segurança</h2>
      <p class="muted small">Os dados ficam guardados só neste dispositivo. Exporta para não os perderes ou para passar para outro telemóvel.</p>
      <div class="row-btns">
        <button class="btn" data-action="export">${icon("download")} Exportar</button>
        <label class="btn">${icon("upload")} Importar<input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
    </section>

    <section class="card pad">
      <h2 class="card-title">Jogadores guardados</h2>
      ${
        known.length
          ? `<ul class="plain-list">${known
              .map(
                (p) => `<li><span>${esc(p.name)}</span>
                  <button class="icon-btn" data-action="forget-player" data-id="${p.id}" aria-label="Esquecer ${esc(p.name)}">${icon("x")}</button></li>`
              )
              .join("")}</ul>
             <p class="muted small">Esquecer só remove das sugestões; o histórico mantém-se.</p>`
          : `<p class="muted small">Ainda não há jogadores.</p>`
      }
    </section>

    <section class="card pad">
      <h2 class="card-title">Zona perigosa</h2>
      <button class="btn danger" data-action="reset-all">${icon("trash")} Apagar todos os dados</button>
    </section>
    <p class="muted small center">Quick Stop · v${window.QS_VERSION || "1"}</p>`;
  return { title: "Definições", body, nav: "definicoes" };
}

// ---------- render ----------
export function render() {
  const [r, id] = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const hashChanged = location.hash !== lastHash;
  lastHash = location.hash;
  currentGameId = null;
  if (r !== "novo") newGame = null;

  let v;
  let activeGame = false;
  switch (r) {
    case undefined:
      v = viewHome();
      break;
    case "novo":
      v = viewNewGame(id);
      break;
    case "jogo": {
      const g = S.getGame(id);
      if (!g) return location.replace("#/");
      currentGameId = id;
      activeGame = g.status === "active";
      v = viewGame(g);
      break;
    }
    case "historico":
      v = viewHistory();
      break;
    case "stats":
      v = viewStats();
      break;
    case "definicoes":
      v = viewSettings();
      break;
    default:
      return location.replace("#/");
  }

  $app.dataset.bottom = v.footer ? "action" : v.nav ? "nav" : "none";
  $app.innerHTML = `
    <header class="topbar">
      ${
        v.back
          ? `<a class="icon-btn" href="${v.back}" aria-label="Voltar">${icon("back")}</a>`
          : `<img class="logo" src="./icons/icon.svg" alt="" width="32" height="32">`
      }
      <h1>${esc(v.title)}</h1>
      <div class="top-actions">${v.actions || ""}</div>
    </header>
    <main class="content">${v.body}</main>
    ${v.footer ? `<footer class="actionbar">${v.footer}</footer>` : ""}
    ${v.nav ? navBar(v.nav) : ""}`;

  document.title = v.title === "Quick Stop" ? "Quick Stop" : `${v.title} · Quick Stop`;
  v.after?.();
  if (hashChanged) window.scrollTo(0, 0);
  if (hashChanged && r === "novo" && !newGame.players.length) focusAfterRender = "#new-name";
  if (focusAfterRender) {
    $app.querySelector(focusAfterRender)?.focus();
    focusAfterRender = null;
  }
  window.dispatchEvent(new CustomEvent("qs:screen", { detail: { activeGame } }));
}

// ---------- ações ----------
function draftInputChanged(input) {
  const g = S.getGame(currentGameId);
  if (!g) return;
  S.setDraft(g.id, input.dataset.draft, input.value);
  refreshGame(g);
}

async function submitRoundFlow() {
  const g = S.getGame(currentGameId);
  if (!g || g.status !== "active") return;
  const pt = projectedTotals(g);
  const missing = g.players.filter((p) => !(p.id in g.draft));
  const res = resultFor(g, pt);
  const rows = g.players
    .map(
      (p) => `<tr>
        <td>${esc(p.name)}</td>
        <td class="num">${p.id in g.draft ? `+${toPoints(g.draft[p.id])}` : '<span class="muted">0</span>'}</td>
        <td class="num"><b class="${level(pt[p.id], g.limit)}">${pt[p.id]}</b></td>
      </tr>`
    )
    .join("");
  const body = `
    <table class="mini"><thead><tr><th>Jogador</th><th class="num">Ronda</th><th class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>
    ${missing.length ? `<p class="note">Sem pontos: <b>${esc(names(missing))}</b> — conta como 0.</p>` : ""}
    ${res ? `<p class="note danger">Esta ronda termina o jogo: ${esc(namesOf(g, res.loserIds))} ${loses(res.loserIds)}.</p>` : ""}
    <p class="note muted">Depois de submeter, a ronda deixa de poder ser editada.</p>`;
  const ok = await confirmDialog({ title: `Submeter ronda ${g.rounds.length + 1}?`, body, okText: "Submeter" });
  if (!ok) return;
  const n = g.rounds.length + 1;
  const after = S.submitRound(g.id);
  navigator.vibrate?.(after.status === "finished" ? [60, 60, 120] : 30);
  lastHash = null; // forçar scroll ao topo
  render();
  if (after.status !== "finished") toast(`Ronda ${n} submetida`);
}

async function deleteGameFlow(id) {
  const g = S.getGame(id);
  if (!g) return;
  const ok = await confirmDialog({
    title: "Apagar este jogo?",
    body: `<p>${esc(names(g.players))} · ${g.rounds.length} rondas</p><p class="note muted">Esta ação não pode ser desfeita.</p>`,
    okText: "Apagar",
    danger: true,
  });
  if (!ok) return;
  S.deleteGame(id);
  toast("Jogo apagado");
  if (currentGameId === id) location.hash = "#/";
  else render();
}

function startGame() {
  if (!newGame || newGame.players.length < 2) return;
  const g = S.createGame(newGame.players, newGame.limit);
  newGame = null;
  location.hash = `#/jogo/${g.id}`;
}

function addPlayerByName(name) {
  name = name.trim().replace(/\s+/g, " ");
  if (!name) return;
  if (newGame.players.some((p) => lower(p.name) === lower(name))) {
    toast(`${name} já está na lista`);
    return;
  }
  const known = S.findPlayerByName(name);
  newGame.players.push(known ? { id: known.id, name: known.name } : { name });
}

async function exportData() {
  const json = S.exportJSON();
  const fname = `quickstop-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], fname, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Quick Stop — cópia de segurança" });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: fname });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const actions = {
  step(el) {
    const input = el.closest(".prow").querySelector("[data-draft]");
    input.value = Math.max(0, toPoints(input.value) + Number(el.dataset.v));
    draftInputChanged(input);
  },
  set(el) {
    const input = el.closest(".prow").querySelector("[data-draft]");
    input.value = el.dataset.v;
    draftInputChanged(input);
  },
  "submit-round": submitRoundFlow,
  async "clear-draft"() {
    const g = S.getGame(currentGameId);
    if (!g || !Object.keys(g.draft).length) return;
    const ok = await confirmDialog({ title: "Limpar os pontos desta ronda?", okText: "Limpar" });
    if (ok) {
      S.clearDraft(g.id);
      render();
    }
  },
  "delete-game": (el) => deleteGameFlow(el.dataset.id),
  rematch(el) {
    const g = S.getGame(el.dataset.id);
    if (!g) return;
    const ng = S.createGame(playersFromGame(g), g.limit);
    location.hash = `#/jogo/${ng.id}`;
  },
  start: startGame,
  "add-known"(el) {
    const p = S.getState().players.find((x) => x.id === el.dataset.id);
    if (p) newGame.players.push({ id: p.id, name: p.name });
    render();
  },
  "use-group"(el) {
    const g = S.getGame(el.dataset.id);
    if (g) newGame.players = playersFromGame(g);
    render();
  },
  move(el) {
    const i = Number(el.dataset.i);
    const j = i + Number(el.dataset.d);
    const arr = newGame.players;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    render();
  },
  "remove-sel"(el) {
    newGame.players.splice(Number(el.dataset.i), 1);
    render();
  },
  shuffle() {
    const arr = newGame.players;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    render();
  },
  export: exportData,
  async "forget-player"(el) {
    const p = S.getState().players.find((x) => x.id === el.dataset.id);
    if (!p) return;
    const ok = await confirmDialog({ title: `Esquecer ${p.name}?`, body: '<p class="note muted">Deixa de aparecer nas sugestões. O histórico não é alterado.</p>', okText: "Esquecer" });
    if (ok) {
      S.forgetPlayer(p.id);
      render();
    }
  },
  async "reset-all"() {
    const ok = await confirmDialog({
      title: "Apagar todos os dados?",
      body: '<p class="note danger">Jogos, histórico e jogadores serão apagados deste dispositivo. Considera exportar primeiro.</p>',
      okText: "Apagar tudo",
      danger: true,
    });
    if (ok) {
      S.resetAll();
      toast("Dados apagados");
      location.hash = "#/";
      render();
    }
  },
};

export function bindEvents() {
  $app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.action];
    if (fn) {
      e.preventDefault();
      fn(el, e);
    }
  });

  $app.addEventListener("input", (e) => {
    const el = e.target;
    if (el.matches("[data-draft]")) {
      const clean = el.value.replace(/\D/g, "").slice(0, 3);
      if (clean !== el.value) el.value = clean;
      draftInputChanged(el);
    } else if (el.matches('[data-field="limit"]') && newGame) {
      el.value = el.value.replace(/\D/g, "").slice(0, 4);
      newGame.limit = toPoints(el.value) || S.getState().settings.defaultLimit;
    }
  });

  $app.addEventListener("change", async (e) => {
    const el = e.target;
    if (el.matches('[data-field="default-limit"]')) {
      const v = toPoints(el.value);
      if (v > 0) {
        S.setDefaultLimit(v);
        toast(`Limite por omissão: ${v}`);
      } else {
        el.value = S.getState().settings.defaultLimit;
      }
    } else if (el.matches("[data-import]") && el.files?.[0]) {
      const text = await el.files[0].text();
      el.value = "";
      const ok = await confirmDialog({
        title: "Importar cópia de segurança?",
        body: '<p class="note danger">Os dados atuais deste dispositivo serão substituídos.</p>',
        okText: "Importar",
        danger: true,
      });
      if (!ok) return;
      try {
        S.importJSON(text);
        toast("Dados importados");
        render();
      } catch {
        toast("Ficheiro inválido");
      }
    }
  });

  $app.addEventListener("submit", (e) => {
    const form = e.target;
    if (form.dataset.form === "add-player") {
      e.preventDefault();
      addPlayerByName(form.elements.name.value);
      focusAfterRender = "#new-name";
      render();
    }
  });

  $app.addEventListener("focusin", (e) => {
    if (e.target.matches("[data-draft]")) e.target.select();
  });

  $app.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.matches("[data-draft]")) return;
    e.preventDefault();
    const inputs = [...$app.querySelectorAll("[data-draft]")];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus();
    else e.target.blur();
  });

  window.addEventListener("hashchange", render);
}
