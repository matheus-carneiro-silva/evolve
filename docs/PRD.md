# Evolve: PRD

**Data:** 25/12/2026 · **Status:** aprovado em 25/12/2026

Itens marcados com **(P)** são propostas feitas durante a escrita, não decisões do dono do projeto. Podem ser trocados sem mexer no resto.

## 1. O que é e por quê

Evolve é um jogo em que você começa como um ser minúsculo na água, come, cresce, monta o próprio corpo e avança por ambientes cada vez maiores e mais perigosos.

A inspiração é o estágio de célula do Spore. Lá ele é uma introdução curta; aqui ele é **o jogo inteiro**, mais extenso. Não há fase terrestre, tribal ou espacial.

É não comercial, feito para o dono do projeto e seus amigos.

**Deu certo se:** os amigos terminam a primeira versão por vontade própria, mostram uns aos outros as criaturas que montaram e perguntam quando sai o próximo ambiente. **(P)**

## 2. Objetivos e limites

**Objetivos**
- Uma jornada com começo, meio e fim, em que crescer é visível e gostoso.
- Um editor em que corpos diferentes nadam, comem e lutam de jeitos diferentes.
- O mesmo jogo no navegador (computador e celular) e em app Android.
- Aparência 3D simulada: visto de cima, com volume, luz e profundidade.

**Fora do projeto**
- Monetização, anúncios, cadastro de usuário, ranking e multijogador. O único servidor é o que guarda a cópia do progresso.
- Compartilhar criaturas dentro do jogo, na primeira versão.
- Publicação na Play Store e versão para iPhone como app.
- Simulação biológica realista.

**O que faria o jogo fracassar mesmo funcionando**
- Editor ruim de usar com o dedo.
- Peças que mudam só a aparência.
- Crescer virar tarefa repetitiva, sem novidade.
- Travar em celular comum.

## 3. Ciclo do jogo

```
explorar → comer / fugir / lutar → ganhar DNA
   ↑                                    ↓
crescer  ←  testar o corpo novo  ←  montar no ninho
```

- **DNA** é a moeda do editor. Vem de comida, criaturas derrotadas e chefes.
- **Crescimento** é separado do DNA: soma tudo o que você já comeu, nunca diminui e não se gasta. **(P)**
- **Tamanho muda as relações:** você só engole o que for claramente menor. Criaturas de tamanho parecido se resolvem em luta. As muito maiores te engolem.
- Cada ambiente tem **5 níveis de tamanho (P)**. Ao subir de nível, a câmera se afasta e o mundo parece encolher.

## 4. Jornada

```
Gota → Poça → Recife → Mar aberto → Abismo → final
└─ primeira versão ─┘   └────── versões seguintes ──────┘
```

Cada ambiente tem criaturas, um perigo, peças e um chefe próprios. Ao vencer o chefe, a passagem para o próximo se abre. O gigante que te caçava num ambiente volta como presa no seguinte.

**Dá para voltar:** em qualquer ninho você escolhe um ambiente já visitado, para buscar peças perdidas ou nadar como gigante onde antes era presa. O tamanho não muda na viagem, e comida pequena demais quase não rende. Chefes vencidos não reaparecem **(P)**.

### Pontos de fartura

Cada ambiente tem **poucos pontos com recursos abundantes**. Cada ponto é **um bloco único de alimento, que se come às mordidas**: cada mordida arranca um pedaço do tamanho da boca, e o bloco vai diminuindo até sobrar só um miolo seco. Depois de um tempo longe dali, ele cresce de novo. Em contrapartida, há **uma densidade maior de outros indivíduos** em volta deles. Fora dali, a comida é espalhada e a água é mais vazia. O jogador escolhe entre comer devagar em paz ou crescer rápido disputando espaço.

Como isso funciona **(P)**:
- **Quantidade:** 2 na Gota e 3 na Poça, longe dos ninhos.
- **Tipos:** bancos de algas, que atraem herbívoros e quem os caça; e carcaças, que atraem carnívoros. Assim toda dieta tem motivo para ir e perigo para enfrentar.
- **Quem está lá age por conta própria:** as criaturas comem, disputam e caçam umas às outras, não só o jogador. Dá para se aproveitar da confusão.
- **Esgota e volta:** o ponto acaba conforme é comido, por você ou pelos outros, e se refaz depois de um tempo. Isso evita ficar parado num lugar só.
- **Percebe-se de longe:** migalhas na água e criaturas indo na mesma direção indicam o caminho, sem marcador no mapa.
- **Na Gota, o primeiro ponto é brando**, para ensinar a ideia.

### Conteúdo da primeira versão (P)

| | Gota | Poça |
|---|---|---|
| Papel | Ensina a nadar, comer, fugir e editar | Exige escolhas de corpo |
| Clima | Turquesa claro, acolhedor | Verde-âmbar mais escuro, plantas e lama |
| Duração | 15 a 20 min | 30 a 40 min |
| Criaturas | 5: duas presas, duas do seu porte, um gigante | 7: três presas, três rivais, um gigante |
| Perigo | Correntes que empurram | Zonas de lama que escondem caçadores e te deixam lento |
| Chefe | **Bolhão:** infla e avança; vulnerável por trás depois da investida | **Sugador:** puxa a água; vulnerável quando engasga com pedras soltas |
| Pontos de fartura | 2 | 3 |
| Peças novas | 7 | 7 |

**Fim da primeira versão:** ao vencer o Sugador, aparece uma cena curta com a sua criatura vista ao lado do tamanho que tinha no início. Depois dá para continuar nadando livre pelos dois ambientes.

**Tutorial:** sem tela de texto. Na Gota, cada ação aparece como uma dica curta no momento em que faz falta.

## 5. Dieta

A dieta vem das bocas instaladas, não de um menu. Dá para mudar quando quiser.

| Boca | Come | Estilo |
|---|---|---|
| Filtro | Algas | Seguro, rende pouco por mordida |
| Mandíbula | Carne | Arriscado, rende muito e causa dano |
| Tromba | Os dois | Flexível, rende menos em cada um |

**Dieta e luta:** só a mandíbula fere por si. Quem come algas, ou usa tromba, precisa de **peças de defesa** para ferir: espinho, ferrão, veneno ou choque. Os dois chefes são vencíveis com qualquer dieta, desde que a criatura tenha uma peça que cause dano. Por isso a cápsula do **espinho fica no caminho obrigatório da Gota**, antes do Bolhão, e o jogo avisa quem chegar ao chefe sem nenhum jeito de ferir. É obrigatório ter ao menos uma boca para sair do editor.

## 6. Editor

- Acessado nos **ninhos**: a Gota tem 2 e a Poça tem 3 **(P)**. O jogo pausa enquanto você edita.
- O editor mostra a criatura **vista de cima, como no jogo**. Bocas, espinhos, nadadeiras e caudas encaixam no contorno; olhos, placas e antenas encaixam no contorno ou nas costas. Não há peças na barriga.
- Arrasta-se a peça da bandeja até o corpo. A **simetria é automática**: colocar de um lado espelha no outro.
- Peças podem ser movidas, giradas e aumentadas dentro de limites.
- Ajustes de corpo: comprimento, largura, cor principal, cor secundária e padrão.
- Remover uma peça **devolve todo o DNA**, para incentivar a experimentar. **(P)**
- Desfazer e refazer; área de teste para nadar antes de confirmar.
- Limite de peças que cresce com o tamanho.

```
┌──────────────────────────┐
│ DNA 85        ↶ ↷   Sair │
│                          │
│       ( criatura )       │  ← vista de cima, como no jogo
│                          │
│ vel ▮▮▮  def ▮▮  atq ▮   │  ← muda ao soltar a peça
├──────────────────────────┤
│ Bocas  Nado  Defesa  ... │
│ [peça] [peça] [peça]  →  │
└──────────────────────────┘
```

### Peças da primeira versão (P)

**A posição importa:** a boca só come onde está, o espinho só fere o lado que cobre e a cauda rende mais atrás.

| Peça | Efeito | Obtida em |
|---|---|---|
| Boca filtro | Come algas | Início |
| Olho simples | Afasta a névoa em volta da criatura | Início |
| Cauda | Velocidade em linha reta | Início |
| Mandíbula | Come carne, causa dano | Gota |
| Nadadeira | Curvas rápidas | Gota |
| Espinho | Fere quem encosta | Gota |
| Placa | Reduz o dano no lado coberto | Gota |
| Jato (habilidade) | Arrancada curta | Gota |
| Cílios | Atraem comida próxima | Gota, chefe |
| Tromba | Come os dois tipos | Gota |
| Olho composto | Afasta mais a névoa; revela quem está na lama | Poça |
| Cauda dupla | Mais velocidade, custa mais | Poça |
| Veneno (habilidade) | Rastro que fere perseguidores | Poça |
| Choque (habilidade) | Fere e paralisa em volta | Poça |
| Ferrão | Dano alto à frente | Poça, chefe |
| Casca | Muita defesa, menos velocidade | Poça |
| Antena | Aponta para comida e ninhos | Poça |

**Visão (P):** a água fica turva além de certa distância, e os olhos afastam essa névoa. Eles não mexem na câmera, que depende só do tamanho. Sem olhos, você ainda enxerga o entorno imediato.

As peças são achadas em **cápsulas** pelo mapa e, uma vez achadas, ficam liberadas para sempre. Só uma habilidade fica ativa por vez.

## 7. Dificuldade e morte

**Tranquilo com picos:** explorar e montar é relaxado; gigantes, pontos de fartura, zonas de perigo e chefes dão a tensão. Há uma dificuldade só.

Você volta ao último ninho visitado, com peças, DNA e tamanho intactos. A perda é só o caminho percorrido, e a luta de chefe recomeça. Voltar leva menos de 3 segundos.

## 8. Controles

| | Toque | Computador |
|---|---|---|
| Nadar | Arrastar o dedo em qualquer lugar | Mouse, setas ou WASD |
| Habilidade | Botão no canto inferior direito | Espaço ou clique |
| Pausa | Botão no canto superior | Esc |

Comer e morder são automáticos ao encostar a boca. No celular, funciona em pé e deitado.

## 9. Visual e som

**Direção aprovada no teste visual (25/12/2026):** água turquesa com luz ondulante, criaturas listradas e coloridas de aspecto gelatinoso, olhos expressivos, brilho molhado, sombra macia e formas desfocadas ao fundo. Referência em `docs/referencia/`: duas imagens e o código do teste, que é descartável e não deve ser reaproveitado no jogo.

**Clima: fofo que vai ficando sombrio.** A Gota é colorida e acolhedora. A cada ambiente a luz diminui, as cores se fecham e as criaturas ficam mais estranhas, até o Abismo. Na primeira versão, a Poça já mostra o começo da virada: água mais escura, sombras na lama e um chefe inquietante, não caricato. Sem sangue nem violência gráfica **(P)**. Música e sons acompanham a mudança.

- Câmera quase de cima, com leve inclinação. Movimento e colisão só no plano.
- A luz vem sempre do mesmo lado, mesmo quando a criatura gira.
- Dá para saber num relance o que é comida, igual e ameaça, sem depender só de cor.
- Arte, nomes e sons são próprios. Nada do Spore é copiado.
- Som **(P)**: música ambiente por área, efeitos de comer, crescer, dano e habilidade, com volumes separados.

## 10. Tela, progresso e acesso

- **Durante o jogo:** vida, nível de tamanho, DNA, habilidade e pausa. Nada mais.
- **Início:** Continuar, Novo jogo, Opções (som, qualidade, reduzir movimento).
- Salva sozinho em cada ninho, ao subir de nível, achar peça ou vencer chefe. São 3 espaços de jogo. **(P)**
- O progresso fica no aparelho, com **cópia na nuvem a partir da etapa 3**. O jogo gera um **código de recuperação**, sem cadastro nem dados pessoais. Digitar o código em outro aparelho, no navegador ou no app, traz o progresso.
- Sem internet, o jogo funciona igual e atualiza a cópia depois. Se dois aparelhos avançaram separados, o jogo pergunta qual progresso manter.
- Quem perder o código e o aparelho perde o progresso.
- No Android funciona sem internet. No navegador, precisa de internet para abrir.
- Idioma: português do Brasil.
- **Distribuição:** link para o navegador e arquivo APK para os amigos.

## 11. Desempenho

- Meta: 60 quadros por segundo em celular Android intermediário; mínimo de 30 no modo leve em aparelho antigo.
- O teste visual rodou a **120** no aparelho do dono do projeto. Aparelhos dos amigos ainda não foram medidos.
- As medições são feitas num ponto de fartura cheio, que é o momento mais pesado do jogo.
- O jogo sugere o modo leve se ficar abaixo de 40 por alguns segundos.
- Primeira abertura no navegador em até 5 segundos no 4G.

## 12. Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **A. 3D real com jogo em 2D (escolhido)** | Luz correta ao girar; qualquer peça encaixa em qualquer lugar | Mais pesado em aparelho antigo |
| B. 2D com truques de luz | Mais leve | Cada peça exige desenho e relevo; volume convence menos |
| C. Imagens 3D prontas | Muito bonito | Inviável com editor livre: combinações demais |

**Por que A:** montar a criatura e vê-la nadar é o coração do jogo, e as formas podem ser geradas por código. O teste visual confirmou aparência e desempenho.

**Base técnica (P):** TypeScript, Three.js e Vite; Capacitor para gerar o APK. As regras do jogo ficam separadas do desenho na tela, para poderem ser testadas sozinhas. O código do teste visual é descartável e serve só como referência de aparência.

## 13. Etapas da primeira versão

1. **Nadar, comer e crescer** numa Gota sem chefe, já com um ponto de fartura, já no link e no APK.
2. **Editor** com as peças da Gota.
3. **Luta, perigos e o Bolhão:** a Gota completa, com dicas, modo leve e progresso na nuvem, para os amigos testarem e medirem o desempenho nos celulares deles.
4. **Poça** completa, com o Sugador e a cena final.
5. **Acabamento:** som, equilíbrio e ajustes do que os amigos apontarem.

Cada etapa termina jogável.

## 14. A primeira versão está pronta quando

- Dá para ir do início à cena final no navegador e no Android.
- Os dois chefes foram vencidos com cada uma das três dietas.
- Fechar o jogo a qualquer momento perde, no máximo, o que aconteceu desde o último salvamento.
- Uma pessoa que nunca jogou monta uma criatura no celular sem ajuda.
- Um jogo começado no navegador continua no app usando o código.
- As metas de desempenho foram medidas em pelo menos dois celulares reais.

## 15. Livre para quem constrói

Valores de vida, dano, velocidade, custo e DNA; nomes e desenho das criaturas; tamanho dos mapas; comportamento dos inimigos; hospedagem do link; formato do salvamento.

## 16. Ideias para depois

Recife, Mar aberto e Abismo; álbum de criaturas; código ou imagem para mandar sua criatura a um amigo, que a encontra nadando no jogo dele; modo desafio.
