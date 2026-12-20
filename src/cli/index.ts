import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { Command } from 'commander'
import { servePremisa } from './serve'
import { premisaVersion } from './version'
import { formatIssue, runCheck } from '../core/check'
import { behindFormatHint, ensureCurrentFormat, getProjectFormat, migrateProject, newerFormatMessage } from '../core/migrations'
import { defaultRegistry } from '../core/adapters'
import { loadConfig } from '../core/config'
import { configuredDestinations, findAdapter, type Destinations } from '../core/export-registry'
import { suggestedDestinations } from '../core/suggest-destinations'
import { loadContext } from '../core/load-context'
import { exportItemCount, itemToExport, itemsForExport, keepsUserFile } from '../core/render-export'
import { exportFilePath, writeExports } from '../core/write-exports'
import { createDemo } from '../core/create-demo'
import { initContext } from '../core/init-context'
import { PROJECT_DIR } from '../core/paths'

const program = new Command()

program
  .name('premisa')
  .description('Local tool to capture, review and export the context your AI coding agents rely on.')
  .version(premisaVersion())
  .argument('[dir]', 'project directory', process.cwd())
  .option('--no-open', 'do not open the browser')
  .action((dir: string, options: { open: boolean }) => {
    // dist/cli/index.js -> ../ui. Absolute so a relative serveStatic root is not resolved from cwd.
    const uiDir = fileURLToPath(new URL('../ui', import.meta.url))
    servePremisa(dir, options.open, uiDir)
  })

program
  .command('check')
  .argument('[dir]', 'project directory', process.cwd())
  .description('Validate context items, references and sources')
  .action((dir: string) => {
    const format = getProjectFormat(dir)
    if (format.ok && format.state === 'newer') {
      console.log(newerFormatMessage(format.version))
      process.exitCode = 1
      return
    }
    if (!format.ok && format.code === 'invalid-version') {
      console.log(format.message)
      process.exitCode = 1
      return
    }
    if (format.ok && format.state === 'behind') console.log(behindFormatHint(format.version))
    const result = runCheck(dir)
    for (const issue of result.issues) {
      console.log(formatIssue(issue))
    }
    process.exitCode = result.exitCode
  })

program
  .command('init')
  .argument('[dir]', 'project directory', process.cwd())
  .option('--destinations <ids>', `files premisa may write, comma separated: ${defaultRegistry.destinations.map((destination) => destination.id).join(', ')}`)
  .description(`Create ${PROJECT_DIR} directories and a valid config.yml, and choose the destinations`)
  .action(async (dir: string, options: { destinations?: string }) => {
    let destinations: Destinations
    if (options.destinations !== undefined) {
      const parsed = parseDestinationList(options.destinations)
      if (!parsed.ok) {
        console.log(`unknown-destination ${parsed.unknown}`)
        process.exitCode = 1
        return
      }
      destinations = parsed.destinations
    } else {
      const suggested = suggestedDestinations(dir)
      // Without a terminal (CI, scripts) the suggestion is taken as is; it can be changed in Ajustes.
      destinations = process.stdin.isTTY && process.stdout.isTTY ? await askDestinations(suggested) : suggested
    }
    const result = initContext(dir, { destinations })
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    for (const warning of result.warnings) console.log(warning)
    const chosen = defaultRegistry.destinations.filter((destination) => destinations[destination.id]).map((destination) => destination.label)
    console.log(`Destinos: ${chosen.length > 0 ? chosen.join(', ') : 'ninguno'}. Puedes cambiarlos en Ajustes.`)
  })

program
  .command('demo')
  .argument('[dir]', 'directory for the example project', './premisa-demo')
  .description('Create an example project ready to open')
  .action((dir: string) => {
    const result = createDemo(dir, demoTemplateDir())
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    console.log(`cd ${shellArg(dir)} && npx @premisa/cli`)
    console.log('(o "premisa", si lo instalaste con npm i -g @premisa/cli)')
  })

program
  .command('migrate')
  .argument('[dir]', 'project directory', process.cwd())
  .option('--dry-run', 'show what would change without writing')
  .description(`Bring ${PROJECT_DIR} up to the format this Premisa understands`)
  .action((dir: string, options: { dryRun?: boolean }) => {
    const result = migrateProject(path.resolve(dir), { dryRun: options.dryRun === true })
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    if (result.from === result.to) {
      console.log(`El proyecto ya está en el formato ${result.to}.`)
      return
    }
    if (result.dryRun) {
      console.log(`Se actualizaría del formato ${result.from} al ${result.to}. No se escribió nada.`)
    } else {
      console.log(`Proyecto actualizado del formato ${result.from} al ${result.to}. Respaldo en ${result.backup}`)
    }
    for (const step of result.applied) console.log(`- ${step.from} → ${step.to}: ${step.description}`)
  })

program
  .command('export')
  .argument('<target>', `file to generate: ${defaultRegistry.adapters.map((adapter) => adapter.id).join(', ')}`)
  .argument('[dir]', 'project directory', process.cwd())
  .description('Write confirmed context into one generated file, between premisa markers')
  .action((target: string, dir: string) => {
    const adapter = findAdapter(defaultRegistry, target)
    if (!adapter) {
      console.log(`unknown-export ${target}`)
      process.exitCode = 1
      return
    }
    const root = path.resolve(dir)
    const format = ensureCurrentFormat(root)
    if (!format.ok) {
      console.log(format.message)
      process.exitCode = 1
      return
    }
    if (format.line) console.log(format.line)
    const check = runCheck(root)
    if (check.exitCode !== 0) {
      for (const issue of check.issues) console.log(formatIssue(issue))
      process.exitCode = 1
      return
    }
    const result = writeExports(root, [adapter.id], false)
    if (!result.ok) {
      if (result.code === 'marker-in-content') console.log(`marker-in-content ${result.id} ${result.itemFile}`)
      else console.log(result.code)
      process.exitCode = 1
      return
    }
    const items = itemsForExport(loadContext(root).items.map((entry) => itemToExport(entry.item, entry.body)), false)
    const loadedConfig = loadConfig(root)
    const destinations = configuredDestinations(loadedConfig.ok ? (loadedConfig.config as Record<string, unknown>) : {}, defaultRegistry)
    const context = { speckit: destinations.speckit !== false }
    if (!result.written.includes(adapter.id)) {
      const file = exportFilePath(root, adapter)
      const kept = existsSync(file) && keepsUserFile(adapter, readFileSync(file, 'utf8'))
      console.log(kept ? `${adapter.path} ya existe y no se modifica` : `${adapter.path} sin cambios`)
    } else if (adapter.holdsItems === false) {
      console.log(exportFilePath(root, adapter))
    } else {
      console.log(`${exportFilePath(root, adapter)}: ${exportItemCount(adapter, items, context)} ítems`)
    }
    // agents also writes the brief when BR/AR/DT items need it, so the pointer is not left dangling.
    for (const id of result.written) {
      if (id === adapter.id) continue
      const extra = findAdapter(defaultRegistry, id)
      if (!extra) continue
      console.log(`${exportFilePath(root, extra)}: ${exportItemCount(extra, items, context)} ítems`)
    }
  })

/** Packaged example. dist/cli/index.js -> ../../templates/demo, same depth from src/cli. Absolute so it is not resolved from cwd. */
function demoTemplateDir(): string {
  return fileURLToPath(new URL('../../templates/demo', import.meta.url))
}

/** Leave a path unquoted when it is safe to paste after cd. */
function shellArg(value: string): string {
  if (/^[A-Za-z0-9_./:@+-]+$/.test(value)) return value
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** `agents,claude` → every registered destination on or off; the first unknown id fails. */
function parseDestinationList(list: string): { ok: true; destinations: Destinations } | { ok: false; unknown: string } {
  const ids = list.split(',').map((id) => id.trim()).filter((id) => id.length > 0)
  const known = defaultRegistry.destinations.map((destination) => destination.id)
  const unknown = ids.find((id) => !known.includes(id))
  if (unknown !== undefined) return { ok: false, unknown }
  return { ok: true, destinations: Object.fromEntries(known.map((id) => [id, ids.includes(id)])) }
}

/** Enter keeps the suggestion; y/yes and n/no answer; anything else is null. */
function parseYesNo(raw: string, suggestion: boolean): boolean | null {
  const answer = raw.trim().toLowerCase()
  if (answer === '') return suggestion
  if (answer === 'y' || answer === 'yes') return true
  if (answer === 'n' || answer === 'no') return false
  return null
}

/** One yes/no question per destination, in destination order; Enter keeps the suggestion. */
async function askDestinations(suggested: Destinations): Promise<Destinations> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('¿Qué archivos va a generar premisa? (Enter acepta la sugerencia)')
    const chosen: Destinations = {}
    for (const destination of defaultRegistry.destinations) {
      const suggestion = suggested[destination.id] === true
      const note = destination.recommended ? ' (recomendado)' : ''
      const question = `  ${destination.label}${note}: ${destination.detail} ${suggestion ? '[Y/n]' : '[y/N]'} `
      let answer = parseYesNo(await rl.question(question), suggestion)
      // Anything other than y, n or Enter asks again instead of guessing.
      while (answer === null) answer = parseYesNo(await rl.question('  Responde y o n: '), suggestion)
      chosen[destination.id] = answer
    }
    return chosen
  } finally {
    rl.close()
  }
}

await program.parseAsync()
