type Reviewer = { name: string | null; email: string | null }

export type AccountCase =
  | { kind: 'unloaded' }
  | { kind: 'anonymous' }
  | { kind: 'named'; name: string; email: string | null }

export function accountCase(reviewer: Reviewer | null, loaded: boolean): AccountCase {
  if (!loaded) return { kind: 'unloaded' }
  const name = reviewer?.name?.trim() ?? ''
  if (name.length === 0) return { kind: 'anonymous' }
  const email = reviewer?.email?.trim() ?? ''
  return { kind: 'named', name, email: email.length > 0 ? email : null }
}
