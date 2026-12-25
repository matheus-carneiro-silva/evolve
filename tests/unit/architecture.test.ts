import { expect, test } from 'vitest'
import { readSourceTree, violations } from '../helpers/architecture'

test.each([
  ['src/core/a.ts', "import * as T from 'three'"],
  ['src/core/a.ts', 'const x = Math.random()'],
  ['src/core/a.ts', 'const x = Date.now()'],
  ['src/editor/snap.ts', "import { h } from '../ui/dom'"],
  ['src/core/a.ts', 'document.title = "x"'],
  ['src/core/a.ts', "import { draw } from '../render/scene'"],
  ['src/content/a.ts', "import { step } from '../core/step'"],
])('%s não pode ter: %s', (file, code) => {
  expect(violations({ [file]: code })).toHaveLength(1)
})

test.each([
  ['src/content/a.ts', "import type { MapDef } from '../core/types'"],
  ['src/content/maps/a.ts', "import type { MapDef } from '../../core/types'"],
  ['src/core/a.ts', "import { S } from '../content/species'"],
  ['src/core/ai/a.ts', "import { S } from '../rng'"],
  ['src/render/a.ts', "import * as T from 'three'"],
  ['src/core/a.ts', '// document e window só aparecem neste comentário'],
])('%s pode ter: %s', (file, code) => {
  expect(violations({ [file]: code })).toEqual([])
})

test('o código do jogo respeita as regras', () => {
  const tree = readSourceTree('src')
  expect(Object.keys(tree).length).toBeGreaterThan(0)
  expect(violations(tree)).toEqual([])
})
