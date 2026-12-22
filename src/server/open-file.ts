import { spawn } from 'node:child_process'

/** Open a local file with the OS default app. A failure is ignored: the UI stays up. */
export function openLocalFile(file: string): void {
  const command = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['/c', 'start', '', file] : [file]
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', shell: false })
    child.on('error', () => {})
    child.unref()
  } catch {
    // The review screen keeps working when the file cannot be opened.
  }
}
