export function MissingContextNotice() {
  return (
    <section role="status" className="rounded-xl border border-[#f0e2bf] bg-[#fff8ea] px-4 py-6">
      <p className="text-sm font-medium text-[#1a1a1a]">Este proyecto todavía no tiene .context.</p>
      <p className="mt-1 text-sm text-[#9a7b32]">Créalo desde Agregar contexto para empezar a cargar ítems.</p>
    </section>
  )
}

export function EmptyNotice({ children }: { children: string }) {
  return <p className="text-sm text-[#6f6f6d]">{children}</p>
}
