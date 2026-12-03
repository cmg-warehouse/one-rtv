import { Link, useParams } from 'react-router-dom';
import ActionPanel from '../components/ActionPanel';
import BoxList from '../components/BoxList';
import DocRefTable from '../components/DocRefTable';
import HoldBanner from '../components/HoldBanner';
import ModeTag from '../components/ModeTag';
import PhoneFrame from '../components/PhoneFrame';
import StatusBar from '../components/StatusBar';
import Timeline from '../components/Timeline';
import { BRANDS, STORES } from '../data/masters';
import { fmtDate } from '../domain/format';
import { HUBS } from '../domain/geo';
import { modeDef, modeOf, reasonLabel } from '../domain/modes';
import { CARRIER_LABELS, CN_LABELS, cnType, isClosed, isMallGroup, owner } from '../domain/rules';
import { usePortal } from '../state/portal';
import { ROLE_LABELS, useSession } from '../state/session';
import type { Rtv } from '../domain/types';
import { useRtv } from '../state/useRtvs';
import { tr } from '../i18n';

/** The mode's three documents (box label, return document, others) and what the origin keyed in, one tap from printing. */
export function DocSet({ rtv }: { rtv: Rtv }) {
  const m = modeOf(rtv);
  const d = modeDef(m);
  const f = rtv.form ?? {};
  const six = m === 'SHOP' ? f.gi : m === 'MALL' ? f.mallCode : f.proNo;
  const slots: [string, string, string, string][] = [
    ['label', tr('ใบปะหน้ากล่อง', 'Box label'), d.docs[0], tr(`${rtv.boxes.length} ใบ (1 ใบต่อกล่อง)`, `${rtv.boxes.length} (one per box)`)],
    ['form', tr('เอกสารการคืน', 'Return document'), d.returnDoc, f.docNo ? tr(`เลขที่ ${f.docNo}`, `No. ${f.docNo}`) : tr('ยังไม่มีเลขที่', 'No number yet')],
    ['other', tr('เอกสารอื่น ๆ', 'Other documents'), d.docs[2].join(' · ') || '—', ''],
  ];
  return (
    <div className="card doc-set">
      <h2>{tr('ชุดเอกสาร', 'Document set')}</h2>
      <div className="doc-slots">
        {slots.map(([tab, title, name, note], i) => (
          <Link key={tab} className={`doc-slot mode-${m.toLowerCase()}`} to={`/rtv/${rtv.id}/docs?tab=${tab}`}>
            <span className="rd-n">{i + 1}</span>
            <span>{title !== name && <span className="muted">{title}</span>}<strong>{name}</strong>{note && <span className="muted doc-slot-note">{note}</span>}</span>
          </Link>
        ))}
      </div>
      <dl className="doc-facts">
        <div><dt>{tr('เหตุผลการคืน', 'Reason')}</dt><dd>{reasonLabel(m, f.reason) ?? '—'}</dd></div>
        {!d.field6.pending || six ? <div><dt>{d.field6.label}</dt><dd className="mono">{six ?? <span className="badge badge-assigned">{tr('ยังไม่มี', 'Not yet')}</span>}</dd></div> : null}
        {f.plant && <div><dt>Plant</dt><dd className="mono">{f.plant}</dd></div>}
        <div><dt>{tr('คลังเขียนบนพาเลท', 'Pallet marking')}</dt><dd>{d.pallet}</dd></div>
      </dl>
    </div>
  );
}

export default function RtvDetail() {
  const { id = '' } = useParams();
  const { rtv, refresh } = useRtv(id);
  const { role } = useSession();
  const { account } = usePortal();
  if (rtv === undefined) return <p className="muted">{tr('กำลังโหลด…', 'Loading…')}</p>;
  if (rtv === null) {
    return (
      <div className="card empty">
        <p>{tr('ไม่พบเลข RTV นี้', 'RTV number not found')}</p>
        <Link to="/">{tr('กลับไปหน้ารายการ', 'Back to the list')}</Link>
      </div>
    );
  }
  const own = owner(rtv);
  const ownerText = rtv.cancelled ? tr('ยกเลิกแล้ว', 'Cancelled') : isClosed(rtv) ? tr('ปิดงานแล้ว', 'Closed') : own ? tr(`ค้างที่: ${ROLE_LABELS[own]}`, `With: ${ROLE_LABELS[own]}`) : '—';
  const cnNo = rtv.docs.find(d => d.type === 'CN')?.value;
  const brand = BRANDS.find(b => b.id === rtv.brandId)?.name ?? rtv.brandId;
  const store = STORES.find(s => s.id === rtv.storeId)?.name ?? rtv.storeId;
  const page = (
    <div className="rtv-detail">
      {account && <Link className="back-link" to={`/rtv/${rtv.id}`}>← {tr('กลับไปหน้าติดตาม', 'Back to tracking')}</Link>}
      <div className="card">
        <h1 className="rtv-id mono">{rtv.id}</h1>
        <div className="chips">
          <ModeTag rtv={rtv} big />
          <span className="badge badge-done">CN: {CN_LABELS[cnType(rtv.channel, rtv.saleType)]}</span>
          <span className={`badge ${rtv.cancelled ? 'badge-failed' : isClosed(rtv) ? 'badge-transit' : 'badge-assigned'}`}>{ownerText}</span>
          {rtv.shortBoxes > 0 && <span className="badge badge-alert">{tr(`กล่องขาด ${rtv.shortBoxes} กล่อง`, `${rtv.shortBoxes} short ${rtv.shortBoxes === 1 ? 'box' : 'boxes'}`)}</span>}
        </div>
        <p className="muted rtv-meta">
          {brand} · {store} · {tr('ขนส่ง:', 'Carrier:')} {rtv.carrier ? CARRIER_LABELS[rtv.carrier] : '—'}
          {rtv.pickupDate ? tr(` · นัดรับ ${fmtDate(rtv.pickupDate)}`, ` · Pickup ${fmtDate(rtv.pickupDate)}`) : ''}{tr(` · เปิดเมื่อ ${fmtDate(rtv.createdAt)}`, ` · Opened ${fmtDate(rtv.createdAt)}`)}
        </p>
        {isClosed(rtv) && cnNo && <p>{tr('เลข CN:', 'CN no.:')} {cnNo}</p>}
        {rtv.cancelled && <p className="error">{tr('ยกเลิก:', 'Cancelled:')} {rtv.cancelled.reason}</p>}
        {rtv.promoId && <p>{tr('งานเก็บโปร:', 'Promo pickup:')} <Link to={`/promo/${rtv.promoId}`} className="mono">{rtv.promoId}</Link> · {tr('ปลายทาง', 'Destination')} {rtv.hub === 'SCDC' ? `${HUBS.SCDC.short} → ${HUBS.CMG.short}` : HUBS.CMG.short}</p>}
      </div>
      <HoldBanner rtv={rtv} />
      <div className="card"><StatusBar rtv={rtv} /></div>
      <div data-testid="actions"><ActionPanel rtv={rtv} onDone={refresh} /></div>
      <DocSet rtv={rtv} />
      <div className="card"><h2>{tr('เลขเอกสารอ้างอิง', 'Reference documents')}</h2><DocRefTable rtv={rtv} /></div>
      <div className="card"><h2>{tr('กล่อง', 'Boxes')}</h2><BoxList boxes={rtv.boxes} showMim={!isMallGroup(rtv.channel)} /></div>
      <div className="card"><h2>{tr('ประวัติรายการ', 'History')}</h2><Timeline events={rtv.events} /></div>
    </div>
  );
  return role === 'CARRIER' ? <PhoneFrame>{page}</PhoneFrame> : page;
}
