import styles from './member-session.css?raw'

interface Props {
  name?: string
  detail: string
  loading?: boolean
  retry?: { label: string; run: () => void }
}

/** Shared by the Studio drawer and the DSH slot while a member session opens. */
export function MemberSessionPlaceholder({ name, detail, loading, retry }: Props) {
  return (
    <div className="sa-session-placeholder" data-state={loading ? 'loading' : retry ? 'error' : 'waiting'}>
      <style>{styles}</style>
      <div className="sa-session-notice">
        <span className="sa-session-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M6 4.5h12a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5.5 3v-4A2.5 2.5 0 0 1 3.5 15V7A2.5 2.5 0 0 1 6 4.5Z" />
            <path d="M8 9h8M8 13h5" strokeLinecap="round" />
          </svg>
        </span>
        <div role={retry ? 'alert' : 'status'} aria-atomic="true">
          {name && <strong>{name}</strong>}
          <span>{detail}</span>
        </div>
        {retry && <button type="button" onClick={retry.run}>{retry.label}</button>}
      </div>
      {loading && <div className="sa-session-skeleton" aria-hidden="true">
        <i /><i /><i />
      </div>}
    </div>
  )
}
