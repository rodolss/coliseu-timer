# Dois conteúdos ao mesmo tempo (aprovado em 2026-12-15)

- Torneios e telas mostram até dois conteúdos, de qualquer tipo (ao vivo ou print).
- Lado a lado em espaço largo, empilhados em espaço alto.
- "Compartilhar Conteúdo" (vazio) substitui nas telas marcadas; "Adicionar outro" soma (com dois, troca o segundo).
- Cada conteúdo tem Trocar e Remover próprios. Print de torneio: cada um conta seus 7 minutos.
- A regra dos timers na frente (a partir do amarelo) não muda.

**Implementação:** `shares: Share[]` em `Championship` e `Tv` (`src/shared/share.ts`), comandos `share/put` e `share/remove`.
Os prints salvos por versões até 1.10 (`snapshot`) são lidos.
