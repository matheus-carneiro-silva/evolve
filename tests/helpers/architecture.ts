import { readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'

const IMPORT = /import\s+(type\s+)?(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/g
const FORBIDDEN_IN_CORE = /\bMath\.random\b|\bDate\b|\bperformance\b|\b(document|window|navigator|localStorage)\s*[.[]/

const stripComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')

/** Descreve cada quebra das regras de dependência da seção 2 do techspec. */
export function violations(files: Record<string, string>): string[] {
  const found: string[] = []
  for (const [file, source] of Object.entries(files)) {
    const layer = file.split('/')[1]
    const pureEditor = /^src\/editor\/(actions|snap|history|draft|tree-view)\.ts$/.test(file)
    if (layer !== 'core' && layer !== 'content' && !pureEditor) continue
    const code = stripComments(source)
    for (const [, type, target] of code.matchAll(IMPORT)) {
      const path = target!.startsWith('.') ? posix.join(posix.dirname(file), target!) : target!
      const inCore = path.startsWith('src/core/')
      const inContent = path.startsWith('src/content/')
      const allowed = inContent || (inCore && (layer !== 'content' || Boolean(type)))
      if (!allowed) found.push(`${file} importa ${target}`)
    }
    const banned = FORBIDDEN_IN_CORE.exec(code)
    if (banned) found.push(`${file} usa ${banned[0]}`)
  }
  return found
}

export function readSourceTree(root: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts'))
      .map((f) => [posix.join(root, f.replaceAll('\\', '/')), readFileSync(join(root, f), 'utf8')]),
  )
}
