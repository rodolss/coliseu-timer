# Anel em trechos — plano

**Spec:** ../specs/2026-12-15-anel-em-trechos-design.md

1. `src/shared/format.ts`: trocar `progressPercent` por `timerRing(t, now): { left, red, yellow }`
   (percentuais do anel: quanto ainda está colorido, onde o vermelho termina, onde o amarelo termina). TDD em `format.test.ts`.
2. `TimerFace.tsx` passa `--p`, `--red-end`, `--yellow-end`; `theme.css` pinta o `conic-gradient` em trechos.
3. Texto e GIF da nota 1.11.0.
4. Testes, typecheck, build, reiniciar o app e conferir com render offscreen.
