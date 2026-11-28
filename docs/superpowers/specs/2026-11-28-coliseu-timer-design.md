# ColiseuTCG Timer — Design (v1)

Data: 2026-11-28 · Status: aprovado pelo dono da loja ("pode seguir com todo o recomendado")

## 1. Intenção

A loja ColiseuTCG roda campeonatos de TCG (Magic, Pokémon, One Piece…) às vezes
simultâneos, e mostra o tempo das rodadas em 3 TVs. Hoje cada TV roda uma cópia
isolada do site `coliseu-timer.vercel.app` (React, estado no `localStorage` do
navegador, máx. 4 timers, sem sincronização). Cada TV precisa ser operada à mão.

Objetivo: **um programa Windows no notebook do balcão que controla todas as TVs
de um painel único**, com qualquer combinação de campeonatos × TVs.

Sucesso = o operador liga o notebook, o programa abre sozinho, as TVs já estão
no lugar e tudo (criar campeonato, iniciar, pausar, trocar rodada, confirmar
término) é feito no painel do notebook.

## 2. Objetivos, não-objetivos, anti-objetivos

Objetivos v1
- Painel central no notebook + uma janela em tela cheia por TV (HDMI, Windows em
  modo "Estender").
- Campeonatos (timers) independentes das TVs; cada TV tem 1–4 espaços; o mesmo
  campeonato pode aparecer em várias TVs/espaços (espelho sincronizado).
- Presets criados pelo usuário; rodadas com "Próxima rodada".
- Todas as funcionalidades do site atual (ver §4.6).

Não-objetivos v1 (arquitetura preparada, mas não implementado)
- Controle pelo celular / rede local.
- Histórico/relatório de campeonatos.
- Atualização automática (v1 = instalador `.exe` manual).
- Logos oficiais de jogos embutidos (o usuário envia as próprias imagens).

Anti-objetivos (seria falha mesmo "funcionando")
- Tempo divergindo entre TVs que mostram o mesmo campeonato.
- Perder o tempo de uma rodada porque o programa fechou/reiniciou.
- Uma TV desconectada (HDMI) parar ou atrapalhar os timers.
- Painel confuso: o operador precisa achar "pausar" e "confirmar término" em 1 s.

## 3. Restrições

- Windows 11, notebook do balcão (modelo ainda não informado — confirmar que
  tem 3 saídas de vídeo independentes; o programa funciona com quantas telas o
  Windows enxergar).
- Desenvolvimento feito em outro PC (2 monitores: 3440×1440 principal + 1080×1920
  vertical) → precisa de um **modo de teste** com TVs em janelas comuns.
- Interface 100% em português brasileiro. Identificadores de código em inglês.
- Offline: não depende de internet.
- Identidade visual do site atual: fundo `#050505`, vermelho Coliseu `#e10613`,
  texto `#f7f4ef`, fontes Bahnschrift / Arial Narrow / Segoe UI, logo
  `coliseutcg-logo.png`.

## 4. O que foi decidido (pelo usuário)

### 4.1 Entidades
- **Preset** (modelo, não regra): nome, cor, imagem opcional, duração da rodada,
  tempo extra (sim/não + limite), nº de rodadas, mensagem de fim, som de alarme,
  volume. Vem com 3 exemplos editáveis: MAGIC, POKEMON, ONE PIECE (só nome/cor).
- **Campeonato**: criado a partir de um preset (valores copiados e ajustáveis só
  para ele) ou do zero; tem rodada atual / total e o estado do timer. "Salvar
  como novo preset" guarda a variação.
- **TV**: nome livre (ex.: "TV Entrada"), tela física associada, layout (1, 2, 3
  ou 4 espaços), espaços → campeonato ou vazio, mensagem opcional, "tocar
  alarme nesta TV" (padrão: ligado).

### 4.2 Rodadas
"Rodada X de Y" no campeonato. Botão **Próxima rodada**: avança X e volta o
timer à duração do campeonato, pronto para iniciar.

### 4.3 TVs (o que aparece)
- Cada espaço: nome do campeonato (na cor dele), "RODADA 3 DE 5", tempo gigante,
  anel de progresso, status. No fim pisca em vermelho com a mensagem de fim.
- Faixa discreta: logo do Coliseu + hora atual (+ mensagem da TV, se houver).
- TV sem campeonato: tela de descanso com logo da loja e hora.

### 4.4 Painel do notebook
- Organizado **por TV**: miniaturas das TVs espelhando o conteúdo, com controles
  diretos.
- Lista de **campeonatos ativos** ao lado; arrastar um campeonato até um espaço
  de TV (alternativa por clique: escolher em lista).
- Botão **Pausar tudo** sempre visível.

```
┌─ TV Entrada ───┐ ┌─ TV Fundo ─────┐ ┌─ TV Lateral ───┐  [⏸ PAUSAR TUDO]
│  MAGIC R3/5    │ │  MAGIC R3/5    │ │ POKEMON │ OP   │
│   32:14  ⏸ +1  │ │  (espelho)     │ │  12:03  │ 08:55│
└────────────────┘ └────────────────┘ └─────────┴──────┘
Campeonatos: [MAGIC R3] [POKEMON R1] [ONE PIECE R2]  [+ Novo]
```

### 4.5 Som
- Alarme **sempre** toca no notebook; cada TV tem "tocar alarme nesta TV"
  (ligado por padrão), na saída de áudio escolhida para ela.
- Som por preset (embutidos + `.mp3` enviado pelo usuário) com volume próprio.
  Padrão = o som do site atual.

### 4.6 Herdado do site atual (manter tudo)
Duração h/m/s com atalhos 5/10/30/50 min; tempo extra negativo com limite
(atalhos +1/+3/+5/+10 min, padrão 5); Iniciar/Pausar; +30s/+1min/+5min (somar
tempo a um timer encerrado o reabre pausado); Reiniciar (confirma se rodando);
Remover (confirma); renomear (agora edição no próprio painel, sem `prompt`);
anel de progresso; estados Pronto / Em andamento / Pausado / Tempo extra /
Tempo extra (pausado) / Tempo encerrado; alarme em loop até "Confirmar término";
alarme nos primeiros 8 s do tempo extra; tela não apaga; recupera o estado.

### 4.7 Sistema
- Programa instalado (`.exe`), abre o painel na tela do notebook e as janelas das
  TVs em tela cheia automaticamente; lembra qual tela é qual TV.
- Botão **Identificar telas**: número gigante em cada tela física por alguns
  segundos.
- HDMI desconectou → timers seguem; janela volta sozinha quando a TV reconecta.
- Iniciar com o Windows: ligado por padrão, desligável.
- Recuperação total: ao reabrir, timers rodando continuam no tempo real.

## 5. Abordagens consideradas

| | Abordagem | Prós | Contras |
|---|---|---|---|
| **A (escolhida)** | Electron com estado central no processo principal; janelas recebem o estado via IPC | Simples, sem rede/porta/firewall; uma fonte de verdade; reaproveita a lógica do site | Celular no futuro exige adicionar um transporte (WebSocket) ao mesmo núcleo |
| B | Electron + servidor HTTP/WebSocket local | Celular quase de graça depois | Mais peças agora; firewall do Windows; paga hoje por algo adiado |
| C | Tauri | Instalador ~10 MB | Núcleo em Rust; multi-monitor/reconexão menos maduros; tamanho não importa aqui |

Descartado: página no Chrome (usuário escolheu programa instalado).

## 6. Arquitetura (decisões técnicas do construtor)

Stack: Electron 45 · electron-vite 6 · Vite 8 · React 19 · TypeScript ·
Vitest 5 (+ Testing Library) · electron-builder (NSIS).

```
src/
  shared/        domínio puro (sem Electron/DOM) — testado com Vitest
    timer.ts         máquina de estados do timer (portada do site atual)
    model.ts         tipos: AppState, Preset, Championship, Tv, Settings
    commands.ts      Command (união discriminada) + applyCommand(state, cmd, now)
    tick.ts          avança timers (running→finished) dado `now`
    persistence.ts   parse/validação/migração do JSON salvo + estado padrão
    format.ts        formatação mm:ss / hh:mm:ss, rótulos de status e rodada
    alarms.ts        quais campeonatos devem soar agora
    layout.ts        layouts de TV (1/2/3/4) e ajuste de espaços
    displays.ts      casar TV salva ↔ tela física
  main/          processo principal Electron
    store.ts         dono do estado: dispatch → applyCommand → salvar → broadcast
    windows.ts       janela do painel + janelas das TVs, posicionamento por tela
    media.ts         protocolo `coliseu-media://` para imagens/sons do usuário
    index.ts         ciclo de vida, single-instance, login item, powerSaveBlocker
  preload/       ponte segura (contextIsolation): dispatch, onState, utilidades
  renderer/      React
    panel/           painel do notebook
    tv/              tela da TV
    components/      TimerFace (anel+tempo), controles, diálogos
```

Fluxo de estado
- `store` (main) guarda `AppState` e é a única fonte de verdade. Renderers enviam
  `Command`s (`dispatch`), o main aplica `applyCommand(state, cmd, Date.now())`,
  salva e envia o novo estado a todas as janelas.
- Um intervalo de 250 ms no main roda `tick(state, now)`; só transmite quando algo
  muda de status (ex.: running → finished). Os números na tela são calculados em
  cada renderer a partir de `endAt` (`requestAnimationFrame`/250 ms) — por isso
  TVs espelhadas nunca divergem.
- Persistência: `state.json` em `app.getPath('userData')`, gravação atômica
  (tmp + rename) com debounce ~300 ms; ao abrir, `persistence.parse` valida,
  migra e chama `tick` com o `now` atual.
- Áudio: cada janela decide o que tocar com `alarms.ts`. Painel: todos os alarmes.
  TV: só campeonatos que estão nela e se `alarmOnTv`. Saída via
  `HTMLAudioElement.setSinkId(deviceId)` (dispositivo escolhido por TV/painel;
  padrão do Windows se vazio). Sons embutidos: o `.mp3` do site atual + bipes
  sintetizados (WebAudio). Sons/imagens enviados são copiados para
  `userData/media/` e servidos por `coliseu-media://`.
- Telas: `screen.getAllDisplays()`; cada TV guarda `displayId` + `displayLabel` +
  tamanho; casamento por id, depois por label+tamanho. Eventos `display-added/
  removed/metrics-changed` reposicionam/ocultam janelas. Painel na tela principal.
  "Modo de teste" (configuração): TVs abrem como janelas comuns redimensionáveis.
- `powerSaveBlocker('prevent-display-sleep')` enquanto o programa está aberto.
- `app.setLoginItemSettings({ openAtLogin })` conforme configuração.

## 7. Deixado para o construtor (calls do construtor)
- Rodada além do total: exibe "RODADA X" (sem "DE Y"); número editável.
- "Próxima rodada" com timer rodando pede confirmação.
- "Pausar tudo" vira "Retomar tudo" e retoma só os que ele pausou.
- Layout 3 = três colunas; 4 = grade 2×2; espaço vazio mostra logo discreto.
- Ao trocar layout para menos espaços, espaços excedentes são descartados.
- Remover campeonato o retira de todos os espaços das TVs.
- Primeira execução: cria uma TV por tela não-principal encontrada (no PC de
  desenvolvimento, 1); TVs podem ser adicionadas/removidas nas Configurações.
- Paleta de cores: 8 cores prontas + seletor livre.

## 8. Riscos / pendências
- Modelo do notebook (3 saídas independentes?) — pendente do usuário.
- Rótulos de dispositivos de áudio exigem permissão de mídia: conceder via
  `session.setPermissionCheckHandler` para a origem do app.
- IDs de telas podem mudar após reconexão no Windows → fallback por label+tamanho.
