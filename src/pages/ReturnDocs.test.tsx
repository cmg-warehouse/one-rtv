import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { listPromos, listRtvs } from '../api';
import { modeOf, MODES } from '../domain/modes';
import { renderAt, seeded } from '../testing';

test('the seed has RTVs of all 5 return types', async () => {
  const modes = new Set((await listRtvs()).map(modeOf));
  expect([...modes].sort()).toEqual([...MODES].sort());
});

test('the RTV page shows the return type and its 3 documents, linked to the printable set', async () => {
  const r = await seeded(x => modeOf(x) === 'CONSIGN' && !x.promoId);
  renderAt(`/rtv/${r.id}`);
  await screen.findByRole('heading', { name: r.id });
  const set = screen.getByRole('heading', { name: 'ชุดเอกสาร' }).closest('.card') as HTMLElement;
  const links = within(set).getAllByRole('link');
  expect(links.map(l => l.getAttribute('href'))).toEqual(['label', 'form', 'other'].map(t => `/rtv/${r.id}/docs?tab=${t}`));
  expect(links[1]).toHaveTextContent('RTV FORM (Consignment)');
  expect(within(set).getByText('แบรนด์ + จำนวนกล่อง + วันที่รับสินค้า')).toBeInTheDocument();
});

test('one box label per box, headed by the return type, with the mode-specific references', async () => {
  const r = await seeded(x => modeOf(x) === 'SHOP' && x.boxes.length >= 2);
  renderAt(`/rtv/${r.id}/docs`);
  const labels = await screen.findAllByTestId('box-label');
  expect(labels).toHaveLength(r.boxes.length);
  expect(labels[0]).toHaveTextContent('สินค้าคืน SHOP (MIM)');
  expect(labels[1]).toHaveTextContent(`2/${r.boxes.length}`);
  expect(within(labels[0]).getByText(r.boxes[0].mim!)).toBeInTheDocument();
  expect(within(labels[0]).getByText(r.boxes[0].approvalNo!)).toBeInTheDocument();
});

test('the return document follows the mode: RTV Form columns for Consign, the GI rule for Shop', async () => {
  const c = await seeded(x => modeOf(x) === 'CONSIGN' && !x.promoId);
  const { unmount } = renderAt(`/rtv/${c.id}/docs?tab=form`);
  const doc = await screen.findByTestId('return-doc');
  expect(within(doc).getByRole('heading', { level: 1 })).toHaveTextContent('RTV FORM (Consignment)');
  expect(within(doc).getByRole('columnheader', { name: 'เลขที่ RTV Note' })).toBeInTheDocument();
  expect(within(doc).getByText(c.form!.docNo!)).toBeInTheDocument();
  unmount();

  const s = await seeded(x => modeOf(x) === 'SHOP' && !x.form?.gi);
  renderAt(`/rtv/${s.id}/docs?tab=form`);
  const shop = await screen.findByTestId('return-doc');
  expect(within(shop).getByRole('heading', { level: 1 })).toHaveTextContent('ใบรายงานแจ้งสินค้าคืน (MIM)');
  expect(within(shop).getByText(/ยังไม่มีเลข GI/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: /เอกสารอื่น/ }));
  expect(screen.getByText('เลข Goods Issue (GI)')).toBeInTheDocument();
});

test('a promo pickup carries its Pro number and venue Plant onto every brand RTV (Temp Shop)', async () => {
  const e = (await listPromos()).find(x => x.proNo)!;
  const r = (await listRtvs()).find(x => x.promoId === e.id)!;
  expect(modeOf(r)).toBe('TEMP');
  expect(r.form).toMatchObject({ proNo: e.proNo, plant: expect.stringMatching(/^10\d\d$/) });
  renderAt(`/rtv/${r.id}/docs`);
  const label = (await screen.findAllByTestId('box-label'))[0];
  expect(label).toHaveTextContent('สินค้าคืน TEMP SHOP');
  expect(within(label).getByText(e.proNo!)).toBeInTheDocument();
  expect(within(label).getByLabelText('แยกประเภทสินค้า')).toHaveTextContent(/Grade A.*Grade B.*อุปกรณ์/);
});
