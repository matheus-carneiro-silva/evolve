import type { Circle, MapDef } from '../../core/types'

/** Pedras em roda com uma abertura, para o que está no meio ter um só caminho. */
const ring = (x: number, y: number, far: number, size: number, open: number): Circle[] => {
  const count = Math.round((2 * Math.PI * far) / (size * 1.75))
  return Array.from({ length: count }, (_, i) => open + ((i + 1) / (count + 1)) * 2 * Math.PI).map((a) => ({
    at: { x: Math.round((x + Math.cos(a) * far) * 10) / 10, y: Math.round((y + Math.sin(a) * far) * 10) / 10 },
    radius: size,
  }))
}

/** O segundo ambiente: maior, mais escuro, com lama onde alguém pode estar esperando. */
export const POCA: MapDef = {
  id: 'poca',
  radius: 600,
  scale: 5,
  top: 10,
  winDna: 12,
  prey: ['girino', 'bolota', 'fiapo'],
  rivals: ['ferroz', 'cascudo', 'lodeiro'],
  giant: 'papatudo',
  arrival: 'p1',
  look: { deep: '#17242f', shallow: '#4d6b57', shapes: ['#33473f', '#5c6b48'], rock: ['#3a3a40', '#6b6555'], sun: 0.4 },
  nests: [
    { id: 'p1', at: { x: -430, y: 20 }, radius: 36 },
    { id: 'p2', at: { x: 140, y: -400 }, radius: 36 },
    { id: 'p3', at: { x: 420, y: 230 }, radius: 36 },
  ],
  calm: null,
  mud: [
    { at: { x: -260, y: -60 }, radius: 62 },
    { at: { x: -120, y: 330 }, radius: 80 },
    { at: { x: 40, y: 30 }, radius: 74 },
    { at: { x: 300, y: -140 }, radius: 84 },
    { at: { x: -140, y: -360 }, radius: 78 },
    { at: { x: 250, y: 150 }, radius: 58 },
  ],
  rocks: [
    ...ring(-250, 180, 58, 17, 0.6),
    ...ring(430, -260, 62, 18, 2.6),
    ...[
      [-20, -190, 24], [22, -214, 18], [-330, -230, 26], [-300, -262, 17], [150, 60, 20],
      [172, 92, 15], [-70, 180, 22], [330, 60, 23], [356, 34, 16], [-470, 190, 22], [230, -290, 19],
    ].map(([x, y, radius]) => ({ at: { x: x!, y: y! }, radius: radius! })),
  ],
  cysts: [
    { id: 'poca-cauda', at: { x: -330, y: 90 }, radius: 7, part: 'caudadupla' },
    { id: 'poca-olho', at: { x: -250, y: 180 }, radius: 7, part: 'olhocomposto', guard: 'cascudo' },
    { id: 'poca-antena', at: { x: -390, y: -150 }, radius: 7, part: 'antena' },
    { id: 'poca-veneno', at: { x: -140, y: -360 }, radius: 7, part: 'veneno', guard: 'lodeiro' },
    { id: 'poca-choque', at: { x: 430, y: -260 }, radius: 7, part: 'choque', guard: 'ferroz' },
    { id: 'poca-casca', at: { x: 40, y: 30 }, radius: 7, part: 'casca' },
    { id: 'poca-ferrao', at: { x: 520, y: 60 }, radius: 7, part: 'ferrao', guard: 'ferroz' },
    { id: 'poca-placa', at: { x: 0, y: -520 }, radius: 7, part: 'placa' },
    { id: 'poca-cilios', at: { x: -300, y: 400 }, radius: 7, part: 'cilios' },
    { id: 'poca-mandibula', at: { x: -40, y: -70 }, radius: 7, part: 'mandibula' },
    { id: 'poca-tromba', at: { x: 330, y: 380 }, radius: 7, part: 'tromba' },
  ],
  abundances: [
    { id: 'p-algas', at: { x: -130, y: 90 }, radius: 34, kind: 'algas', crowd: 3, regrowSeconds: 180 },
    { id: 'p-carcaca', at: { x: 130, y: -120 }, radius: 21, kind: 'carcaca', crowd: 3, regrowSeconds: 180 },
    { id: 'p-algas-2', at: { x: 230, y: 330 }, radius: 34, kind: 'algas', crowd: 3, regrowSeconds: 180 },
  ],
  currents: [
    { from: { x: -380, y: -300 }, to: { x: -240, y: -490 }, width: 24 },
    { from: { x: -20, y: 170 }, to: { x: 160, y: 230 }, width: 24 },
    { from: { x: 440, y: 130 }, to: { x: 400, y: -120 }, width: 24 },
  ],
  boss: { id: 'sugador', at: { x: 60, y: 470 }, radius: 100 },
  loose: [
    { at: { x: 0, y: 440 }, radius: 7 },
    { at: { x: 118, y: 452 }, radius: 7 },
    { at: { x: 20, y: 530 }, radius: 7 },
    { at: { x: 104, y: 520 }, radius: 7 },
    { at: { x: 62, y: 410 }, radius: 7 },
  ],
}
