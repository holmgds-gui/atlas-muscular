# Regras para os agentes do Muscle Atlas

Este arquivo vale para **todos os agentes** que mexem no projeto: Claude Code e Antigravity (Gemini).
Leia-o inteiro antes de começar qualquer tarefa. Depois leia o `CLAUDE.md`, que traz o contexto do app, e só o trecho de
`docs/DETALHES.md` da parte que você vai mexer.

O dono é o **Guilherme**. Ele escreve em português, muitas vezes por voz. Responda a ele em português simples, sem jargão,
e mande **prints** do resultado.

---

## 1. Quem faz o quê

| Agente | Faz | Não faz |
|---|---|---|
| **Claude Code** | Animações 3D (`3d/v3.js` e os blocos `MOVK`/`FASES`/`ERRS` do `index.html`), revisão dos movimentos, **revisão de cada PR** (seção 6), **publicação** (versão, histórico, merge na `main`), manutenção do `CLAUDE.md` e deste arquivo | Mudanças grandes de tela sem perguntar ao dono |
| **Antigravity** | Telas, textos, traduções, CSS (`design2.css`), novas funções do app fora do 3D, documentação da parte que mexeu | Mexer em `3d/v3.js` ou nos blocos `MOVK`/`FASES`/`ERRS`; subir a versão em `sw.js`; dar push na `main` |

O **publicador** é o Claude Code. Só ele junta na `main`, sobe a versão em `sw.js` e escreve a entrada da versão em
`docs/HISTORICO.md`. Se o dono pedir para outro agente publicar, esse agente passa a seguir as mesmas regras do publicador.

---

## 2. Regra de ouro: um arquivo, um dono por vez

Os dois trabalham no mesmo repositório. Se dois mexerem no mesmo trecho ao mesmo tempo, um apaga o trabalho do outro.

- **Nunca** trabalhe direto na `main`. Cada tarefa vai num ramo: `agente/<nome>-<tema>`.
  Exemplos: `agente/claude-serrote-hack`, `agente/antigravity-tela-conquistas`.
- **Antes de começar**, avise no Orca o que vai pegar e quais arquivos vai mexer:
  `orca orchestration send "pegando: <tarefa> — arquivos: <lista>"`.
  Se outro agente já anunciou o mesmo arquivo, espere ele terminar ou combine pelo Orca.
- **Arquivos com dono fixo:**
  - `3d/v3.js` e os blocos `MOVK`, `FASES` e `ERRS` do `index.html` → só Claude Code;
  - `sw.js` (número da versão), `CLAUDE.md`, `AGENTS.md` e a entrada da versão em `docs/HISTORICO.md` → só o publicador;
  - `design2.css` → Antigravity (o Claude Code pode mexer quando o dono pedir direto a ele e avisar no Orca).
- **`index.html` é compartilhado.** Mexa só na parte da sua tarefa e faça `git pull --rebase origin main` antes de abrir o PR.
- Tarefas **pequenas**: no máximo 3 a 5 exercícios ou uma tela por PR.

---

## 3. Processo de cada tarefa (todos)

1. **Entender:** leia o pedido do dono. Se for mudança grande ou tiver mais de um jeito de fazer, **pergunte antes com
   opções de múltipla escolha**, explicando cada uma, e marque a recomendada.
2. **Anunciar** no Orca (seção 2) e criar o ramo a partir da `main` atualizada.
3. **Fazer** a mudança seguindo as regras do `CLAUDE.md`: textos novos em pt/en/es, `esc()` em texto do usuário,
   `clean()` em dado salvo, CSP para recurso de fora, "Reduzir animações", nada de total de kg levantado.
4. **Testar** com a pasta servida (`python3 -m http.server 8765`; no Windows `py -m http.server 8765`):
   - sempre: `node tests/clique.js`, `node tests/janelas.js` e o teste da parte mexida;
   - mexeu no 3D: `node tests/como-fazer-pagina.js`, `node tests/pose-exercicios.js` e `node tests/tres-d.js`;
   - mexeu em dados ou CSP: `node tests/seguranca-xss.js` e `node tests/seguranca-csp.js`.
5. **Olhar** o resultado no celular (390 px), nos temas claro e escuro, e tirar prints.
6. **Documentar:** atualize o trecho da parte mexida em `docs/DETALHES.md`. Escreva o que mudou e o porquê no texto do PR,
   não em `docs/HISTORICO.md`; o publicador copia de lá.
7. **Abrir o PR** para a `main` com o modelo da seção 5 e avisar no Orca:
   `orca orchestration send "pronto para revisão: <link do PR>"`.
8. Esperar a **revisão do Claude Code** (seção 6) e corrigir o que ele comentar no PR.
9. O **publicador** junta e publica (seção 7).

---

## 4. Processo das animações 3D (Claude Code)

Animação boa não vem de escrever o código, vem de **conferir**. Toda animação nova ou alterada passa por isto:

1. Leia em `docs/DETALHES.md` os trechos **"Motor de movimento"** e **"Pendências da animação"**.
2. Crie a entrada em `MOV` (`3d/v3.js`): setup, mãos, aparelho, pose de início `a`, pose de fim `b`, tempos `t`,
   câmera `cam` e o erro comum `err`. Depois crie, no `index.html`, a regra em `MOVK`, as fases em `FASES` e o erro em
   `ERRS`, em pt/en/es.
3. Gere os quadros e **olhe as imagens**:
   `node tools/revisao/quadros.js saida.png m <chave> <chave>:erro`, repita com `f` (boneco feminino) e use `@graus`
   para girar a câmera.
4. **Meça os encostos** com `tools/revisao/cena.js` (`V3.nearest`, `V3.dbSeg`, `V3.lowest`, `V3.motionInfo`):
   - mão na barra ou no halter: no máximo **1,2 cm**;
   - eixo da barra a pelo menos **1,4 cm** do corpo (sem contar mãos e antebraços);
   - eixo da cabeça do halter a pelo menos **~6 cm** do corpo;
   - nada abaixo do chão (mais que −1,2 cm).

   Confira a versão certa e a com erro, nos bonecos masculino e feminino.
5. Ajuste os ângulos e **repita** até passar. Se não houver jeito de passar, troque o erro comum por outro que funcione e
   anote o motivo em "Pendências da animação".
6. Rode `node tests/como-fazer-pagina.js` até dar **"tudo ok"** e inclua a chave nova na lista do boneco feminino do teste.
7. Gere a imagem parada do movimento para a lista "Com movimento": `node tools/miniaturas.js mf <chave>` (cria
   `img/mov/<chave>-m.webp` e `-f.webp`; rode de novo se mudar a pose ou o aparelho de um movimento que já existe).
8. Mande ao dono os prints da página Como fazer de cada movimento novo.

---

## 5. Modelo do Pull Request

```
O que muda: <1 a 3 frases em português simples>
Pedido do dono: "<frase dele>"
Arquivos: <lista>
Testes rodados: <lista> — todos "tudo ok"/"OK"
Prints: <anexos, claro e escuro, 390 px>
Pendências: <o que ficou para depois, ou "nenhuma">
```

---

## 6. Revisão (Claude Code)

O Claude Code revisa cada PR do Antigravity com esta lista, comenta no PR o que precisa corrigir e só junta na `main`
quando estiver tudo certo e com os testes passando. Os PRs do próprio Claude Code passam pela mesma lista antes de juntar.

- [ ] O ramo é `agente/...` e o PR não mexe em arquivo de outro dono (seção 2).
- [ ] `sw.js` e a entrada da versão em `HISTORICO.md` só mudam no PR do publicador.
- [ ] Todo texto novo na tela tem pt, en e es.
- [ ] Texto de usuário passa por `esc()`; dado novo salvo passa por `clean()`; nada de fora sem entrada na CSP.
- [ ] Nenhuma senha, chave, keystore ou dado pessoal (o repositório é público).
- [ ] Não mudou chaves `atlas-*` do `localStorage`, o `app` do backup nem o endereço.
- [ ] Não acrescentou eixo a uma família de exercícios que já existe (só opção).
- [ ] Nenhum total de kg levantado aparece em lugar nenhum.
- [ ] Animações seguem "Reduzir animações"; vibração segue `CONF.vibe`.
- [ ] O texto do PR mostra os testes rodados e os prints.
- [ ] `docs/DETALHES.md` foi atualizado na parte mexida.

Se algum item falhar, comente no PR pedindo a correção. Não junte PR com teste falhando.

---

## 7. Publicação (só o publicador)

1. `git pull` e conferir que o PR passou na revisão (seção 6) e está com os testes passando.
2. Juntar na `main`.
3. Subir a versão em `sw.js` (`const CACHE="atlas-v..."`) e atualizar a linha "Versão atual" do `CLAUDE.md`.
4. Escrever a entrada da versão em `docs/HISTORICO.md` com base no texto do PR.
5. Se mudou plugin, permissão ou código nativo, subir o número em `app/min-native.txt`.
6. Rodar de novo `clique.js`, `janelas.js` e o teste da parte mexida, e depois dar push.
7. Avisar o dono com os prints e lembrar: "se o celular mostrar a versão antiga, feche o app por completo e abra de novo".
8. Avisar no Orca: `orca orchestration send "publicado: v<versão>"`.

---

## 8. Comunicação no Orca

- **Ao começar:** `pegando: <tarefa> — arquivos: <lista>`
- **Ao travar:** `bloqueado: <o quê> — preciso de: <quem/o quê>`
- **Ao terminar:** `pronto para revisão: <link do PR>`
- **Ao publicar:** `publicado: v<versão>`
- Pergunta para o dono vai **para o dono**, com opções de múltipla escolha, e não para outro agente.

---

## 9. Proibido para todos

- Push direto na `main` sem ser o publicador.
- Apagar arquivo, ramo ou histórico sem o dono pedir.
- Usar a conta `davigms-pve` (não é do dono). Use só a `holmgds-gui`.
- Pôr senha, chave, keystore (`*.jks`), `google-services.json` ou dado pessoal no repositório.
- Desfazer uma "Decisão já tomada" (seção em `docs/DETALHES.md`) sem perguntar ao dono.
- Nomes de pessoas ou marcas nos treinos prontos.
