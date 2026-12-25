# Etapa 2: Editor e peças — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Achar peças com variações em cistos e montar a própria criatura com o dedo, num editor dentro dos ninhos, com cada peça mudando o jeito de nadar e comer.

**Architecture:** Peças e bônus são dados em `content`; `core/stats.ts` transforma a build em números que a simulação usa. A lógica do editor é um conjunto de funções puras em `src/editor`, e a tela só as chama. O salvamento passa para o formato V2, que já prevê a árvore.

**Tech Stack:** TypeScript 7, Vite 8, Vitest 5, Three.js 0.188, Playwright 1.63, Capacitor 9. Nenhuma dependência nova.

**Spec:** [TECHSPEC.md](../../TECHSPEC.md), seções 4, 9, 12 e 14, e [PRD.md](../../PRD.md), seção 6.

## Global Constraints

- `core` importa apenas `core` e `content`; `content` só tem dados e tipos de `core`. `core` nunca usa `three`, DOM, `Date` ou `Math.random`. `src/editor/{actions,snap,history}.ts` são puros e seguem a mesma regra. `render` nunca altera o `World`.
- Passo fixo de 1/60 s. No máximo 60 criaturas e 250 comidas.
- Bonito: até 60 chamadas e 150 mil triângulos. Leve: até 40 e 70 mil. Primeira carga até 400 KB comprimidos.
- Escala de peça de 0,7 a 1,4, e até 1,0 nas iniciais. Giro de ±45°. Comprimento e largura do corpo de 0,8 a 1,3. Limite de peças: 4 + nível.
- Um par espelhado conta como uma peça e usa um item.
- Textos em pt-BR, todos em `src/ui/strings.ts`. Alvos de toque de pelo menos 44 px.
- Números de equilíbrio em `balance.ts`, `parts.ts` ou `bonuses.ts`, nunca soltos no código.
- **Nenhum jogo salvo da etapa 1 pode se perder.**
- Fora desta etapa: luta, dano, requisitos, árvore, peças soltas em combate, chefes, som, nuvem.

## Ajustes em relação ao techspec

1. **Peças desta etapa:** as três iniciais (filtro, olho, cauda) e quatro encontradas: **nadadeira, mandíbula, tromba e jato**. Espinho e placa só fazem sentido com luta, e Cílios vem do Bolhão; os três entram na etapa 4.
2. **O cisto do estreito** traz uma nadadeira agora. Na etapa 4 entra outro cisto ali, o do espinho, que aparece fechado também em jogos antigos.
3. **Virar DNA, favoritar e cistos com guardião** ficam para as etapas 3 e 4. Hoje o DNA não compra nada, e a pessoa destruiria peças à toa. Os campos já existem no salvamento.
4. **Sem abas:** a bandeja do editor já mostra a bolsa. As abas chegam com a árvore.
5. **Forma do corpo** passa a ter efeito: comprido nada mais rápido e gira pior.

## Antes de começar

O retorno do dono sobre a etapa 1 no celular (controle, mordida, dificuldade, quadros por segundo) pode mudar as Tarefas 4, 9 e 10. Abaixo de 60 quadros no modo bonito em aparelho intermediário, ou de 30 no leve em antigo, corrigir primeiro.

## Review Focus

1. Jogo da etapa 1, até no nível 5: abre com o mesmo corpo, DNA e nível, com tromba e nadadeira como itens (Tarefa 1).
2. Fechar o jogo com a peça ainda flutuando, ou com a bolsa cheia: a peça não se perde (Tarefa 6).
3. Segundo dedo, ligação ou troca de app no meio de um arrasto: a peça volta para onde estava, sem sumir nem duplicar (Tarefa 9).
4. Tirar a única boca, ou fechar o app no meio da edição: não sai com corpo inválido, e o corpo anterior continua salvo (Tarefa 9).
5. Editor em 390×780 e em 780×390, girando no meio: nada fica fora de alcance nem coberto (Tarefa 9).

---

### Task 1: Formato V2 e migração

**Files:** Create `src/core/items.ts`; Modify `src/core/{types,world,body}.ts`, `src/platform/{migrate,save}.ts`, `src/app.ts`; Test `tests/unit/save.test.ts`

**Interfaces — Produces:**

```ts
type Tier = 'comum' | 'mutante' | 'aberrante'
interface Item { uid: number; part: PartId; tier: Tier
  bonuses: { id: BonusId; value: number }[]; favorite: boolean; keep: boolean }
interface PlacedPart { /* como hoje */ item: number | null }
interface PlayerState { body: BodyPlan; items: Item[]; tree: string[]
  growth: number; level: number; dnaEarned: number; dryStreak: number }
STARTERS: readonly PartId[]                       // ['filtro', 'olho', 'cauda']
STARTER_BODY: BodyPlan                            // filtro, par de olhos, cauda
newPlayer(): PlayerState
interface SaveV2 { version: 2; savedAt: number; player: PlayerState; cysts: string[]
  bosses: string[]; hints: string[]; visited: MapId[]; at: { map: MapId; nest: NestId }; finished: boolean }
migrate(raw: unknown): SaveV2
```

- [ ] **Step 1:** Guardar um salvamento real da etapa 1, gerado pelo código atual no nível 5, em `tests/fixtures/save-v1.json`. Escrever os testes que falham:

```ts
// V1 → V2: growth, level e dnaEarned iguais; tromba e nadadeira viram 2 itens comuns,
//   cada PlacedPart aponta para o seu; cauda e olho ficam com item null
// V2 → V2: idêntico; migrar duas vezes dá o mesmo resultado
// recusa cada um: parts: [{}]; part desconhecida; scale NaN; length 9; color1 'vermelho';
//   item apontando para uid inexistente; o mesmo item em duas peças; uid repetido; nenhuma boca
// recusado → usa a cópia .bak e avisa; .bak também recusado → 'ilegivel', texto original intacto
// jogo novo: corpo com filtro, sem itens
```

- [ ] **Step 2:** `npx vitest run tests/unit/save.test.ts` → falha.
- [ ] **Step 3:** Implementar. A conferência do corpo fica numa função única, usada nas duas versões. Listas `unlocked` e `capsules` do V1 são ignoradas: eram sempre vazias.
- [ ] **Step 4:** `npm test && npm run typecheck` → passa. Commit `feat: salvamento V2 com itens`.

### Task 2: Peças como dados e estatísticas

**Files:** Create `src/content/parts.ts`, `src/core/stats.ts`; Modify `src/core/{types,body,feeding,abundance,contact,movement,step,world}.ts`, `src/content/{balance,species}.ts`, `src/render/scene.ts`; Test `tests/unit/{stats,feeding,movement}.test.ts`

**Interfaces — Produces:**

```ts
type StatId = 'velocidade' | 'giro' | 'visao' | 'rendimento' | 'alcance' | 'duracaoJato' | 'recargaJato'
type Effect = { stat: StatId; add?: number; percent?: number } | { rule: RuleId }
interface PartDef { id: PartId; group: 'boca' | 'nado' | 'sentido' | 'habilidade'
  slots: ('edge' | 'back')[]; effects: Effect[]; eats?: Record<FoodKind, number> }
PARTS: Record<PartId, PartDef>                    // substitui MOUTHS
interface Stats { speed: number; turn: number; vision: number; reach: number
  eats: Record<FoodKind, number>; engulf: number; rules: ReadonlySet<RuleId>
  jet: { seconds: number; recharge: number } | null }
deriveStats(build: Pick<PlayerState, 'body' | 'items' | 'tree'>): Stats
mouths(c: Creature, body: BodyPlan): { at: Vec2; eats: Record<FoodKind, number> }[]   // com espelhos
World.stats: Stats; setBuild(world: World, body: BodyPlan): void   // troca corpo e recalcula
```

- [ ] **Step 1:** Testes que falham:

```ts
// corpo inicial: speed 1.15, turn 1, vision 1.25, eats { alga: 1, carne: 0 }, jet null
// cauda a 60° em vez de 180° → +7,5%; limite entre os dois em 120°
// dez caudas → speed para em 1.6; giro em 1.75; visão em 2
// percentuais somam: 15% e 20% dão 1.35, não 1.38
// comprimento 1.3 → speed +4,5% e turn −9%; 0.8 → o inverso proporcional
// duas bocas: come com a que tocar; boca a 90° come de lado e não de frente
// boca espelhada come dos dois lados
// só filtro: não engole criatura, e presas não fogem dele
```

- [ ] **Step 2:** Implementar. Escala multiplica o efeito da peça. Espécies usam a mesma `deriveStats`, uma vez por espécie.
- [ ] **Step 3:** `npm test -- --exclude tests/sim/pacing.test.ts` → passa. O ritmo muda aqui e é acertado na Tarefa 10; registrar no ledger o tempo medido. Commit `feat: peças mudam o jeito de nadar e comer`.

### Task 3: Variações

**Files:** Create `src/content/bonuses.ts`; Modify `src/core/{items,stats,feeding,movement}.ts`; Test `tests/unit/items.test.ts`

**Interfaces — Produces:**

```ts
interface BonusDef { id: BonusId; part: PartId; name: string; range?: [number, number]; effect: Effect }
rollItem(rng: Rng, part: PartId, odds: Record<Tier, number>, uid: number): Item
itemName(item: Item): string                      // "Nadadeira ágil", "Tromba comprida com sifão"
bag(player: PlayerState): Item[]                  // itens fora do corpo
```

| Peça | Bônus numéricos | Bônus de comportamento |
|---|---|---|
| Nadadeira | ágil: giro +10 a 25%; veloz: velocidade +4 a 8% | **planar:** ao soltar, perde velocidade 3× mais devagar |
| Mandíbula | voraz: rendimento +10 a 25%; larga: alcance +15 a 30% | **triturar:** engole até 62% do próprio raio, e não 55% |
| Tromba | eficiente: rendimento +10 a 20%; comprida: alcance +20 a 40% | **sifão:** puxa comida a até 1 raio da boca |
| Jato | longo: duração +15 a 30%; ligeiro: recarga −10 a −25% | **esguicho:** empurra quem está atrás (Tarefa 4) |

Mutante tem um numérico. Aberrante tem um numérico e o de comportamento.

- [ ] **Step 1:** Testes que falham:

```ts
// mesma semente, mesmo item; 10 mil sorteios com 40/45/15 ficam a até 2 pontos do esperado
// valores sempre dentro da faixa, guardados com no máximo 2 casas
// comum 0 bônus, mutante 1, aberrante 2 com exatamente uma regra
// triturar: engole raio 0.6 com raio 1, sem ela não; planar e sifão têm efeito medido na simulação
// todo RuleId usado em content é tratado no core (lista exaustiva por tipo)
// todo BonusId tem nome; itemName nunca devolve 'undefined'
```

- [ ] **Step 2:** Implementar. `npm test` → passa. Commit `feat: peças com variações`.

### Task 4: Jato e botão de habilidade

**Files:** Create `src/core/abilities.ts`; Modify `src/core/{types,step,movement}.ts`, `src/platform/input.ts`, `src/ui/{hud,strings}.ts`, `src/ui/style.css`, `src/render/scene.ts`; Test `tests/unit/{abilities,input}.test.ts`, `tests/e2e/play.spec.ts`

**Interfaces — Produces:** `useAbility(world, intent, events)`; `World.ability: { readyAt: number; until: number }`; evento `{ type: 'abilityUsed'; part: PartId }`; `Input.press(): void`, chamado pelo botão.

- [ ] **Step 1:** Testes que falham:

```ts
// jato: 0,4 s a 3× a velocidade, na direção em que a criatura olha; recarga de 4 s contada do uso
// apertar durante a recarga não faz nada nem fica guardado
// sem jato no corpo, o botão não aparece e o toque do segundo dedo não faz nada
// jato contra pedra, borda e bloco de fartura: não atravessa
// esguicho afasta quem está a até 2 raios, num setor de 60° atrás
// Cmd ou Ctrl com tecla de nado: ignorada, e soltar o Cmd limpa as teclas (revisão da etapa 1)
// navegador: tocar no botão com um dedo enquanto o outro nada mantém o nado
```

- [ ] **Step 2:** Implementar. Botão no canto inferior direito, com 64 px e anel de recarga; bolhas atrás da criatura.
- [ ] **Step 3:** `npm test && npm run e2e -- --trace off` → passa. Commit `feat: jato`.

### Task 5: Pedras, estreito e segundo ninho

**Files:** Create `src/core/rocks.ts`; Modify `src/core/{types,step,spawner,nest}.ts`, `src/content/maps/gota.ts`, `src/render/props.ts`, `tests/sim/bot.ts`; Test `tests/unit/map.test.ts`

**Interfaces — Produces:** `MapDef.rocks: { at: Vec2; radius: number }[]`; `MapDef.calm: { at: Vec2; radius: number } | null`; `collideRocks(world)`; `reachable(map: MapDef, from: Vec2, to: Vec2, bodyRadius: number, blockers: { at: Vec2; radius: number }[]): boolean`, por inundação numa grade de 0,5.

**Mapa:** pedras de raio 6 a cada 7 unidades sobre o círculo de centro (−95, 0) e raio 55, só onde ficam dentro do mapa, com um vão de **4,2** em (−40, 0). Esse círculo é a área calma. Ninho 2 em (60, −60), raio 8.

- [ ] **Step 1:** Testes que falham:

```ts
// do ninho 1 ao ninho 2: com o vão tapado, reachable é false para corpo de 0,31 (nível 1)
// vão aberto: true para corpo de 1,2 (nível 5); false para 2,23 (gigante)
// 10 min com 5 sementes: gigante nunca nasce nem entra na área calma
// nada nasce dentro de pedra; ninguém atravessa pedra, nem com jato
// criatura empurrada entre pedra e jogador não gera valor inválido
// entrar no ninho 2, morrer e renascer lá; salvar e continuar lá
// os ninhos e a fartura continuam longe uns dos outros
```

- [ ] **Step 2:** Implementar. As pedras usam o lote de cenário existente, com aspecto diferente do ninho e da comida.
- [ ] **Step 3:** `npm test -- --exclude tests/sim/pacing.test.ts` → passa. Commit `feat: estreito e segundo ninho`.

### Task 6: Cistos

**Files:** Create `src/core/cysts.ts`; Modify `src/core/{types,step,world}.ts`, `src/content/{balance,maps/gota}.ts`, `src/app.ts`; Test `tests/unit/cysts.test.ts`

**Interfaces — Produces:**

```ts
interface CystDef { id: string; at: Vec2; radius: number; part: PartId }
World.cysts: { id: string; hits: number; open: boolean }[]
World.pickups: { item: Item; pos: Vec2; cyst: string }[]
eventos: { type: 'cystHit' | 'cystOpened'; cyst: string } | { type: 'itemFound'; item: Item } | { type: 'bagFull' }
createWorld(map, player, seed, nestId?, openCysts?: string[]): World
```

**Oito cistos na Gota**, dois de cada peça encontrada. O do estreito tem raio 2,2, fica em (−40, 0) e traz nadadeira. Um segundo fica na área calma, com tromba. Os outros seis ficam fora: dois perto da fartura, dois junto da borda e dois entre pedras soltas.

- [ ] **Step 1:** Testes que falham:

```ts
// abre com 3 golpes: qualquer boca, um a cada 0,5 s, ou batida a mais de 60% da velocidade
// encostar parado não conta; presas não abrem
// fechado é sólido; aberto deixa passar
// a peça flutua no lugar; tocar nela a põe na bolsa e emite itemFound uma vez
// bolsa com 40: fica na água, emite bagFull no máximo a cada 5 s; peças no corpo não contam
// o cisto só entra na lista salva quando a peça é pega: fechar o jogo antes traz o cisto de volta
// reabrir o jogo com o cisto salvo: aberto, sem peça, e o estreito passa
// os 8 são alcançáveis a partir do ninho 1 depois de abrir o do estreito; cada peça aparece 2 vezes
```

- [ ] **Step 2:** Implementar. Chances de 40/45/15. Salvar ao receber `itemFound`, com aviso do nome da peça.
- [ ] **Step 3:** `npm test -- --exclude tests/sim/pacing.test.ts` → passa. Commit `feat: cistos`.

### Task 7: Lógica do editor

**Files:** Create `src/editor/{snap,actions,history}.ts`, `src/core/validate.ts`; Modify `tests/helpers/architecture.ts`; Test `tests/unit/editor.test.ts`

**Interfaces — Produces:**

```ts
snap(body: BodyPlan, part: PartId, point: Vec2): PlacedPart['at'] | null   // point no espaço do corpo, em raios
type EditAction =
  | { do: 'pôr'; part: PartId; item: number | null; at: PlacedPart['at'] }
  | { do: 'mover'; uid: number; at: PlacedPart['at'] }
  | { do: 'ajustar'; uid: number; rot?: number; scale?: number }
  | { do: 'tirar'; uid: number }
  | { do: 'corpo'; length?: number; width?: number; color1?: string; color2?: string; pattern?: BodyPlan['pattern'] }
apply(body: BodyPlan, action: EditAction): BodyPlan
bestSpot(body: BodyPlan, part: PartId): PlacedPart['at']     // para quem toca em vez de arrastar
class History { constructor(first: BodyPlan); push(b: BodyPlan): void; undo(): BodyPlan | null; redo(): BodyPlan | null }
validateBuild(player: PlayerState, body: BodyPlan): BuildError[]   // 'sem-boca' | 'duas-habilidades' | 'pecas-demais' | 'item-invalido'
```

- [ ] **Step 1:** Testes que falham:

```ts
// a menos de 8° do nariz ou da traseira, ou de 0,08 da linha das costas → encaixa no centro e fica única
// lado de baixo vira o lado guardado; olho aceita contorno e costas; cauda só contorno
// ponto a mais de 0,6 do corpo → null
// apply nunca altera o original; escala e giro param nos limites; peça inicial para em 1,0
// pôr um item que já está no corpo é recusado: devolve o mesmo corpo
// 500 ações sorteadas: corpo sempre aceito por migrate, uids únicos, nenhum item duplicado
// histórico: 50 posições; desfazer e refazer 60 vezes; ação nova apaga o refazer
// validateBuild: cada erro sozinho e dois juntos
```

- [ ] **Step 2:** Implementar. `npm test -- --exclude tests/sim/pacing.test.ts` → passa. Commit `feat: regras do editor`.

### Task 8: Visual das peças, cistos e editor

**Files:** Create `src/render/editor-view.ts`; Modify `src/render/{creature-mesh,materials,props,scene,quality}.ts`; Test `tests/unit/{creature-mesh,editor-view}.test.ts`

**Interfaces — Produces:**

```ts
GameRenderer.drawEditor(view: EditorView, seconds: number): void
interface EditorView { body: BodyPlan; items: Item[]; selected: number | null
  ghost: { part: PartId; at: PlacedPart['at'] | null; point: Vec2 } | null
  area: { x: number; y: number; w: number; h: number } }        // parte livre da tela, em px
editorCamera(area, screen): { toBody(px: Vec2): Vec2; toScreen(p: Vec2): Vec2 }
```

- [ ] **Step 1:** Testes que falham:

```ts
// toScreen(toBody(p)) ≈ p, em 390×780 e 780×390
// a criatura no maior tamanho (1,3 × 1,3, peças em 1,4) cabe inteira na área livre
// geometria com jato e 9 peças: sem valor inválido e até 9 mil triângulos no modo bonito
```

- [ ] **Step 2:** Implementar. No editor a criatura fica com o **nariz para cima**. Mutante tem ponta clara; aberrante tem veios que pulsam. O cisto é uma bolha translúcida com a peça visível, com rachaduras a cada golpe. Peça solta gira devagar e brilha.
- [ ] **Step 3:** Capturar e conferir a olho: criatura com cada peça, os três tipos lado a lado, cisto com 0, 1 e 2 golpes, editor em pé e deitado. `npm test` sem o de ritmo → passa. Commit `feat: visual das peças e do editor`.

### Task 9: Tela do editor

**Files:** Create `src/editor/{editor,drag}.ts`, `src/ui/editor-panel.ts`; Modify `src/app.ts`, `src/ui/{hud,menus,strings}.ts`, `src/ui/style.css`; Test `tests/e2e/editor.spec.ts`

**Interfaces — Produces:** `openEditor(deps: { root, renderer, player, onLeave(body: BodyPlan): void }): { draw(seconds): void; back(): boolean; close(): void }`.

- [ ] **Step 1:** Testes no navegador que falham, em 390×780 e 1100×700:

```ts
// no ninho aparece "Evoluir"; fora dele, não; com o editor aberto a simulação não anda
// arrastar uma nadadeira da bandeja até o lado: corpo ganha um par, e a barra de giro sobe
// tocar na peça da bandeja, sem arrastar, põe no melhor lugar; também por teclado
// rolar a bandeja para o lado não começa um arrasto
// soltar fora do corpo remove; peça de item volta para a bandeja
// pointercancel, blur e segundo dedo no meio do arrasto: tudo como estava antes dele
// tirar a única boca: "Sair" desligado e o motivo na tela; recarregar a página: corpo anterior intacto
// alças e botões − e + de girar e aumentar; desfazer e refazer
// girar para 780×390 com peça selecionada: todos os botões dentro da tela e com 44 px
// Testar: nada com o corpo em edição e volta com o rascunho igual
// sair: corpo novo no jogo, salvo; recarregar e continuar mostra o corpo novo
// voltar do Android: solta a seleção, depois sai do teste, depois sai do editor se válido
// dois toques rápidos em Continuar, ou voltar durante o carregamento: uma tela só (revisão da etapa 1)
```

- [ ] **Step 2:** Implementar. Bandeja com os grupos Bocas, Nado, Sentidos, Habilidade e Corpo. A peça aparece 48 px acima do dedo. Tocar numa peça mostra um cartão com nome, bônus e o que sobe ou desce em relação à atual, calculado com `deriveStats`. Barras: velocidade, giro, visão, algas e carne. "Testar" usa um mundo pequeno, com algas e duas presas, sem salvar.
- [ ] **Step 3:** `npm test` sem o de ritmo e `npm run e2e -- --trace off` → passa. Capturar e conferir as telas. Commit `feat: editor`.

### Task 10: Dicas, ritmo e desempenho

**Files:** Create `src/ui/hints.ts`; Modify `src/content/balance.ts`, `src/render/scene.ts`, `src/bench.ts`, `tests/sim/{bot,pacing}.ts`; Test `tests/unit/hints.test.ts`, `tests/sim/pacing.test.ts`, `tests/e2e/bench.spec.ts`

**Interfaces — Produces:** `nextHint(world: World, seen: string[]): HintId | null`, com as dicas `nadar`, `comer`, `cisto`, `ninho` e `jato`, uma por vez e uma única vez por jogo salvo.

- [ ] **Step 1:** Testes que falham:

```ts
// cada dica aparece na condição certa, uma vez só, e fica salva
// robô com filtro abre o estreito, pega peças, troca de corpo no ninho 2 e chega ao nível 5
//   entre 8 e 20 min, na mediana de 5 sementes; nenhuma semente passa de 30
// quem começa só com filtro nunca fica sem comida ao alcance por mais de 20 s
// ?cena=fartura com o jogador cheio de peças respeita os dois orçamentos; primeira carga ≤ 400 KB
// "reduzir movimento" tira o pulso da mordida e suaviza a mudança de nível (revisão da etapa 1)
```

- [ ] **Step 2:** Ajustar só números de `content`. `npm test && npm run e2e -- --trace off` → passa, agora com o de ritmo. Commit `feat: dicas e ritmo da etapa 2`.

### Task 11: Conferência em aparelho real

- [ ] **Step 1:** Atualizar `docs/TECHSPEC.md` com os ajustes deste plano e enviar a branch. Conferir que o GitHub termina verde e entregar o APK de teste.
- [ ] **Step 2:** O dono instala o APK novo, acha uma peça, monta a criatura e nada com ela. APK de teste exige desinstalar o anterior, o que apaga o progresso dele; por isso a passagem do jogo da etapa 1 para a 2 é garantida pelos testes da Tarefa 1, e no aparelho só dá para conferir pelo link, quando existir.
- [ ] **Step 3:** Uma pessoa que nunca jogou monta uma criatura no celular sem ajuda. Anotar onde ela travou em `docs/MEDICOES.md`.
- [ ] **Step 4:** Corrigir o que travou essa pessoa antes da etapa 3.
