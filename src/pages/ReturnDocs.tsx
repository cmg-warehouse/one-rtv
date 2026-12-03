import { QRCodeSVG } from 'qrcode.react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import ModeTag from '../components/ModeTag';
import { BRANDS, STORES } from '../data/masters';
import { fmtDate } from '../domain/format';
import { HUBS, viaScdc } from '../domain/geo';
import { GRADES, modeDef, modeOf, reasonLabel, type BoxCol, type ReturnMode } from '../domain/modes';
import { DOC_LABELS } from '../domain/rules';
import type { Box, DocType, Rtv } from '../domain/types';
import { useRtv } from '../state/useRtvs';
import { tr } from '../i18n';

const brandName = (r: Rtv) => BRANDS.find(b => b.id === r.brandId)?.name ?? r.brandId;
const storeName = (r: Rtv) => STORES.find(s => s.id === r.storeId)?.name ?? r.storeId;
const baht = (n?: number) => (n === undefined ? '' : n.toLocaleString('th-TH'));
/** The destination printed on the label: SCDC first, or straight to CMG กม.20. */
export const destination = (r: Rtv) => (viaScdc(r) ? `${HUBS.SCDC.short} → ${HUBS.CMG.short}` : HUBS.CMG.short);
export const totalsOf = (r: Rtv) => ({
  pcs: r.boxes.reduce((n, b) => n + b.expectedPcs, 0),
  amount: r.boxes.some(b => b.amount !== undefined) ? r.boxes.reduce((n, b) => n + (b.amount ?? 0), 0) : undefined,
  weight: r.boxes.some(b => b.weightKg !== undefined) ? Math.round(r.boxes.reduce((n, b) => n + (b.weightKg ?? 0), 0) * 100) / 100 : undefined,
});

/** A value, or a dotted line to write on by hand: the papers are still filled in at the store when data is missing. */
const Fill = ({ v, wide }: { v?: ReactNode; wide?: boolean }) =>
  v !== undefined && v !== '' ? <strong className="doc-val">{v}</strong> : <span className={`doc-blank${wide ? ' is-wide' : ''}`} aria-label={tr('เว้นว่างไว้เขียน', 'left blank to write in')} />;

const Field = ({ k, v, wide }: { k: string; v?: ReactNode; wide?: boolean }) => (
  <div className={`doc-field${wide ? ' is-wide' : ''}`}><span className="doc-key">{k}</span><Fill v={v} /></div>
);

/** The per-mode lines of the box label (เลขอ้างอิงเฉพาะโหมด). */
function labelRefs(m: ReturnMode, r: Rtv, b: Box): [string, ReactNode][] {
  const f = r.form ?? {};
  switch (m) {
    case 'CONSIGN': return [['RTV Form', f.docNo], [tr('เลขที่ RTV Note', 'RTV Note no.'), b.noteNo], [tr('เลขที่ใบลดหนี้ (CN)', 'Credit note (CN)'), b.cnNo]];
    case 'PROMO': return [['RTV Form', f.docNo], ['Promotion Code', f.proNo], [tr('ชื่องาน', 'Event'), f.eventName]];
    case 'SHOP': return [['MIM', b.mim], [tr('เลขที่อนุมัติ', 'Approval no.'), b.approvalNo], [tr('สินค้าเรียกคืน', 'Return reason'), reasonLabel(m, f.reason)]];
    case 'MALL': return [[tr('เลขที่ใบคืนสินค้า', 'Return note no.'), f.docNo], [tr('บาร์โค้ดกลุ่มห้าง', 'Mall group code'), f.mallCode], ['SD10', r.docs.find(d => d.type === 'SD10')?.value]];
    case 'TEMP': return [[tr('งาน', 'Event'), f.eventName], [tr('เลขที่ Pro', 'Pro no.'), f.proNo], ['Plant', f.plant]];
  }
}

/** ใบปะหน้ากล่อง (RTV One Label): one standard layout for every mode, the mode's own references in the middle block. */
export function BoxLabel({ rtv, box, index }: { rtv: Rtv; box: Box; index: number }) {
  const m = modeOf(rtv);
  const d = modeDef(m);
  const f = rtv.form ?? {};
  return (
    <article className={`box-label mode-${m.toLowerCase()}`} data-testid="box-label">
      <header className="bl-head">
        <span className="bl-no" aria-hidden="true">{d.no}</span>
        <div className="bl-title">
          <span className="bl-kicker">CENTRAL RTV · One Label</span>
          <strong>{tr('สินค้าคืน', 'Return')} {d.labelHead}</strong>
        </div>
        <div className="bl-box">
          <span>{tr('กล่องที่ / รวม', 'Box / total')}</span>
          <strong>{index + 1}<small>/{rtv.boxes.length}</small></strong>
        </div>
      </header>
      <div className="bl-body">
        <div className="bl-grid">
          <Field k={tr('จาก (สาขา)', 'From (store)')} v={`${f.origin ? `${f.origin} · ` : ''}${storeName(rtv)}`} wide />
          <Field k={tr('ถึง', 'To')} v={destination(rtv)} wide />
          <Field k="Brand" v={brandName(rtv)} />
          <Field k={tr('รหัสแผนก', 'Dept.')} v={f.dept} />
          <Field k={tr('จำนวนชิ้น', 'Pieces')} v={box.expectedPcs} />
          {d.boxCols.includes('weight') && <Field k={tr('น้ำหนัก KG', 'Weight KG')} v={box.weightKg} />}
        </div>
        <QRCodeSVG value={box.no} size={84} className="bl-qr" />
      </div>
      <div className="bl-refs">
        {labelRefs(m, rtv, box).map(([k, v]) => <Field key={k} k={k} v={v} />)}
        {m === 'TEMP' && (
          <div className="bl-grades" aria-label={tr('แยกประเภทสินค้า', 'Goods type')}>
            {GRADES().map(g => <span key={g}><span className="bl-check" aria-hidden="true" />{g}</span>)}
          </div>
        )}
      </div>
      <p className="bl-id mono">{box.no}</p>
      <footer className="bl-sign">
        <div><span className="sign-line" />{tr('ผู้ส่ง', 'Sender')} · {tr('วันที่', 'Date')} {f.returnDate ? fmtDate(f.returnDate) : ''}</div>
        <div><span className="sign-line" />{tr('ผู้รับสินค้า (GR)', 'Received by (GR)')} · {tr('วันที่', 'Date')}</div>
      </footer>
    </article>
  );
}

const COL_HEAD = (): Record<BoxCol, string> => ({
  weight: tr('น้ำหนัก (kg)', 'Weight (kg)'), noteNo: tr('เลขที่ RTV Note', 'RTV Note no.'), cnNo: tr('ใบลดหนี้ (CN)', 'Credit note (CN)'),
  mim: tr('เลข MIM', 'MIM no.'), approval: tr('เลขอนุมัติ', 'Approval no.'), grade: tr('ประเภท (A / B / อุปกรณ์)', 'Type (A / B / fixtures)'),
});
const colValue = (c: BoxCol, b: Box): ReactNode =>
  ({ weight: b.weightKg, noteNo: b.noteNo, cnNo: b.cnNo, mim: b.mim, approval: b.approvalNo, grade: undefined })[c];

/** เอกสารการคืน: the mode's own paper (RTV Form / ใบรายงานแจ้งสินค้าคืน / ใบคืนสินค้า / ใบเก็บสินค้า) on one standard A4 skeleton. */
export function ReturnFormDoc({ rtv }: { rtv: Rtv }) {
  const m = modeOf(rtv);
  const d = modeDef(m);
  const f = rtv.form ?? {};
  const t = totalsOf(rtv);
  const six = m === 'PROMO' || m === 'TEMP' ? f.proNo : m === 'SHOP' ? f.gi : m === 'MALL' ? f.mallCode : undefined;
  return (
    <article className={`slip return-doc mode-${m.toLowerCase()}`} data-testid="return-doc">
      <p className="slip-demo">{tr('ตัวอย่างเพื่อการสาธิต', 'Sample for demonstration')}</p>
      <header className="rd-head">
        <img src="./cmg-logo.png" alt="CMG" className="slip-logo" />
        <div>
          <h1>{d.returnDoc}</h1>
          <ModeTag mode={m} />
        </div>
        <div className="rd-no">
          <Field k={tr('เลขที่', 'No.')} v={f.docNo} />
          <Field k={tr('วันที่ส่งคืน', 'Return date')} v={f.returnDate ? fmtDate(f.returnDate) : undefined} />
          <Field k={tr('เลข RTV', 'RTV no.')} v={<span className="mono">{rtv.id}</span>} />
        </div>
      </header>

      <section className="rd-section">
        <h2><span className="rd-n">2</span>{tr('ร้านค้าและสาขาต้นทาง', 'Store and origin')}</h2>
        <div className="rd-grid">
          {(m === 'CONSIGN' || m === 'PROMO') && (
            <div className="doc-field"><span className="doc-key">{tr('จาก', 'From')}</span>
              {(['CDS', 'RBS'] as const).map(o => <span key={o} className="rd-opt"><span className={`bl-check${f.origin === o ? ' is-on' : ''}`} aria-hidden="true" />{o}</span>)}
            </div>
          )}
          <Field k={tr('สาขา', 'Store')} v={storeName(rtv)} wide />
          <Field k={tr('ยี่ห้อ', 'Brand')} v={`${brandName(rtv)} (${rtv.brandId})`} />
          <Field k={tr('แผนก / Counter', 'Dept. / counter')} v={[f.dept, f.counter].filter(Boolean).join(' · ') || undefined} />
          {m === 'TEMP' && <Field k="Plant" v={f.plant} />}
          <Field k={tr('ส่งถึง', 'Deliver to')} v={destination(rtv)} />
        </div>
      </section>

      <section className="rd-section">
        <h2>{tr('เหตุผลในการส่งคืน', 'Reason for return')}</h2>
        <div className="rd-reasons">
          {d.reasons.map(x => <span key={x.id} className="rd-opt"><span className={`bl-check${f.reason === x.id ? ' is-on' : ''}`} aria-hidden="true" />{x.label}</span>)}
        </div>
      </section>

      <section className="rd-section">
        <h2><span className="rd-n">3–5</span>{tr('รายการ ราคา และยอดรวม', 'Items, prices and totals')}</h2>
        <table className="rd-table">
          <thead>
            <tr>
              <th>{tr('ลำดับกล่อง', 'Box')}</th>
              {d.boxCols.map(c => <th key={c}>{COL_HEAD()[c]}</th>)}
              <th className="num">{tr('จำนวนชิ้น', 'Pieces')}</th>
              <th className="num">{tr('ราคาขายรวม (บาท)', 'Sales value (THB)')}</th>
            </tr>
          </thead>
          <tbody>
            {rtv.boxes.map((b, i) => (
              <tr key={b.no}>
                <td>{i + 1} <span className="muted mono rd-boxno">{b.no.slice(-3)}</span></td>
                {d.boxCols.map(c => <td key={c} className="mono">{colValue(c, b) ?? ''}</td>)}
                <td className="num">{b.expectedPcs}</td>
                <td className="num">{baht(b.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>{tr(`รวม ${rtv.boxes.length} กล่อง`, `Total ${rtv.boxes.length} boxes`)}</th>
              {d.boxCols.map(c => <th key={c} className="num">{c === 'weight' ? t.weight ?? '' : ''}</th>)}
              <th className="num">{t.pcs}</th>
              <th className="num">{baht(t.amount)}</th>
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="rd-section rd-grid">
        <div className={`doc-field is-wide${d.field6.pending ? ' is-pending' : ''}`}>
          <span className="doc-key"><span className="rd-n">6</span>{d.field6.label}</span>
          <Fill v={six} />
          <span className="rd-hint">{d.field6.hint}{d.field6.pending ? tr(' · รอสรุป', ' · to be decided') : ''}</span>
        </div>
        {m === 'SHOP' && (
          <p className="rd-flow is-wide">
            {tr('ขั้นตอนอนุมัติ: PC ยิงคืน → Mer อนุมัติในระบบ → ออกเลข GI → สินค้าแสดง In-transit', 'Approval: PC keys the return → Mer approves → GI issued → goods show In-transit')}
            {!f.gi && <strong className="rd-warn">{tr(' · ยังไม่มีเลข GI: ยังไม่แสดง In-transit', ' · No GI yet: not shown as In-transit')}</strong>}
          </p>
        )}
        <Field k={tr('7 · แผนก / Counter', '7 · Dept. / counter')} v={f.counter} />
        <Field k={tr('8 · หมายเหตุ', '8 · Remarks')} v={f.remark} wide />
      </section>

      <div className="rd-sign" style={{ gridTemplateColumns: `repeat(${d.signers.length}, 1fr)` }}>
        {d.signers.map(s => <div key={s}><span className="sign-line" />{s}<span className="rd-date">{tr('วันที่', 'Date')} ......../......../........</span></div>)}
      </div>
    </article>
  );
}

/** เอกสารอื่น ๆ: the supporting papers of the mode, with their numbers when the system has them. */
export function OtherDocs({ rtv }: { rtv: Rtv }) {
  const m = modeOf(rtv);
  const d = modeDef(m);
  const has = (t: DocType) => rtv.docs.find(x => x.type === t)?.value;
  const rows: [string, string | undefined][] = [
    ...d.docs[2].map((name): [string, string | undefined] => {
      if (name === 'RTV Note') return [name, has('RTV_NOTE')];
      if (name === 'SD10') return [name, has('SD10')];
      if (name === 'GI') return [tr('เลข Goods Issue (GI)', 'Goods Issue (GI) no.'), rtv.form?.gi];
      return [name, has('PICKUP_SLIP')];
    }),
    ...rtv.docs.filter(x => !['RTV_NOTE', 'SD10', 'PICKUP_SLIP'].includes(x.type)).map((x): [string, string] => [DOC_LABELS[x.type], x.value]),
  ];
  if (rows.length === 0) return <p className="muted">{tr('โหมดนี้ไม่มีเอกสารอื่นเพิ่ม', 'This mode has no other documents')}</p>;
  return (
    <table className="doc-table">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}><th>{k}</th><td className="mono">{v ?? <span className="badge badge-assigned">{tr('ยังไม่มี', 'Not yet')}</span>}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

type Tab = 'label' | 'form' | 'other';

/** The document set of one RTV: box labels, the return document and the other papers, each printable. */
export default function ReturnDocs() {
  const { id = '' } = useParams();
  const { rtv } = useRtv(id);
  const [params, setParams] = useSearchParams();
  const tab = (['label', 'form', 'other'].includes(params.get('tab') ?? '') ? params.get('tab') : 'label') as Tab;
  if (rtv === undefined) return <p className="muted">{tr('กำลังโหลด…', 'Loading…')}</p>;
  if (rtv === null) return <div className="card empty"><p>{tr('ไม่พบเลข RTV นี้', 'RTV number not found')}</p><Link to="/">{tr('กลับไปหน้ารายการ', 'Back to the list')}</Link></div>;
  const d = modeDef(modeOf(rtv));
  const tabs: [Tab, string, string][] = [
    ['label', tr('1. ใบปะหน้ากล่อง', '1. Box label'), d.docs[0]],
    ['form', tr('2. เอกสารการคืน', '2. Return document'), d.docs[1]],
    ['other', tr('3. เอกสารอื่น ๆ', '3. Other documents'), d.docs[2].join(' · ') || '—'],
  ];
  return (
    <div className="docs-page">
      <div className="no-print slip-actions">
        <Link to={`/rtv/${rtv.id}`}>{tr('กลับไปหน้า RTV นี้', 'Back to this RTV')}</Link>
        <ModeTag rtv={rtv} big />
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>{tr('พิมพ์', 'Print')}</button>
      </div>
      <div className="doc-tabs no-print" role="tablist">
        {tabs.map(([k, label, sub]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`doc-tab${tab === k ? ' on' : ''}`} onClick={() => setParams({ tab: k }, { replace: true })}>
            <strong>{label}</strong><span>{sub}</span>
          </button>
        ))}
      </div>
      {tab === 'label' && <div className="label-sheet">{rtv.boxes.map((b, i) => <BoxLabel key={b.no} rtv={rtv} box={b} index={i} />)}</div>}
      {tab === 'form' && <ReturnFormDoc rtv={rtv} />}
      {tab === 'other' && <div className="card"><OtherDocs rtv={rtv} /></div>}
    </div>
  );
}
