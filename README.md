# ColiseuTCG Timer

Programa para Windows que controla, **de um painel único no computador do balcão**, os timers dos
torneios de card game mostrados nas TVs da loja. Quando uma TV está sem timer, ela mostra o
**calendário de torneios** no estilo painel de aeroporto.

- Até 4 torneios por TV, e o mesmo torneio em várias TVs ao mesmo tempo, sempre sincronizado.
- Formatos oficiais de cada jogo com o tempo de rodada e o tempo extra corretos.
- Calendário com check-in automático, inscrição, torneios semanais e torneios em destaque.
- Histórico de torneios e previsão de término.
- Nome e logo da loja configuráveis.
- **Atualização automática** pelo GitHub, sem mexer nos dados da loja.

## Vai instalar numa loja?

Siga o passo a passo do **[LEIA-ME.md](LEIA-ME.md)**, também disponível em PDF junto com o instalador em
**[Releases](https://github.com/rodolss/coliseu-timer/releases/latest)**.

## Para desenvolvedores

Requer Node.js 22.12 ou mais novo.

```bash
npm install        # instala as dependências e baixa o Electron
npm run dev        # abre o programa em modo de desenvolvimento
npm test           # testes (Vitest)
npm run typecheck  # checagem de tipos
npm run dist       # gera o instalador em dist/ (sem publicar)
npm run leia-me    # gera o LEIA-ME.pdf a partir do LEIA-ME.md
npm run release    # publica uma versão nova (veja abaixo)
```

Estrutura:

- `src/shared`: regras puras (timer, comandos, calendário, persistência, telas), sem Electron.
- `src/main`: o processo principal, dono do estado, com as janelas de cada TV, o arquivo de estado, o
  IPC e a atualização automática.
- `src/renderer`: as telas em React (painel, TV e identificação das telas).

Os dados da loja ficam em `%APPDATA%\ColiseuTCG Timer` (`state.json` e a pasta `media`), separados do
programa.

### Publicar uma versão nova

1. Se o `LEIA-ME.md` mudou, rode `npm run leia-me` para gerar o `LEIA-ME.pdf` de novo.
2. Com tudo testado e salvo no git, rode `npm run release`. Ele sobe o número da versão, cria a tag e
   envia para o GitHub.
3. O GitHub Actions roda os testes, monta o instalador do Windows, anexa o `LEIA-ME.pdf` e publica a
   Release.
4. Os programas instalados encontram a versão nova ao abrir ou em até 4 horas, baixam em segundo plano
   e instalam quando o programa é fechado.

Um `git push` comum não publica nada: só `npm run release` vira atualização.
