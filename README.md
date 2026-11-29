# ColiseuTCG Timer

Programa para Windows que controla, **de um painel único no notebook do balcão**, os timers dos
campeonatos mostrados nas TVs da loja. Cada TV pode mostrar de 1 a 4 campeonatos, e o mesmo
campeonato pode aparecer em várias TVs ao mesmo tempo, sempre sincronizado.

> **Vai instalar numa loja?** Siga o passo a passo em **[LEIA-ME.md](LEIA-ME.md)**.

## Instalação no notebook

1. Baixe o instalador mais recente em **https://github.com/rodolss/coliseu-timer/releases/latest**
   (arquivo `ColiseuTCG-Timer-Setup-<versão>.exe`) e execute. Só é preciso fazer isso uma vez: depois o
   programa se atualiza sozinho.
2. O Windows pode avisar “O Windows protegeu o computador”, porque o instalador não é assinado.
   Clique em **Mais informações › Executar assim mesmo**.
3. Escolha a pasta e conclua. Um atalho **ColiseuTCG Timer** é criado na área de trabalho.

### Preparar o Windows (uma vez)

- **Telas em modo Estender:** em *Configurações › Sistema › Tela*, escolha **Estender estas telas**.
  Cada TV precisa ser uma tela própria. Um *splitter* HDMI duplica a imagem e não serve.
- **Barra de tarefas fora das TVs:** em *Configurações › Personalização › Barra de tarefas ›
  Comportamentos da barra de tarefas*, desmarque **Mostrar minha barra de tarefas em todas as telas**.
  Se ela continuar ligada, a barra do Windows pode aparecer por cima do timer nas TVs. O programa avisa
  quando isso acontece.

## Primeiro uso

1. Ligue as TVs e abra o programa. O **painel** abre na tela do notebook, e cada TV ganha uma janela em
   tela cheia, criada automaticamente para cada tela extra encontrada.
2. Clique em **Identificar telas**. Um número grande aparece em cada tela por alguns segundos.
3. Em **Configurações**:
   - dê um nome a cada TV (ex.: “TV Entrada”) e confira a **Tela da TV**;
   - em **Saída de som do notebook**, escolha os alto-falantes do notebook (ou a caixa do balcão);
   - em **Saída de som da TV**, escolha a saída HDMI daquela TV para o alarme tocar nela. Cada saída
     toca cada alarme uma vez só: se uma TV ficar na mesma saída do notebook, o alarme toca só pelo
     notebook, sem eco;
   - **Iniciar com o Windows** vem ligado: o programa abre sozinho quando o notebook liga.

## No dia a dia

| Quero… | Faça |
|---|---|
| Começar um campeonato | **+ Novo campeonato** › escolha o preset (MAGIC, POKEMON…) › ajuste se quiser › **Criar campeonato** |
| Colocar na TV | Arraste o card do campeonato até um espaço da TV, ou escolha em **Escolher campeonato…** |
| Mudar quantos timers a TV mostra | Botões de layout no topo de cada TV (1, 2, 3 ou 4 espaços) |
| Iniciar / pausar | **Iniciar** / **Pausar** no card, ou o botão ▶ na miniatura da TV |
| Dar mais tempo | **+30s**, **+1min**, **+5min** |
| Trocar de rodada | **Próxima rodada**: avança o número e volta o tempo para a duração do campeonato |
| Parar o alarme | **Confirmar término** (no card ou na miniatura da TV) |
| Parar tudo (anúncio, problema) | **PAUSAR TUDO** no topo. Depois, **RETOMAR TUDO** retoma só o que foi pausado por ele |
| Avisar algo na TV | Campo **Mensagem na TV**, embaixo de cada TV |
| Renomear um campeonato | Clique no nome dele no card |

O alarme toca **sempre no notebook** e também na TV do campeonato, se “Tocar alarme nesta TV” estiver
ligado. Ao zerar o tempo, a TV mostra a mensagem de fim (ex.: “TEMPO! 5 turnos extras”) e o tempo
extra começa a contar negativo, se estiver ativo.

### Presets

Em **Presets** você cria e edita os modelos de cada jogo: nome, cor, imagem, duração da rodada, tempo
extra, número de rodadas, mensagem de fim, som do alarme e volume. Um campeonato criado a partir de um
preset copia esses valores, e mudar o campeonato não altera o preset. Para guardar uma variação, marque
**Salvar também como novo preset**.

## Se algo der errado

- **Uma TV não aparece:** confira o cabo e o modo Estender. O card da TV no painel mostra
  “Tela desconectada” quando a tela não é encontrada. Em Configurações, escolha a tela certa da TV.
  Quando o cabo volta, a janela volta sozinha.
- **O programa fechou ou o notebook reiniciou:** abra de novo. Tudo volta como estava, e os timers que
  estavam rodando continuam no tempo real.
- **Sem som na TV:** em Configurações, escolha a **Saída de som da TV** (a saída HDMI dela) e confira o
  volume da própria TV.
- **Quero testar sem as TVs:** ligue **Modo de teste (TVs em janelas)** nas Configurações.

Os dados ficam em `%APPDATA%\ColiseuTCG Timer\state.json`, e as imagens e sons enviados ficam em
`%APPDATA%\ColiseuTCG Timer\media`.

## Para desenvolvedores

Requer Node.js 22.12+.

```bash
npm install        # instala as dependências e baixa o Electron
npm run dev        # abre o programa em modo de desenvolvimento
npm test           # testes (Vitest)
npm run typecheck  # checagem de tipos
npm run dist       # gera dist/ColiseuTCG-Timer-Setup-<versão>.exe
```

Estrutura:

- `src/shared`: regras puras (timer, comandos, persistência, telas), sem Electron.
- `src/main`: o processo principal, dono do estado, com as janelas por tela, o arquivo de estado e o IPC.
- `src/renderer`: as telas em React (painel, TV e identificação).

O design está em `docs/superpowers/specs/` e o plano de implementação em `docs/superpowers/plans/`.

## Atualizações automáticas

O programa instalado procura uma versão nova no GitHub ao abrir e a cada 4 horas. Quando encontra, baixa em
segundo plano e **instala ao ser fechado**; ele nunca reinicia sozinho no meio de um torneio. Enquanto isso, o
painel mostra a faixa *Nova versão pronta* com o botão **Reiniciar agora**, para quem quiser instalar antes.
A versão instalada aparece em **Configurações**.

Os dados da loja (campeonatos, calendário, histórico, prints, logo) ficam na pasta de dados do Windows
(`%APPDATA%ColiseuTCG Timer`), separados do programa: as atualizações nunca mexem neles.

### Publicar uma versão nova (para quem desenvolve)

1. Se o `LEIA-ME.md` mudou, rode `npm run leia-me` para gerar o `LEIA-ME.pdf` de novo (ele vai junto em cada
   Release, ao lado do instalador).
2. Com tudo testado e salvo no git, rode `npm run release`. Ele sobe o número da versão, cria a tag e
   envia para o GitHub.
3. O GitHub Actions roda os testes, monta o instalador do Windows e publica a Release.
4. Em até 4 horas, ou na próxima vez que forem abertos, todos os programas instalados baixam a versão nova.

Um `git push` comum não publica nada: só `npm run release` vira atualização.
