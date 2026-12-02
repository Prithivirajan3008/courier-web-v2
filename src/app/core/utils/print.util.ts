import { Parcel } from '../models/parcel.model';
import { fmtDay } from './date.util';

export const escapeHtml = (v: string): string =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const win = frame.contentWindow!;
  win.document.open();
  win.document.write(html);
  win.document.close();
  const cleanup = () => frame.remove();
  win.addEventListener('afterprint', cleanup);
  setTimeout(cleanup, 120_000);
  setTimeout(() => { win.focus(); win.print(); }, 250);
}

export function buildSignatureSheet(o: { date: string; rows: Parcel[] }): string {
  const PER_PAGE = 20;

  const chunks: Parcel[][] = [];
  for (let i = 0; i < o.rows.length; i += PER_PAGE) chunks.push(o.rows.slice(i, i + PER_PAGE));

  const tables = chunks.map((chunk, c) => {
    const body = chunk.map((p, i) => {
      const consignee = [p.receiverName, p.receiverAddress]
        .map((s) => (s ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' / ');
 const cod = p.paymentMode === 'COD' && p.codAmount > 0
  ? `<br><b>COD Amount: ₹${p.codAmount.toLocaleString('en-IN')}</b>` : '';
return `<tr>
  <td class="c">${c * PER_PAGE + i + 1}</td>
  <td><b>${escapeHtml(p.awb)}</b></td>
  <td>${escapeHtml(consignee || '-')}${cod}</td>
  <td class="sig"><b>${escapeHtml(p.receiverPhone || '')}</b></td>
</tr>`;
    }).join('');
    return `<table class="${c < chunks.length - 1 ? 'brk' : ''}">
      <colgroup><col style="width:7%"><col style="width:20%"><col style="width:45%"><col style="width:28%"></colgroup>
      <thead><tr><th>S.No</th><th>AWB</th><th>CONSIGNEE &amp; ADDRESS</th><th>Phone &amp; Signature</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Delivery sheet ${escapeHtml(o.date)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #000; margin: 0; }
  .head { text-align: center; margin-bottom: 6px; }
  .head h1 { font-size: 26px; margin: 0; letter-spacing: 1px; }
  .head p { margin: 3px 0 0; font-size: 17px; font-weight: 700; }
  .meta { display: flex; justify-content: space-between; margin: 8px 0; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; }
  table.brk { page-break-after: always; }
  th, td { border: 1px solid #000; padding: 3px 6px; vertical-align: middle; text-align: left; }
  th { background: #eee; }
  tr { page-break-inside: avoid; }
  td { height: 9.5mm; }
td.c { text-align: center; }
td.sig { vertical-align: top; }
</style></head><body>
  <div class="head"><h1>PRIYA AGENCY</h1><p>ST AND FRANCH EXPRESS COURIER</p></div>
  <div class="meta"><span>Delivery sheet - Date: <b>${escapeHtml(o.date)}</b></span><span>Total parcels: <b>${o.rows.length}</b></span></div>
  ${tables}
</body></html>`;
}