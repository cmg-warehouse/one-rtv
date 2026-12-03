import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createRtv } from '../api';
import ModeTag from '../components/ModeTag';
import { BRANDS, DEMO_BRAND_ID, STORES } from '../data/masters';
import { channelOfMode, defaultReason, modeDef, MODES, type BoxCol, type ReturnMode } from '../domain/modes';
import { DOC_LABELS } from '../domain/rules';
import type { DocRef, DocType, ReturnForm } from '../domain/types';
import { useSession } from '../state/session';
import { tr } from '../i18n';

const pcsError = () => tr('กรอกจำนวนชิ้นของทุกกล่อง (ตัวเลขมากกว่า 0)', 'Enter the piece count for every box (a number above 0)');

interface BoxRow { pcs: string; mim: string; weight: string; amount: string; noteNo: string; cnNo: string; approval: string }
const emptyBox = (): BoxRow => ({ pcs: '', mim: '', weight: '', amount: '', noteNo: '', cnNo: '', approval: '' });
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const numOrUndef = (v: string) => (v.trim() === '' ? undefined : Number(v));

/** Per-mode box columns: [field of BoxRow, header, input type]. Pieces and value are always there. */
const COLS = (): Record<BoxCol, [keyof BoxRow, string, 'text' | 'number'] | null> => ({
  weight: ['weight', tr('น้ำหนัก (kg)', 'Weight (kg)'), 'number'],
  noteNo: ['noteNo', tr('เลขที่ RTV Note', 'RTV Note no.'), 'text'],
  cnNo: ['cnNo', tr('ใบลดหนี้ (CN)', 'Credit note (CN)'), 'text'],
  mim: ['mim', 'MIM', 'text'],
  approval: ['approval', tr('เลขอนุมัติ', 'Approval no.'), 'text'],
  grade: null,
});

/** The 5 modes as big buttons: what kind of return it is and which papers go with it. */
function ModePicker({ mode, onPick }: { mode: ReturnMode | null; onPick(m: ReturnMode): void }) {
  return (
    <div className="mode-picker" role="group" aria-label={tr('ประเภทการคืน', 'Return type')}>
      {MODES.map(m => {
        const d = modeDef(m);
        return (
          <button key={m} type="button" className={`mode-card mode-${m.toLowerCase()}${mode === m ? ' on' : ''}`} aria-pressed={mode === m} onClick={() => onPick(m)}>
            <span className="mode-card-no" aria-hidden="true">{d.no}</span>
            <strong>{d.name}</strong>
            <span className="mode-card-sub">{d.sub}</span>
            <span className="mode-card-docs">{[d.docs[0], d.docs[1], ...d.docs[2]].join(' · ')}</span>
          </button>
        );
      })}
    </div>
  );
}

const Num = ({ n }: { n: string }) => <span className="rd-n">{n}</span>;

export default function NewRtv() {
  const { role, actor } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // `?mode=SHOP` (from the flow demo) opens the form on that mode.
  const initial = MODES.find(m => m === params.get('mode')) ?? null;
  const [mode, setMode] = useState<ReturnMode | null>(initial);
  const [storeId, setStoreId] = useState('');
  const [form, setForm] = useState<ReturnForm>({ returnDate: today(), reason: initial ? defaultReason(initial) : undefined });
  const [boxes, setBoxes] = useState<BoxRow[]>([emptyBox()]);
  const [docs, setDocs] = useState<Partial<Record<DocType, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (role !== 'BRAND') return <div className="card empty">{tr('เฉพาะ Brand / ฝ่ายขาย', 'Brand / Sales only')}</div>;

  const brand = BRANDS.find(b => b.id === DEMO_BRAND_ID);
  const pick = (m: ReturnMode) => {
    setMode(m);
    setError(null);
    if (STORES.find(s => s.id === storeId)?.channel !== channelOfMode(m).channel) setStoreId('');
    setForm(f => ({ returnDate: f.returnDate, reason: defaultReason(m) }));
  };
  const d = mode ? modeDef(mode) : null;
  const stores = mode ? STORES.filter(s => !s.venue && s.channel === channelOfMode(mode).channel) : [];
  const set = (patch: Partial<ReturnForm>) => setForm(f => ({ ...f, ...patch }));
  const setBox = (i: number, patch: Partial<BoxRow>) => setBoxes(bs => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const cols = (d?.boxCols ?? []).map(c => COLS()[c]).filter(c => c !== null);
  const totalPcs = boxes.reduce((n, b) => n + (Number(b.pcs) || 0), 0);
  const totalAmount = boxes.reduce((n, b) => n + (Number(b.amount) || 0), 0);

  const submit = async () => {
    if (!mode || !d) return;
    const store = STORES.find(s => s.id === storeId);
    if (!store) { setError(tr('กรุณาเลือกสาขา', 'Please select a store')); return; }
    const boxPcs = boxes.map(b => Number(b.pcs));
    if (boxes.some(b => b.pcs.trim() === '') || boxPcs.some(n => !Number.isInteger(n) || n < 1)) { setError(pcsError()); return; }
    if (mode === 'PROMO' && !form.proNo?.trim()) { setError(tr('กรอกเลขที่ Pro (1 เลขต่อ 1 เอกสาร)', 'Enter the Promotion no. (one per document)')); return; }
    const refs: DocRef[] = d.otherDocTypes.map(t => ({ type: t, value: (docs[t] ?? '').trim() })).filter(x => x.value);
    setBusy(true);
    setError(null);
    try {
      const rtv = await createRtv({
        brandId: DEMO_BRAND_ID, storeId: store.id, ...channelOfMode(mode), boxPcs, docs: refs,
        boxMims: d.boxCols.includes('mim') ? boxes.map(b => b.mim.trim()) : undefined,
        form,
        boxDetails: boxes.map(b => ({
          amount: numOrUndef(b.amount),
          ...(d.boxCols.includes('weight') ? { weightKg: numOrUndef(b.weight) } : {}),
          ...(d.boxCols.includes('noteNo') ? { noteNo: b.noteNo } : {}),
          ...(d.boxCols.includes('cnNo') ? { cnNo: b.cnNo } : {}),
          ...(d.boxCols.includes('approval') ? { approvalNo: b.approval } : {}),
        })),
      }, { role, actor });
      navigate(`/rtv/${rtv.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('เกิดข้อผิดพลาด', 'Something went wrong'));
      setBusy(false);
    }
  };

  return (
    <div className="new-rtv">
      <h1>{tr('เปิดคำสั่งแจ้งเก็บ', 'Open pickup order')}</h1>
      <div className="card">
        <h2>{tr('เลือกประเภทการคืน', 'Choose the return type')}</h2>
        <p className="muted">{tr('ประเภทที่เลือกกำหนดช่องที่ต้องกรอก ใบปะหน้ากล่อง และเอกสารการคืนที่ระบบออกให้ · คลัง CMG เห็นประเภทนี้ตั้งแต่ป้ายกล่อง', 'The type sets the fields to fill, the box label and the return document the system prints · the CMG warehouse sees it right from the box label')}</p>
        <ModePicker mode={mode} onPick={pick} />
      </div>

      {mode === 'TEMP' && d && (
        <div className="card mode-note">
          <h2><ModeTag mode="TEMP" /> {tr('เปิดผ่านงานเก็บโปร', 'Opened through a promo pickup')}</h2>
          <p>{tr('Temp Shop เก็บรวมทั้งงานในเที่ยวเดียว ผู้ประสานงานโปรแจ้งงานครั้งเดียว ระบบออก RTV ให้ทุกแบรนด์ พร้อมเลขที่ Pro และเลข Plant ของสถานที่', 'A Temp Shop is collected as one job. The promo coordinator announces it once and the system issues an RTV for every brand, with the Pro number and the venue Plant')}</p>
          <p className="muted">{tr('ช่องข้อมูล: 1 เลขที่ Pro · 2 แยก Grade A / Grade B / อุปกรณ์ (จำนวนกล่องและชิ้น) · 3 สถานที่จัดงานและเลข Plant (1020–1099)', 'Fields: 1 Pro no. · 2 Grade A / Grade B / fixtures (boxes and pieces) · 3 venue and Plant (1020–1099)')}</p>
          <Link className="btn" to="/promo">{tr('ไปที่งานเก็บโปร →', 'Go to promo pickups →')}</Link>
        </div>
      )}

      {mode && mode !== 'TEMP' && d && (
        <>
          <div className="card mode-brief">
            <ModeTag mode={mode} big />
            <ol className="mode-docs">
              {[d.docs[0], d.docs[1], d.docs[2].join(' · ') || '—'].map((x, i) => {
                const slot = [tr('ใบปะหน้ากล่อง', 'Box label'), tr('เอกสารการคืน', 'Return document'), tr('เอกสารอื่น ๆ', 'Other documents')][i];
                return <li key={i}><span className="rd-n">{i + 1}</span>{slot === x ? <strong>{x}</strong> : <>{slot}: <strong>{x}</strong></>}</li>;
              })}
            </ol>
          </div>

          <div className="card">
            <h2><Num n="1" />{tr('เลขที่และวันที่ส่งคืน', 'Document no. and return date')}</h2>
            <div className="form-grid">
              <label className="field">{d.docNoLabel}
                <input value={form.docNo ?? ''} placeholder={mode === 'CONSIGN' || mode === 'PROMO' ? '2871/143503' : ''} onChange={e => set({ docNo: e.target.value })} />
              </label>
              <label className="field">{tr('วันที่ส่งคืน', 'Return date')}
                <input type="date" value={form.returnDate ?? ''} onChange={e => set({ returnDate: e.target.value })} />
              </label>
            </div>
            <h2><Num n="2" />{tr('ร้านค้าและสาขาต้นทาง', 'Store and origin')}</h2>
            <div className="form-grid">
              <label className="field">{tr('แบรนด์', 'Brand')}
                <input value={brand?.name ?? ''} readOnly />
              </label>
              <label className="field">{tr('สาขา', 'Store')}
                <select value={storeId} onChange={e => setStoreId(e.target.value)}>
                  <option value="">{tr('เลือกสาขา', 'Select a store')}</option>
                  {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              {(mode === 'CONSIGN' || mode === 'PROMO') && (
                <fieldset className="field">
                  <legend>{tr('จาก', 'From')}</legend>
                  {(['CDS', 'RBS'] as const).map(o => (
                    <label key={o} className="radio-row"><input type="radio" name="origin" checked={form.origin === o} onChange={() => set({ origin: o })} />{o}</label>
                  ))}
                </fieldset>
              )}
              <label className="field">{tr('รหัสแผนก', 'Dept. code')}
                <input value={form.dept ?? ''} inputMode="numeric" placeholder="103" onChange={e => set({ dept: e.target.value })} />
              </label>
              <label className="field">{tr('เหตุผลการคืน', 'Reason for return')}
                <select value={form.reason ?? ''} onChange={e => set({ reason: e.target.value })}>
                  {d.reasons.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
            </div>
          </div>

          <div className="card">
            <h2><Num n="3–5" />{tr('รายการ ราคา และยอดรวม (รายกล่อง)', 'Items, prices and totals (per box)')}</h2>
            <div className="table-wrap">
              <table className="box-entry">
                <thead>
                  <tr>
                    <th>{tr('กล่อง', 'Box')}</th>
                    <th>{tr('จำนวนชิ้น', 'Pieces')}</th>
                    {cols.map(([k, h]) => <th key={k}>{h}</th>)}
                    <th>{tr('ราคาขายรวม (บาท)', 'Sales value (THB)')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {boxes.map((b, i) => (
                    <tr key={i}>
                      <td className="nowrap">{tr(`กล่อง ${i + 1}`, `Box ${i + 1}`)}</td>
                      <td><input type="number" min={1} value={b.pcs} aria-label={tr(`กล่อง ${i + 1}: จำนวนชิ้นตามเอกสาร`, `Box ${i + 1}: pieces per document`)} onChange={e => setBox(i, { pcs: e.target.value })} /></td>
                      {cols.map(([k, h, type]) => (
                        <td key={k}><input type={type} className={type === 'text' ? 'mono' : undefined} value={b[k]} aria-label={tr(`กล่อง ${i + 1}: ${h}`, `Box ${i + 1}: ${h}`)}
                          onChange={e => setBox(i, { [k]: e.target.value })} /></td>
                      ))}
                      <td><input type="number" min={0} value={b.amount} aria-label={tr(`กล่อง ${i + 1}: ราคาขายรวม`, `Box ${i + 1}: sales value`)} onChange={e => setBox(i, { amount: e.target.value })} /></td>
                      <td>{boxes.length > 1 && <button type="button" className="btn btn-sm" aria-label={tr(`ลบกล่อง ${i + 1}`, `Remove box ${i + 1}`)} onClick={() => setBoxes(bs => bs.filter((_, j) => j !== i))}>{tr('ลบ', 'Remove')}</button>}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th className="nowrap">{tr(`รวม ${boxes.length} กล่อง`, `${boxes.length} boxes`)}</th>
                    <th data-testid="total-pcs">{totalPcs}</th>
                    {cols.map(([k]) => <th key={k} />)}
                    <th>{totalAmount ? totalAmount.toLocaleString('th-TH') : ''}</th>
                    <th />
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="secondary-row">
              <button type="button" className="btn" onClick={() => setBoxes(bs => [...bs, emptyBox()])}>{tr('+ เพิ่มกล่อง', '+ Add box')}</button>
              {mode === 'SHOP' && boxes.length > 1 && boxes[0].mim.trim() && (
                <button type="button" className="btn" onClick={() => setBoxes(bs => bs.map(b => ({ ...b, mim: bs[0].mim })))}>{tr('ใช้ MIM กล่อง 1 กับทุกกล่อง', 'Use box 1 MIM for all boxes')}</button>
              )}
            </div>
            {mode === 'SHOP' && <p className="muted new-box-note">{tr('ปกติ 1 กล่อง = 1 MIM · ยังไม่มีเลขก็เปิดคำสั่งได้ แล้วค่อยเติมทีหลัง (ต้องครบทุกกล่องก่อนออก CN)', 'Usually 1 box = 1 MIM · you can open the order without numbers and add them later (every box needs one before the CN is issued)')}</p>}
          </div>

          <div className="card">
            <h2><Num n="6–8" />{tr('ข้อมูลเฉพาะประเภท แผนก และหมายเหตุ', 'Type-specific data, counter and remarks')}</h2>
            <div className="form-grid">
              {d.field6.pending && mode === 'CONSIGN' ? (
                <div className="field is-pending"><span>{tr('ช่อง 6', 'Field 6')} <span className="badge badge-assigned">{tr('รอระบุ', 'To be defined')}</span></span><span className="muted">{d.field6.hint}</span></div>
              ) : (
                <label className="field">{d.field6.label}{d.field6.pending && <span className="badge badge-assigned">{tr('ข้อเสนอ · รอสรุป', 'Proposal · to be decided')}</span>}
                  <input className="mono" value={(mode === 'SHOP' ? form.gi : mode === 'MALL' ? form.mallCode : form.proNo) ?? ''}
                    onChange={e => set(mode === 'SHOP' ? { gi: e.target.value } : mode === 'MALL' ? { mallCode: e.target.value } : { proNo: e.target.value })} />
                  <span className="muted field-hint">{d.field6.hint}</span>
                </label>
              )}
              {mode === 'PROMO' && (
                <label className="field">{tr('ชื่องาน Promotion', 'Promotion name')}
                  <input value={form.eventName ?? ''} onChange={e => set({ eventName: e.target.value })} />
                </label>
              )}
              <label className="field">{tr('7 · แผนก / Counter', '7 · Dept. / counter')}
                <input value={form.counter ?? ''} onChange={e => set({ counter: e.target.value })} />
              </label>
              <label className="field field-wide">{tr('8 · หมายเหตุ', '8 · Remarks')}
                <textarea rows={2} value={form.remark ?? ''} onChange={e => set({ remark: e.target.value })} />
              </label>
            </div>
          </div>

          {d.otherDocTypes.length > 0 && (
            <div className="card">
              <h2>{tr('เอกสารอื่น ๆ (ถ้ามี)', 'Other documents (if any)')}</h2>
              <div className="form-grid">
                {d.otherDocTypes.map(t => (
                  <label key={t} className="field">{DOC_LABELS[t]}
                    <input value={docs[t] ?? ''} onChange={e => setDocs(x => ({ ...x, [t]: e.target.value }))} />
                  </label>
                ))}
              </div>
            </div>
          )}

          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="btn btn-primary" data-tour="primary" disabled={busy}
            onClick={() => { void submit(); }}>{tr('เปิดคำสั่งและออกเลข RTV', 'Open order and issue RTV number')}</button>
        </>
      )}
    </div>
  );
}
