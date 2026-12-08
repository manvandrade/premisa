import { Command } from 'commander'
import { formatIssue, runCheck } from '../core/check'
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

program.parse()
