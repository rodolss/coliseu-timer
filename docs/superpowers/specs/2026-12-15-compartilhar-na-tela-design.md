# Compartilhar conteúdo em uma tela (aprovado em 2026-12-15)

- Cada tela do painel tem "Compartilhar Conteúdo", com ou sem torneio. A tela clicada vem marcada; dá para marcar outras ou "Todas".
- Janela ao vivo ou print ocupa a tela, mantendo a barra (logo, mensagem, relógio). Fica até ser removido, sem limite de tempo.
- Um novo compartilhamento substitui o anterior da tela. O print sobrevive ao reinício; a janela ao vivo não, e sai se for fechada ou minimizada.
- Cobre timers, calendário e slideshow. A partir do amarelo (últimos 5 minutos) os timers passam à frente do conteúdo e do slideshow;
  o conteúdo de um torneio também dá lugar ao anel.
- Tudo volta quando o torneio deixa de precisar de atenção (próxima rodada, encerrado ou alarme confirmado).

**Abordagem:** a tela guarda `snapshot` e `liveWindow`, como o torneio, e reaproveita a janela de escolha.
Uma lista separada de compartilhamentos daria mais código para o mesmo resultado.
