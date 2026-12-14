import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { PROJECT_DIR } from '../../core/paths'

export function MissingContextNotice() {
  return (
    <Alert variant="notice" role="status" className="rounded-xl py-6">
      <AlertTitle>Este proyecto todavía no tiene {PROJECT_DIR}</AlertTitle>
      <AlertDescription>Créalo desde Agregar contexto para empezar a cargar ítems.</AlertDescription>
    </Alert>
  )
}

export function EmptyNotice({ children }: { children: string }) {
  return <p className="text-sm text-gray-500">{children}</p>
}
