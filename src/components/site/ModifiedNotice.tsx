/**
 * Says that this is a modified version of CVAurum, and links both the original
 * and the source of this one. On every public page (SiteFooter) and under the
 * resume list, so someone who opens the app directly sees it too.
 */
import { useT } from '@/i18n'
import { REPO_URL, UPSTREAM_URL } from '@/lib/repo'
import { cn } from '@/lib/utils'

const LINK = 'underline decoration-border underline-offset-4 transition hover:text-foreground'

export function ModifiedNotice({ className }: { className?: string }) {
  const t = useT()
  return (
    <p className={cn('text-xs text-muted-foreground', className)}>
      {t('fork.notice')}{' '}
      <a className={LINK} href={UPSTREAM_URL} target="_blank" rel="noreferrer">
        {t('fork.original')}
      </a>{' '}
      ·{' '}
      <a className={LINK} href={REPO_URL} target="_blank" rel="noreferrer">
        {t('fork.source')}
      </a>
    </p>
  )
}
