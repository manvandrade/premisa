export const DEFAULT_PORT = 4319

export function listenConfig(env: NodeJS.ProcessEnv = process.env): { hostname: '127.0.0.1'; port: number } {
  const raw = env.PREMISA_PORT
  const port = raw === undefined || raw === '' ? DEFAULT_PORT : Number(raw)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PREMISA_PORT: ${raw}`)
  }
  return { hostname: '127.0.0.1', port }
}
