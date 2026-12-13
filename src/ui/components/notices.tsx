export function MissingContextNotice() {
  return (
    <section role="status" className="rounded-xl border border-notice-border bg-notice px-4 py-6">
      <p className="text-sm font-medium text-gray-900">Este proyecto todavía no tiene .context</p>
      <p className="mt-1 text-sm text-notice-text">Créalo desde Agregar contexto para empezar a cargar ítems.</p>
    </section>
  )
}

export function EmptyNotice({ children }: { children: string }) {
  return <p className="text-sm text-gray-500">{children}</p>
}
