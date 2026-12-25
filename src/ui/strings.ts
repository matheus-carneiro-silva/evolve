export const TEXT = {
  title: 'Evolve',
  tagline: 'Comece minúsculo. Coma. Cresça.',
  continue: 'Continuar',
  newGame: 'Novo jogo',
  options: 'Opções',
  back: 'Voltar',
  pause: 'Pausar',
  paused: 'Pausa',
  resume: 'Continuar nadando',
  quit: 'Salvar e sair',
  quitFailedTitle: 'Não consegui salvar',
  quitFailed: 'Se sair agora, você perde o progresso desde o último salvamento.',
  quitUnsaved: 'Sair sem salvar',
  chooseSlot: 'Onde guardar este jogo?',
  slot: (n: number) => `Espaço ${n}`,
  emptySlot: 'vazio',
  brokenSlot: 'não consegui ler',
  level: (n: number) => `Nível ${n}`,
  dna: 'DNA',
  overwriteTitle: 'Começar por cima?',
  overwrite: (n: number) => `Isso apaga o jogo do espaço ${n}.`,
  overwriteYes: 'Apagar e começar',
  light: 'Modo leve',
  lightHelp: 'Menos detalhes, para celulares mais simples.',
  reducedMotion: 'Reduzir movimento',
  showFps: 'Mostrar quadros por segundo',
  fps: (n: number) => `${n} quadros/s`,
  controls: 'Arraste o dedo para nadar. No computador, use o mouse ou as setas.',
  apk: 'Baixar o app para Android',
  noStorage: 'Este navegador bloqueou o armazenamento: seu progresso não vai ficar salvo.',
  saveFailed: 'Não deu para salvar agora. Vou tentar de novo logo.',
  unreadable: (n: number) => `Tem um jogo no espaço ${n} que não consegui ler. Ele continua guardado.`,
  recovered: 'Seu último salvamento estava com defeito. Recuperei o anterior.',
  noWebgl: 'Este aparelho não conseguiu abrir o 3D do jogo. Tente atualizar o navegador.',
  endOfVersion: 'Nível 5! Por enquanto a jornada vai até aqui. Continue nadando à vontade.',
  found: (name: string) => `Você achou: ${name}. Dá para usar no ninho.`,
  bagFull: 'Sua bolsa está cheia. Abra espaço no ninho para pegar esta peça.',
  useJet: 'Usar o jato',
  eaten: 'Você virou lanche',
  bench: 'Testar desempenho',
  benchQuit: 'Sair do teste',
  benchLight: 'Testar modo leve',
  benchPretty: 'Testar modo bonito',
  benchReport: (m: {
    light: boolean
    fps: number
    worst: number
    calls: number
    triangles: number
    creatures: number
    foods: number
    screen: string
  }) =>
    [
      m.light ? 'Modo leve' : 'Modo bonito',
      `Média: ${m.fps} quadros/s`,
      `Pior 1%: ${m.worst} quadros/s`,
      `Criaturas: ${m.creatures}`,
      `Comidas: ${m.foods}`,
      `Chamadas: ${m.calls}`,
      `Triângulos: ${m.triangles.toLocaleString('pt-BR')}`,
      `Tela: ${m.screen}`,
    ].join('\n'),
}
