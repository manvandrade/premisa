declare const __PREMISA_VERSION__: string

/** Version injected by tsup `define` from package.json. Unbuilt runs have no value. */
export function premisaVersion(): string {
  return typeof __PREMISA_VERSION__ === 'string' ? __PREMISA_VERSION__ : '0.0.0'
}
