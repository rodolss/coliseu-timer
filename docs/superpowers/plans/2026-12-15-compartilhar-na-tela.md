# Compartilhar na tela — plano

**Spec:** ../specs/2026-12-15-compartilhar-na-tela-design.md

1. `format.ts`: `needsAttention(c, now)` (limite `WARN_MS`), usado por TvView e TvSlot.
2. `model`/`commands`/`persistence`: `Tv.snapshot`, `Tv.liveWindow`; `tv/setSnapshot` e `tv/setLive` com `ids`.
3. `live-watch`: vigia também as janelas das telas.
4. `TvView`: conteúdo em tela cheia com a barra; timers na frente quando precisam.
5. `TvCard` + `SnapshotDialog`: botão, escolha das telas, trocar e remover.
6. Nota 1.11.0 com GIF; testes, typecheck, build, reiniciar o app.
