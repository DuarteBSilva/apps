# Quick Stop — Marcador de pontos (PWA)

App instalável no telemóvel para registar as pontuações do Quick Stop.
Funciona offline; os dados ficam guardados no próprio dispositivo.

## Regras implementadas
- Os pontos de cada ronda somam-se ao total de cada jogador.
- Os pontos da ronda podem ser editados à vontade **até carregar em "Submeter ronda"**; depois a ronda fica bloqueada.
- Quando alguém chega ao limite (40 por omissão) o jogo termina: **quem chega aos 40 perde, ganha quem tem menos pontos** (empates suportados).

## Funcionalidades
- Jogadores guardados para reutilizar (sugestões com um toque) e "grupos recentes".
- Jogos em curso ficam pendentes (incluindo o rascunho da ronda) e podem ser continuados mais tarde.
- Histórico com "Jogar de novo" e "Revanche" num toque.
- Barra de progresso até aos 40, aviso de quem vai rebentar nesta ronda.
- Estatísticas por jogador (jogos, vitórias, derrotas, média por ronda).
- Exportar / importar cópia de segurança (JSON).
- Limite configurável, ecrã sempre ligado durante o jogo, modo escuro automático.

## Correr localmente
```bash
python -m http.server 8137
# abrir http://localhost:8137
```
(Não funciona a abrir o `index.html` diretamente — os módulos JS e o service worker precisam de http.)

## Publicação (GitHub Pages)
A app é publicada na subpasta `quickstop/` do repositório público **outsystems-web-dev-estudo**
(o mesmo da app de preparação OutSystems):

**https://duartebsilva.github.io/outsystems-web-dev-estudo/quickstop/**

Para publicar uma atualização:
1. Aumentar `CACHE` em `sw.js` (ex.: `quickstop-v1` → `quickstop-v2`) — sem isto os telemóveis continuam com a versão antiga.
2. Correr `.\publicar.ps1 "descrição da alteração"` (copia para o clone local do repositório, faz commit e push).
3. A app instalada mostra "Nova versão disponível → Atualizar".

Instalar no telemóvel: abrir o endereço acima e
- **Android (Chrome):** menu ⋮ → *Instalar app* / *Adicionar ao ecrã principal*.
- **iPhone (Safari):** Partilhar → *Adicionar ao ecrã principal*.

Organização do repositório: raiz = página inicial com links, `outsystems/` = app de preparação OutSystems,
`quickstop/` = esta app. Os âmbitos (scope) são pastas irmãs, por isso uma app nunca abre dentro da outra.
Como partilham o domínio: o service worker só apaga caches `quickstop-*` e os dados usam a chave `quickstop.v1`.

## Estrutura
| Ficheiro | Função |
|---|---|
| `index.html` | Página única |
| `css/styles.css` | Estilos (mobile-first, claro/escuro) |
| `js/game.js` | Regras puras (totais, fim de jogo, classificação, estatísticas) |
| `js/store.js` | Persistência em `localStorage` (`quickstop.v1`) |
| `js/ui.js` | Ecrãs e interação |
| `js/app.js` | Arranque, service worker, wake lock |
| `sw.js` | Cache offline |
| `manifest.webmanifest` | Metadados de instalação |
| `publicar.ps1` | Publica no GitHub Pages |
