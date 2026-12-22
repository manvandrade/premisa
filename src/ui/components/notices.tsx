import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { PROJECT_DIR } from '../../core/paths'
import { useUi } from '@/lib/language'

export function MissingContextNotice() {
  const { t } = useUi()
  return (
    <Alert variant="notice" role="status" className="rounded-xl py-6">
      <AlertTitle>{t('notice.missingTitle', { dir: PROJECT_DIR })}</AlertTitle>
      <AlertDescription>{t('notice.missingBody')}</AlertDescription>
    </Alert>
  )
}

export function EmptyNotice({ children }: { children: string }) {
  return <p className="text-sm text-gray-500">{children}</p>
}
