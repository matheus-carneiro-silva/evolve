# Etapa 3: Árvore de passivas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gastar DNA numa árvore de 60 passivas, dentro do editor, para cumprir os requisitos das peças achadas e mudar o jeito de jogar.

**Architecture:** Os nós são dados em `content/tree.ts`. `core/tree.ts` faz as contas de preço, caminho e requisito, e `deriveStats` soma os efeitos aos das peças. O editor passa a trabalhar num rascunho único (corpo, árvore e peças desfeitas), que só vale ao sair. A tela da árvore é SVG.

**Tech Stack:** TypeScript 7, Vite 8, Vitest 5, Three.js 0.188, Playwright 1.63, Capacitor 9. Nenhuma dependência nova.

**Spec:** [TECHSPEC.md](../../TECHSPEC.md), seções 4, 5, 12 e 14, e [PRD.md](../../PRD.md), seções 6 e 7.

## Global Constraints

- `core` importa apenas `core` e `content`; `content` só tem dados e tipos de `core`. `core` nunca usa `three`, DOM, `Date` ou `Math.random`. `src/editor/{actions,snap,history,tree-view}.ts` são puros e seguem a mesma regra. `render` nunca altera o `World`.
- Bonito: até 60 chamadas e 150 mil triângulos. Leve: até 40 e 70 mil. Primeira carga até 400 KB comprimidos.
- Preço da enésima passiva: `8 + 3n`. Notável soma 20; mutação soma 60.
- Só se guarda a lista de nós comprados. `disponível = DNA ganho − custo da árvore`.
- Percentuais se somam, nunca se multiplicam. Limites de hoje valem: +60% de velocidade, +75% de giro, +100% de visão.
- Textos em pt-BR, todos em `src/ui/strings.ts`; nomes de nós em `content/tree.ts`. Alvos de toque de pelo menos 44 px.
- **Nenhum jogo salvo das etapas 1 e 2 pode se perder**, e nenhum DNA pode sumir.
- Fora desta etapa: luta, vida, dano, peças soltas em combate, chefes, som, nuvem.

## Ajustes em relação ao techspec

1. **A aba Árvore fica sempre visível.** O techspec a escondia até a primeira peça com requisito; o dono procurou e não achou.
2. **7 dos 60 nós dependem de luta** e aparecem fechados, com "Chega com as lutas". São sempre pontas, para nunca cortarem um caminho.
3. **Virar DNA pode ser desfeito** até tocar em Pronto, porque faz parte do rascunho. Por isso não pede confirmação.
4. **Nós inválidos num jogo salvo** são retirados, e o DNA deles volta sozinho. O jogo não é tratado como ilegível.

## A árvore

As três regiões usam o mesmo desenho, com 20 nós cada: Membrana (`m-`), Motilidade (`t-`) e Núcleo (`n-`).

```
centro ─ c1 ─ c2 ─┬─ a1 ─ a2 ─ a3 ─ A
          │       │             └── e1 ─ e2 ─ D
          │       │             ┌────┘ └─ x1 ─ mutação
          │       └─ b1 ─ b2 ─ b3 ─ B
          ├─ d1 ─ d2 ─ d3 ─ C        d3 liga as três regiões em anel
          └─ x2
```

- **+2 na característica da região:** c1, c2, a1, a3, b1, b3, d1, d3, e1, e2 (10 por região).
- **No Núcleo não há x2:** o lugar é da segunda mutação, também ligada a x1.
- Notáveis (A, B, C, D), mutações e x2 são **sempre pontas**. Assim, o caminho mais curto é também o mais barato.

| Nó | Membrana | Motilidade | Núcleo |
|---|---|---|---|
| a2 | alcance da boca +8% | giro +5% | visão +8% |
| b2 | rendimento +6% | recarga do jato −8% | alcance da boca +8% |
| d2 | velocidade +3% | velocidade +4% | visão +8% |
| x1 | rendimento +6% | velocidade +4% | rendimento +6% |
| x2 | *vida, com as lutas* | giro +5% | — |
| **A** | **Mordida larga:** mandíbulas alcançam 40% mais longe | **Barbatanas mestras:** nadadeiras rendem 50% mais | **Olhar aguçado:** olhos rendem 50% mais |
| **B** | **Goela:** engole presas maiores (regra `triturar`) | **Jato faminto:** comer adianta a recarga do jato em 1 s | **Sucção:** toda tromba puxa a comida de perto |
| **C** | *Farpas, com as lutas* | **Cauda livre:** a cauda rende inteira em qualquer lugar | **Digestão fina:** trombas rendem 25% mais |
| **D** | *Couraça, com as lutas* | **Deslize:** plana ao soltar o controle (regra `planar`) | *Toxinas, com as lutas* |
| **Mutação** | *Casca viva, com as lutas* | *Nado frenético, com as lutas* | **Quimiotaxia:** comida a até 3 raios vem até você, e −15% de velocidade. *Fotossíntese, com as lutas* |

## Requisitos

| Peça | Principal | Extra da aberrante |
|---|---|---|
| Mandíbula | 2 de Membrana | 3 de Núcleo |
| Tromba | 2 de Núcleo | 3 de Membrana |
| Nadadeira | 2 de Motilidade | 3 de Núcleo |
| Jato | 4 de Motilidade | 3 de Núcleo |

Mutante pede +2 na principal; aberrante, +4 nela e a extra. Cada número é multiplicado pelo tamanho da peça e arredondado para cima. Peças iniciais não pedem nada.

**Conta de referência:** a primeira passiva custa 11 e libera uma nadadeira comum. O jato comum sai por 25. Uma peça aberrante de jato pede 6 passivas, ou 111. Comer até o nível 5 dá 540, que pagam 16 passivas pequenas.

## Review Focus

1. Jogo da etapa 2 com jato no corpo e árvore vazia: abre, o jato funciona, e dá para entrar no editor e sair sem mudar nada (Tarefa 3).
2. Desfazer em DNA uma peça que está no corpo salvo e fechar o app antes de tocar em Pronto: o jogo abre com a peça e sem o DNA dela (Tarefa 4).
3. Devolver um nó do qual uma peça em uso depende: o editor diz qual peça e o que falta, e nada some (Tarefas 3 e 5).
4. Dois dedos na árvore, com um deles soltando no meio: a vista não pula nem compra um nó sem querer (Tarefa 6).
5. Árvore em 390×780, 780×390 e 360×640, girando no meio: todo nó é alcançável, e o cartão do nó não cobre o nó escolhido (Tarefa 6).

---

### Task 1: Os nós e as contas

**Files:** Create `src/content/tree.ts`, `src/core/tree.ts`; Modify `src/core/types.ts`; Test `tests/unit/tree.test.ts`

**Interfaces — Produces:**

```ts
type Trait = 'membrana' | 'motilidade' | 'nucleo'
type TreeEffect =
  | { trait: Trait; add: number }
  | { stat: StatId; percent: number; part?: PartId }   // sem part, vale para o corpo todo
  | { rule: RuleId }
interface TreeNode { id: string; name: string; region: Trait
  kind: 'pequeno' | 'notavel' | 'mutacao'; at: Vec2; links: string[]
  effects: TreeEffect[]; later?: true }                // later: chega com as lutas
TREE: Record<string, TreeNode>                         // o centro não é nó; c1 liga em 'centro'
priceOf(owned: number, kind: TreeNode['kind']): number // preço da próxima, com `owned` já compradas
treeCost(tree: readonly string[]): number
dnaLeft(player: Pick<PlayerState, 'dnaEarned' | 'tree'>): number
pathTo(tree: readonly string[], goal: string): string[]   // nós a comprar, em ordem; [] se já tem ou é `later`
dependents(tree: readonly string[], id: string): string[] // os que ficariam soltos sem ele
traitsOf(tree: readonly string[]): Record<Trait, number>
cleanTree(tree: readonly string[], dna: number): string[] // só conhecidos, ligados e pagáveis
```

- [ ] **Step 1:** Escrever os testes que falham:

```ts
// 60 nós: 44 pequenos, 12 notáveis, 4 mutações; 30 dão +2; 7 são `later`
// ligações valem nos dois sentidos; todo nó é alcançável do centro sem passar por `later`
// notáveis, mutações, x2 e `later` têm uma ligação só
// priceOf(0,'pequeno') 11; priceOf(1,'pequeno') 14; priceOf(0,'notavel') 31; priceOf(0,'mutacao') 71
// treeCost de 16 pequenos = 536; a ordem da lista não muda o custo
// pathTo([], 't-c2') = ['t-c1','t-c2']; pathTo(['t-c1'], 't-c2') = ['t-c2']; pathTo([], nó later) = []
// dependents(['t-c1','t-c2'], 't-c1') = ['t-c2']; num laço fechado, tirar um lado não solta ninguém
// cleanTree: tira id desconhecido, repetido, solto e `later`; com DNA de menos, corta do fim até caber
// 2.000 compras e devoluções sorteadas com semente: dnaLeft nunca fica negativo, e devolver tudo dá dnaEarned
// dois nós nunca ficam a menos de 1 unidade um do outro (o desenho usa essa unidade)
```

- [ ] **Step 2:** `npx vitest run tests/unit/tree.test.ts` → FAIL, módulo inexistente.
- [ ] **Step 3:** Implementar. As três regiões saem de um molde só, girado 120° por região, com a tabela de nomes e efeitos acima. `pathTo` é uma busca em largura a partir dos comprados.
- [ ] **Step 4:** O mesmo comando → PASS. `npm run typecheck` sem erros.
- [ ] **Step 5:** Commit `feat: nós e contas da árvore`.

### Task 2: Passivas mudam a criatura

**Files:** Modify `src/core/{stats,types,feeding,abilities}.ts`, `src/content/balance.ts`; Test `tests/unit/{stats,feeding,abilities}.test.ts`

**Interfaces — Consumes:** `TREE`, `TreeEffect`. **Produces:** `deriveStats({ body, items, tree })` com os efeitos; `RuleId` ganha `'jato-faminto' | 'cauda-livre' | 'quimiotaxia'`; `Stats.traits: Record<Trait, number>`.

- [ ] **Step 1:** Testes que falham:

```ts
// árvore vazia: Stats igual ao de hoje para STARTER_BODY e para o corpo da etapa 2
// 't-d2' soma 0,04 à velocidade; com muitas passivas, para em 1,6
// 'm-A' muda o alcance só da mandíbula; 'n-A' multiplica o efeito dos olhos por 1,5
// 't-C': cauda no nariz rende o mesmo que atrás; sem ele, metade
// 'n-B': tromba comum tem pulls true, e o filtro não
// 't-B': comer tira 60 passos de readyAt, sem passar do passo atual; sem jato, nada muda
// quimiotaxia: alga parada a 2,5 raios chega à boca em menos de 3 s; a 4 raios, não se mexe; velocidade −0,15
// quimiotaxia não puxa comida através de pedra nem a peça solta de um cisto
// criaturas do mapa não mudam com a árvore do jogador
```

- [ ] **Step 2:** `npx vitest run tests/unit/stats.test.ts tests/unit/feeding.test.ts tests/unit/abilities.test.ts` → FAIL nos novos.
- [ ] **Step 3:** Implementar, com os números em `balance.ts` (`chemotaxisReach: 3`, `hungryJetSeconds: 1`). A quimiotaxia reaproveita a força do sifão.
- [ ] **Step 4:** O mesmo comando → PASS; `npx vitest run` inteiro → PASS.
- [ ] **Step 5:** Commit `feat: passivas mudam a criatura`.

### Task 3: Requisitos

**Files:** Modify `src/content/parts.ts`, `src/core/{types,validate}.ts`; Test `tests/unit/validate.test.ts`

**Interfaces — Produces:**

```ts
PartDef.needs?: { main: [Trait, number]; wild: [Trait, number] }
needsOf(part: PartId, item: Item | null, scale: number): Partial<Record<Trait, number>>
missing(needs, has: Record<Trait, number>): Partial<Record<Trait, number>>   // {} quando dá para usar
buyFor(tree: readonly string[], needs): string[]   // nós a comprar, repetindo o +2 mais perto que falta
type BuildError = /* os de hoje */ | 'falta-requisito'
validateBuild(player: Pick<PlayerState,'items'|'level'|'tree'>, body: BodyPlan, before?: { body: BodyPlan; tree: string[] }): BuildError[]
```

`before` é a build com que a pessoa entrou. Uma peça que já estava nela, com o mesmo item, tamanho não maior e a mesma árvore, não é cobrada.

- [ ] **Step 1:** Testes que falham:

```ts
// tabela de requisitos: jato comum 4 T; mutante 6 T; aberrante 8 T e 3 N; em escala 1,4, 12 T e 5 N
// escala 0,7 num comum de 2: ceil(1,4) = 2
// peça inicial não pede nada, em qualquer escala
// buyFor([], jato comum) = ['t-c1','t-c2']; o resultado sempre cumpre o requisito, para toda peça e tipo
// todo requisito de peça comum e mutante cabe em 540 de DNA
// corpo antigo com jato e árvore vazia: válido como estava; aumentar o jato → 'falta-requisito'; mexer só na cor → válido
// devolver 't-c1' com nadadeira em uso → 'falta-requisito'
```

- [ ] **Step 2:** `npx vitest run tests/unit/validate.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** O mesmo comando → PASS; `npx vitest run` inteiro → PASS.
- [ ] **Step 5:** Commit `feat: requisitos das peças`.

### Task 4: Um rascunho só

**Files:** Modify `src/editor/{history,actions,editor}.ts`, `src/core/{world,items}.ts`, `src/platform/migrate.ts`, `src/app.ts`; Test `tests/unit/{editor,save}.test.ts`

**Interfaces — Produces:**

```ts
interface Draft { body: BodyPlan; tree: string[]; melted: number[] }   // melted: uids que viram DNA ao sair
MELT_DNA = { comum: 3, mutante: 8, aberrante: 20 }                      // em balance.ts
canMelt(player: PlayerState, draft: Draft, uid: number): boolean        // fora do corpo do rascunho, nem favorita nem keep
draftDna(player: PlayerState, draft: Draft): number                     // dnaLeft mais o das desfeitas
settle(player: PlayerState, draft: Draft): PlayerState                  // aplica tudo de uma vez
setBuild(world: World, player: PlayerState): void
```

- [ ] **Step 1:** Testes que falham:

```ts
// comprar, montar e desfazer peça entram no mesmo histórico, na ordem; limite de 50
// settle: soma o DNA, tira os itens desfeitos, troca corpo e árvore; o player original não muda
// desfazer em DNA uma peça que o corpo salvo usa não toca no player até settle
// DNA das peças desfeitas pode pagar passivas; desfazer essa ação com o DNA já gasto
//   volta também a compra, porque o histórico guarda rascunhos inteiros
// favorita, keep e peça em uso: canMelt falso
// salvamento com árvore ['nao-existe','t-c1','t-a3'] abre com ['t-c1']; growth e dnaEarned iguais
// salvamentos das etapas 1 e 2 abrem como antes
```

- [ ] **Step 2:** `npx vitest run tests/unit/editor.test.ts tests/unit/save.test.ts` → FAIL.
- [ ] **Step 3:** Implementar. O tanque de teste recebe `settle(player, draft)`. Favoritar vale na hora e não entra no histórico.
- [ ] **Step 4:** O mesmo comando → PASS; `npx vitest run` e `tests/e2e/editor.spec.ts` → PASS.
- [ ] **Step 5:** Commit `feat: rascunho único do editor`.

### Task 5: Abas e bolsa

**Files:** Modify `src/ui/{editor-panel,strings}.ts`, `src/ui/style.css`, `src/editor/editor.ts`; Test `tests/e2e/editor.spec.ts`

**Interfaces — Consumes:** `needsOf`, `missing`, `buyFor`, `canMelt`, `draftDna`. **Produces:** `EditorView` ganha `openTree(goal?: string[])`, usado pela Tarefa 6.

- No alto, três abas: **Corpo**, **Bolsa** e **Árvore**, com o DNA disponível ao lado. Corpo é a tela de hoje.
- Na bandeja, a peça que ainda não dá para usar aparece apagada, com "faltam 3 de Núcleo". Tocar nela abre a árvore com o caminho marcado, em vez de pô-la no corpo.
- **Bolsa** lista as peças guardadas, com filtro por grupo, símbolo do tipo, bônus, requisito, comparação com a peça igual em uso, e os botões **Favoritar** e **Virar DNA (+8)**.

- [ ] **Step 1:** Testes que falham: peça sem requisito não vai para o corpo e leva à árvore; virar DNA soma o valor e o Desfazer devolve a peça; favorita não tem o botão; recarregar antes de Pronto mantém a peça; bolsa vazia explica onde achar peças; nas três telas do Review Focus, todo botão cabe e tem 44 px; arrastar peças continua igual.
- [ ] **Step 2:** `npx playwright test tests/e2e/editor.spec.ts --trace off` → FAIL nos novos.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** O mesmo comando → PASS. Conferir a olho as três telas.
- [ ] **Step 5:** Commit `feat: abas e bolsa`.

### Task 6: A tela da árvore

**Files:** Create `src/editor/tree-view.ts`, `src/ui/tree-panel.ts`; Modify `src/editor/editor.ts`, `src/ui/{strings.ts,style.css}`, `tests/helpers/architecture.ts`; Test `tests/unit/tree-view.test.ts`, `tests/e2e/tree.spec.ts`

**Interfaces — Produces:**

```ts
interface View { x: number; y: number; zoom: number }        // pixels por unidade da árvore
openingView(size: { w: number; h: number }): View             // centro no meio; nós com pelo menos 44 px
pan(view, by: Vec2, size): View                               // a árvore nunca sai inteira da tela
pinch(view, from: [Vec2, Vec2], to: [Vec2, Vec2], size): View // o ponto entre os dedos fica parado
reveal(view, node: Vec2, free: { x; y; w; h }): View          // traz o nó para a parte livre
createTreePanel(root, on: { buy(ids: string[]): void; sell(id: string): void; reset(): void }): { show(state): void; focus(ids: string[]): void }
```

- Um dedo arrasta; dois aproximam; no computador, roda do mouse e arrastar. Zoom entre a árvore inteira na tela e nós de 72 px.
- Tocar num nó abre o cartão: nome, efeito, caminho marcado e custo total. O botão **Comprar (25 DNA)** compra o caminho inteiro. Sem DNA, ele mostra quanto falta.
- Num nó já comprado, o botão é **Devolver (+14 DNA)**. Se outros dependem dele, o cartão diz quantos e os marca. **Refazer tudo** devolve todos, e o Desfazer volta atrás.
- Cada região tem cor e símbolo próprios. Comprado, disponível, distante e "chega com as lutas" se distinguem por forma, não só por cor.
- Cada nó é um botão com nome e estado para leitor de tela. As setas vão ao vizinho ligado naquela direção; Enter abre o cartão.

- [ ] **Step 1:** Testes que falham:

```ts
// unidade: pan preso às bordas; pinch com dedos parados não muda nada; zoom respeita os limites;
//   passar de dois dedos para um não desloca a vista; reveal deixa o nó dentro da área livre
// navegador: comprar 't-c2' direto compra os dois e desconta 25; com 24 de DNA o botão não compra
//   mandíbula apagada → tocar → árvore com o caminho → comprar → voltar → pôr no corpo → Pronto → recarregar: continua
//   devolver nó do meio é recusado; devolver o da nadadeira em uso mostra o que falta e trava Pronto
//   toque real de dois dedos, soltando um: nada é comprado e o cartão não abre
//   comprar tudo só pelo teclado até 'n-A'
//   três tamanhos de tela, girando com o cartão aberto: o nó escolhido continua à vista
//   duplo toque em Comprar não compra duas vezes
```

- [ ] **Step 2:** `npx vitest run tests/unit/tree-view.test.ts` e `npx playwright test tests/e2e/tree.spec.ts --trace off` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Os mesmos comandos → PASS. Conferir a olho as três telas, com a árvore vazia e com 16 nós.
- [ ] **Step 5:** Commit `feat: tela da árvore`.

### Task 7: Dicas, ritmo e desempenho

**Files:** Modify `src/ui/{hints,strings,hud}.ts`, `src/app.ts`, `src/content/{tree,parts,balance}.ts`, `tests/sim/{bot,pacing.test}.ts`; Test `tests/unit/hints.test.ts`

- Dica nova, uma vez: `arvore`, quando há DNA para a próxima passiva e o par ainda não foi chamado por isso: "Você tem DNA para uma passiva. Chame um par e abra a Árvore."
- O DNA no alto da tela passa a mostrar o **disponível**, e não o total ganho.
- O robô compra o que falta para a peça que quer usar e, sem peça esperando, a passiva mais barata.

- [ ] **Step 1:** Testes que falham: a dica aparece uma vez e só com DNA suficiente; três robôs (filtro, mandíbula, tromba), cinco sementes cada, chegam ao nível 5 entre 8 e 20 minutos na mediana, e nenhum passa de 30; todos usam ao menos uma peça achada antes de 6 minutos; nenhum fica 20 s sem comida à vista; ao chegar ao nível 5, cada um tem de 10 a 17 passivas.
- [ ] **Step 2:** `npx vitest run tests/unit/hints.test.ts tests/sim` → FAIL.
- [ ] **Step 3:** Implementar e ajustar só números em `content`.
- [ ] **Step 4:** O mesmo comando → PASS. `npx playwright test tests/e2e/bench.spec.ts --trace off` → PASS, com a primeira carga dentro de 400 KB.
- [ ] **Step 5:** Commit `feat: dicas e ritmo da etapa 3`.

### Task 8: Entrega

**Files:** Modify `docs/TECHSPEC.md`, `docs/PRD.md`; Create ou Modify `docs/MEDICOES.md`

- [ ] **Step 1:** Levar os ajustes deste plano ao techspec e ao PRD.
- [ ] **Step 2:** `npm run typecheck`, `npx vitest run` e `npx playwright test --trace off` → tudo passa. Enviar a branch e conferir o GitHub verde.
- [ ] **Step 3:** Revisão independente da etapa inteira, com o Review Focus acima. Corrigir o que for crítico ou importante, com teste antes.
- [ ] **Step 4:** Entregar o APK. O dono acha uma peça, vê o que falta, compra o caminho e a usa, no celular. Anotar o resultado em `docs/MEDICOES.md`.
