# Etapa 1: Nadar, comer e crescer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma Gota jogável do nível 1 ao 5, com presas, um gigante e um ponto de fartura, no navegador e em APK.

**Architecture:** `core` é uma simulação pura em passo fixo de 1/60 s que recebe `Intent` e devolve `GameEvent[]`. `render` lê o `World` com Three.js, `platform` cuida de entrada e salvamento, e a interface é HTML.

**Tech Stack:** TypeScript 7, Vite 8, Vitest 5, Three.js 0.188, Playwright 1.63, Capacitor 9.

**Spec:** [TECHSPEC.md](../../TECHSPEC.md) e [PRD.md](../../PRD.md). Em dúvida de aparência, `docs/referencia/`.

## Global Constraints

- `core` importa apenas `core` e `content`; `content` só tem dados e importa apenas tipos de `core`. `core` nunca usa `three`, DOM, `Date` ou `Math.random`. `render` nunca altera o `World`.
- Passo fixo de 1/60 s, no máximo 5 passos por quadro.
- No máximo 60 criaturas e 250 comidas ativas.
- Modo bonito: até 60 chamadas de desenho e 150 mil triângulos. Primeira carga até 400 KB comprimidos.
- Textos em português do Brasil, todos em `src/ui/strings.ts`.
- Código do teste visual não é copiado para `src/`.
- Repositório público: nenhuma chave ou senha entra no Git.
- Toque: alvos de pelo menos 44 px.
- Fora desta etapa: editor, luta, rivais, habilidades, correntes, chefes, som, nuvem.

## Review Focus

1. Aba oculta ou celular bloqueado por minutos: ao voltar, o jogo não avança de uma vez (Tarefa 8).
2. Segundo dedo, dedo que sai da tela ou ligação recebida: a criatura não fica nadando sozinha (Tarefa 8).
3. Salvamento corrompido ou armazenamento bloqueado: o jogo abre, avisa e não apaga o que não entendeu (Tarefa 6).
4. Renascer com o gigante em cima do ninho: não morre em seguida (Tarefa 4).
5. Girar o celular durante o jogo: imagem, controles e área visível continuam certos (Tarefa 9).

---

### Task 1: Projeto e regras de dependência

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/app.ts`, `.github/workflows/ci.yml`; Test `tests/unit/architecture.test.ts`

**Interfaces — Produces:** scripts `dev`, `build`, `typecheck`, `test`, `e2e`. Vite com `base: './'`, para servir na Cloudflare e no APK.

- [ ] **Step 1:** Criar o projeto com versões exatas travadas e `strict: true`.
- [ ] **Step 2:** Escrever `architecture.test.ts`, com a função `violations(files: Record<string, string>): string[]`:

```ts
expect(violations({ 'src/core/a.ts': "import * as T from 'three'" })).toHaveLength(1)
expect(violations({ 'src/core/a.ts': 'const x = Math.random()' })).toHaveLength(1)
expect(violations({ 'src/content/a.ts': "import { step } from '../core/step'" })).toHaveLength(1)
expect(violations({ 'src/content/a.ts': "import type { MapDef } from '../core/types'" })).toEqual([])
expect(violations({ 'src/core/a.ts': "import { S } from '../content/species'" })).toEqual([])
expect(violations(readSourceTree('src'))).toEqual([])
```

- [ ] **Step 3:** `npm test` → falha; implementar em `tests/helpers/architecture.ts`; `npm test` → passa.
- [ ] **Step 4:** CI em todo push: `npm ci`, `typecheck`, `test`, `build`.
- [ ] **Step 5:** `npm run build && npm run typecheck` sem erros. Commit `chore: projeto base`.

### Task 2: Mundo, passo fixo e movimento

**Files:** Create `src/core/{types,rng,vec,grid,world,step,movement,clock}.ts`, `src/content/maps/gota.ts`; Test `tests/unit/{rng,grid,clock,movement}.test.ts`

**Interfaces — Produces:**

```ts
type Vec2 = { x: number; y: number }; type Id = number
interface Rng { state: number }                       // serializável
nextFloat(r: Rng): number                             // [0,1)
interface MapDef { id: 'gota'; radius: number; nests: NestDef[]; abundances: AbundanceDef[] }
interface NestDef { id: string; at: Vec2; radius: number }
interface Creature { id: Id; species: SpeciesId | 'player'; pos: Vec2; prev: Vec2; vel: Vec2
  angle: number; prevAngle: number; radius: number; alive: boolean }
interface PlayerState { body: BodyPlan; growth: number; level: number; dnaEarned: number }
createWorld(map: MapDef, player: PlayerState, seed: number): World
step(world: World, intent: Intent): GameEvent[]
class Grid { constructor(cell: number); rebuild(items: Creature[]): void; near(p: Vec2, r: number): Creature[] }
class FixedClock { advance(elapsedMs: number): { steps: number; alpha: number } }
```

`BodyPlan`, `Intent`, `GameEvent` e `AbundanceDef` são os do techspec, em `types.ts`. Gota: raio 140, ninho `n1` em (−70, 0) com raio 8.

- [ ] **Step 1:** Testes que falham:

```ts
// rng: mesma semente gera a mesma sequência de 100 valores; todos em [0,1)
// grid: near() devolve o mesmo conjunto que a busca bruta em 200 posições sorteadas
expect(new FixedClock().advance(10_000).steps).toBe(5)          // e descarta o atraso
expect(speedAfter(2, { dir: { x: 1, y: 0 } })).toBeCloseTo(5, 1) // nível 1, em 2 s
expect(speedAfter(2, { dir: { x: 0, y: 0 } })).toBeLessThan(0.1)
// borda: 60 s nadando para fora termina com |pos| <= 140
// intenção com |dir| > 1 ou NaN é limitada a 1 ou tratada como zero
```

- [ ] **Step 2:** `npm test` → falha; implementar. Aceleração suavizada (constante de 0,4 s) e giro limitado a 5 rad/s.
- [ ] **Step 3:** `npm test` → passa. Commit `feat: simulação e movimento`.

### Task 3: Comer e crescer

**Files:** Create `src/content/balance.ts`, `src/core/{growth,feeding,body}.ts`; Test `tests/unit/{growth,feeding}.test.ts`

**Interfaces — Produces:**

```ts
radiusForLevel(level: number): number                 // 0.5 * 1.4 ** (level - 1)
baseSpeed(radius: number): number                     // 5 * (radius / 0.5) ** 0.7
levelForGrowth(growth: number): number                // limiares 25, 60, 105, 160
foodYield(foodRadius: number, eaterRadius: number): number
canEngulf(eater: number, target: number): boolean     // target <= 0.55 * eater
mouthPoint(c: Creature, body: BodyPlan): Vec2
interface Food { id: Id; kind: 'alga' | 'carne'; pos: Vec2; radius: number; source: string | null }
STARTER_BODY: BodyPlan                                // tromba, par de olhos simples, cauda
```

- [ ] **Step 1:** Testes que falham:

```ts
expect(radiusForLevel(5)).toBeCloseTo(1.92, 2)
expect(baseSpeed(1.9208)).toBeCloseTo(12.8, 1)
expect([0, 24, 25, 60, 105, 159, 160].map(levelForGrowth)).toEqual([1, 1, 2, 3, 4, 4, 5])
expect(foodYield(0.075, 0.5)).toBe(1); expect(foodYield(0.001, 0.5)).toBe(0.05)
expect(canEngulf(1, 0.55)).toBe(true); expect(canEngulf(1, 0.56)).toBe(false)
// comida tocada pela boca some e emite 'ate'; tocada pela cauda, não
// tromba: alga rende 0,7 e carne 2,1 de crescimento, com yield 1
// passar de dois limiares numa mordida emite dois 'levelUp', em ordem
// na etapa 1, growth acima de 160 mantém o nível 5
```

- [ ] **Step 2:** `npm test` → falha; implementar. Algas da Gota têm raio de 0,15 a 0,30. O raio do jogador vai ao novo valor em 1,5 s.
- [ ] **Step 3:** `npm test` → passa. Commit `feat: comer e crescer`.

### Task 4: Presas, gigante, morte e ninho

**Files:** Create `src/content/species.ts`, `src/core/{spawner,contact,nest}.ts`, `src/core/ai/{perception,behaviors}.ts`; Test `tests/unit/{spawner,contact,nest}.test.ts`, `tests/sim/soak.test.ts`

**Interfaces — Produces:**

```ts
interface SpeciesDef { id: SpeciesId; role: 'presa' | 'gigante'; body: BodyPlan
  radius: [number, number]; speedFactor: number; diet: 'algas' | 'carne'; sight: number }
type AiState = 'passear' | 'comer' | 'fartura' | 'cacar' | 'fugir'
spawnTarget(world: World): number                     // 10 em água aberta
viewRadius(level: number): number                     // meia diagonal da tela: 16 * raio
```

| id | Papel | Raio | Velocidade | Dieta |
|---|---|---|---|---|
| `pingo` | presa | 0,15–0,45 | 0,7 | algas |
| `virgula` | presa | 0,30–0,90 | 0,7 | algas |
| `bocarra` | gigante | 3,6 | 0,8 | carne |

Só uma `bocarra` por vez. Presas nascem com 0,3 a 0,5 do raio do jogador, dentro da faixa da espécie.

- [ ] **Step 1:** Testes que falham:

```ts
// toda criatura nasce a mais de viewRadius do jogador e some além de 3 * viewRadius
// jogador engole presa pequena com a boca: emite 'died' e rende como carne (2,1 com a tromba)
// jogador encosta o corpo na presa: os dois se empurram, ninguém some
// bocarra toca o jogador com a boca: 'playerDied'; com o corpo: só empurra
// após 'playerDied', em 72 passos o jogador está no ninho com growth, level e dnaEarned iguais
// gigante parado sobre o ninho: jogador renasce e continua vivo por 180 passos sem se mover,
//   e o gigante termina fora do raio do ninho
// presa com ameaça a menos de sight entra em 'fugir'; os demais estados duram no mínimo 0,6 s, mas fugir é imediato
```

`soak.test.ts`: 10 min simulados com entradas sorteadas, em 3 sementes. Nenhum `NaN`, limites de 60 e 250 respeitados, e a mesma semente produz o mesmo estado final.

- [ ] **Step 2:** `npm test` → falha; implementar. IA reavaliada a cada 6 passos, em turnos por `id % 6`.
- [ ] **Step 3:** `npm test` → passa, com a simulação longa em menos de 30 s. Commit `feat: criaturas, morte e ninho`.

### Task 5: Ponto de fartura

**Files:** Create `src/core/abundance.ts`; Modify `src/core/{spawner,world}.ts`, `src/content/maps/gota.ts`; Test `tests/unit/abundance.test.ts`

**Interfaces — Produces:** `interface AbundanceState { id: string; stock: number; phase: 'cheio' | 'esgotado'; awayFor: number }` e `updateAbundance(world: World): void`.

Dados: `{ id: 'a1', at: {x: 45, y: 35}, radius: 18, kind: 'algas', capacity: 120, crowd: 1.8, regrowSeconds: 180 }`.

- [ ] **Step 1:** Testes que falham:

```ts
// spawnTarget: 10 em água aberta, 18 com o jogador no centro de a1, nunca acima de 60
// densidade de comida em a1 fica entre 5 e 8 vezes a da água aberta
// comida com source 'a1' comida por jogador OU por presa reduz stock em 1
// stock < 12 → 'esgotado' e spawnTarget volta a 10
// regeneração só conta com o jogador fora da região ativa; após 180 s, stock = 120
// distância de a1 a todo ninho > 2 * (raio de a1 + raio do ninho)
// presa com fome, até 3 raios de a1, escolhe 'fartura' em vez de 'passear'
```

- [ ] **Step 2:** `npm test` → falha; implementar; `npm test` → passa, inclusive a simulação longa.
- [ ] **Step 3:** Commit `feat: ponto de fartura`.

### Task 6: Salvamento

**Files:** Create `src/platform/{save,migrate}.ts`; Test `tests/unit/save.test.ts`

**Interfaces — Produces:**

```ts
interface KeyValue { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void>
  remove(k: string): Promise<void> }                  // web: localStorage; Android: Preferences
type LoadResult = { status: 'vazio' } | { status: 'ok'; data: SaveV1 }
  | { status: 'recuperado'; data: SaveV1 } | { status: 'ilegivel' }
createSaveStore(kv: KeyValue): SaveStore               // chaves evolve.save.N e evolve.save.N.bak
migrate(raw: unknown): SaveV1                          // lança se não reconhecer
```

- [ ] **Step 1:** Testes que falham:

```ts
// salvar e carregar devolve o mesmo SaveV1; slot nunca usado é 'vazio'
// principal com JSON cortado e .bak válido → 'recuperado'
// os dois ilegíveis → 'ilegivel', e as duas chaves continuam intactas
// principal ilegível + novo save: o .bak válido não é sobrescrito pelo ilegível
// version 99 → 'ilegivel', sem apagar
// kv.set que lança → save() rejeita com SaveError; o jogo é quem avisa
// growth negativo, NaN ou level incoerente com growth são rejeitados por migrate
```

- [ ] **Step 2:** `npm test` → falha; implementar; `npm test` → passa. Commit `feat: salvamento local`.

### Task 7: Desenho

**Files:** Create `src/render/{scene,camera,creature-mesh,materials,water,props,quality}.ts`; Test `tests/unit/{creature-mesh,camera}.test.ts`

**Interfaces — Produces:**

```ts
buildCreatureGeometry(plan: BodyPlan): BufferGeometry  // atributos: position, normal, color, motion
viewSize(level: number, aspect: number): { w: number; h: number }
createRenderer(canvas: HTMLCanvasElement, quality: Quality): GameRenderer
interface GameRenderer { draw(world: World, alpha: number): void; resize(w: number, h: number, dpr: number): void
  setQuality(q: Quality): void; setReducedMotion(on: boolean): void
  stats(): { calls: number; triangles: number }; dispose(): void }
type Quality = 'bonito' | 'leve'
```

- [ ] **Step 1:** Testes que falham:

```ts
// geometria do STARTER_BODY: uma só, sem NaN, no máximo 2.500 triângulos, normais para fora
// par de olhos gera duas formas espelhadas em y
expect(area(viewSize(3, 0.5))).toBeCloseTo(area(viewSize(3, 2)))      // em pé = deitado
expect(viewSize(5, 1).w / viewSize(1, 1).w).toBeCloseTo(1.9208 / 0.5) // mundo encolhe
```

- [ ] **Step 2:** `npm test` → falha; implementar. Uma `InstancedMesh` por espécie, comida em lote, jogador em malha própria. Câmera em perspectiva de 42°, com leve inclinação. Luz fixa vinda de cima à esquerda. Névoa a 70% da área visível, +25% pelos olhos simples. Quem pode engolir o jogador ganha contorno escuro.
- [ ] **Step 3:** `npm test` → passa. Comparar uma captura com `docs/referencia/teste-visual-computador.png`: volume, luz do mesmo lado, sombra macia e fundo desfocado presentes. Commit `feat: visual do jogo`.

### Task 8: Entrada, laço e telas

**Files:** Create `src/platform/{input,lifecycle}.ts`, `src/ui/{hud,menus,strings}.ts`, `src/ui/style.css`; Modify `src/app.ts`; Test `tests/unit/input.test.ts`, `tests/e2e/play.spec.ts`

**Interfaces — Produces:** `createInput(el: HTMLElement): { read(): Intent; reset(): void; dispose(): void }` e `createLifecycle(cb: { pause(): void; resume(): void }): () => void`.

- [ ] **Step 1:** Testes de unidade que falham:

```ts
// dedo à direita do centro → dir.x > 0; soltar → zero; zona morta de 24 px
// dois dedos: soltar o segundo não para o nado; pointercancel do primeiro → zero
// blur → zero, inclusive com tecla ainda pressionada; diagonal no teclado tem |dir| = 1
```

- [ ] **Step 2:** Testes no navegador que falham, em 390×780 com toque e 1100×700:

```ts
// abrir → Novo jogo → arrastar 2 s → a posição mudou
// ocultar a página por 60 s simulados → ao voltar, a simulação avançou no máximo 5 passos, em pausa
// chegar ao nível 2, recarregar, Continuar → nível 2, no ninho
// 'evolve.save.1' corrompido → menu abre com aviso
// localStorage bloqueado → dá para jogar, com aviso de que não vai salvar
```

- [ ] **Step 3:** Implementar. Tela de jogo: vida (cheia nesta etapa), nível, DNA e pausa. Início: Continuar, Novo jogo com 3 espaços e confirmação ao substituir, Opções (qualidade, reduzir movimento, mostrar quadros por segundo). Salvar ao subir de nível, entrar no ninho e sair da página. No nível 5, aviso de fim desta versão, e o jogo continua. Para os testes, `window.__evolve` só existe em build de teste.
- [ ] **Step 4:** `npm test && npm run e2e -- --trace off` → passa. Incluir `e2e` no CI. Commit `feat: jogo jogável no navegador`.

### Task 9: Desempenho, rotação e ritmo

**Files:** Create `src/bench.ts`, `tests/sim/pacing.test.ts`, `tests/sim/bot.ts`, `tests/e2e/{bench,rotate}.spec.ts`; Modify `src/app.ts`

**Interfaces — Produces:** `?cena=fartura`: 60 criaturas e 250 comidas em volta do jogador, com mostrador de quadros por segundo (média e pior 1%), chamadas e triângulos. `botIntent(world: World): Intent`: vai à comida mais próxima e foge do gigante.

- [ ] **Step 1:** Testes que falham:

```ts
// ?cena=fartura: calls <= 60 e triangles <= 150_000; em 'leve', <= 40 e <= 70_000
// girar de 390×780 para 780×390 jogando: canvas cobre a tela, botão de pausa visível,
//   arrastar para a direita ainda leva para a direita
// robô chega ao nível 5 entre 8 e 20 min simulados, na mediana de 5 sementes
// carga inicial (js + css + fonte) <= 400 KB comprimidos
```

- [ ] **Step 2:** Implementar e ajustar apenas `balance.ts` e a densidade de comida até o ritmo caber na faixa.
- [ ] **Step 3:** `npm test && npm run e2e -- --trace off` → passa. Commit `feat: cena de desempenho e ritmo`.

### Task 10: Link e APK

**Files:** Create `capacitor.config.ts`, `android/`, `wrangler.jsonc`, `.github/workflows/{site,apk}.yml`, `docs/ANDROID.md`; Modify `src/platform/{save,lifecycle}.ts`; Test `tests/unit/release.test.ts`

**Interfaces — Produces:** segredos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

- [ ] **Step 1:** Teste que falha: `.gitignore` cobre `*.jks` e `*.keystore`; nenhum arquivo versionado tem essas extensões.
- [ ] **Step 2:** Capacitor com `webDir: 'dist'`, Preferences no salvamento, botão voltar abrindo a pausa, orientação livre. Identificador do app, já aprovado e definitivo: `io.github.evolvegame`.
- [ ] **Step 3:** `site.yml` publica na Cloudflare a partir da `main`, com o APK assinado no mesmo site, em `/evolve.apk`. Sem os segredos da Cloudflare, termina com aviso e não publica. `apk.yml` usa Java 21 e incrementa `versionCode` a cada execução. Sem a chave, gera só um APK de teste como arquivo da execução, com `teste` no nome, que nunca vai para o site.
- [ ] **Step 4:** `docs/ANDROID.md`: gerar a chave com `keytool`, guardar cópia, cadastrar os segredos, inclusive os da Cloudflare, instalar o APK no celular.
- [ ] **Step 5:** `npm test` → passa; `apk.yml` termina com o APK anexado. Commit `feat: link e APK`.

### Task 11: Conferência em aparelho real

- [ ] **Step 1:** O dono abre o link e instala o APK, joga até o nível 5, fecha e continua.
- [ ] **Step 2:** Anotar em `docs/MEDICOES.md` o modelo e os quadros por segundo de `?cena=fartura`, nos dois modos, em pelo menos um celular.
- [ ] **Step 3:** Abaixo de 60 no modo bonito em aparelho intermediário, ou de 30 no leve em antigo: corrigir antes da etapa 2.
