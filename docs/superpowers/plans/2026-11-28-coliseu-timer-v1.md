# ColiseuTCG Timer v1 — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Programa Windows (Electron) que controla, de um painel no notebook do balcão, os timers de campeonatos exibidos em várias TVs HDMI.

**Architecture:** Estado único no processo principal (`AppState`), alterado só por `Command`s puros (`applyCommand`) e enviado por IPC a todas as janelas (painel + uma por TV). Os números na tela são derivados de `endAt` em cada janela, então TVs espelhadas nunca divergem. Domínio em `src/shared` sem Electron/DOM, coberto por Vitest.

**Tech Stack:** Electron 45 · electron-vite 6 · Vite 8 · React 19 · TypeScript 6 · Vitest 5 + @testing-library/react + jsdom · electron-builder 26 (NSIS).

**Spec:** `docs/superpowers/specs/2026-11-28-coliseu-timer-design.md`

## Global Constraints

- Toda a interface em português brasileiro, com acentuação correta. Identificadores de código em inglês.
- Offline: nenhuma chamada de rede.
- Cores base: fundo `#050505`, elevado `#141414`, linha `#303030`, vermelho Coliseu `#e10613`, texto `#f7f4ef`, aço `#9c9c9c`, tempo extra `#ff9800`/`#ffb74d`.
- Fontes: números `Bahnschrift, 'Arial Narrow', sans-serif`; títulos `'Arial Narrow', 'Bahnschrift Condensed', sans-serif`; texto `'Segoe UI', Arial, sans-serif`.
- Paleta de 8 cores: Vermelho Coliseu `#e10613`, Azul Místico `#2563eb`, Verde Esmeralda `#059669`, Dourado Âmbar `#d97706`, Roxo Arcano `#7c3aed`, Ciano `#0891b2`, Rosa `#db2777`, Laranja `#ea580c` (+ seletor livre).
- Rótulos de status exatos: `Pronto`, `Em andamento`, `Pausado`, `Tempo extra`, `Tempo extra (pausado)`, `Tempo encerrado`.
- Atalhos de duração 5/10/30/50 min; tempo extra padrão ligado com 5 min, atalhos +1/+3/+5/+10 min; ajustes +30s/+1min/+5min.
- Até 4 espaços por TV; layouts 1, 2, 3 (três colunas) e 4 (2×2).
- Alarme: em loop enquanto `finished && !acknowledged`; também durante os primeiros 8000 ms do tempo extra.
- Segurança Electron: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; renderer só acessa `window.coliseu`.

## Review Focus

1. **Programa fechado no meio da rodada e reaberto horas depois.** Timers rodando voltam no tempo real. Se o tempo extra estourou nesse intervalo, voltam `finished` e não confirmados, com o alarme tocando (teste na Task 3).
2. **Campeonato espelhado em 2 TVs é removido.** Some de todos os espaços, sem deixar espaço "fantasma" (teste na Task 4).
3. **HDMI desconectado.** A janela daquela TV é ocultada e nunca vai parar em cima do painel na tela principal (teste na Task 5).
4. **`state.json` corrompido ou com entradas inválidas.** O programa abre mesmo assim, descartando só o que é inválido. A gravação atômica garante que um arquivo nunca fique pela metade (testes nas Tasks 3 e 6).
5. **Somar tempo a um timer encerrado.** Vira pausado com o tempo somado e confirmado, e o alarme para. "Reiniciar" e "Próxima rodada" voltam à duração do campeonato, e não à duração inflada pelos acréscimos (testes nas Tasks 2 e 4).

---

### Task 1: Estrutura do projeto

**Files:**
- Create: `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `vitest.config.ts`, `.gitignore`
- Create: `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/src/main.tsx`
- Create: `src/renderer/public/coliseutcg-logo.png`, `src/renderer/public/sounds/alarm.mp3` (copiados do site atual)
- Test: `src/shared/sanity.test.ts`

**Interfaces:**
- Produces: scripts `npm run dev`, `npm run build`, `npm test` (vitest run), `npm run typecheck`, `npm run dist`; aliases `@shared` → `src/shared`.

- [ ] **Step 1:** Criar `package.json` (sem `"type": "module"`, para main e preload saírem em CJS) com as dependências das versões do Tech Stack, além de `@types/react`, `@types/react-dom`, `@types/node` e `jsdom`. Rodar `npm install`.
- [ ] **Step 2:** Escrever `src/shared/sanity.test.ts` com `expect(1 + 1).toBe(2)` e rodar `npm test`. Esperado: 1 passed.
- [ ] **Step 3:** Criar a configuração do electron-vite (main, preload, renderer React com alias `@shared`). O main abre uma `BrowserWindow` que carrega o renderer, e o renderer mostra "ColiseuTCG Timer".
- [ ] **Step 4:** Rodar `npm run typecheck` e `npm run build`. Esperado: ambos sem erro e `out/` gerado.
- [ ] **Step 5:** Commit `chore: scaffold electron + react + vitest`.

### Task 2: Máquina de estados do timer e formatação

**Files:**
- Create: `src/shared/timer.ts`, `src/shared/format.ts`
- Test: `src/shared/timer.test.ts`, `src/shared/format.test.ts`

**Interfaces:**
- Produces (`timer.ts`):
  - `type TimerStatus = 'ready' | 'running' | 'paused' | 'finished'`
  - `interface TimerState { configuredDurationMs: number; remainingMs: number; endAt: number | null; status: TimerStatus; acknowledged: boolean; overtimeEnabled: boolean; overtimeDurationMs: number }`
  - `createTimer(durationMs: number, opts: { overtimeEnabled: boolean; overtimeDurationMs: number }): TimerState`
  - `remainingAt(t: TimerState, now: number): number`: se running, `endAt - now` limitado pelo piso (`-overtimeDurationMs` com tempo extra, `0` sem); senão `remainingMs`
  - `tickTimer(t, now): TimerState`: running → finished ao atingir o piso (`endAt: null`, `acknowledged: false`); devolve **a mesma referência** se nada mudou de status
  - `startTimer(t, now)`, `pauseTimer(t, now)`, `toggleTimer(t, now)`
  - `addTime(t, ms, now)`: running/paused/ready somam a `remainingMs`, `endAt` e `configuredDurationMs`; finished → `{status: 'paused', remainingMs: ms, configuredDurationMs: ms, acknowledged: true}`
  - `resetTimer(t, durationMs: number): TimerState`: ready, `remainingMs = configuredDurationMs = durationMs`
  - `acknowledgeTimer(t)`, `isInOvertime(t, now): boolean`
- Produces (`format.ts`):
  - `formatTime(ms: number): string`: segundos com `Math.ceil(|ms|/1000)`; `mm:ss` ou `hh:mm:ss` quando ≥ 1 h; prefixo `-` se negativo e ≠ 0
  - `statusLabel(t: TimerState, now: number): string` (rótulos exatos das Global Constraints)
  - `roundLabel(round: number, total: number): string`
  - `progressPercent(t: TimerState, now: number): number` (0–100; no tempo extra, a fração do limite consumida)

- [ ] **Step 1: Testes que falham.** Em `timer.test.ts`:
  - `createTimer(50*60000, {overtimeEnabled:true, overtimeDurationMs:300000})` → ready, `remainingMs` 3000000.
  - `startTimer` em `now=1000` → `endAt` 3001000; `remainingAt` em 61000 → 2940000.
  - `pauseTimer` em 61000 → paused com `remainingMs` 2940000 e `endAt` null.
  - Sem tempo extra, `tickTimer` em `endAt` → finished, `remainingMs` 0, `acknowledged` false.
  - Com tempo extra de 300000, `tickTimer` em `endAt + 1000` → continua running e `isInOvertime` → true; em `endAt + 300000` → finished com `remainingMs` -300000.
  - `tickTimer` sem mudança devolve o mesmo objeto (`toBe`).
  - `addTime(finished, 60000, now)` → paused, `remainingMs` 60000, `acknowledged` true.
  - `addTime(running, 30000)` → `endAt` +30000.
  - `resetTimer(t, 3000000)` depois de `addTime` → `configuredDurationMs` 3000000.
- [ ] **Step 2:** Rodar `npx vitest run src/shared/timer.test.ts`. Esperado: FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `timer.ts`, portando a lógica de `te/ne/re/w/ie/ae` do bundle do site atual com as duas mudanças da interface (`resetTimer` recebe a duração; `tickTimer` preserva a referência).
- [ ] **Step 4: Testes de formatação.** Em `format.test.ts`:
  - `formatTime`: 3000000 → `"50:00"`, -299500 → `"-05:00"`, -500 → `"-00:01"`, 0 → `"00:00"`, 3723000 → `"01:02:03"`.
  - `roundLabel(3,5)` → `"RODADA 3 DE 5"`; `roundLabel(6,5)` → `"RODADA 6"`.
  - `statusLabel` cobre os 6 rótulos: finished não confirmado → `Tempo encerrado`; finished confirmado → `Pronto`, igual ao site; paused com `remainingMs` < 0 → `Tempo extra (pausado)`.
  - `progressPercent` de ready → 100.
- [ ] **Step 5:** Implementar `format.ts`, rodar `npx vitest run src/shared`. Esperado: PASS.
- [ ] **Step 6:** Commit `feat(shared): timer state machine and formatting`.

### Task 3: Modelo, layouts e persistência

**Files:**
- Create: `src/shared/model.ts`, `src/shared/layout.ts`, `src/shared/persistence.ts`, `src/shared/palette.ts`
- Test: `src/shared/layout.test.ts`, `src/shared/persistence.test.ts`

**Interfaces:**
- Consumes: `TimerState`, `createTimer`, `tickTimer` (Task 2); `tickState` (Task 4). Para evitar ciclo, `persistence.parseState` aplica `tickTimer` campeonato por campeonato.
- Produces (`model.ts`):
  - `type BuiltinSoundId = 'classic' | 'beep' | 'bell' | 'siren'`
  - `type SoundRef = { kind: 'builtin'; id: BuiltinSoundId } | { kind: 'file'; file: string; label: string }`
  - `interface TimerConfig { durationMs: number; overtimeEnabled: boolean; overtimeDurationMs: number; totalRounds: number; endMessage: string; sound: SoundRef; volume: number /*0–1*/ }`
  - `interface Preset extends TimerConfig { id: string; name: string; color: string; image: string | null }`
  - `interface Championship extends TimerConfig { id: string; presetId: string | null; name: string; color: string; image: string | null; round: number; timer: TimerState; pausedByPauseAll: boolean }`
  - `type TvLayout = 1 | 2 | 3 | 4`
  - `interface DisplayRef { id: number; label: string; width: number; height: number }`
  - `interface Tv { id: string; name: string; display: DisplayRef | null; layout: TvLayout; slots: (string | null)[]; message: string; alarmOnTv: boolean; audioDeviceId: string }`
  - `interface Settings { openAtLogin: boolean; panelAudioDeviceId: string; testMode: boolean }`
  - `interface AppState { version: 1; presets: Preset[]; championships: Championship[]; tvs: Tv[]; settings: Settings }`
  - `type NewId = () => string`
- Produces (`layout.ts`): `LAYOUTS: TvLayout[]`, `layoutGrid(l: TvLayout): { cols: number; rows: number }` (1→1×1, 2→2×1, 3→3×1, 4→2×2), `resizeSlots(slots, layout): (string|null)[]`
- Produces (`palette.ts`): `PALETTE: { id: string; label: string; hex: string }[]`, com as 8 cores das Global Constraints
- Produces (`persistence.ts`): `defaultPresets(newId): Preset[]`, `defaultState(newId): AppState`, `parseState(raw: unknown, now: number, newId: NewId): AppState`

- [ ] **Step 1: Testes de layout.** `resizeSlots(['a'], 4)` → `['a', null, null, null]`; `resizeSlots(['a','b','c'], 2)` → `['a','b']`; `layoutGrid(4)` → `{cols:2, rows:2}`.
- [ ] **Step 2: Testes de persistência.**
  - `defaultState` tem 3 presets com nomes `MAGIC`, `POKEMON` e `ONE PIECE`, durações 3000000, 3000000 e 2100000, 4 rodadas, tempo extra ligado com 300000, som `classic`, volume 1 e mensagens `TEMPO! 5 turnos extras`, `TEMPO! 3 turnos extras` e `TEMPO ENCERRADO`; nenhum campeonato; nenhuma TV; settings `{openAtLogin: true, panelAudioDeviceId: '', testMode: false}`.
  - `parseState(null | 'lixo' | {version: 2})` → equivalente a `defaultState`.
  - Um campeonato com `timer.status: 'running'` e `endAt` no passado além do tempo extra → volta `finished` e `acknowledged: false` (Review Focus 1).
  - Um campeonato inválido (sem `id`) é descartado e os válidos ficam.
  - O espaço de uma TV que aponta para um campeonato inexistente vira `null`; `slots` com comprimento ≠ `layout` é ajustado.
  - Valores fora de faixa são corrigidos: `volume` 3 → 1; `layout` 7 → 1; `round` 0 → 1.
- [ ] **Step 3:** Rodar `npx vitest run src/shared`. Esperado: FAIL nos novos testes.
- [ ] **Step 4:** Implementar `model.ts`, `layout.ts`, `palette.ts` e `persistence.ts`. Validação manual por campo (sem biblioteca), com uma função `parseX(raw): X | null` por entidade.
- [ ] **Step 5:** Rodar `npx vitest run src/shared`. Esperado: PASS.
- [ ] **Step 6:** Commit `feat(shared): app model, layouts and state persistence`.

### Task 4: Comandos, tick e alarmes

**Files:**
- Create: `src/shared/commands.ts`, `src/shared/tick.ts`, `src/shared/alarms.ts`
- Test: `src/shared/commands.test.ts`, `src/shared/tick.test.ts`, `src/shared/alarms.test.ts`

**Interfaces:**
- Consumes: Tasks 2 e 3.
- Produces (`commands.ts`):
  - `type ChampionshipInput = TimerConfig & { presetId: string | null; name: string; color: string; image: string | null; round: number }`
  - `type PresetInput = Omit<Preset, 'id'>`
  - `championshipInputFromPreset(p: Preset): ChampionshipInput` (round 1)
  - `type Command`, uma união com `type`:
    - campeonatos: `'championship/create' {input}`, `'championship/update' {id, patch: Partial<ChampionshipInput>}`, `'championship/remove' {id}`, `'championship/nextRound' {id}`
    - timer: `'timer/toggle' {id}`, `'timer/add' {id, ms}`, `'timer/reset' {id}`, `'timer/acknowledge' {id}`
    - pausa geral: `'all/pause'`, `'all/resume'`
    - presets: `'preset/create' {input}`, `'preset/update' {id, patch: Partial<PresetInput>}`, `'preset/remove' {id}`
    - TVs: `'tv/create' {name, display: DisplayRef | null}`, `'tv/update' {id, patch: Partial<Pick<Tv,'name'|'display'|'message'|'alarmOnTv'|'audioDeviceId'>>}`, `'tv/remove' {id}`, `'tv/setLayout' {id, layout}`, `'tv/assignSlot' {tvId, slot, championshipId: string | null}`
    - configurações: `'settings/update' {patch: Partial<Settings>}`
  - `applyCommand(state: AppState, cmd: Command, now: number, newId: NewId): AppState`: id inexistente ou entrada inválida devolve o `state` intacto (mesma referência)
- Produces (`tick.ts`): `tickState(state: AppState, now: number): AppState`, que devolve a mesma referência se nenhum timer mudou de status
- Produces (`alarms.ts`):
  - `OVERTIME_ALARM_MS = 8000`
  - `shouldAlarm(c: Championship, now: number): boolean`
  - `activeAlarms(championships: Championship[], now: number, onlyIds?: Set<string>): Championship[]`
  - `isPauseAllActive(state: AppState): boolean`

- [ ] **Step 1: Testes de comandos.** `newId` determinístico (`id1`, `id2`…) e `now` fixo.
  - `championship/create` com o input de `championshipInputFromPreset(MAGIC)` → timer ready de 3000000 e round 1.
  - `championship/update` com `durationMs` 2400000 num timer ready → timer passa a 2400000; no timer running → só `durationMs` muda.
  - `championship/nextRound` → round 2 e timer ready com `durationMs`, mesmo depois de `timer/add` (Review Focus 5).
  - `championship/remove` de um campeonato presente em 2 TVs → espaços `null` nas duas (Review Focus 2).
  - `all/pause` pausa só os running e marca `pausedByPauseAll`; `all/resume` retoma só os marcados e limpa a marca; `timer/toggle` num marcado limpa a marca.
  - `tv/setLayout` de 4 para 2 → slots com comprimento 2; `tv/assignSlot` com slot 5 numa TV de layout 2 → state intacto; com `championshipId` inexistente → intacto.
  - `preset/remove` → campeonatos desse preset ficam com `presetId: null`.
  - `championship/create` com `durationMs` 0 → intacto; `volume` é limitado a 0–1.
- [ ] **Step 2: Testes de tick e alarmes.**
  - `tickState` sem timers rodando → mesma referência; com um timer vencido → finished.
  - `shouldAlarm`: finished não confirmado → true; confirmado → false; running em tempo extra há 3000 ms → true; há 9000 ms → false; finished que recebeu `timer/add` → false (Review Focus 5).
  - `activeAlarms` com `onlyIds` filtra.
- [ ] **Step 3:** Rodar `npx vitest run src/shared`. Esperado: FAIL.
- [ ] **Step 4:** Implementar os três módulos. `applyCommand` é um `switch` sobre `cmd.type`, com um helper `mapChampionship(state, id, fn)` que preserva a referência quando o id não existe.
- [ ] **Step 5:** Rodar `npx vitest run src/shared`. Esperado: PASS.
- [ ] **Step 6:** Commit `feat(shared): commands, tick and alarm rules`.

### Task 5: Telas físicas

**Files:**
- Create: `src/shared/displays.ts`
- Test: `src/shared/displays.test.ts`

**Interfaces:**
- Produces:
  - `interface DisplayInfo { id: number; label: string; primary: boolean; bounds: { x: number; y: number; width: number; height: number } }`
  - `toDisplayRef(d: DisplayInfo): DisplayRef`
  - `matchDisplay(ref: DisplayRef | null, displays: DisplayInfo[]): DisplayInfo | null`: primeiro por `id`, depois por `label` + largura + altura
  - `interface TvWindowPlan { tvId: string; mode: 'fullscreen' | 'windowed' | 'hidden'; bounds: { x: number; y: number; width: number; height: number } | null }`
  - `planTvWindows(tvs: Tv[], displays: DisplayInfo[], testMode: boolean): TvWindowPlan[]`
  - `displayDescription(d: DisplayInfo, index: number): string` (ex.: `"Tela 2 — S22A33x (1920×1080)"`)
  - `unassignedSecondaryDisplays(tvs: Tv[], displays: DisplayInfo[]): DisplayInfo[]`

- [ ] **Step 1: Testes.**
  - `matchDisplay` acha pelo id; com id trocado e mesmo label e tamanho, acha pelo fallback; com label diferente → null.
  - `planTvWindows` fora do modo de teste: TV com tela encontrada e não primária → fullscreen nos bounds dela; tela não encontrada → hidden; tela encontrada mas **primária** → hidden, para nunca cobrir o painel (Review Focus 3).
  - Em modo de teste: toda TV → windowed com bounds `null`.
  - `unassignedSecondaryDisplays` exclui a primária e as já usadas.
- [ ] **Step 2:** Rodar e confirmar FAIL.
- [ ] **Step 3:** Implementar `displays.ts`.
- [ ] **Step 4:** Rodar `npx vitest run src/shared`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(shared): display matching and tv window planning`.

### Task 6: Store do processo principal, arquivo e IPC

**Files:**
- Create: `src/main/store.ts`, `src/main/state-file.ts`, `src/main/media.ts`, `src/main/ipc.ts`, `src/shared/api.ts`
- Modify: `src/main/index.ts`, `src/preload/index.ts`
- Test: `src/main/store.test.ts`, `src/main/state-file.test.ts`

**Interfaces:**
- Consumes: `applyCommand`, `tickState`, `parseState`, `defaultState`.
- Produces (`store.ts`):
  - `createStore(opts: { initial: AppState; now: () => number; newId: NewId; save: (s: AppState) => void; broadcast: (s: AppState) => void; saveDelayMs?: number /*300*/ }): { getState(): AppState; dispatch(cmd: Command): void; tick(): void; flush(): void }`
  - `dispatch` e `tick` só chamam `broadcast` e agendam `save` quando a referência muda
  - `flush()` grava o que estiver pendente (usado ao sair)
- Produces (`state-file.ts`): `readStateFile(path: string): unknown` (arquivo ausente ou JSON inválido → `null`); `writeStateFileAtomic(path: string, state: AppState): void` (grava `path + '.tmp'` e depois `renameSync`)
- Produces (`media.ts`): `MEDIA_SCHEME = 'coliseu-media'`, `registerMediaScheme()` (antes do `ready`), `handleMediaProtocol(mediaDir)`, `importMediaFile(mediaDir, sourcePath): string`, que copia com nome `<uuid><ext>` e retorna o nome, e `mediaUrl(file: string): string` → `coliseu-media://media/<file>`
- Produces (`shared/api.ts`), contrato do preload:
  ```ts
  interface ColiseuApi {
    getState(): Promise<AppState>
    onState(cb: (s: AppState) => void): () => void
    dispatch(cmd: Command): void
    listDisplays(): Promise<DisplayInfo[]>
    identifyDisplays(): void
    pickMedia(kind: 'image' | 'sound'): Promise<{ file: string; label: string } | null>
  }
  ```
  Canais IPC: `state:get`, `state:changed`, `command`, `displays:list`, `displays:identify` e `media:pick`.

- [ ] **Step 1: Testes da store.** Com fakes:
  - `dispatch` de comando válido → `broadcast` 1×, e `save` chamado só depois de `vi.advanceTimersByTime(300)`.
  - Dois `dispatch` seguidos → `save` uma única vez.
  - Comando inválido → nenhum `broadcast`.
  - `tick` sem mudança → nada; com um timer vencendo → `broadcast`.
  - `flush` grava imediatamente.
- [ ] **Step 2: Testes do arquivo.** Em diretório temporário (`fs.mkdtempSync`):
  - `writeStateFileAtomic` seguido de `readStateFile` devolve um objeto igual, sem `.tmp` sobrando.
  - Arquivo com `{"vers` → `null`; ausente → `null` (Review Focus 4).
- [ ] **Step 3:** Rodar `npx vitest run src/main` e confirmar FAIL. Implementar `store.ts` e `state-file.ts`, rodar de novo. Esperado: PASS.
- [ ] **Step 4:** Implementar `media.ts`, `ipc.ts` e o preload com `contextBridge.exposeInMainWorld('coliseu', api)`.
  - `index.ts` carrega `userData/state.json` com `parseState`, cria a store e roda `setInterval(store.tick, 250)`.
  - Em `before-quit`, chama `flush`.
  - `media:pick` usa `dialog.showOpenDialog` com filtros: imagens `png, jpg, jpeg, webp`; sons `mp3, wav, ogg`.
- [ ] **Step 5:** Rodar `npm run typecheck` e `npm run build`. Esperado: sem erros.
- [ ] **Step 6:** Commit `feat(main): central store, atomic state file, media protocol and ipc`.

### Task 7: Janelas, telas e ciclo de vida

**Files:**
- Create: `src/main/windows.ts`
- Modify: `src/main/index.ts`

**Interfaces:**
- Consumes: `planTvWindows`, `matchDisplay`, `unassignedSecondaryDisplays`, `toDisplayRef`, a store.
- Produces:
  - `createWindowManager(opts: { store; rendererUrl: (query: string) => string; preloadPath: string }): { openPanel(): void; syncTvWindows(): void; identify(): void; listDisplays(): DisplayInfo[] }`
  - Query do renderer: `?view=panel`, `?view=tv&id=<tvId>` e `?view=identify&n=<n>&label=<label>`

- [ ] **Step 1:** Implementar `windows.ts`.
  - **Painel:** janela normal maximizada na tela principal, título `ColiseuTCG Timer`. Fechar o painel encerra o programa.
  - **Uma janela por TV:** sem moldura, fundo `#050505`, posicionada conforme `planTvWindows`. No modo fullscreen, `setBounds(bounds)` + `setFullScreen(true)`; no hidden, `hide()`; no windowed, 1280×720 com moldura.
  - Fechar uma janela de TV fora do encerramento é cancelado (`e.preventDefault()`) e só a oculta.
  - `syncTvWindows` roda no início, a cada `broadcast` que muda `tvs`/`settings.testMode` e nos eventos `display-added`, `display-removed` e `display-metrics-changed`. Ele cria as janelas que faltam e destrói as de TVs removidas.
- [ ] **Step 2:** `identify()` abre, em cada tela, uma janela sem moldura que fica no topo por 4000 ms, com `?view=identify&n=<índice+1>&label=<label>`.
- [ ] **Step 3:** Ciclo de vida em `index.ts`:
  - `app.requestSingleInstanceLock()`: a segunda instância foca o painel.
  - Primeira execução (sem TVs salvas): despacha `tv/create` para cada `unassignedSecondaryDisplays`, com nomes `TV 1`, `TV 2`…
  - `powerSaveBlocker.start('prevent-display-sleep')`.
  - `app.setLoginItemSettings({ openAtLogin })` a cada mudança de `settings.openAtLogin`, só quando `app.isPackaged`.
  - `session.defaultSession.setPermissionCheckHandler` e `setPermissionRequestHandler` liberam `media` e `speaker-selection`, para os nomes das saídas de áudio aparecerem.
- [ ] **Step 4:** Rodar `npm run dev` e confirmar no PC de desenvolvimento: o painel abre no monitor principal e uma TV abre em tela cheia no monitor vertical. Fechar o painel encerra tudo. Registrar uma captura de tela.
- [ ] **Step 5:** Commit `feat(main): panel and tv windows bound to physical displays`.

### Task 8: Base do renderer e TimerFace

**Files:**
- Create: `src/renderer/src/api.ts`, `src/renderer/src/hooks.ts`, `src/renderer/src/styles/theme.css`, `src/renderer/src/components/TimerFace.tsx`, `src/renderer/src/App.tsx`, `src/renderer/src/views/IdentifyView.tsx`, `src/renderer/src/media.ts`
- Modify: `src/renderer/src/main.tsx`
- Test: `src/renderer/src/components/TimerFace.test.tsx`, `src/renderer/src/test-setup.ts`

**Interfaces:**
- Produces:
  - `api: ColiseuApi`, que lê `window.coliseu`
  - `useAppState(): AppState | null`
  - `useNow(intervalMs = 250): number`
  - `dispatch(cmd: Command): void`
  - `mediaSrc(file: string): string`
  - `<TimerFace championship={c} now={n} size="mini" | "card" | "tv" />`: anel com `conic-gradient` na cor do campeonato, tempo, status, `data-state="ready|running|paused|overtime|finished"`
  - `App` escolhe a view por `?view=`

- [ ] **Step 1: Teste do TimerFace.** Com jsdom:
  - Um campeonato running com `endAt = now + 125000` renderiza `"02:05"` e `Em andamento`.
  - Em tempo extra, renderiza o tempo negativo e `data-state="overtime"`.
  - Finished não confirmado: `data-state="finished"` e `Tempo encerrado`.
- [ ] **Step 2:** Confirmar FAIL, implementar e rodar `npx vitest run src/renderer`. Esperado: PASS.
- [ ] **Step 3:** `IdentifyView` mostra o número gigante e o label da tela.
- [ ] **Step 4:** Commit `feat(renderer): app shell, state hooks and timer face`.

### Task 9: Tela da TV

**Files:**
- Create: `src/renderer/src/views/TvView.tsx`, `src/renderer/src/views/TvSlot.tsx`, `src/renderer/src/styles/tv.css`
- Test: `src/renderer/src/views/TvView.test.tsx`

**Interfaces:**
- Consumes: `useAppState`, `useNow`, `TimerFace size="tv"`, `layoutGrid`, `roundLabel`.
- Produces: `<TvView tvId />` e `<TvSlot championship={c | null} now />`

- [ ] **Step 1: Testes.**
  - TV com layout 2 e um espaço preenchido: nome do campeonato, `RODADA 1 DE 4` e um espaço vazio com logo.
  - TV sem campeonatos: tela de descanso com logo e relógio `HH:MM`.
  - Campeonato finished não confirmado: mostra `endMessage` e a classe de piscar.
  - A mensagem da TV aparece na faixa inferior.
- [ ] **Step 2:** Confirmar FAIL e implementar.
  - Grade CSS conforme `layoutGrid`; tudo escala em `vmin`, para caber de 1 a 4 espaços legíveis de longe.
  - Faixa inferior com 6vh de altura: logo, mensagem e hora.
  - O piscar é uma animação de borda e fundo vermelhos a 1,1 s.
- [ ] **Step 3:** Rodar `npx vitest run src/renderer`. Esperado: PASS.
- [ ] **Step 4:** Commit `feat(renderer): tv view with layouts, idle screen and finish flash`.

### Task 10: Áudio dos alarmes

**Files:**
- Create: `src/renderer/src/audio/synth.ts`, `src/renderer/src/audio/AlarmPlayer.ts`, `src/renderer/src/audio/useAlarms.ts`
- Modify: `src/renderer/src/views/TvView.tsx`
- Test: `src/renderer/src/audio/synth.test.ts`, `src/renderer/src/audio/AlarmPlayer.test.ts`

**Interfaces:**
- Produces:
  - `BUILTIN_SOUNDS: { id: BuiltinSoundId; label: string }[]`: `classic` "Alarme clássico" (o mp3), `beep` "Bipe", `bell` "Sino" e `siren` "Sirene"
  - `encodeWav(samples: Float32Array, sampleRate: number): Uint8Array`
  - `synthesize(id: Exclude<BuiltinSoundId, 'classic'>): Float32Array`, com 44100 Hz e loop de cerca de 1,6 s
  - `soundUrl(sound: SoundRef): string`: `classic` → `./sounds/alarm.mp3`; sintetizados → blob URL em cache; `file` → `mediaSrc`
  - `class AlarmPlayer { constructor(createAudio = () => new Audio()); setDevice(deviceId: string): void; sync(active: { id: string; sound: SoundRef; volume: number }[]): void; preview(sound, volume, deviceId): void; dispose(): void }`: um `HTMLAudioElement` em loop por alarme ativo, e `setSinkId` quando `deviceId` não é vazio
  - `useAlarms(championships: Championship[], deviceId: string, enabled: boolean): { blocked: boolean }`

- [ ] **Step 1: Testes.**
  - `encodeWav` de 10 amostras: cabeçalho `RIFF`/`WAVE`, tamanho de 44 + 20 bytes, e o valor 44100 no offset 24.
  - `synthesize('beep')` tem comprimento 70560 (1,6 s), com picos ≤ 1.
  - `AlarmPlayer.sync`, com um `createAudio` falso: dois ativos → 2 `play()`; voltando a um ativo → um `pause()`; volume aplicado.
- [ ] **Step 2:** Confirmar FAIL, implementar e rodar. Esperado: PASS.
- [ ] **Step 3:** Ligar os alarmes nas janelas:
  - **TV:** `useAlarms(campeonatos dos espaços, tv.audioDeviceId, tv.alarmOnTv)`.
  - **Painel**, que entra na Task 11: `useAlarms(todos, settings.panelAudioDeviceId, true)`.
  - Se o `play()` for rejeitado, aparece o aviso `O som foi bloqueado. Clique na tela para liberar.`
- [ ] **Step 4:** Commit `feat(renderer): per-window alarm playback with device selection`.

### Task 11: Painel — TVs, campeonatos e controles

**Files:**
- Create: `src/renderer/src/views/PanelView.tsx`, `src/renderer/src/panel/TvBoard.tsx`, `src/renderer/src/panel/TvCard.tsx`, `src/renderer/src/panel/ChampionshipList.tsx`, `src/renderer/src/panel/ChampionshipCard.tsx`, `src/renderer/src/panel/TimerControls.tsx`, `src/renderer/src/components/ConfirmDialog.tsx`, `src/renderer/src/styles/panel.css`
- Test: `src/renderer/src/panel/ChampionshipCard.test.tsx`, `src/renderer/src/panel/TvCard.test.tsx`

**Interfaces:**
- Consumes: `dispatch`, `TimerFace`, `isPauseAllActive`, `useAlarms`.
- Produces:
  - `<TimerControls championship compact? onConfirm />`, com os botões `Iniciar`/`Pausar`, `+30s`, `+1min`, `+5min`, `Reiniciar` e `Próxima rodada`
  - `<ChampionshipCard championship now onEdit />`
  - `<TvCard tv championships now />`
  - Tipo de arraste: `application/x-coliseu-championship`

- [ ] **Step 1: Testes do ChampionshipCard.**
  - Clicar em `Iniciar` → `{type:'timer/toggle', id}`.
  - Clicar em `+1min` → `{type:'timer/add', id, ms:60000}`.
  - Finished não confirmado mostra `Confirmar término`, que despacha `timer/acknowledge`.
  - `Reiniciar` com o timer running abre a confirmação, e confirmar despacha `timer/reset`.
  - `Próxima rodada` com o timer running também confirma antes.
  - `Remover` confirma com o texto `Remover <nome>?` e despacha `championship/remove`.
  - Clicar no nome permite editar no próprio card: Enter despacha `championship/update` com `{name}`; Esc cancela.
- [ ] **Step 2: Testes do TvCard.**
  - Os botões de layout 1/2/3/4 despacham `tv/setLayout`.
  - Num espaço vazio, o `<select>` "Escolher campeonato…" despacha `tv/assignSlot`.
  - O evento `drop` com o tipo de arraste despacha `tv/assignSlot`.
  - O `×` de um espaço preenchido despacha `tv/assignSlot` com `null`.
- [ ] **Step 3:** Confirmar FAIL e implementar.
  - **Layout do PanelView:** cabeçalho com logo, `ColiseuTCG Timer`, `PAUSAR TUDO`/`RETOMAR TUDO` (vermelho e sempre visível), `Identificar telas`, `Presets`, `Configurações`.
  - **Área principal:** `TvBoard` com os `TvCard` lado a lado, cada miniatura em 16:9 com `TimerFace size="mini"` e `TimerControls compact`, e um campo "Mensagem na TV" (`tv/update`).
  - **Coluna lateral:** `ChampionshipList` com `+ Novo campeonato`.
  - **Painel sem TVs:** mostra o aviso `Nenhuma TV configurada. Abra Configurações para adicionar.`
- [ ] **Step 4:** Rodar `npx vitest run src/renderer`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(renderer): control panel with tv board and championship controls`.

### Task 12: Diálogos — campeonato, presets e configurações

**Files:**
- Create: `src/renderer/src/panel/TimerConfigFields.tsx`, `src/renderer/src/panel/ChampionshipDialog.tsx`, `src/renderer/src/panel/PresetsDialog.tsx`, `src/renderer/src/panel/SettingsDialog.tsx`, `src/renderer/src/panel/ColorPicker.tsx`, `src/renderer/src/panel/MediaPicker.tsx`
- Modify: `src/renderer/src/views/PanelView.tsx`
- Test: `src/renderer/src/panel/ChampionshipDialog.test.tsx`, `src/renderer/src/panel/SettingsDialog.test.tsx`

**Interfaces:**
- Consumes: `championshipInputFromPreset`, `PALETTE`, `BUILTIN_SOUNDS`, `AlarmPlayer.preview`, `api.pickMedia`, `api.listDisplays`, `displayDescription`, `navigator.mediaDevices.enumerateDevices()` (filtrando `audiooutput`).
- Produces:
  - `<TimerConfigFields value: TimerConfig onChange />`
  - `<ChampionshipDialog mode: {kind:'create'} | {kind:'edit', championship} onClose />`
  - `<PresetsDialog onClose />`
  - `<SettingsDialog onClose />`

- [ ] **Step 1: Testes do ChampionshipDialog.**
  - No modo create, escolher o preset `POKEMON` preenche o nome `POKEMON`, 50 min e `TEMPO! 3 turnos extras`.
  - Mudar os minutos para 40 e salvar despacha `championship/create` com `durationMs: 2400000` e `presetId` do POKEMON, **sem** `preset/update`.
  - Marcar `Salvar também como novo preset` despacha também `preset/create`.
  - Duração 0 mostra `Defina uma duração maior que zero.` e não despacha nada.
  - No modo edit, salvar despacha `championship/update`.
- [ ] **Step 2: Testes do SettingsDialog.**
  - `Adicionar TV` despacha `tv/create`.
  - Mudar o nome despacha `tv/update` com `{name}`.
  - O select de tela lista `displayDescription` e despacha `tv/update` com `{display}`.
  - O toggle `Tocar alarme nesta TV` despacha `{alarmOnTv}`.
  - `Iniciar com o Windows` e `Modo de teste (TVs em janelas)` despacham `settings/update`.
- [ ] **Step 3:** Confirmar FAIL e implementar.
  - `TimerConfigFields` reúne: duração h/m/s com atalhos, tempo extra (checkbox, limite e atalhos), nº de rodadas, mensagem de fim, som (select dos embutidos, `Enviar .mp3…` e `Testar som`) e volume de 0 a 100%.
  - `ColorPicker` mostra as 8 cores e um `input type=color`.
  - `MediaPicker` tem `Escolher imagem…` e `Remover`.
  - `PresetsDialog` lista os presets com `Editar`, `Remover` (com confirmação) e `+ Novo preset`.
- [ ] **Step 4:** Rodar `npm test`. Esperado: tudo PASS.
- [ ] **Step 5:** Commit `feat(renderer): championship, presets and settings dialogs`.

### Task 13: Empacotamento, ícone e guia de uso

**Files:**
- Create: `build/icon.png` (512×512, logo centralizado em `#050505`), `electron-builder.yml`, `README.md`
- Modify: `package.json` (script `dist`)

- [ ] **Step 1:** Gerar `build/icon.png` com `System.Drawing` no PowerShell, a partir de `src/renderer/public/coliseutcg-logo.png`.
- [ ] **Step 2:** Configurar `electron-builder.yml`: `appId: br.com.coliseutcg.timer`, `productName: ColiseuTCG Timer`, alvo `nsis` x64 com `oneClick: false`, `allowToChangeInstallationDirectory: true`, atalho na área de trabalho e `artifactName: ColiseuTCG-Timer-Setup-${version}.exe`.
- [ ] **Step 3:** Rodar `npm run dist`. Esperado: `dist/ColiseuTCG-Timer-Setup-1.0.0.exe` existe.
- [ ] **Step 4:** Executar `dist/win-unpacked/ColiseuTCG Timer.exe` e verificar com uma captura de tela: o painel abre e a TV aparece no monitor secundário.
- [ ] **Step 5:** Escrever o `README.md` em português:
  - instalar no notebook;
  - configurar o Windows em "Estender";
  - Identificar telas e nomear as TVs;
  - criar presets e campeonatos;
  - o que fazer se uma TV não aparecer.
- [ ] **Step 6:** Commit `build: windows installer and usage guide`.
