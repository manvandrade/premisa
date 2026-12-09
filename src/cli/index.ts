import { Command } from 'commander'
import { formatIssue, runCheck } from '../core/check'
import { exportAgents } from '../core/export-agents'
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

const exportCommand = program.command('export').description('Export confirmed context into project files')

exportCommand
  .command('agents')
  .argument('[dir]', 'project directory', process.cwd())
  .description('Write confirmed AR and HR items into AGENTS.md')
  .action((dir: string) => {
    const result = exportAgents(dir)
    if (!result.ok) {
      if (result.code === 'check') {
        for (const issue of result.issues) console.log(formatIssue(issue))
      } else if (result.code === 'marker-in-content') {
        console.log(`marker-in-content ${result.id} ${result.file}`)
      } else {
        console.log('invalid-markers')
      }
      process.exitCode = 1
      return
    }
    if (!result.changed) {
      console.log('AGENTS.md sin cambios')
      return
    }
    console.log(`${result.file}: ${result.count} ítems`)
  })

program.parse()
