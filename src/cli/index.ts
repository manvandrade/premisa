import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { Command } from 'commander'
import { servePremisa } from './serve'
import { premisaVersion } from './version'
import { formatIssue, runCheck } from '../core/check'
import { formatFolioFinding, runFolio } from '../core/folio'
import { behindFormatHint, ensureCurrentFormat, getProjectFormat, migrateProject, newerFormatMessage } from '../core/migrations'
import { defaultRegistry } from '../core/adapters'
import { loadConfig } from '../core/config'
import { DEFAULT_LANGUAGE, destinationDetail, isSupportedLanguage, resolveLanguage, t, type SupportedLanguage } from '../core/i18n'
import { configuredDestinations, type Destinations } from '../core/export-registry'
import { DESTINATION_EXPORTS, expandExportIds, resolveExportAdapters } from '../core/resolve-adapters'
import { suggestedDestinations } from '../core/suggest-destinations'
import { loadContext } from '../core/load-context'
import { exportItemCount, itemToExport, itemsForExport, keepsUserFile } from '../core/render-export'
import { exportFilePath, writeExports } from '../core/write-exports'
import { createDemo } from '../core/create-demo'
import { initContext } from '../core/init-context'
import { briefPath, PROJECT_DIR } from '../core/paths'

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
    const lang = projectLanguage(dir)
    const format = getProjectFormat(dir)
    if (format.ok && format.state === 'newer') {
      console.log(newerFormatMessage(format.version, lang))
      process.exitCode = 1
      return
    }
    if (!format.ok && format.code === 'invalid-version') {
      console.log(format.message)
      process.exitCode = 1
      return
    }
    if (format.ok && format.state === 'behind') console.log(behindFormatHint(format.version, lang))
    const result = runCheck(dir)
    for (const issue of result.issues) {
      console.log(formatIssue(issue))
    }
    for (const finding of runFolio(dir).findings) {
      if (finding.level === 'error') continue
      console.log(formatFolioFinding(finding, lang))
    }
    process.exitCode = result.exitCode
  })

program
  .command('init')
  .argument('[dir]', 'project directory', process.cwd())
  .option('--destinations <ids>', `files premisa may write, comma separated: ${defaultRegistry.destinations.map((destination) => destination.id).join(', ')}`)
  .option('--lang <es|en>', 'language written to config.yml')
  .description(`Create ${PROJECT_DIR} directories and a valid config.yml, and choose the destinations`)
  .action(async (dir: string, options: { destinations?: string; lang?: string }) => {
    const language = parseLangOption(options.lang)
    if (language === null) return
    const messageLang = language ?? DEFAULT_LANGUAGE
    let destinations: Destinations
    if (options.destinations !== undefined) {
      const parsed = parseDestinationList(options.destinations)
      if (!parsed.ok) {
        console.log(t(messageLang, 'cli.init.unknownDestination', { id: parsed.unknown }))
        process.exitCode = 1
        return
      }
      destinations = parsed.destinations
    } else {
      const suggested = suggestedDestinations(dir)
      // Without a terminal (CI, scripts) the suggestion is taken as is; it can be changed in Ajustes.
      destinations = process.stdin.isTTY && process.stdout.isTTY ? await askDestinations(suggested, messageLang) : suggested
    }
    const result = initContext(dir, { destinations, messages: messageLang, language: messageLang })
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    for (const warning of result.warnings) console.log(warning)
    const chosen = defaultRegistry.destinations.filter((destination) => destinations[destination.id]).map((destination) => destination.label)
    const list = chosen.length > 0 ? chosen.join(', ') : t(messageLang, 'cli.init.destinations.none')
    console.log(t(messageLang, 'cli.init.destinations', { list }))
  })

program
  .command('demo')
  .argument('[dir]', 'directory for the example project', './premisa-demo')
  .option('--lang <es|en>', 'demo language', DEFAULT_LANGUAGE)
  .description('Create an example project ready to open')
  .action((dir: string, options: { lang: string }) => {
    const language = parseLangOption(options.lang)
    if (language === null) return
    const lang = language ?? DEFAULT_LANGUAGE
    const result = createDemo(dir, demoTemplateDir(lang), lang)
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    console.log(`cd ${shellArg(dir)} && npx @premisa/cli`)
    console.log(t(lang, 'cli.demo.next'))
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
    const lang = projectLanguage(dir)
    if (result.from === result.to) {
      console.log(t(lang, 'cli.migrate.current', { version: result.to }))
      return
    }
    if (result.dryRun) {
      console.log(t(lang, 'cli.migrate.dryRun', { from: result.from, to: result.to }))
    } else {
      console.log(t(lang, 'cli.migrate.done', { from: result.from, to: result.to, backup: result.backup ?? '' }))
    }
    for (const step of result.applied) console.log(`- ${step.from} → ${step.to}: ${step.description}`)
  })

program
  .command('export')
  .argument('<target>', `file to generate: ${[...defaultRegistry.adapters.map((adapter) => adapter.id), ...DESTINATION_EXPORTS].join(', ')}`)
  .argument('[dir]', 'project directory', process.cwd())
  .description('Write confirmed context into one generated file, between premisa markers')
  .action((target: string, dir: string) => {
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
    const loadedConfig = loadConfig(root)
    const destinations = configuredDestinations(loadedConfig.ok ? (loadedConfig.config as Record<string, unknown>) : {}, defaultRegistry)
    const items = itemsForExport(loadContext(root).items.map((entry) => itemToExport(entry.item, entry.body)), false)
    const adapters = resolveExportAdapters(defaultRegistry, items, destinations, { includeProposed: false, language: loadedConfig.ok ? resolveLanguage(loadedConfig.config.language) : DEFAULT_LANGUAGE })
    const expanded = expandExportIds([target], adapters)
    if (!expanded.ok && target !== 'grok-build' && target !== 'copilot') {
      console.log(`unknown-export ${target}`)
      process.exitCode = 1
      return
    }
    const result = writeExports(root, [target], false)
    if (!result.ok) {
      if (result.code === 'marker-in-content') console.log(`marker-in-content ${result.id} ${result.itemFile}`)
      else console.log(result.code)
      process.exitCode = 1
      return
    }
    const lang = loadedConfig.ok ? resolveLanguage(loadedConfig.config.language) : DEFAULT_LANGUAGE
    const context = { speckit: destinations.speckit === true, agents: destinations.agents !== false }
    const writtenIds = result.written.length > 0 ? result.written : expanded.ok ? expanded.ids : []
    for (const id of writtenIds) {
      const adapter = adapters.find((entry) => entry.id === id)
      if (!adapter) continue
      if (!result.written.includes(adapter.id)) {
        const file = exportFilePath(root, adapter)
        const kept = existsSync(file) && keepsUserFile(adapter, readFileSync(file, 'utf8'))
        console.log(kept ? t(lang, 'cli.export.kept', { path: adapter.path }) : t(lang, 'cli.export.unchanged', { path: adapter.path }))
      } else if (adapter.holdsItems === false) {
        console.log(exportFilePath(root, adapter))
      } else {
        console.log(t(lang, 'cli.export.written', { path: exportFilePath(root, adapter), count: exportItemCount(adapter, items, context) }))
      }
    }
  })

/** Packaged example. dist/cli/index.js -> ../../templates/demo, same depth from src/cli. Absolute so it is not resolved from cwd. */
function demoTemplateDir(language: SupportedLanguage): string {
  const folder = language === 'en' ? 'demo-en' : 'demo'
  return fileURLToPath(new URL(`../../templates/${folder}`, import.meta.url))
}

/** `undefined` when the flag is omitted. `null` after printing the error and setting exit 1. */
function parseLangOption(raw: string | undefined): SupportedLanguage | undefined | null {
  if (raw === undefined) return undefined
  if (isSupportedLanguage(raw)) return raw
  console.log(t(DEFAULT_LANGUAGE, 'cli.lang.invalid', { lang: raw }))
  process.exitCode = 1
  return null
}

function projectLanguage(dir: string): SupportedLanguage {
  const loaded = loadConfig(path.resolve(dir))
  return loaded.ok ? resolveLanguage(loaded.config.language) : DEFAULT_LANGUAGE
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
async function askDestinations(suggested: Destinations, language: SupportedLanguage): Promise<Destinations> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log(t(language, 'cli.init.ask'))
    const chosen: Destinations = {}
    for (const destination of defaultRegistry.destinations) {
      const suggestion = suggested[destination.id] === true
      const note = destination.recommended ? t(language, 'cli.init.recommended') : ''
      const detail = destinationDetail(language, destination.id, destination.detail, briefPath())
      const question = `  ${destination.label}${note}: ${detail} ${suggestion ? '[Y/n]' : '[y/N]'} `
      let answer = parseYesNo(await rl.question(question), suggestion)
      // Anything other than y, n or Enter asks again instead of guessing.
      while (answer === null) answer = parseYesNo(await rl.question(t(language, 'cli.init.yesNoRetry')), suggestion)
      chosen[destination.id] = answer
    }
    return chosen
  } finally {
    rl.close()
  }
}

await program.parseAsync()
