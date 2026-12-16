# Anel do timer em trechos (aprovado na entrevista de 2026-12-15)

**Intenção:** o anel mostra desde o início quanto é verde, amarelo e vermelho.

- O anel representa rodada + tempo extra. Vermelho = tempo extra; amarelo = últimos 5 minutos; verde = o resto.
- O que passou fica cinza: some o verde, depois o amarelo, por fim o vermelho.
- Antes de iniciar o anel já aparece com as cores; os números seguem brancos.
- Números e brilho continuam mudando de cor no momento certo.
- Sem tempo extra: só verde e amarelo; quando o tempo acaba, anel todo vermelho.
- Tempo extra esgotado (finalizado): anel todo vermelho, como antes (decisão do implementador).
- Widget e faixa compacta da TV não mudam (só têm números).

**Abordagens:** (A) `conic-gradient` com os limites calculados em `format.ts`, sem DOM novo — escolhida;
(B) SVG com três arcos — mais código para o mesmo resultado.
