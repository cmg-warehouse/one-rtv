import { tr } from '../i18n';
import type { Channel, DocType, SaleType } from './types';

/**
 * The 5 kinds of return (เอกสาร RTV 5 ประเภท), the way the origin picks them. Each one is a channel + sale type the
 * rest of the flow already understands, so existing data needs no migration.
 */
export type ReturnMode = 'CONSIGN' | 'PROMO' | 'SHOP' | 'MALL' | 'TEMP';
export const MODES: ReturnMode[] = ['CONSIGN', 'PROMO', 'SHOP', 'MALL', 'TEMP'];

export function modeOf(r: { channel: Channel; saleType: SaleType }): ReturnMode {
  switch (r.channel) {
    case 'CONSIGN': return r.saleType === 'PROMO' ? 'PROMO' : 'CONSIGN';
    case 'SHOP': return 'SHOP';
    case 'LOCAL_MALL': return 'MALL';
    case 'TEMP_SHOP': return 'TEMP';
  }
}

export function channelOfMode(m: ReturnMode): { channel: Channel; saleType: SaleType } {
  switch (m) {
    case 'CONSIGN': return { channel: 'CONSIGN', saleType: 'NORMAL' };
    case 'PROMO': return { channel: 'CONSIGN', saleType: 'PROMO' };
    case 'SHOP': return { channel: 'SHOP', saleType: 'NORMAL' };
    case 'MALL': return { channel: 'LOCAL_MALL', saleType: 'NORMAL' };
    case 'TEMP': return { channel: 'TEMP_SHOP', saleType: 'PROMO' };
  }
}

/** A column of the box table that only some modes carry. */
export type BoxCol = 'weight' | 'noteNo' | 'cnNo' | 'mim' | 'approval' | 'grade';

export interface Reason { id: string; label: string }

export interface ModeDef {
  mode: ReturnMode;
  no: number;
  /** Short name on badges, e.g. "Consignment". */
  name: string;
  /** What it is, in one line. */
  sub: string;
  /** Headline printed on the box label, after "สินค้าคืน". */
  labelHead: string;
  /** The return document (เอกสารการคืน) and the paper it replaces. */
  returnDoc: string;
  /** The three document slots: box label, return document, others. */
  docs: [string, string, string[]];
  /** Other documents the Brand can key in when opening the order. */
  otherDocTypes: DocType[];
  /** Label of field 1 (document number). */
  docNoLabel: string;
  boxCols: BoxCol[];
  /** Reasons for the return; `id` is what gets stored, so the label follows the language. */
  reasons: Reason[];
  /** Field 6, the one that differs per mode. `pending`: the team has not decided it yet. */
  field6: { label: string; hint: string; pending?: boolean };
  /** Signature boxes on the return document, in order. */
  signers: string[];
  /** What the warehouse writes on the pallet (ขั้นตอนรับสินค้า 2.1 / 2.2). */
  pallet: string;
}

const CONSIGN_REASONS = (): Reason[] => [
  { id: 'NORMAL', label: tr('ส่งคืนปกติ', 'Normal return') },
  { id: 'AFTER_PROMO', label: tr('ส่งคืนหลังจากจบ Promotion', 'Return after the promotion ends') },
  { id: 'EMPTY_CARTON', label: tr('ส่งคืนกล่องกระดาษเปล่า', 'Return empty cartons') },
  { id: 'TRANSFER_EORDER', label: tr('ส่งคืนเพื่อโอน (Transfer Consignment e-Ordering)', 'Return to transfer (Consignment e-Ordering)') },
  { id: 'TRANSFER', label: tr('ส่งคืนเพื่อโอน (Transfer Consignment)', 'Return to transfer (Consignment)') },
  { id: 'COUNTER_CLOSE', label: tr('ปิดเคาน์เตอร์', 'Counter closing') },
];

const PALLET_NORMAL = () => tr('แบรนด์ + จำนวนกล่อง + วันที่รับสินค้า', 'Brand + box count + date received');
const PALLET_PROMO = () => tr('แบรนด์ + จำนวนกล่อง + ชื่องานโปร', 'Brand + box count + promotion name');

export function modeDef(m: ReturnMode): ModeDef {
  switch (m) {
    case 'CONSIGN': return {
      mode: m, no: 1, name: 'Consignment', sub: tr('CDS / RBS คืนสินค้าฝากขายปกติ', 'CDS / RBS normal consignment return'),
      labelHead: 'CONSIGNMENT', returnDoc: 'RTV FORM (Consignment)',
      docs: [tr('ใบปะหน้ากล่อง', 'Box label'), 'RTV Form', ['RTV Note']],
      otherDocTypes: ['RTV_NOTE'],
      docNoLabel: tr('เลขที่ RTV Form (เล่มที่/เลขที่)', 'RTV Form no. (book/no.)'),
      boxCols: ['weight', 'noteNo', 'cnNo'],
      reasons: CONSIGN_REASONS(),
      field6: { label: tr('ช่อง 6', 'Field 6'), hint: tr('ยังไม่กำหนดช่องข้อมูล', 'Not defined yet'), pending: true },
      signers: [tr('พนักงานขาย / ผู้จัดทำ', 'Sales / prepared by'), tr('ผู้อนุมัติ (DSM หรือ SMM)', 'Approver (DSM or SMM)'), tr('พนักงานรับ-ส่งสินค้า (GR)', 'Goods dispatch (GR)'), tr('พนักงานรับสินค้า (DC)', 'Receiving (DC)')],
      pallet: PALLET_NORMAL(),
    };
    case 'PROMO': return {
      mode: m, no: 2, name: 'Promotion (P001)', sub: tr('CDS / RBS คืนสินค้าหลังจบ Promotion', 'CDS / RBS return after a promotion'),
      labelHead: 'PROMOTION (P001)', returnDoc: 'RTV FORM (Promotion P001)',
      docs: [tr('ใบปะหน้ากล่อง', 'Box label'), 'RTV Form', ['SD10']],
      otherDocTypes: ['SD10'],
      docNoLabel: tr('เลขที่ RTV Form (เล่มที่/เลขที่)', 'RTV Form no. (book/no.)'),
      boxCols: ['weight'],
      reasons: CONSIGN_REASONS(),
      field6: { label: tr('เลขที่ Pro', 'Promotion no.'), hint: tr('1 เลขต่อ 1 เอกสาร', 'One number per document') },
      signers: [tr('ผู้จัดทำ', 'Prepared by'), tr('ผู้อนุมัติ', 'Approver'), tr('ผู้รับส่ง', 'Dispatched by'), tr('ผู้รับสินค้า', 'Received by')],
      pallet: PALLET_PROMO(),
    };
    case 'SHOP': return {
      mode: m, no: 3, name: 'Shop (MIM)', sub: tr('คืนจาก Shop ด้วยเลข MIM', 'Return from a Shop with MIM numbers'),
      labelHead: 'SHOP (MIM)', returnDoc: tr('ใบรายงานแจ้งสินค้าคืน (MIM)', 'Return report (MIM)'),
      docs: [tr('ใบปะหน้ากล่อง', 'Box label'), tr('RTV แจ้งเลข MIM', 'RTV with MIM numbers'), [tr('ใบเก็บสินค้า', 'Pickup slip'), 'GI']],
      otherDocTypes: [],
      docNoLabel: tr('เลขที่ใบรายงานแจ้งสินค้าคืน', 'Return report no.'),
      boxCols: ['mim', 'approval'],
      reasons: [{ id: 'RECALL', label: tr('สินค้าเรียกคืน (คลัง)', 'Recalled to warehouse') }, { id: 'AGING', label: 'Aging' }, { id: 'DAMAGED', label: tr('ชำรุด', 'Damaged') }, { id: 'SLOW', label: tr('เคลื่อนไหวช้า', 'Slow moving') }, { id: 'OTHER', label: tr('อื่น ๆ', 'Other') }],
      field6: { label: tr('เลข Goods Issue (GI)', 'Goods Issue (GI) no.'), hint: tr('ต้องมีเลข GI สินค้าจึงแสดงสถานะ In-transit', 'Goods show In-transit only once there is a GI number') },
      signers: [tr('เจ้าหน้าที่ร้านค้า', 'Shop staff'), tr('ผู้อนุมัติ (Mer)', 'Approver (Mer)'), tr('พนักงานขนส่ง', 'Carrier'), tr('พนักงาน CMG', 'CMG staff')],
      pallet: PALLET_NORMAL(),
    };
    case 'MALL': return {
      mode: m, no: 4, name: tr('เดอะมอลล์ / ร้านทั่วไป', 'The Mall / local store'), sub: tr('คืนจากเดอะมอลล์และห้างท้องถิ่น', 'Return from The Mall and local malls'),
      labelHead: tr('เดอะมอลล์ / ร้านทั่วไป', 'THE MALL / LOCAL'), returnDoc: tr('ใบคืนสินค้า', 'Goods return note'),
      docs: [tr('RTV One Label', 'RTV One Label'), tr('ใบคืนสินค้า', 'Goods return note'), ['SD10']],
      otherDocTypes: ['SD10', 'RTV_NOTE'],
      docNoLabel: tr('เลขที่ใบส่งคืนสินค้า', 'Return note no.'),
      boxCols: [],
      reasons: [{ id: 'DAMAGED', label: tr('ชำรุด', 'Damaged') }, { id: 'NOT_SELLING', label: tr('ขายไม่ได้ / หมดฤดูกาล', 'Not selling / end of season') }, { id: 'COUNTER_CLOSE', label: tr('ปิดเคาน์เตอร์', 'Counter closing') }, { id: 'OTHER', label: tr('อื่น ๆ', 'Other') }],
      field6: { label: tr('บาร์โค้ดกลุ่มห้าง', 'Mall group barcode'), hint: tr('รหัสจากเดอะมอลล์ ตรวจคู่กับ RTV One Label', 'Code from The Mall, checked against the RTV One Label'), pending: true },
      signers: [tr('ผู้จัดเตรียม', 'Prepared by'), tr('ผู้รับทราบ', 'Acknowledged by'), tr('ผู้รับคืน', 'Received by')],
      pallet: PALLET_NORMAL(),
    };
    case 'TEMP': return {
      mode: m, no: 5, name: 'Temp Shop', sub: tr('งาน Promotion / Event ผ่านงานเก็บโปร', 'Promotion / event, via a promo pickup'),
      labelHead: 'TEMP SHOP', returnDoc: tr('ใบเก็บสินค้า (Temp Shop)', 'Pickup note (Temp Shop)'),
      docs: [tr('ใบปะหน้ากล่อง', 'Box label'), tr('ใบเก็บสินค้า', 'Pickup note'), []],
      otherDocTypes: [],
      docNoLabel: tr('เลขที่ใบเก็บสินค้า', 'Pickup note no.'),
      boxCols: ['grade'],
      reasons: [{ id: 'EVENT_END', label: tr('จบงาน Promotion / Event', 'Promotion / event ended') }],
      field6: { label: tr('เลขที่ Pro', 'Promotion no.'), hint: tr('เลข Pro ของงาน และเลข Plant ของสถานที่ (1020–1099)', "The event's Pro number and the venue's Plant (1020–1099)") },
      signers: [tr('ผู้ส่งมอบ', 'Handed over by'), tr('พนักงานขนส่ง', 'Carrier'), tr('ผู้รับคืน (CMG)', 'Received by (CMG)')],
      pallet: PALLET_PROMO(),
    };
  }
}

export const GRADES = () => ['Grade A', 'Grade B', tr('อุปกรณ์', 'Fixtures')];

export function reasonLabel(m: ReturnMode, id?: string): string | undefined {
  return modeDef(m).reasons.find(r => r.id === id)?.label;
}

/** The reason a new order starts with: a promotion return is "after the promotion ends", not a normal return. */
export function defaultReason(m: ReturnMode): string | undefined {
  return m === 'PROMO' ? 'AFTER_PROMO' : modeDef(m).reasons[0]?.id;
}
