import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { Command } from 'commander'
import { formatIssue, runCheck } from '../core/check'
import { defaultRegistry } from '../core/adapters'
import { findAdapter } from '../core/export-registry'
import { loadContext } from '../core/load-context'
import { exportItemCount, itemToExport, itemsForExport, keepsUserFile } from '../core/render-export'
import { exportFilePath, writeExports } from '../core/write-exports'
import { initContext } from '../core/init-context'

const program = new Command()

program
  .name('premisa')
  .command('check')
  .argument('[dir]', 'project directory', process.cwd())
  .description('Validate context items, references and sources')
  .action((dir: string) => {
    const result = runCheck(dir)
    for (const issue of result.issues) {
      console.log(formatIssue(issue))
    }
    process.exitCode = result.exitCode
  })

program
  .command('init')
  .argument('[dir]', 'project directory', process.cwd())
  .description('Create .context directories and a valid config.yml')
  .action((dir: string) => {
    const result = initContext(dir)
    if (!result.ok) {
      console.log(result.message)
      process.exitCode = 1
      return
    }
    for (const warning of result.warnings) console.log(warning)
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
    if (!result.written.includes(adapter.id)) {
      const file = exportFilePath(root, adapter)
      const kept = existsSync(file) && keepsUserFile(adapter, readFileSync(file, 'utf8'))
      console.log(kept ? `${adapter.path} ya existe y no se modifica` : `${adapter.path} sin cambios`)
      return
    }
    if (adapter.holdsItems === false) {
      console.log(exportFilePath(root, adapter))
      return
    }
    const items = itemsForExport(loadContext(root).items.map((entry) => itemToExport(entry.item, entry.body)), false)
    console.log(`${exportFilePath(root, adapter)}: ${exportItemCount(adapter, items)} ítems`)
  })

program.parse()
