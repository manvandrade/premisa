import { Command } from 'commander'
import { formatIssue, runCheck } from '../core/check'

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

program.parse()
