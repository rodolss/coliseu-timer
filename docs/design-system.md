# Design system do ColiseuTCG Timer

Referência para criar ou mudar qualquer tela. Leia antes de começar, use o que já existe e, se criar
algo que outras telas possam usar, acrescente aqui.

- **Ver tudo desenhado:** `npm run design-system` abre a vitrine com os componentes reais.
  A foto dela está em [design-system.png](design-system.png); refaça com `npm run design-system -- --foto`.
- **Onde fica no código:** tokens em `src/renderer/src/styles/theme.css` (`:root`), componentes em
  `src/renderer/src/components` e `src/renderer/src/panel`.
- **Um teste confere** se as tabelas abaixo batem com o programa (`styles/design-system.test.ts`).

## Princípios

1. **Escuro e calmo.** O vermelho é só para o que importa: a ação principal, a etapa atual e o foco.
2. **Uma cor, um significado.** Verde é "certo, rodando ou pago"; amarelo é "atenção ou destaque"; vermelho é "ação ou tempo esgotado".
3. **Linear.** Preenche-se de cima para baixo e da esquerda para a direita. Cada informação é pedida uma vez só.
4. **Só o necessário.** O que ainda não serve não aparece (o "+" só surge com a linha preenchida; o card fica limpo até finalizar as inscrições).
5. **Tudo se desfaz.** Toda linha criada pode ser removida, inclusive a que acabou de ser aberta.
6. **O resultado aparece na hora,** ao lado do que foi digitado.
7. **O que muda de lugar anda,** não apaga e acende. Rápido e suave, sem atrasar o clique.

## Cores

### Base

| Token | Valor | Para que serve |
|---|---|---|
| `--bg` | `#050505` | Fundo da página e das TVs |
| `--bg-app` | `#0a0a0b` | Fundo do painel |
| `--surface-1` | `#121214` | Cartões |
| `--surface-2` | `#18181b` | Botões em pílula e áreas dentro do cartão |
| `--surface-3` | `#202024` | O mesmo, com o mouse em cima |
| `--border` | `rgba(255, 255, 255, 0.08)` | Borda padrão |
| `--border-strong` | `rgba(255, 255, 255, 0.14)` | Borda em destaque ou com o mouse em cima |

### Texto

| Token | Valor | Para que serve |
|---|---|---|
| `--text` | `#f7f4ef` | Texto principal |
| `--muted` | `#a1a1aa` | Texto de apoio |
| `--faint` | `#71717a` | Texto apagado, o que está desligado |
| `--steel` | `#9c9c9c` | Dicas e botões discretos |

### Marca e estados

| Token | Valor | Para que serve |
|---|---|---|
| `--red` | `#e10613` | Vermelho da loja: ação principal, etapa atual |
| `--red-soft` | `#ff4d58` | Vermelho para texto e contorno de foco |
| `--ok` | `#22c55e` | Certo, rodando, pago |
| `--amber` | `#f59e0b` | Pausado, atenção |
| `--orange` | `#fb923c` | Tempo extra no painel |
| `--blue` | `#60a5fa` | Check-in, informação, colocar algo na TV |
| `--featured` | `#22d3ee` | Torneio em destaque: na TV, no calendário e no botão que marca |

### Cronômetro

Verde enquanto há tempo, amarelo nos últimos minutos, vermelho do zero em diante.

| Token | Valor | Para que serve |
|---|---|---|
| `--phase-ok` | `#22c55e` | Com tempo |
| `--phase-ok-soft` | `#4ade80` | Com tempo, tom claro |
| `--phase-warn` | `#facc15` | Últimos minutos; também o destaque amarelo (mesas, colocações) |
| `--phase-warn-soft` | `#fde047` | Últimos minutos, tom claro |
| `--phase-over` | `var(--red)` | Tempo esgotado |
| `--phase-over-soft` | `var(--red-soft)` | Tempo esgotado, tom claro |
| `--ot` | `#ff9800` | Tempo extra |
| `--ot-soft` | `#ffb74d` | Tempo extra, tom claro |

A cor de cada torneio chega ao card em `--c`, com `--on-c` para o texto por cima. Use `var(--c, var(--red))`.

## Letras

| Token | Valor | Para que serve |
|---|---|---|
| `--font-text` | `'Segoe UI', Arial, sans-serif` | Texto do painel |
| `--font-display` | `Bahnschrift, 'Segoe UI Semibold', 'Segoe UI', sans-serif` | Títulos do painel |
| `--font-num` | `Bahnschrift, 'Arial Narrow', sans-serif` | Números e relógios |
| `--font-title` | `'Arial Narrow', 'Bahnschrift Condensed', Bahnschrift, sans-serif` | Títulos nas TVs, em maiúsculas |

### Tamanhos (painel)

| Token | Valor | Para que serve |
|---|---|---|
| `--text-xs` | `0.72rem` | Etiquetas, legendas |
| `--text-sm` | `0.8rem` | Botões, dicas, tabelas |
| `--text-md` | `0.9rem` | Rótulos de campos |
| `--text-lg` | `1.05rem` | Texto em destaque, títulos de grupo |
| `--text-xl` | `1.3rem` | Título de janela |
| `--text-2xl` | `1.9rem` | Número principal (o valor do pote) |

Pesos: 600 para texto de controles, 700 para rótulos e valores, 800 para títulos.

## Medidas

### Espaço

| Token | Valor | Para que serve |
|---|---|---|
| `--space-1` | `0.2rem` | Entre itens de uma lista apertada |
| `--space-2` | `0.35rem` | Entre um campo e a dica |
| `--space-3` | `0.5rem` | Entre botões vizinhos |
| `--space-4` | `0.7rem` | Entre linhas de um formulário |
| `--space-5` | `1rem` | Entre blocos; margem interna de cartões |
| `--space-6` | `1.4rem` | Entre colunas |

### Cantos

| Token | Valor | Para que serve |
|---|---|---|
| `--radius-xs` | `0.3rem` | Etiquetas, miniaturas e marcas pequenas |
| `--radius-sm` | `0.5rem` | Botões e campos |
| `--radius-md` | `0.7rem` | Cartões, faixas e balões |
| `--radius-lg` | `1rem` | Janelas |

Pílulas usam `999px`; botões de ícone, `50%`.

### Camadas e sombra

| Token | Valor | Para que serve |
|---|---|---|
| `--z-dialog` | `10` | Janelas |
| `--z-menu` | `1000` | Menus e balões de ajuda, por cima das janelas |
| `--z-toast` | `1100` | Avisos rápidos, por cima de tudo |
| `--shadow-pop` | `0 18px 50px rgba(0, 0, 0, 0.6), 0 2px 8px rgba(0, 0, 0, 0.4)` | Sombra do que flutua |

### Movimento

| Token | Valor | Para que serve |
|---|---|---|
| `--dur-fast` | `140ms` | Mouse em cima, troca de cor |
| `--dur` | `240ms` | Abrir, fechar, mudar de lugar |
| `--dur-slide` | `320ms` | O destaque que desliza de uma opção para a outra |
| `--ease` | `cubic-bezier(0.22, 0.9, 0.24, 1)` | Curva de entrada |

## Componentes

| Preciso de | Uso | Regras |
|---|---|---|
| Ação principal | `.btn` com `.btn--primary` | Uma por tela, embaixo à direita |
| Outra ação | `.btn` | `.btn--sm` em lugares apertados; `.btn--ghost` para a menos importante |
| Fechar uma janela que só mostra | `.btn` | "Fechar" não é ação principal: sem vermelho |
| Pausar tudo | `.pause-all` | Amarelo, como tudo que é pausa; verde quando serve para retomar |
| Apagar algo sério | `ConfirmDialog` com `danger` | Sempre confirma; o botão usa `.btn--danger` |
| Remover uma linha | `.btn--icon` com "×" | Sem confirmar; em todas as linhas quando houver mais de uma |
| Adicionar uma linha | `.prize-packs__plus` com "+" | Ao lado do "×" da última linha, só quando ela estiver preenchida |
| O que está nas TVs | `.chip-btn` com `--on`, `--off` ou `--add` | Verde: está na TV; amarelo: em nenhuma; azul: colocar algo lá. O conteúdo no ar usa `.share`, com Trocar e Remover dentro |
| Conteúdo que o programa já tem | `.share-ready` | Antes das janelas em "Compartilhar Conteúdo"; se não der para mostrar, o botão fica desligado e o texto diz o motivo |
| Sorteio | `DrawShow` | Na TV e na janela do sorteio, do jeito escolhido: `DrawArena` (batalha) ou `DrawSpectacle` (batalha naval e corrida de bigas, em HD-2D: modelos 3D com textura em pixel art, sombra e desfoque de maquete; `scripts/arena/racers.py`). Os textos por cima são do `DrawHud`; o nome só aparece no fim. Tudo vem do Blender: o cenário (`scripts/arena/coliseu.py`) e os 8 lutadores com pele em pixel art (`scripts/arena/fighters.py`). Os golpes e piruetas ficam em `arena-moves.ts`; a fumaça, as faíscas e o tremor saem deles, em `arena-fx.ts`; os sons, em `scripts/arena/sounds.ts`; a música, original, em `scripts/arena/music.ts`. O cenário tem vento (`top.webm`, em loop), urubus, feixes de luz e o tremor da câmera; no Modo leve ficam só a imagem parada, os golpes e o tremor. Um computador que não dá conta passa sozinho para esse jeito (`arena-pace.ts`); teste sempre com o processador 6 vezes mais lento |
| Mês com torneios | `.cal__day` e `.cal__event` | O dia pega um pouco da cor do jogo; semanas passadas encolhem e as próximas três estão sempre à vista. Até 3 por dia; o resto em "mais 2", que abre ao lado |
| Escolher um jogo para ver | `.cal__game` | Logo e quantidade; "Todos" primeiro. Só aparecem os jogos que têm algo ali |
| O que vem a seguir | `NextUp` (`.next-up`) e `AgendaItem` (`.agenda__item`) | Só o primeiro é grande, com o logo e quanto falta; os outros em linhas, por dia. Clicar abre para editar |
| Ação em forma de texto | `.link-btn` | Nunca para a ação principal |
| Campo | `.input` dentro de `.field` | Rótulo sempre visível; dica curta em `.field-hint` |
| Escolher entre 2 a 4 opções | `.segmented` com `role="radiogroup"` | Todas à vista; o texto de cada uma não quebra em duas linhas. O destaque vermelho desliza até a escolhida |
| Escolher entre opções que se reconhecem pela imagem | `.draw-dialog__kinds` com `role="radiogroup"` | Cartões lado a lado: imagem, nome e uma frase curta. A escolhida tem a borda vermelha |
| Ligar e desligar | `.switch` (linha inteira: `Switch`) | Vale na hora. Vermelho quando ligado nos ajustes; verde em pagamentos e azul na inscrição do app, com o estado escrito ao lado ("Pago", "Inscrito") |
| Explicar opções | `HelpTip` ("?") | Ao lado do rótulo; uma frase por opção, com exemplo em números quando ajudar |
| Situação do torneio | `.status-pill` | `--live`, `--paused`, `--warn`, `--danger`, `--info` ou `--muted` |
| Faixa de algo importante a preencher | `.setup__link` | No topo; amarela enquanto falta, verde quando está pronta |
| Conta em reais | `.prize-account` | Cada linha mostra o seu resultado; o total em `.prize-account__pot` |
| Campos que nem todos usam | `.prize-tray` | Bandeja fechada por padrão; o cabeçalho resume o que há dentro ("R$ 7 por jogador · 10% para a loja") |
| Tabela de referência | `.places-guide` | Poucas colunas; a linha que vale agora fica destacada |
| Menu de ações | `Menu` e `MenuItem` | Para o que se usa pouco |
| Janela | `Dialog` | Esc fecha só a de cima; `wide` ou `xl` quando precisar de largura |
| Várias etapas | `TournamentSetupDialog` como modelo | Etapas numeradas no alto, Voltar à esquerda e Continuar à direita |
| Página do menu lateral | `Page` | Título e resumo à esquerda, ações à direita |
| Grupo de ajustes | `SettingsCard`, `SettingsRow`, `Stepper` | O controle fica à direita |
| Números no alto da página | `.stat-grid` com `.stat` | De 3 a 4; `.stat--due` em amarelo para o que falta receber |
| Histórico de uma pessoa | `PlayerDialog` | Abre no ícone de histórico (`HistoryIcon`) em Jogadores. A lista fica só com os números; pagamentos e cadastro ficam lá dentro |
| Pago ou não | `PaySwitch` | Sempre o mesmo switch verde com "Pago" ou "Não pago" ao lado, em qualquer tela. Nunca etiqueta nem botão |
| Inscrito no app oficial | `SignupSwitch` | Switch azul com "Inscrito" ou "Não inscrito" ao lado, à esquerda do pagamento na lista do torneio. É só controle da loja: não aparece na TV. Nas contagens, escreva "no app", porque "inscritos" já é quem está na lista |
| Situação de um jogo | `.status-pill` | `--ok` crescendo, `--info` estável, `--warn` pouca gente, `--danger` caindo ou parado, `--muted` sem dados. Sempre com o motivo em números embaixo |
| Meses em miniatura | `MonthColumns` | Seis colunas (`wide` escreve nomes e valores), o mês atual em vermelho; cada uma diz o valor ao passar o mouse |
| Ano em 12 quadradinhos | `.year` com `.year__month` | Um botão por mês, com os jogos (logo, nome, inscrições). O mês atual tem o nome em vermelho; o escolhido, a borda. O resumo embaixo é do ano, ou do mês escolhido |
| Período | `PeriodPicker` | No alto de páginas de números, que abrem em 30 dias (`DEFAULT_DAYS`); `always` inclui "Todo o período" |
| Top 10 | `.bars` com `.rank__place` | Lugar, nome, barra e valor; no máximo 10 |
| Um todo em duas partes | `.split-bar` com `.split-key` | Sempre com o nome e o número de cada parte |
| Lista longa | botão "Ver mais" | A tela abre só com o que pede ação; o resto aparece ao clicar |
| Tabela que se ordena | `.reports__table` com `.sort-btn` | Clicar no nome da coluna ordena; a seta mostra o sentido. Filtros em `.segmented`, com a quantidade |
| Cancelar o que não vai acontecer | `.champ__cancel` | Discreto, no canto; a confirmação diz o que some e de quem é o dinheiro a devolver. O outro botão é "Voltar", nunca "Cancelar" |
| Lista vazia | `.empty-state` | Diz o que aparece ali e oferece o primeiro passo |
| Confirmar o que foi feito | `toast()` | Uma frase curta, no passado: "Link do check-in salvo" |
| Ícone | `components/icons.tsx` | Traço, na cor do texto; não use emoji |

## TVs

- As medidas acompanham o quadro, não a janela: `cqw`, `cqh` e `min()`. Nunca `rem` ou `px` para texto. Uma TV pode estar dividida ou em pé.
- Tem de ser lido do outro lado da loja: poucos elementos e muito contraste.
- **O mais importante em cima:** as mesas (`.roster-board__place`, faixa amarela em maiúsculas) ficam acima dos inscritos.
- Listas de nomes em 4 colunas sempre que possível, em ordem alfabética, ocupando toda a largura.
- A lista mostra também o logo do jogo e o QR code. Quem pagou leva a etiqueta "PAGO", em verde.
- Confira sempre: tela inteira, dividida em duas e em pé, com poucos e com muitos nomes (18 e 108).

## Textos

- Português, frases curtas, do ponto de vista de quem organiza: "Parte da loja (%)", não "Percentual de retenção".
- O botão diz o que faz: "Salvar link", "Continuar".
- Quando falta algo, diga o que fazer: "Informe o preço dos boosters na etapa 1".
- Dinheiro com `prizeAmount`: R$ 1.111,50. Unidade no rótulo do campo: "(R$)", "(%)".

## Antes de dar uma tela por pronta

1. Cabe em 1366×768 com o mínimo de rolagem? Listas de nomes mostram pelo menos 12?
2. As cores, letras e medidas novas vêm dos tokens?
3. Tudo tem nome para leitor de tela (`aria-label`), funciona pelo teclado e mostra o foco?
4. Dá para desfazer ou apagar o que acabou de ser criado?
5. Foi vista em imagem com dados reais: vazia, com pouco e cheia?

## O que o teste não deixa passar

No painel, tamanho de letra, canto e cor da escala só entram pelo token. Medida solta em `rem` só para
números muito grandes (acima de 2,1rem). Nas TVs as medidas são `cqw`, `cqh` e `cqmin`, mas as cores são as mesmas.
