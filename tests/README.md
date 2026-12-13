# Testes

Testes automáticos usados durante o desenvolvimento (Playwright + Chromium, sem nada instalado no projeto).

**No PC (Windows)**: instale o Node.js e o Python; na pasta do projeto rode `py -m http.server 8765` num terminal e os testes em outro
(`npm i -g playwright` e `npx playwright install chromium` uma vez). No Linux/Mac é `python3 -m http.server 8765 &`.

**Ferramentas de revisão do 3D** (não são testes, servem para olhar e medir os movimentos): `tools/revisao/quadros.js`
(quadros de cada movimento, certo e com erro), `tools/revisao/cena.js` (roda JS no Atlas 3D e tira prints) e
`tools/revisao/como-fazer-print.js` (print da página Como fazer, escuro e claro). Como usar: comentário no topo de cada arquivo.

```bash
# na pasta do projeto
python3 -m http.server 8765 &          # serve o app
npm i -g playwright && npx playwright install chromium   # só se ainda não tiver
node tests/clique.js                    # toque nos músculos e juntas
node tests/variacoes.js                 # sinergistas e variações (1.325 combinações)
node tests/arrastar.js                   # painel do Atlas e janelas que se arrastam (simula o dedo)
node tests/modos.js                      # Atlas › seletor de modos: arrastar, setas, ordem, acompanha o modo
node tests/paginas.js                    # arrastar para o lado passa de página em página, a página segue o dedo, vibra (e não no boneco/campos)
node tests/abas.js                       # barras de abas: a pílula desliza ao tocar e segue o dedo ao arrastar
node tests/reordenar.js                  # Meus treinos: segurar a alça ≡ e arrastar muda a ordem
node tests/ordem-treinos.js              # Meus treinos: as 7 ordens (Do meu jeito, A–Z, Mais novos/antigos, Feitos recentemente, Mais feitos, Mais exercícios) e a escolha salva
node tests/ordem-forca.js                # Força › Nível por grupo: mais forte primeiro (padrão), mais fraco primeiro, A–Z, ordem do corpo; exercícios do grupo na mesma ordem; escolha salva
node tests/cor-destaque.js               # Cor de destaque: roxo troca título, aba, músculo no 2D e no 3D, logo e gráfico; apagar continua vermelho; laranja deixa sinergistas amarelos; Vermelho volta ao normal (THREE_DIR sem internet)
node tests/instalar.js                   # Instalar no computador: Chrome sem erros de instalação; botão no topo e em Configurações quando o navegador oferece; passos de Chrome, Edge, Safari e Firefox; apresentação "Instale no computador"; celular sem estourar a largura; inglês e espanhol
node tests/conta.js                      # Conta e sincronização: dois aparelhos na mesma conta (junta sem duplicar, cria/muda/apaga chega no outro, sem internet envia depois, peso e nome da conta não se perdem, idioma fica, Sair e Apagar minha conta). Precisa de FIREBASE_DIR=<pasta do pacote firebase@13.1.0> e do emulador de login: npx firebase emulators:start --only auth --project demo-atlas
node tests/exercicios-novos.js           # Exercícios da 0.24: busca pelo nome da academia, nome, alvos e sinergistas, listas dos músculos, Como fazer, inglês e espanhol
node tests/apresentacao-instalar.js      # Tela Instale do carrossel: desenho de iPhone, Android e PC com os 3 quadros, dedo no botão certo, passa sozinho, tocar no passo mostra o quadro; app instalado não mostra
node tests/tres-d.js                     # boneco 3D: botão, limites da câmera, toque igual ao 2D, Grupos/Cardio, juntas em Articulações, botão pequeno com lista, ♀ troca para o corpo feminino e tocar nos seios (aura translúcida) escolhe o peitoral; ⤢ fora do celular (sem internet: THREE_DIR=<pasta do three@0.160.0>)
node tests/boneco-padrao.js              # o Atlas abre em 3D sem o botão; Configurações › Boneco do Atlas: só 2D, 2D e 3D (botão aparece), só 3D; fica salvo (sem internet: THREE_DIR=…)
node tests/tres-d-progresso.js           # 3D no Progresso › Músculos e na Força (cores, toque, Frente/Costas), foto 3D no cartão de Stories, botões em "2D e 3D", "Só 2D" (sem internet: THREE_DIR=…)
node tests/grupos.js                     # Atlas › Grupos: 6 cores, lista que abre, destaque sem abrir exercícios, idiomas
node tests/treinos-famosos.js           # Treinos dos famosos: exercícios/variações válidos, filtros, programa todo, idiomas
node tests/janelas.js                   # Montar treino, Trocar, Treinos prontos, Cartão para Stories
node tests/aovivo.js
node tests/conquistas.js
node tests/como-fazer.js
node tests/como-fazer-aovivo.js
node tests/como-fazer-json.js           # sem navegador: pt/en/es do "Como fazer" batem
node tests/peso.js
node tests/treinos-prontos.js
node tests/treino-do-dia.js       # Treinos › + Treino só para hoje (montar e registrar sem o Ao vivo)
node tests/busca-crossover.js     # Crossover (exercício próprio, em pé): nomes, busca e troca dos treinos antigos "Crucifixo › polia"
node tests/esqueleto.js           # 3D › Músculos · Raio-X · Esqueleto (esqueleto dentro do corpo, toque no Raio-X, ♂/♀)
node tests/abrir-inicio.js        # abre sempre em Atlas › Músculos; Cardio com boneco grande; ♂/♀ em Configurações
node tests/rig.js                 # articulações do esqueleto: simetria, ossos rígidos, cada movimento para o lado certo, ROM
node tests/como-fazer-pagina.js   # modo Exercícios do Atlas + página Como fazer: botão no cartão, movimento com aparelhos, pausar/0,5×, folha, Voltar, pt/en/es, ♀
                                  # para poupar memória, rode em partes: PARTE=m, PARTE=f e PARTE=resto (no PowerShell: $env:PARTE="m"; node tests/como-fazer-pagina.js)
node tests/pose-exercicios.js     # músculos presos aos ossos + poses de teste (agachamento, terra, supino): mãos na barra, pés no chão
node tests/sequencia.js
node tests/cardio-carga.js              # carga nos Meus treinos e cardio (seletor, Registro, Ao vivo, avulso, Progresso, conquistas)
node tests/cardio-atlas.js              # Atlas › 🏃 Cardio: ordem por gasto, intensidade/tempo, músculos pintados, + no treino
node tests/cardio-conta.js              # cardio vale meio treino (20 min+, forte em dobro; dia de musculação não soma)
node tests/cardio-progresso.js          # cardio no boneco do Progresso (clarinho), anel da OMS e barras por dia
node tests/apresentacao.js              # carrossel da 1ª vez (iPhone, Android, computador, app instalado)
node tests/i18n-coleta.js pt && node tests/i18n-coleta.js en && node tests/i18n-coleta.js es && node tests/i18n-sobras.js
```

- Outro endereço: `BASE=http://localhost:9000/index.html node tests/clique.js`.
- Prints e coletas vão para `tests/out/` (fora do Git).
- Cada teste termina com `errs []` (ou `erros []`) quando a página não teve erros. Erros `ERR_TUNNEL_CONNECTION_FAILED` são só fontes da web bloqueadas no ambiente de teste.
- Os outros testes marcam `atlas-intro` com `addInitScript`, para o carrossel de boas-vindas não cobrir a tela. Teste novo: faça o mesmo.
- Os testes apagam o `localStorage` da página de teste e semeiam dados de exemplo; não use contra o seu celular.

Desde a 0.17 o app abre no 3D: os testes começam em 2D porque o `addInitScript` grava `fig:"2d"` no `atlas-conf` (o `tres-d.js` usa `"both"`). Em teste novo, copie essa linha.

## Conta e login com emulador do Firebase (Windows)

`tests/conta.js` e `tests/login.js` usam o **Auth Emulator** (`127.0.0.1:9099`, projeto fictício `demo-atlas`) e a cópia local de `firebase@13.1.0` (`FIREBASE_DIR`). O emulador exige **JDK 11+** (no Windows com JRE 8 no `PATH`, aponte para `D:\dev\jdk-17` ou JDK 21).

Preparo único fora do repositório (ex.: `C:\Users\guigu\atlas-shots\t66`):

```powershell
mkdir C:\Users\guigu\atlas-shots\t66; cd C:\Users\guigu\atlas-shots\t66
npm init -y
npm i firebase@13.1.0 firebase-tools
'{"emulators":{"auth":{"port":9099}}}' | Set-Content firebase.json
```

Como rodar no Windows (PowerShell):

```powershell
$env:JAVA_HOME = "D:\dev\jdk-17"
$env:Path = "$env:JAVA_HOME\bin;" + $env:Path
$env:NODE_PATH = "$env:APPDATA\npm\node_modules"
$env:FIREBASE_DIR = "C:\Users\guigu\atlas-shots\t66\node_modules\firebase"
# Se o ambiente restringir ~/.config/configstore/firebase-tools.json:
# $env:XDG_CONFIG_HOME = "$env:TEMP\xdg-firebase"

# Terminal 1 (raiz do repo):
py -m http.server 8765 --bind 127.0.0.1

# Terminal 2 (ou em 1 comando via emulators:exec):
cd C:\Users\guigu\atlas-shots\t66
npx firebase emulators:start --only auth --project demo-atlas

# Terminal 3 (raiz do repo):
node tests/conta.js
node tests/login.js
node tests/cardio-conta.js   # não usa emulador (testa contagem do cardio)
```

## Segurança (0.61)

- `seguranca-xss.js` — põe texto de ataque (HTML/script) em todos os campos do aparelho e num backup importado, abre todas as telas e confere que nenhum script roda.
- `seguranca-csp.js` — confere que a política de conteúdo (CSP) do `<head>` não bloqueia nada do app (2D, 3D, Stories, login, apresentação).
