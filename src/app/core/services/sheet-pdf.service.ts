import { Injectable, inject } from '@angular/core';
import { Parcel } from '../models/parcel.model';
import { FileService } from './file.service';

const FONT_REGULAR_URL = 'fonts/titillium-web/TitilliumWeb-Regular.ttf';
const FONT_BOLD_URL = 'fonts/titillium-web/TitilliumWeb-Bold.ttf';

@Injectable({ providedIn: 'root' })
export class SheetPdfService {
  async render(dateLabel: string, rows: Parcel[]): Promise<Blob> {
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
    const doc = await PDFDocument.create();

    let font: any;
    let bold: any;
    try {
      const [fontkitMod, r, b] = await Promise.all([import('@pdf-lib/fontkit'), fetch(FONT_REGULAR_URL), fetch(FONT_BOLD_URL)]);
      if (!r.ok || !b.ok) throw new Error('font files missing');
      doc.registerFontkit((fontkitMod as any).default ?? fontkitMod);
      font = await doc.embedFont(await r.arrayBuffer(), { subset: true });
      bold = await doc.embedFont(await b.arrayBuffer(), { subset: true });
    } catch {
      font = await doc.embedFont(StandardFonts.Helvetica);
      bold = await doc.embedFont(StandardFonts.HelveticaBold);
    }

    const W = 595.28, H = 841.89, M = 36;
    const safe = (s: string) => (s ?? '').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');
    const wrap = (text: string, size: number, maxW: number, f = font): string[] => {
      const out: string[] = [];
      let cur = '';
      for (const word of safe(text).split(' ')) {
        const test = cur ? cur + ' ' + word : word;
        if (f.widthOfTextAtSize(test, size) <= maxW) cur = test;
        else {
          if (cur) out.push(cur);
          let w = word;
          while (f.widthOfTextAtSize(w, size) > maxW && w.length > 1) {
            let i = w.length - 1;
            while (i > 1 && f.widthOfTextAtSize(w.slice(0, i), size) > maxW) i--;
            out.push(w.slice(0, i));
            w = w.slice(i);
          }
          cur = w;
        }
      }
      if (cur) out.push(cur);
      return out.length ? out : [''];
    };

    const ink = rgb(0.05, 0.05, 0.08);
    const line = rgb(0.15, 0.15, 0.15);
    const head = rgb(0.92, 0.92, 0.92);

    const tableW = W - M * 2;
    const cols = [
      { h: 'S.No', w: 38 },
      { h: 'AWB', w: 105 },
      { h: 'CONSIGNEE & ADDRESS', w: tableW - 38 - 105 - 150 },
      { h: 'Phone & Signature', w: 150 },
    ];
 const FS = 10, LH = 12, PAD = 4, ROW_H = 30, PER_PAGE = 20;
    let page = doc.addPage([W, H]);
    let y = H - M;

    const centered = (t: string, size: number, f: any, yy: number) =>
      page.drawText(t, { x: (W - f.widthOfTextAtSize(t, size)) / 2, y: yy, size, font: f, color: ink });

    // ----- Title -----
centered('PRIYA AGENCY', 26, bold, y - 24);
centered('ST AND FRANCH EXPRESS COURIER', 16, bold, y - 46);
y -= 68;

    page.drawText(`Delivery sheet - Date: ${safe(dateLabel)}`, { x: M, y: y - 10, size: 11, font: bold, color: ink });
    const tot = `Total parcels: ${rows.length}`;
    page.drawText(tot, { x: W - M - bold.widthOfTextAtSize(tot, 11), y: y - 10, size: 11, font: bold, color: ink });
    y -= 22;

    const drawHeader = () => {
      const h = 20;
      let x = M;
      for (const c of cols) {
        page.drawRectangle({ x, y: y - h, width: c.w, height: h, color: head, borderColor: line, borderWidth: 0.8 });
        page.drawText(c.h, { x: x + PAD, y: y - 14, size: 9.5, font: bold, color: ink });
        x += c.w;
      }
      y -= h;
    };
    drawHeader();
let onPage = 0;
for (let i = 0; i < rows.length; i++) {
  const p = rows[i];
const consignee = [p.receiverName, p.receiverAddress].map((s) => (s ?? '').trim()).filter(Boolean).join(' / ') || '-';
const lines = wrap(consignee, FS, cols[2].w - PAD * 2);
const codLine = p.paymentMode === 'COD' && p.codAmount > 0
  ? `COD amount: Rs. ${p.codAmount.toLocaleString('en-IN')}` : '';
const lineCount = lines.length + (codLine ? 1 : 0);
const rowH = Math.max(ROW_H, lineCount * LH + PAD * 2);

  if (onPage >= PER_PAGE || y - rowH < M + 8) {
    page = doc.addPage([W, H]);
    y = H - M;
    drawHeader();
    onPage = 0;
  }
  onPage++;

  let x = M;
  cols.forEach((c) => {
    page.drawRectangle({ x, y: y - rowH, width: c.w, height: rowH, borderColor: line, borderWidth: 0.8 });
    x += c.w;
  });

  const mid = y - rowH / 2 - 3.5;                                        // single-line cells, vertically centred
 const firstLine = y - (rowH - lineCount * LH) / 2 - LH + 3;      // consignee block, vertically centred
  page.drawText(String(i + 1), { x: M + PAD, y: mid, size: FS, font, color: ink });
  page.drawText(safe(p.awb), { x: M + cols[0].w + PAD, y: mid, size: FS, font: bold, color: ink });
lines.forEach((l, k) =>
  page.drawText(l, { x: M + cols[0].w + cols[1].w + PAD, y: firstLine - k * LH, size: FS, font, color: ink }),
);
if (codLine) {
  page.drawText(codLine, { x: M + cols[0].w + cols[1].w + PAD, y: firstLine - lines.length * LH, size: FS, font: bold, color: ink });
}
page.drawText(safe(p.receiverPhone || ''), {
  x: M + cols[0].w + cols[1].w + cols[2].w + PAD, y: y - PAD - 8, size: FS, font: bold, color: ink,
});
  y -= rowH;
}
    const pages = doc.getPages();
    if (pages.length > 1) {
      pages.forEach((pg, i) => {
        const t = `Page ${i + 1} of ${pages.length}`;
        pg.drawText(t, { x: (W - font.widthOfTextAtSize(t, 8.5)) / 2, y: 18, size: 8.5, font, color: ink });
      });
    }

    const bytes = await doc.save();
    return new Blob([bytes as BlobPart], { type: 'application/pdf' });
  }

  private readonly files = inject(FileService);

  // save(blob: Blob, fileName: string): void {
  //   const url = URL.createObjectURL(blob);
  //   const a = document.createElement('a');
  //   a.href = url;
  //   a.download = fileName;
  //   a.click();
  //   setTimeout(() => URL.revokeObjectURL(url), 10_000);
  // }
  save(blob: Blob, fileName: string): void { void this.files.save(blob, fileName); }
}