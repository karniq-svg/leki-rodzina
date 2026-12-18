import type { DoseEvent, DoseStatus, Medication } from '@domain/types.ts'
import { fmtTime } from '../lib/format.ts'

type Props = {
  time: string
  med: Medication
  status: DoseStatus
  event?: DoseEvent
  byName: (memberId: string | null) => string
  expiredWarning: boolean
  actions?: { online: boolean; canUndo: boolean; onMark: (s: 'given' | 'skipped') => void; onUndo: () => void }
}

export function DoseRow({ time, med, status, event, byName, expiredWarning, actions }: Props) {
  return (
    <li className={`card dose dose-${status}`}>
      <div className="row">
        <strong className="time">{time}</strong>
        <span className="grow">{med.name} <span className="muted">{event?.dose ?? med.dose}</span></span>
        {status === 'late' && <span className="pill late">Spóźniona</span>}
      </div>
      {event && (
        <p className={event.status === 'given' ? 'mark given' : 'mark skipped'}>
          {event.status === 'given' ? '✓ Podane' : 'Pominięte'} – {byName(event.byMemberId)} {fmtTime(event.at)}
        </p>
      )}
      {status === 'missed' && !event && <p className="mark skipped">Pominięte – bez oznaczenia</p>}
      {expiredWarning && <p className="warn">⚠ Lek w apteczce jest przeterminowany</p>}
      {actions && !event && (
        <div className="row actions">
          <button type="button" className="ok" disabled={!actions.online} onClick={() => actions.onMark('given')}>Podane</button>
          <button type="button" className="secondary" disabled={!actions.online} onClick={() => actions.onMark('skipped')}>Pomiń</button>
        </div>
      )}
      {actions && event && actions.canUndo && (
        <button type="button" className="link" disabled={!actions.online} onClick={actions.onUndo}>Cofnij</button>
      )}
    </li>
  )
}
