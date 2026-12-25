import { execFileSync, spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

/** A única exceção assina só o "Evolve teste", e a senha dela é pública. */
test('chaves de assinatura e arquivos de segredo nunca entram no Git', () => {
  for (const file of ['evolve.jks', 'android/app/release.keystore', '.env', '.env.local'])
    expect(spawnSync('git', ['check-ignore', '-q', '--no-index', file]).status, file).toBe(0)
  const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n')
  expect(tracked.filter((f) => /\.(jks|keystore|p12)$|(^|\/)\.env/.test(f))).toEqual(['android/app/teste.keystore'])
})
