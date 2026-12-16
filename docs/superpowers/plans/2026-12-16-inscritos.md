# Inscritos, pagamentos e relatórios — plano

**Spec:** ../specs/2026-12-16-inscritos-e-pagamentos-design.md

Fonte única: `state.rosters` (id = id do torneio) e `state.players`. Remover torneio ou histórico não toca na lista.

1. `shared/roster.ts` (nomes colados, TOM, pendências, relatórios) + comandos + persistência.
2. Janela "Inscritos" no cartão do torneio; aviso de devedor; premiação e rodadas.
3. Páginas "Pendências" e "Relatórios"; lista pelo Histórico.
4. Lista nas TVs (conteúdo compartilhado `roster`); nota 1.12.0 com GIF.
