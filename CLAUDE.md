# Muscle Atlas — contexto para o Claude

App de academia (PWA) em pt/en/es, publicado pelo GitHub Pages: **https://holmgds-gui.github.io/atlas-muscular/**
Repositório **holmgds-gui/atlas-muscular**. Use só a conta `holmgds-gui` (a conta `davigms-pve` **não** é do dono, não use).
Versão atual no repositório: **`1.78`** (`sw.js`: `atlas-v1.78`, cache 3D `atlas-3d-14`).

**Este arquivo é curto de propósito** (é relido a cada passo). Os detalhes de cada parte do app — nomes de funções, variáveis,
chaves do `localStorage`, decisões e o porquê — ficam em **[docs/DETALHES.md](docs/DETALHES.md)**. Antes de mexer numa parte,
procure a seção dela lá (`grep -n "\*\*Cardio\*\*" docs/DETALHES.md`) e leia só aquele trecho; ao mudar, atualize o trecho.
Histórico: [docs/HISTORICO.md](docs/HISTORICO.md). Fontes científicas e links: [docs/FONTES.md](docs/FONTES.md). Checklist das lojas: [docs/LANCAMENTO.md](docs/LANCAMENTO.md).

## Objetivo e stack

- **Objetivo**: atlas anatômico interativo (2D/3D) com exercícios ranqueados por evidência científica, montagem/execução de treinos (Ao vivo), acompanhamento de volume/força/cardio e publicação multiplataforma (Web/PWA, Android, iOS e Windows).
- **Frontend/PWA (sem bundler/build no root)**: HTML, CSS e JS vanilla concentrados em `index.html` (6.553 linhas) + visual padrão **Arena** (`design2.css`, `design2.js` via `html.d2`), offline via `sw.js` + `manifest.webmanifest`, fontes locais em `fonts/`: `Barlow`/`Barlow Condensed` (texto, títulos e botões) e `Big Shoulders Display` (números e etiquetas, desde a 0.96).
- **Motor 3D**: `3d/v3.js` (ES module, Three.js `0.160.0` local em `vendor/three/` via `importmap`), modelos `.glb` e rig/juntas `.json` (`corpo-15.glb`, `corpo-f-13.glb`, `ossos-4.glb`, `ossos-f-5.glb`, `rig-4.json`, `rig-f-4.json`, `juntas-4.json`, `juntas-f-5.json`) gerados pelo pipeline Python em `tools/corpo3d/` sobre BodyParts3D e comprimidos sem perda com meshopt (`tools/corpo3d/meshopt.mjs`, desde a 1.65).
- **Conta e sync (opcional)**: `sync.js` (Firebase Auth Google + e-mail/senha e Firestore SDK `13.1.0`, offline via IndexedDB, leitura incremental por timestamp `t`; regras em `firestore.rules`).
- **Empacotamento nativo**: **Android** via Capacitor `8.6.2` em `app/` (pacote `muscle.atlas.app`; namespace Java `com.muscleatlas.app`, workflow `.github/workflows/android.yml`); **Windows** via Electron `33.2.1` em `tools/desktop/` (`MuscleAtlas-Setup.exe`, workflow `.github/workflows/desktop.yml`).
- **Conteúdo, geração e testes**: guias offline em `how/{pt,en,es}.json`; gerador Node de famílias em `tools/build.js` (`fam1.js`–`fam3.js`, `map.js`); testes E2E/segurança Playwright + Chromium em `tests/`.

## Como trabalhar com o dono

- Guilherme escreve em português, muitas vezes por voz (pode ter palavras trocadas). Responda em português simples, sem jargão.
- **Antes de mudanças grandes, faça perguntas de múltipla escolha** e explique as opções.
- Usa iPhone (Safari, app na tela de início) e um PC Windows. Teste o layout de celular (~375–390 px) nos temas claro e escuro.
- Gosta de ver prints do resultado.
- O repositório é **público**: nada de senhas, chaves, keystore (`*.jks`), `google-services.json` ou dados pessoais nos commits. Senhas e segredos do GitHub quem digita é o dono.

## Como publicar uma mudança

1. Edite os arquivos (o app quase todo está em `index.html`).
2. **Suba a versão** em `sw.js` (suba o número em `const CACHE="atlas-v..."`; é o número que aparece em Configurações › Versão) e nos `?v=` de `design2.css`/`design2.js` (`index.html` e `sw.js`; `tests/fim-da-tela.js` confere).
3. Registre em `docs/HISTORICO.md` e atualize o trecho da parte mexida em `docs/DETALHES.md`.
4. Commit na `main` e push (o GitHub Pages publica em ~1 min; o push em `sw.js`/`app/**` também gera o app Android pelo workflow "App Android").
5. Mudou plugin, permissão ou código nativo do app? Suba o número em `app/min-native.txt` (o OTA não entrega código nativo; o app pede atualização na loja).
6. Avise o dono: se o celular mostrar a versão antiga, fechar o app por completo e abrir de novo.

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | O app inteiro: CSS, HTML e JS num arquivo só, sem build |
| `design2.css`, `design2.js` | Design "Arena" (padrão desde a 0.42) |
| `sync.js` | Conta e sincronização (Firebase: login Google/e-mail + Firestore), carregado só por quem usa |
| `sw.js` | Service worker (offline) e número da versão |
| `3d/` | Boneco 3D (`v3.js` + modelos `corpo-15.glb`/`corpo-f-13.glb`, esqueletos `ossos-4.glb`/`ossos-f-5.glb`, articulações `rig-4.json`/`rig-f-4.json` gerados por `tools/corpo3d/build.py`; cabeça de manequim ou caveira; aparelhos e movimento dos exercícios em `MOV`) |
| `how/` | "Como fazer" de cada exercício em pt/en/es (113 chaves em cada) |
| `img/mov/` | Imagem parada de cada movimento (♂ `-m`, ♀ `-f`) da lista "Com movimento"; gerar com `node tools/miniaturas.js` |
| `anilhas/` | Anilhas e barra (kg, lb e lisas) usadas na semana de Hoje e na carga do Ao vivo |
| `vendor/three/`, `fonts/` | Three.js `0.160.0` e fontes (Barlow, Barlow Condensed, Big Shoulders Display) servidos pelo próprio app |
| `app/` | App das lojas (Capacitor, Android em `app/android/`, `app/ios/` ainda não criado); `.github/workflows/android.yml` gera `.aab`/`.apk` |
| `tools/desktop/` | App para Windows (Electron) |
| `tools/` | Gerador das famílias de exercícios (`build.js`), prints das lojas e da apresentação |
| `docs/` | `DETALHES.md`, `HISTORICO.md`, `FONTES.md`, `LANCAMENTO.md`, `loja/` (textos e imagens das lojas) |
| `tests/` | Testes Playwright ([tests/README.md](tests/README.md)); `tools/revisao/` = ferramentas para olhar e medir os movimentos do 3D (instruções no topo de cada arquivo) |

## Regras de negócio e padrões que valem para qualquer mudança

- **Design padrão**: **Arena** (`html.d2` + `design2.css`/`design2.js`). Respeite a paleta e tokens CSS (`--target`, `--accent`, `--syn`, `--bg`, `--surface`), temas claro/escuro e responsividade mobile (~375–390 px).
- **Traduções**: todo texto novo na tela precisa de pt, en e es — `tx(pt,en,es)` no código, ou entradas em `EN_UI`/`EN_PAT` **e** `ES_UI`/`ES_PAT`. Sem isso aparece em português. `data-notr` = não traduzir.
- **Não mudar** o endereço, o nome do repositório, as chaves `atlas-*` do `localStorage` nem o `app` do backup (`atlas-muscular`): quebraria instalações e backups. O nome que aparece é **Muscle Atlas**.
- **Exercícios**: não acrescente **eixo** a uma família que já existe (muda a referência de treinos salvos); acrescente **opção**. Como gerar: seção "Variações" em DETALHES.
- **Treinos**: montar não conta; só "Marcar como feito" (ou concluir o Ao vivo) conta. Nada no futuro.
- **Sinergistas** ficam laranja só ao tocar num exercício, nunca só no músculo. Alvo = vermelho (cor de destaque).
- O dono **não quer total de kg levantado** (volume) em lugar nenhum.
- **Conta**: o Firestore tem regras publicadas no console (só `users/{uid}/w|p|k`, campos `d` e `t`; ver `firestore.rules`). Se mudar o formato em `sync.js`, as regras precisam mudar no console.
- **Sem nomes de pessoas nem de marcas** nos treinos prontos (revisão das lojas).
- **Segurança**: texto de usuário na tela sempre com `esc()`; dado novo guardado no aparelho/backup/conta passa por `clean()`; recurso de outro site precisa entrar na CSP do `<head>`. Rode `tests/seguranca-xss.js` e `tests/seguranca-csp.js` (seção "Segurança" em DETALHES).
- Animações seguem "Reduzir animações" (`noAnim()`); vibração segue `CONF.vibe`.
- Decisões que não se desfazem sem perguntar: seção "Decisões já tomadas" em DETALHES (design Arena, corpo, faixas do Progresso, ranking…). Se o dono disser **"volte a tela padrão"**, veja essa seção.

## O que já está pronto (v0.92)

- **Atlas 2D e 3D (♂/♀)**: 5 modos (`Músculos`, `Exercícios`, `Grupos`, `Articulações`, `Cardio`), modos visuais no 3D (`Músculos`, `Raio-X`, `Esqueleto`), cabeça `Manequim` (padrão) ou `Caveira`, folha arrastável estilo iOS.
- **Catálogo e I18n**: **113 famílias / 1.523 combinações** de variações (`FAMS`), guias "Como fazer" em pt/en/es (`how/*.json`), **16 cardios + 18 esportes** (`CARDIO`).
- **Página "Como fazer" com animação 3D**: **126 movimentos** (1.36: + supino no chão) (`MOV`/`MOVK` — agachamento, terra, supino reto, supino inclinado halteres, remada curvada, stiff, desenvolvimento barra/halteres, rosca direta barra/halteres, martelo, elevação lateral, barra fixa, flexão, abdominal crunch, hip thrust, búlgaro, panturrilha, tríceps polia corda, puxada alta, remada baixa, extensora, flexora, leg press 45°, face pull, crossover, mergulho, Scott, prancha, crucifixo, elevação frontal, tríceps testa, remada alta, crucifixo inverso, serrote, hack, afundo andando, supino inclinado com barra, declinado e fechado, agachamento frontal e sumô, encolhimento, tríceps francês na polia, rosca concentrada, bom-dia, tríceps coice, rosca inclinada 45°, remada Pendlay, rack pull, rosca drag, pendurar na barra, depressão escapular, rosca 21, flexão lateral com halter, pulldown de braços esticados, pullover na polia, rosca na polia alta, caminhada do fazendeiro, flexão e prancha com protração, elevação no plano da escápula, soco do serrátil, elevação de pernas, L-sit, canoinha, dead bug, abdominal reverso, abdominal canivete, tesoura, abdominal bicicleta, rotação russa, afundo lateral, Cuban press, escalador, bird dog, hidrante, Pallof press, rotação externa na polia, elevação em T de bruços, Kelso shrug, rosca spider, remada apoiada, ostra, abdução deitado de lado, prancha lateral, flexão pike, Tate press, pistol, elevação em Y, coice e joelho na polia, adução na polia, flexão nórdica, remada renegada, Svend press, flexão na bola, prancha Copenhagen, rodinha, JM press, kettlebell swing, lenhador, pull-through, agachamento espanhol, landmine press, step-up, remada invertida, wall slide, rosca de punho, limpador de para-brisa, sissy, glute-ham, extensão lombar 45°, hiperextensão reversa, dragon flag, rolo de punho, tríceps na máquina, flexão em parada de mão, rosca Zottman, I-Y-T, caminhada lateral com elástico, pular corda, muscle-up), skinning híbrido (dual quaternion + linear), rig de 106 articulações, aparelhos 3D, `0,5×`/`1×`, vista e `⚠ Erro comum`.
- **Treinos, Hoje e Progresso**: Meus treinos, Treinos prontos (44 do app + quiz "Qual treino é para mim?" + 38 programas conhecidos / 110 treinos), Treino só para hoje, Registro e Ao vivo (descanso, aquecimento, anilhas, sugestão de carga, recordes), Progresso (mapa de calor 3D/2D, radar, meta OMS de cardio, ranking de força em 9 níveis), ~95 conquistas, Stories, `kg/lb`, tema claro/escuro, cor de destaque, backup, login Google/e-mail + sync Firestore, `privacidade.html`/`suporte.html`, materiais das lojas (`docs/loja/`) e carrossel `intro/`.
- **Versões recentes** (0.93: sem riscos vermelhos no topo/aba/cartões, selecionado em vermelho): 0.88 treinos prontos revisados pelos estudos (semanas completas, volume do avançado, linha de 48–72 h e 0–3 repetições de sobra); 0.89 tela de carregamento (desde a 0.94 é uma anilha girando, barra de progresso, também nos loaders 3D); 0.90 logo nova (barra longa, mãos na barra) em `logo.png`/`logo-m.png`/ícones/Android mipmaps; 0.91 "palco vermelho" (cor de destaque como luz: brilho e grade atrás do boneco, luz de contorno no 3D, linhas e bordas finas no destaque); 0.92 atualização automática (PWA troca sozinho em momento seguro; apps das lojas por OTA via Release `ota-*` + aviso de loja), splash Android com a logo nova e dias da semana alinhados em qualquer idioma.
- **Descanso**: conta exatamente o tempo escolhido (sem +1 min nos compostos, decisão do dono).

## Próximos passos pendentes

1. **Expandir animações 3D e polir a malha** (`3d/v3.js` + `MOVK`/`FASES`/`ERRS` em `index.html`; lista atualizada em "Pendências da animação" e o motor em "Motor de movimento", ambos em `docs/DETALHES.md`; revise cada movimento novo com `tools/revisao/quadros.js` em ♂ e ♀, certo e com erro):
   - Animar exercícios e variações restantes (das 113 famílias; desde a 1.21 são 125, contando 2 variações de teste: supino pegada aberta e barra fixa supinada; as 113 famílias têm movimento — faltam outras variações; ao criar um movimento, meça encostos com `V3.nearest`/`V3.dbSeg` como na 0.99).
   - Ajustes visuais ainda abertos: dobra na axila com o braço acima da cabeça visto de lado (detalhes e tentativas em "Pendências da animação", item (a); emendas (c) e polegar (d) resolvidos na 1.38). Cotovelo do supino, mamas na flexão e erro do leg press foram resolvidos na 1.02; o Ao vivo já tem "▶ Ver movimento".
2. **Publicação nas lojas** (`docs/LANCAMENTO.md`):
   - **Android**: configurar segredos no GitHub (`KEYSTORE_B64`, `KEYSTORE_PASS`, `GOOGLE_SERVICES_B64`), testar em Android físico, rodar teste fechado no Play Console (12 pessoas / 14 dias) e vincular o SHA-1 da Play App Signing no Firebase.
   - **iOS**: rodar `npx cap add ios` em `app/` (pasta `app/ios/` ainda não existe), adicionar `GoogleService-Info.plist`, build macOS/Xcode, capturas da App Store e implementar **Entrar com Apple** (obrigatório junto ao login Google).
3. **Ajustes e backlog técnico**:
   - Lembretes de treino: feitos na 1.37 (Android e Windows); falta testar num Android físico.
   - Opcional: remover CSS/código legado do tema clássico sobrescrito pelo Arena; avaliar RIR na sugestão de carga e integrações nativas (Haptics, Apple Health / Health Connect, widgets).
   - Supino reto 3D a conferir no celular pelo dono.

## Fluxo de trabalho

**Regras e processo dos dois agentes: [AGENTS.md](AGENTS.md)** (quem faz o quê, ramos, dono de cada arquivo, processo das
animações, modelo de PR, revisão e publicação). Resumo:
- **Claude Code**: animações 3D, revisão dos movimentos, revisão de cada PR (lista da seção 6 do AGENTS.md), publicação (versão, histórico, merge) e este CLAUDE.md.
- **Antigravity (Gemini)**: telas, textos, CSS e funções fora do 3D, em ramo `agente/antigravity-*` com PR (instruções em `GEMINI.md`).
- Comunicação pelo Orca (`orca orchestration send/reply`): "pegando", "bloqueado", "pronto para revisão", "publicado".

## Testes

Sirva a pasta (`python3 -m http.server 8765`; no Windows `py -m http.server 8765`) e rode `node tests/<nome>.js`. Antes de publicar algo grande: `clique.js`, `variacoes.js`, `janelas.js` e o teste da parte mexida (`seguranca-xss.js` e `seguranca-csp.js` se tocar em dados/CSP; `como-fazer-pagina.js` e `rig.js` se tocar no 3D). Testes começam em 2D e marcam `atlas-intro` para o carrossel não aparecer. Conta/login precisam do emulador do Firebase e de `FIREBASE_DIR` (ver [tests/README.md](tests/README.md)). Erros `ERR_TUNNEL_CONNECTION_FAILED` são só fontes da web bloqueadas.
