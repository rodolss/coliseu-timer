# LEIA-ME · Como instalar o ColiseuTCG Timer

Programa para Windows que controla os **timers dos torneios nas TVs da loja** a partir de um painel no
computador do balcão. Também mostra nas TVs o **calendário de torneios** quando não há timer rodando.

---

## 1. O que você precisa

- Um computador com **Windows 10 ou 11** (o do balcão).
- As **TVs ligadas no computador** por cabo HDMI (uma saída de vídeo para cada TV).
- **Internet** no computador (para as atualizações automáticas).

---

## 2. Baixar o instalador

1. Abra no navegador: **https://github.com/rodolss/coliseu-timer/releases/latest**
2. Em **Assets**, clique no arquivo **`ColiseuTCG-Timer-Setup-…exe`** (o número é a versão).
3. Espere o download terminar.

> Você só faz isso **uma vez**. Depois o programa se atualiza sozinho (veja o passo 7).

---

## 3. Instalar

1. Abra o arquivo baixado.
2. O Windows pode mostrar **"O Windows protegeu o computador"**. Isso acontece porque o programa é
   novo e não tem assinatura paga; ele é seguro. Clique em **Mais informações** e depois em
   **Executar assim mesmo**.
3. Siga o instalador e clique em **Instalar**. Ele não pede senha de administrador.
4. No fim, um atalho **ColiseuTCG Timer** aparece na área de trabalho.

---

## 4. Preparar o Windows (uma vez só)

**Cada TV precisa ser uma tela separada:**

1. Abra **Configurações do Windows › Sistema › Tela**.
2. Em várias telas, escolha **Estender estas telas**.

> Um divisor (splitter) de HDMI não serve: ele repete a mesma imagem em todas as TVs.

**Tire a barra de tarefas das TVs** (senão ela pode aparecer por cima do timer):

1. Abra **Configurações › Personalização › Barra de tarefas › Comportamentos da barra de tarefas**.
2. Desmarque **Mostrar minha barra de tarefas em todas as telas**.

---

## 5. Primeiro uso

1. Ligue as TVs e abra o **ColiseuTCG Timer**.
2. O **painel** abre no computador, e **cada TV aparece sozinha** como um card no painel.
3. Clique em **Identificar telas**: um número grande aparece em cada TV, para você saber qual é qual.
4. Em cada card de TV, clique na **engrenagem** para dar um nome a ela (ex.: "TV Entrada"), escolher a
   **saída de som** (o alarme toca na TV) e, se a TV estiver deitada ou em pé, **girar a imagem**.

---

## 6. Colocar a sua loja no programa

Em **Configurações › Sua loja**:

- **Nome da loja**: aparece no painel e nas TVs.
- **Escolher logo da loja…**: escolha uma imagem do logo (PNG ou JPG). Ele aparece nas TVs (faixa de
  baixo, tela de descanso e calendário) e no topo do painel.

Em **Configurações › Meu Computador**, deixe ligado **Iniciar com o Windows** para o programa abrir
sozinho quando o computador ligar.

---

## 7. Atualizações automáticas

Você **não precisa fazer nada**:

- O programa procura uma versão nova **ao abrir** e **a cada 4 horas**.
- Quando encontra, **baixa em segundo plano** e **instala quando você fechar o programa**.
  Ele **nunca reinicia sozinho** no meio de um torneio.
- Se quiser instalar na hora, o painel mostra uma faixa verde **"Nova versão pronta"** com o botão
  **Reiniciar agora**.
- A versão instalada aparece em **Configurações**.

**Seus dados ficam guardados:** campeonatos, calendário, histórico, prints e o logo da loja ficam numa
pasta separada do programa. As atualizações **nunca** apagam nem mudam esses dados.

---

## 8. No dia a dia

| Quero… | Faça |
|---|---|
| Criar um torneio agora | **+ Novo campeonato** › escolha o jogo e o formato › **Criar campeonato** |
| Agendar torneios | **Calendário** › clique no dia › preencha (jogo, formato, horário, inscrição) › **Salvar** |
| Colocar na TV | Arraste o campeonato até o card da TV, ou use **+ Adicionar campeonato nesta TV** |
| Iniciar / pausar | **Iniciar** / **Pausar** no card do campeonato |
| Dar mais tempo | **+30s**, **+1min**, **+5min** |
| Próxima rodada | **Próxima rodada**. Na última rodada, ele pergunta se encerra o torneio ou solta mais uma |
| Parar o alarme | **Confirmar término** |
| Parar tudo (anúncio, problema) | **PAUSAR TUDO** no topo. Depois, **RETOMAR TUDO** |
| Mostrar pareamento/resultado na TV | **Compartilhar Conteúdo** no card do campeonato |
| Avisar algo na TV | Campo **Mensagem na TV**, embaixo de cada TV (fica rolando na faixa de baixo) |

Torneios do **Calendário** aparecem sozinhos na lista de campeonatos quando o **check-in abre**, e só
podem ser iniciados no horário marcado.

---

## 9. Se algo der errado

- **Uma TV não aparece:** confira o cabo e o modo **Estender** (passo 4). Quando a TV é reconectada,
  ela volta sozinha ao painel.
- **O programa fechou ou o computador reiniciou:** abra de novo. Tudo volta como estava, e os timers
  continuam no tempo certo.
- **Sem som na TV:** na engrenagem da TV, escolha a **saída de som** dela e confira o volume da TV.
- **Quero testar sem as TVs:** ligue **Modo de teste (TVs em janelas)** em Configurações.
- **Não atualizou:** confira a internet do computador. Ele tenta de novo sozinho a cada 4 horas e
  sempre que é aberto.
