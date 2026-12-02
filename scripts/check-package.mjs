// Static checks a DSH bundle must pass before it is installed from git or npm:
// every file the manifest points at exists, ships in the tarball, and parses.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const problems = []

const patch = pkg.dsh?.bundle?.patch
if (typeof patch !== 'string') problems.push('dsh.bundle.patch must be a single path string')

const referenced = new Set([pkg.main, patch])
for (const target of Object.values(pkg.exports ?? {})) {
  if (typeof target === 'string' && !target.includes('*')) referenced.add(target)
}
if (pkg.dsh?.client === undefined || pkg.exports?.['./client'] === undefined) {
  problems.push('dsh.client and exports["./client"] must both be declared')
}
for (const file of referenced) {
  if (typeof file === 'string' && !existsSync(file)) problems.push(`referenced file is missing: ${file}`)
}

for (const lang of ['en', 'ru']) {
  const path = `locale/${lang}.json`
  try {
    const meta = JSON.parse(readFileSync(path, 'utf8')).meta
    if (typeof meta?.title !== 'string' || typeof meta?.description !== 'string') {
      problems.push(`${path}: meta.title and meta.description are required`)
    }
  } catch (error) {
    problems.push(`${path}: ${error.message}`)
  }
}

const packed = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const shipped = new Set(packed[0].files.map(file => file.path))
for (const file of [...referenced, 'locale/en.json', 'locale/ru.json']) {
  if (typeof file === 'string' && !shipped.has(file.replace(/^\.\//, ''))) problems.push(`not in the tarball: ${file}`)
}

if (problems.length > 0) {
  console.error(problems.map(problem => `- ${problem}`).join('\n'))
  process.exit(1)
}
console.log(`package ok: ${shipped.size} files in the tarball`)
