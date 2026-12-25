# Evolve: techspec da primeira versão

**Data:** 25/12/2026 · **Status:** aprovado em 25/12/2026 · **Baseado em:** [PRD.md](PRD.md)

Define *como* construir o que o PRD pede. Números de equilíbrio são pontos de partida, para ajustar jogando. Estruturas e contratos são decisões.

## 1. Decisões principais

| Decisão | Escolha | Por quê |
|---|---|---|
| Linguagem | TypeScript em modo estrito | As regras têm muitos dados interligados; erros aparecem antes de rodar |
| Desenho | Three.js, `WebGLRenderer`, shaders próprios | Mesma base do teste visual aprovado; cerca de 136 KB comprimida |
| Motor de física | Nenhum; colisão própria | Só há círculos e setores num plano. Um motor traria peso e comportamento difícil de controlar |
| Interface | HTML e CSS sobre a tela do jogo, sem framework | Poucas telas; botões e texto nítidos e acessíveis de graça |
| Regras × desenho | Separados: a simulação não conhece Three.js nem o navegador | Permite testar o jogo inteiro sem abrir tela |
| Android | Capacitor, com os arquivos dentro do APK | Mesmo código da web e funciona sem internet |
| Servidor | Só a cópia do progresso: Cloudflare Workers + D1, plano gratuito | Sem cadastro; o jogo funciona sem ele. Supabase foi descartado por pausar após 7 dias sem uso |
| Som | Gerado por código com Web Audio | Sem arquivos para baixar nem direitos de terceiros |

**Versões:** Node 22, Vite 8, Vitest 5, TypeScript 7, Three.js 0.188, Capacitor 9, Playwright para testes no navegador. Todas travadas no `package-lock.json`.

**Aparelhos:** Android 8 (API 26) ou mais novo, mínimo do Capacitor 9. No navegador, WebGL 2 em Chrome, Edge, Firefox e Safari atuais.

## 2. Arquitetura

```
 toque/mouse/teclas          salvamento
        │                        ▲
        ▼                        │
   ┌─────────┐  Intent   ┌──────────────┐  GameEvent[]  ┌──────────────┐
   │platform │──────────►│     core     │──────────────►│ audio, ui,   │
   │ entrada │           │  simulação   │               │ salvamento   │
   └─────────┘           │  60 passos/s │  World        └──────────────┘
                         └──────────────┘──────────────►┌──────────────┐
                                ▲       (só leitura)    │    render    │
                         ┌──────┴───────┐               └──────────────┘
                         │   content    │  peças, espécies, mapas, chefes
                         └──────────────┘
```

**Regras de dependência**, verificadas por teste automático:
- `core` importa apenas `core` e `content`. Nunca `three`, DOM, `Date` ou `Math.random`.
- `render` lê o `World` e nunca o altera.
- `content` contém dados, sem lógica, e importa apenas tipos de `core`.

### Pastas

```
src/
  core/      world.ts step.ts rng.ts grid.ts body.ts stats.ts growth.ts
             movement.ts contact.ts combat.ts feeding.ts spawner.ts
             abundance.ts hazards.ts abilities.ts nest.ts
             ai/ (perception, behaviors)   boss/ (bolhao, sugador)
  content/   parts.ts species.ts balance.ts maps/ (gota, poca)
  render/    scene.ts camera.ts creature-mesh.ts materials.ts water.ts
             props.ts effects.ts quality.ts
  editor/    editor.ts drag.ts history.ts
  ui/        hud.ts menus.ts hints.ts ending.ts strings.ts
  platform/  input.ts save.ts audio.ts lifecycle.ts
  app.ts     troca de telas e laço principal
tests/       unit/ sim/ e2e/
android/     projeto gerado pelo Capacitor
```

## 3. Laço e simulação

- **Passo fixo de 1/60 s**, com no máximo 5 passos por quadro. Acima disso, o jogo desacelera em vez de travar.
- O desenho interpola entre os dois últimos passos. Em telas de 120 Hz o movimento fica liso e as regras não mudam.
- Sorteios vêm de um gerador com semente guardado no `World`. Mesma semente e mesmas entradas dão o mesmo resultado, o que torna erros reproduzíveis.
- Aba oculta, app em segundo plano, editor ou menu aberto: a simulação para.

```ts
interface Intent { dir: Vec2; ability: boolean }      // |dir| de 0 a 1

function createWorld(map: MapDef, player: PlayerState, seed: number): World
function step(world: World, intent: Intent): GameEvent[]   // altera o world

type GameEvent =
  | { type: 'ate'; food: FoodKind; dna: number; growth: number }
  | { type: 'levelUp'; level: number }
  | { type: 'hit'; target: Id; source: Id; amount: number; at: Vec2 }
  | { type: 'died'; id: Id; by: Id | null }
  | { type: 'playerDied' }
  | { type: 'capsule'; part: PartId }
  | { type: 'nest'; nest: NestId }
  | { type: 'abilityUsed'; part: PartId }
  | { type: 'bossPhase'; boss: BossId; phase: string }
  | { type: 'bossDefeated'; boss: BossId }
  | { type: 'hint'; hint: HintId }
```

**Ordem do passo:** intenção e IA → movimento e perigos → grade espacial → contatos → comer e dano → habilidades → crescimento e mortes → reposição → eventos.

**Limites ativos:** 60 criaturas, 250 comidas. Uma grade espacial evita comparar todos com todos. Quem está a mais de 3 telas do jogador é removido.

## 4. Corpo e peças

O corpo é um dado pequeno. Simulação, desenho, editor e salvamento usam o mesmo.

```ts
interface BodyPlan {
  length: number; width: number          // 0,8 a 1,3
  color1: string; color2: string; pattern: 'listras' | 'pintas' | 'liso'
  parts: PlacedPart[]
}
interface PlacedPart {
  uid: number; part: PartId
  at: { on: 'edge'; angle: number }      // 0 = nariz, π = traseira
    | { on: 'back'; x: number; y: number } // -1 a 1, só o lado positivo de y
  rot: number                            // ±45°
  scale: number                          // 0,7 a 1,4
}
```

- **Simetria:** guarda-se só um lado; o espelho é calculado. Peças a menos de 8° do nariz ou da traseira, ou a menos de 0,08 da linha central das costas, encaixam no centro e ficam únicas. Um par conta como **uma** peça em custo e limite.
- **Onde cada peça encaixa:** bocas, espinhos, ferrão, nadadeiras, caudas, cílios, casca e habilidades no contorno; olhos, placa e antena no contorno ou nas costas.
- **Limite de peças:** 4 + nível de tamanho.
- **Validação:** `validateBody(plan, unlocked, level, dnaEarned): BodyError[]`. Exige ao menos uma boca, no máximo uma habilidade, peças liberadas, custo e limite respeitados. É usada pelo editor. Ao abrir um jogo salvo, um corpo que ficou caro demais por mudança de preços **continua valendo** até a próxima edição; peças desconhecidas são retiradas com aviso.

**DNA nunca é descontado.** Guarda-se só o total ganho: `disponível = ganho − custo do corpo atual`. Assim, tirar uma peça devolve tudo por construção, e desfazer não tem como criar ou perder DNA.

### Da peça ao efeito

`deriveStats(plan, level): Stats` é uma função pura, usada na luta e nas barras do editor.

| Peça | Custo | Efeito inicial |
|---|---|---|
| Filtro | 5 | Come algas, 100% de rendimento |
| Mandíbula | 15 | Come carne, 100%; 12 de dano por mordida |
| Tromba | 20 | Come os dois, 70% |
| Olho simples / composto | 5 / 20 | Visão +25% / +50%; composto revela quem está na lama |
| Cauda / dupla | 10 / 25 | Velocidade +15% / +28%; efeito cheio atrás, metade dos lados |
| Nadadeira | 10 | Giro +25% por par |
| Espinho | 15 | 10 de dano num setor de 50° |
| Ferrão | 30 | 22 de dano num setor de 25°; só até 60° do nariz |
| Placa | 15 | −50% de dano num setor de 70°; nas costas, −15% em tudo |
| Casca | 30 | −35% de dano em tudo, velocidade −15% |
| Cílios | 15 | Atraem comida a até 2 raios do corpo |
| Antena | 15 | Aponta para comida e ninho mais próximos |
| Jato | 20 | Arrancada de 0,4 s a 3× a velocidade; recarga de 4 s |
| Veneno | 25 | Rastro por 3 s, 8 de dano por segundo; recarga de 8 s |
| Choque | 30 | 15 de dano e 1,2 s de paralisia em 2,5 raios; recarga de 9 s |

Bônus repetidos somam até 60% de velocidade, 75% de giro e 100% de visão. Redução total de dano para em 70%. O corpo inicial tem filtro, um par de olhos simples e uma cauda, e começa já pago.

## 5. Tamanho, crescimento e câmera

Raio do jogador: `0,5 × 1,4^(nível − 1)`. Níveis 1 a 5 na Gota, 6 a 10 na Poça. O nível 6 vem ao vencer o Bolhão.

| Nível | Raio | Velocidade | Engole até | É engolido a partir de |
|---|---|---|---|---|
| 1 | 0,50 | 5,0 | 0,28 | 0,91 |
| 5 | 1,92 | 12,8 | 1,06 | 3,49 |
| 6 | 2,69 | 16,2 | 1,48 | 4,89 |
| 9 | 7,38 | 32,9 | 4,06 | 13,42 |
| 10 | 10,33 | 41,6 | 5,68 | 18,78 |

- **Regra de tamanho:** engole-se quem tem até 55% do próprio raio; entre isso e o inverso, há luta. Engolir criatura exige boca que coma carne. Quem só tem filtro não engole nem é obrigado a caçar.
- **O gigante da Gota tem raio 3,6:** engole você até o nível 5 e vira presa no nível 9. O da Poça tem raio 20 e continua ameaça até o nível 10.
- **Velocidade:** `5 × (raio / 0,5)^0,7`. A das outras criaturas é uma fração da velocidade base do jogador naquele nível (presas 0,7; gigante 0,8), para um gigante assustar sem ser impossível de fugir.
- **Comida pequena:** rende `raio da comida ÷ (0,15 × seu raio)`, entre 5% e 100%.
- **Crescimento para subir:** 50, 100, 160 e 230 pontos na Gota, o que dá cerca de 12 min a um robô; os da Poça serão calibrados do mesmo jeito. Alga rende 1, pedaço de carne rende 3.
- **DNA:** alga 1, carne 3, criatura derrotada 5, Bolhão 60, Sugador 120. A derrota dá DNA mesmo a quem não come carne.
- **Câmera:** altura proporcional ao raio, com transição de 1,5 s ao subir. O mundo encolhe na tela e o jogador mantém o mesmo tamanho aparente. Mostra a mesma área em pé e deitado, para nenhuma orientação ter vantagem.
- **Névoa:** o alcance da visão é 70% da área mostrada, mais os olhos. É calculada no shader pela distância até o jogador.

## 6. Contato e luta

- Cada corpo colide como **três círculos** ao longo do eixo. Cada peça vira um ponto ou setor no contorno, já girado com a criatura.
- No contato, calcula-se o ângulo do toque em cada corpo:
  1. Um pode engolir o outro e a boca certa tocou? Engole. Um gigante engole com a boca, não ao encostar o corpo.
  2. Mandíbula tocou? Morde.
  3. Espinho ou ferrão cobre o ângulo? Fere quem encostou.
  4. Placa ou casca cobre o ângulo atingido? Reduz.
  5. Os corpos se empurram conforme a massa.
- `dano = base × escala da peça × limite(raio atacante ÷ raio alvo; 0,5 a 2) × (1 − defesa)`.
- Intervalo de 0,5 s entre golpes do mesmo par. Vida do jogador: 100, com recuperação lenta após 5 s sem dano.
- Quem morre em luta solta de 2 a 5 pedaços de carne.

**Morte do jogador:** tela escurece, 1,2 s depois renasce no último ninho com 3 s de proteção. Ninhos repelem caçadores.

## 7. Criaturas

Cada espécie é dado: `BodyPlan`, raio, dieta, comportamento e pesos. Ela usa as mesmas peças e regras do jogador, sem um segundo sistema de luta.

**Estados:** passear, comer, ir à fartura, caçar, lutar, fugir. A escolha é por pontuação, reavaliada 10 vezes por segundo em turnos alternados, com permanência mínima de 0,6 s para não ficarem indecisas. Percepção limitada a um raio; dentro da lama, só de muito perto.

| Ambiente | Presas | Do seu porte | Gigante |
|---|---|---|---|
| Gota | 2 | 2 | 1 |
| Poça | 3 | 3 | 1 |

A reposição mantém cerca de **10 criaturas** na região ativa em água aberta, sempre fora da tela, com raios ajustados ao nível para sempre haver presa, rival e ameaça.

## 8. Pontos de fartura

```ts
interface AbundanceDef { id: string; at: Vec2; radius: number
  kind: 'algas' | 'carcaca'; crowd: number; regrowSeconds: number }
```

- **Densidade:** `crowd` multiplica a população local: 1,8 no primeiro ponto da Gota, 3 nos demais, sempre dentro do limite de 60.
- **Composição:** algas atraem 60% herbívoros e 40% caçadores; carcaças invertem.
- **Comida:** o ponto é um bloco sólido só, de raio 9 na Gota, que se come às mordidas. O `core` guarda uma grade de 96 × 96 casas com a distância de cada uma até a superfície; morder tira dela um círculo, e a colisão e o desenho leem a mesma grade.
- **Mordida:** uma a cada 0,5 s, com 0,95 do raio de quem morde. Cada uma vale uma porção inteira para o jogador. Presas com fome também roem.
- **Esgotou:** com menos de 15% do bloco, os restos se desmancham, fica o miolo seco e a multidão se dispersa. Só volta a crescer com o jogador longe, em 180 s.
- **Pistas:** migalhas saem do ponto até 5 vezes o raio dele, e as criaturas passam a preferi-lo quando têm fome.
- O tamanho do bloco não é salvo; reabrir o jogo refaz os pontos.

## 9. Mapas, perigos e ninhos

Mapas são círculos com correnteza na borda que empurra de volta. Raio 140 na Gota e 600 na Poça. Pontos importantes são fixos no arquivo do mapa; comida e criaturas são sorteadas.

- **Caminho obrigatório da Gota:** a área do ninho 1 só se liga ao resto por um estreito, e a cápsula do espinho está nele, larga o bastante para não dar para passar sem pegar.
- **Correntes:** faixas com direção e força, somadas à velocidade. Nunca mais fortes que 70% da velocidade do jogador.
- **Lama:** velocidade −40%, esconde caçadores.
- **Ninho:** ao entrar, salva, recupera a vida e mostra o botão do editor. O mesmo menu leva a ambientes já visitados.

## 10. Chefes

| | Bolhão (Gota) | Sugador (Poça) |
|---|---|---|
| Ciclo | mirar 1,2 s → inflar 0,8 s → investir → cansado 3 s | sugar 4 s → cuspir → reposicionar 2 s |
| Vulnerável | Por trás, enquanto cansado | Engasgado por 4 s, se sugar uma pedra solta |
| Defesa fora disso | 90% | 90% |
| Vida | 160 | 320 |

- São máquinas de estado em `core/boss/`, com `update(boss, world): GameEvent[]`.
- As pedras do Sugador são empurradas pelo corpo do jogador e pela própria sucção.
- Quem se aproxima da arena sem nenhuma fonte de dano recebe um aviso e pode seguir mesmo assim.
- Sair da arena ou morrer reinicia a luta. A arena não tranca.

## 11. Desenho

- **Malha única por criatura.** `buildCreatureGeometry(plan)` junta corpo e peças numa geometria, com a cor e o tipo de movimento gravados nos vértices. Cauda, nadadeiras e corpo são animados no shader.
- **Espécies desenhadas em lote** (`InstancedMesh`): uma chamada por espécie, não por indivíduo. É o que permite um ponto de fartura cheio.
- **Material próprio:** luz fixa no mundo, borda translúcida e brilho molhado, como no teste aprovado. Sem sombras em tempo real: a sombra é uma mancha macia abaixo da criatura.
- **Leitura rápida, sem depender só de cor:** comida é pequena e arredondada; ameaça que pode te engolir ganha contorno escuro e olhar fixo em você; vulnerabilidade de chefe pulsa.
- **Clima:** cada mapa define cores da água, luz, névoa e partículas. A Poça é mais escura por dados, sem código próprio.

| | Bonito | Leve |
|---|---|---|
| Resolução | até 2× | 1× |
| Triângulos por quadro | até 150 mil | até 70 mil |
| Chamadas de desenho | até 60 | até 40 |
| Partículas e fundo | completos | metade, sem ondulação |

O jogo sugere o modo leve se a média ficar abaixo de 40 quadros por 5 s, uma vez por sessão.

## 12. Editor

- Usa a mesma cena e a mesma malha do jogo, com câmera fixa de cima. Bandeja, barras e botões são HTML.
- **Arrastar:** a peça aparece 48 px acima do dedo, para não ficar escondida, e encaixa no ponto válido mais próximo. Solta fora do corpo, é removida.
- **Peça selecionada:** alças de girar e aumentar com área de toque de pelo menos 44 px, mais botões de − e + como alternativa.
- **Histórico:** lista de `BodyPlan` completos, até 50. Desfazer é trocar de item.
- **Testar:** nada numa área vazia com o corpo em edição; voltar não perde nada.
- **Sair** só fica ativo com o corpo válido; caso contrário, mostra o motivo.

```ts
snap(plan: BodyPlan, part: PartId, point: Vec2): PlacedPart['at'] | null
apply(plan: BodyPlan, action: EditAction): BodyPlan      // nunca altera o original
```

## 13. Entrada

- **Toque:** nada na direção do dedo em relação à criatura, como no teste aprovado. Um segundo dedo usa a habilidade sem interromper o nado.
- **Mouse:** nada na direção do ponteiro; clique usa a habilidade. **Teclado:** setas ou WASD, espaço e Esc.
- Vale o último dispositivo usado. Perder o foco zera a intenção, para a criatura não nadar sozinha.
- O botão voltar do Android abre a pausa; na pausa, volta ao jogo.

## 14. Salvamento

```ts
interface SaveV1 { version: 1; savedAt: number
  player: { body: BodyPlan; growth: number; level: number; dnaEarned: number }
  unlocked: PartId[]; capsules: string[]; bosses: BossId[]; hints: HintId[]
  visited: MapId[]; at: { map: MapId; nest: NestId }; finished: boolean }

interface SaveStore { load(slot: 1|2|3): Promise<LoadResult>
  save(slot: 1|2|3, data: SaveV1): Promise<void>; remove(slot: 1|2|3): Promise<void> }
```

- **Onde:** `localStorage` no navegador, Preferences do Capacitor no Android.
- **Quando:** nos momentos do PRD e também ao sair da aba ou do app.
- **Segurança:** grava uma cópia anterior antes de sobrescrever. Se o atual estiver ilegível, usa a cópia e avisa. Nunca apaga um salvamento que não entendeu.
- **Versões:** `migrate(raw: unknown): SaveV1` converte formatos antigos.
- **Ao continuar**, começa no último ninho.
- **Falha ao gravar** (sem espaço, modo privado): aviso visível e o jogo segue.

### Cópia na nuvem (etapa 3)

O aparelho é a fonte principal; a nuvem é cópia. `platform/cloud.ts` envolve o `SaveStore`, então o resto do jogo não muda.

- **Código:** 12 caracteres sorteados com segurança, em alfabeto sem letras ambíguas, como `7K2M-PX49-QH3T`. Vale para os 3 espaços. O servidor guarda só o hash dele.
- **Tabela:** `saves(code_hash, slot, rev, data, updated_at)`, chave `(code_hash, slot)`.

| Rota | Faz |
|---|---|
| `GET /v1/saves` | Devolve os espaços do código |
| `PUT /v1/saves/:slot` | Grava se `baseRev` for a atual; senão responde 409 com a versão do servidor |
| `DELETE /v1/saves` | Apaga tudo daquele código |

- O código vai no cabeçalho `Authorization`, nunca no endereço.
- **Proteções:** até 32 KB por espaço, formato validado, limite de tentativas por origem, acesso só do site e do app.
- **Envio:** no máximo um a cada 30 s e ao sair, com novas tentativas quando a internet voltar.
- **Conflito (409):** o jogo mostra nível, ambiente e data dos dois e a pessoa escolhe. Nunca decide sozinho.
- **Código local:** pasta `server/`, com testes próprios e publicação pelo GitHub Actions.

### Menus e opções

- **Início:** Continuar (o espaço mais recente), Novo jogo (escolhe entre os 3 espaços, com confirmação antes de substituir) e Opções.
- **Opções:** volume da música, volume dos efeitos, qualidade, reduzir movimento e mostrar quadros por segundo. Ficam guardadas à parte dos jogos salvos.
- **Reduzir movimento** começa ligado se o aparelho já pede isso. Diminui ondulação, balanço e transições de câmera, sem mudar as regras.
- **Dicas** aparecem uma vez por jogo salvo, disparadas pelo evento `hint`. **Final:** cena no próprio motor, com o corpo atual ao lado do tamanho do nível 1, que pode ser pulada.

## 15. Som

Efeitos e música são sintetizados. A música tem três camadas por ambiente: base, tensão (perto de ameaças ou de fartura) e chefe. Volumes separados. O som só começa no primeiro toque, como os navegadores exigem, e para em segundo plano.

## 16. Testes

| Tipo | O que garante |
|---|---|
| Unidade | Peças, custos, encaixe, simetria, dano, crescimento, salvamento e migração |
| Simulação sem tela | Mesma semente dá o mesmo resultado; 10 min de jogo sem valores inválidos nem passar dos limites |
| Robôs jogadores | Três robôs (filtro, mandíbula, tromba) vencem cada chefe; um quarto mede o tempo até cada nível |
| Conteúdo | Toda peça é alcançável; o estreito não tem desvio; fartura longe dos ninhos |
| Arquitetura | As regras de dependência da seção 2 |
| Navegador | Abrir, nadar, comer, editar, salvar e continuar, em tamanho de celular e de computador |

**Os robôs medem ritmo, não diversão.** Diversão, toque e quadros por segundo só se confirmam em aparelho real. Para isso há a cena `?cena=fartura`, com um ponto cheio e contador de quadros.

## 17. Entrega

- **A cada envio ao GitHub:** testes, checagem de tipos e build.
- **Navegador:** Cloudflare, plano gratuito, publicado a partir da `main` pelo GitHub Actions. Funciona com o repositório privado, o que o GitHub Pages gratuito não permite.
- **APK:** montado pelo GitHub Actions com Java 21, porque o ambiente de desenvolvimento não tem o SDK do Android. Fica no mesmo site do jogo, para os amigos baixarem sem acesso ao GitHub.
- **Assinatura:** todos os APKs usam a mesma chave. Sem isso, atualizar exigiria desinstalar e **perder o progresso**. A chave fica nos segredos do GitHub e nunca no repositório.
- **Primeira carga:** até 400 KB comprimidos, com a fonte Baloo 2 incluída no projeto (licença OFL).

**Depende do dono do projeto:** gerar a chave seguindo um roteiro e guardar uma cópia dela; criar a conta gratuita na Cloudflare e guardar o token nos segredos do GitHub. Os dois ao fim da etapa 1.

## 18. Riscos

| Risco | Como lidar |
|---|---|
| Fartura pesada em celular simples | Desenho em lote desde a etapa 1 e medição em aparelho já nela |
| Editor ruim no dedo | Teste com uma pessoa que nunca jogou ao fim da etapa 2, antes de fazer mais peças |
| Herbívoro sem graça na luta | Robô de filtro nos chefes e teste com amigos na etapa 3 |
| Safari pode apagar dados de sites sem uso por alguns dias | Pedir armazenamento persistente; a cópia na nuvem resolve a partir da etapa 3 |
| Limite gratuito da Cloudflare mudar | O jogo segue funcionando só no aparelho; a troca de servidor fica restrita a `cloud.ts` |
| Jogo e APK acessíveis a quem tiver o link | Aceito: não há dados pessoais. Nenhum segredo entra no repositório, público ou privado |

## 19. Etapas técnicas

Cada etapa ganha o próprio plano detalhado, escrito depois que a anterior estiver jogável, para aproveitar o que foi aprendido.

| Etapa | Entra | Pronta quando |
|---|---|---|
| 1. Nadar, comer, crescer | Projeto, `core` básico, 5 níveis, um ninho para renascer, presas e gigante, 1 fartura, visual, salvamento, site e APK | Dá para ir do nível 1 ao 5 no link e no APK, e a cena de fartura foi medida em celular |
| 2. Editor | Peças da Gota e seus efeitos no nado e na comida, os 2 ninhos, cápsulas, editor | Alguém novo monta uma criatura no celular sem ajuda |
| 3. Gota completa | Luta, rivais, correntes, Bolhão, dicas, modo leve, progresso na nuvem | Os três robôs vencem o Bolhão; amigos jogaram |
| 4. Poça | Mapa, 7 espécies, lama, 7 peças, Sugador, viagem, final | Do início ao fim com as três dietas |
| 5. Acabamento | Som, equilíbrio, ajustes | Critérios da seção 14 do PRD |

Na etapa 1 o corpo é fixo e usa a **tromba**, para dar para comer algas e presas antes de existir editor. Ele já usa `BodyPlan`, para o editor não exigir refazer nada.
