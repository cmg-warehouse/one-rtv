import { Link } from 'react-router-dom';
import { canAct, holds, HOLD_LABELS, isClosed, nextStep } from '../domain/rules';
import { useSession } from '../state/session';
import { useRtv } from '../state/useRtvs';
import { tr } from '../i18n';
import { DocSet } from './RtvDetail';
import { TrackResult } from './Track';

/**
 * Live preview (signed in): an RTV opens as its tracking view first. Changing anything is one step further, behind
 * the edit button, on the full detail page (/rtv/:id/edit).
 */
export default function RtvOverview({ id }: { id: string }) {
  const { rtv } = useRtv(id);
  const { role, identity } = useSession();
  if (rtv === undefined) return <p className="muted">{tr('กำลังโหลด…', 'Loading…')}</p>;
  if (rtv === null) {
    return <div className="card empty"><p>{tr('ไม่พบเลข RTV นี้', 'RTV number not found')}</p><Link to="/">{tr('กลับไปหน้ารายการ', 'Back to the list')}</Link></div>;
  }
  const mine = canAct(rtv, role, identity);
  const open = holds(rtv);
  // What is waiting on this person, in words: a Brand hold, or the next step.
  const todo = !mine ? null : open.length > 0 ? open.map(h => HOLD_LABELS[h]).join(' · ') : nextStep(rtv)?.label;
  const edit = `/rtv/${rtv.id}/edit`;
  const head = (
    <div className="overview-head">
      {todo && <p className="overview-todo" role="status"><strong>{tr('รอคุณ:', 'Waiting on you:')}</strong> {todo}</p>}
      <div className="secondary-row">
        {role !== 'VIEWER' && !isClosed(rtv) && (
          <Link className={`btn${mine ? ' btn-primary' : ''}`} to={edit}>{mine ? tr('อัปเดตสถานะ', 'Update status') : tr('แก้ไข / อัปเดต', 'Edit / update')}</Link>
        )}
        <Link className="btn" to={`/rtv/${rtv.id}/docs`}>{tr('ชุดเอกสาร', 'Documents')}</Link>
      </div>
    </div>
  );
  return (
    <TrackResult
      rtv={rtv}
      head={head}
      extra={<DocSet rtv={rtv} />}
      actions={<p className="secondary-row"><Link className="btn" to={edit}>{tr('ดูรายละเอียดทั้งหมด', 'All details')}</Link></p>}
    />
  );
}
