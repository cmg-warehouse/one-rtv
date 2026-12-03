import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { STORES } from '../data/masters';
import { getRtv, resetData } from '../api';
import { renderAt } from '../testing';

const consignStore = STORES.find(s => s.channel === 'CONSIGN')!;
const shopStore = STORES.find(s => s.channel === 'SHOP')!;
const mallStore = STORES.find(s => s.channel === 'LOCAL_MALL')!;

beforeEach(async () => { await resetData(); });

const pickMode = async (name: RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'เปิดคำสั่งและออกเลข RTV' }));
  const heading = await screen.findByRole('heading', { name: /^RTV-CMG-\d{4}-\d{5}$/ });
  return (await getRtv(heading.textContent!))!;
};

test('the form starts with the 5 return types and shows no fields until one is picked', async () => {
  renderAt('/new', 'BRAND');
  const group = await screen.findByRole('group', { name: 'ประเภทการคืน' });
  expect(within(group).getAllByRole('button').map(b => b.querySelector('strong')!.textContent))
    .toEqual(['Consignment', 'Promotion (P001)', 'Shop (MIM)', 'เดอะมอลล์ / ร้านทั่วไป', 'Temp Shop']);
  expect(screen.queryByLabelText('สาขา')).toBeNull();
});

test('brand opens a consign order and gets a number at step 2 (auto), with the RTV Form data kept', async () => {
  renderAt('/new', 'BRAND');
  await pickMode(/Consignment/);
  expect(screen.getByRole('button', { name: /Consignment/ })).toHaveAttribute('aria-pressed', 'true');
  // only Consign stores are offered
  const options = within(screen.getByLabelText('สาขา')).getAllByRole('option').slice(1).map(o => o.getAttribute('value'));
  expect(options.every(id => STORES.find(s => s.id === id)!.channel === 'CONSIGN')).toBe(true);
  await userEvent.selectOptions(screen.getByLabelText('สาขา'), consignStore.id);
  expect(screen.getByLabelText('RTV Note (ห้าง)')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('เลขที่ RTV Form (เล่มที่/เลขที่)'), '2871/143503');
  await userEvent.click(screen.getByRole('radio', { name: 'CDS' }));
  await userEvent.type(screen.getByLabelText('กล่อง 1: จำนวนชิ้นตามเอกสาร'), '63');
  await userEvent.type(screen.getByLabelText('กล่อง 1: น้ำหนัก (kg)'), '6.35');
  await userEvent.type(screen.getByLabelText('กล่อง 1: เลขที่ RTV Note'), '26715839');
  await userEvent.type(screen.getByLabelText('กล่อง 1: ราคาขายรวม'), '40770');
  expect(screen.getByTestId('total-pcs')).toHaveTextContent('63');
  const r = await open();
  expect(screen.getByText(/อัตโนมัติ: เข้ารอบรถ CG Network/)).toBeInTheDocument();
  expect(r.form).toMatchObject({ docNo: '2871/143503', origin: 'CDS', reason: 'NORMAL' });
  expect(r.boxes[0]).toMatchObject({ expectedPcs: 63, weightKg: 6.35, noteNo: '26715839', amount: 40770 });
  expect(r.boxes[0].mim).toBeUndefined();
});

test('a Promotion (P001) order needs its Pro number', async () => {
  renderAt('/new', 'BRAND');
  await pickMode(/Promotion \(P001\)/);
  await userEvent.selectOptions(screen.getByLabelText('สาขา'), consignStore.id);
  await userEvent.type(screen.getByLabelText('กล่อง 1: จำนวนชิ้นตามเอกสาร'), '10');
  await userEvent.click(screen.getByRole('button', { name: 'เปิดคำสั่งและออกเลข RTV' }));
  expect(screen.getByRole('alert')).toHaveTextContent('กรอกเลขที่ Pro');
  await userEvent.type(screen.getByLabelText(/^เลขที่ Pro/), 'P001-26300');
  const r = await open();
  expect(r).toMatchObject({ channel: 'CONSIGN', saleType: 'PROMO', form: { proNo: 'P001-26300', reason: 'AFTER_PROMO' } });
});

test('a box with no piece count is refused', async () => {
  renderAt('/new?mode=SHOP', 'BRAND');
  await userEvent.selectOptions(await screen.findByLabelText('สาขา'), shopStore.id);
  await userEvent.click(screen.getByRole('button', { name: 'เปิดคำสั่งและออกเลข RTV' }));
  expect(screen.getByText('กรอกจำนวนชิ้นของทุกกล่อง (ตัวเลขมากกว่า 0)')).toBeInTheDocument();
});

test('RTV Note (ห้าง) is hidden for Shop; boxes can be added and removed', async () => {
  renderAt('/new?mode=SHOP', 'BRAND');
  await userEvent.selectOptions(await screen.findByLabelText('สาขา'), shopStore.id);
  expect(screen.queryByLabelText('RTV Note (ห้าง)')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: '+ เพิ่มกล่อง' }));
  expect(screen.getByLabelText('กล่อง 2: จำนวนชิ้นตามเอกสาร')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'ลบกล่อง 2' }));
  expect(screen.queryByLabelText('กล่อง 2: จำนวนชิ้นตามเอกสาร')).toBeNull();
  expect(screen.queryByRole('button', { name: 'ลบกล่อง 1' })).toBeNull();
});

test('each box of a Shop order gets its own MIM and approval no., one MIM can be copied, and the GI is kept', async () => {
  renderAt('/new', 'BRAND');
  await pickMode(/Shop \(MIM\)/);
  await userEvent.selectOptions(screen.getByLabelText('สาขา'), shopStore.id);
  await userEvent.click(screen.getByRole('button', { name: '+ เพิ่มกล่อง' }));
  await userEvent.click(screen.getByRole('button', { name: '+ เพิ่มกล่อง' }));
  await userEvent.type(screen.getByLabelText('กล่อง 1: MIM'), '26100001');
  await userEvent.click(screen.getByRole('button', { name: 'ใช้ MIM กล่อง 1 กับทุกกล่อง' }));
  await userEvent.clear(screen.getByLabelText('กล่อง 3: MIM'));
  await userEvent.type(screen.getByLabelText('กล่อง 3: MIM'), '26100003');
  await userEvent.type(screen.getByLabelText('กล่อง 2: เลขอนุมัติ'), '4263774561');
  for (const i of [1, 2, 3]) await userEvent.type(screen.getByLabelText(`กล่อง ${i}: จำนวนชิ้นตามเอกสาร`), '5');
  await userEvent.selectOptions(screen.getByLabelText('เหตุผลการคืน'), 'AGING');
  await userEvent.type(screen.getByLabelText(/^เลข Goods Issue \(GI\)/), '4910012345');
  const r = await open();
  expect(r.boxes.map(b => b.mim)).toEqual(['26100001', '26100001', '26100003']);
  expect(r.boxes[1].approvalNo).toBe('4263774561');
  expect(r.form).toMatchObject({ reason: 'AGING', gi: '4910012345' });
});

test('a Consign order has no MIM inputs (it goes through the RTV Note)', async () => {
  renderAt('/new?mode=CONSIGN', 'BRAND');
  await userEvent.selectOptions(await screen.findByLabelText('สาขา'), consignStore.id);
  expect(screen.queryByLabelText('กล่อง 1: MIM')).toBeNull();
});

test('The Mall / local store opens on a local mall with its return note and SD10', async () => {
  renderAt('/new', 'BRAND');
  await pickMode(/เดอะมอลล์/);
  await userEvent.selectOptions(screen.getByLabelText('สาขา'), mallStore.id);
  await userEvent.type(screen.getByLabelText('เลขที่ใบส่งคืนสินค้า'), '058/2852');
  await userEvent.type(screen.getByLabelText('SD10 / RTV Form'), 'SD10-77');
  await userEvent.type(screen.getByLabelText('กล่อง 1: จำนวนชิ้นตามเอกสาร'), '4');
  const r = await open();
  expect(r).toMatchObject({ channel: 'LOCAL_MALL', form: { docNo: '058/2852' } });
  expect(r.docs).toContainEqual({ type: 'SD10', value: 'SD10-77' });
});

test('Temp Shop is not opened here: it points to the promo pickup', async () => {
  renderAt('/new', 'BRAND');
  await pickMode(/Temp Shop/);
  expect(screen.getByRole('link', { name: 'ไปที่งานเก็บโปร →' })).toHaveAttribute('href', '/promo');
  expect(screen.queryByRole('button', { name: 'เปิดคำสั่งและออกเลข RTV' })).toBeNull();
});

test('non-brand roles cannot open an order', async () => {
  renderAt('/new', 'WH');
  expect(await screen.findByText('เฉพาะ Brand / ฝ่ายขาย')).toBeInTheDocument();
});
