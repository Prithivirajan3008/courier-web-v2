import { Injectable } from '@angular/core';

import { inject } from '@angular/core';
import { FileService } from './file.service';
export interface LetterpadParcel {
  sno: number; awb: string; courier: string; type: string; status: string; date: string;
  receiverName: string; receiverPhone: string; receiverAddress: string;
  senderName: string; senderPhone: string; senderAddress: string;
  payment: string; amount: number; collected: number;
}
export interface LetterpadData {
  printDate: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  totalParcels: number;
  fromDate?: string;
  toDate?: string;
  parcels: LetterpadParcel[];
}
const TEMPLATE_URL = 'docs/letterpad.pdf';
const FONT_REGULAR_URL = 'fonts/TitilliumWeb-Regular.ttf';
const FONT_BOLD_URL = 'fonts/TitilliumWeb-Bold.ttf';

/** Free space at the top for your shop details (points from the top edge; A4 height = 842). */
const TOP = 250;
/** Free space at the bottom (letterpad footer, if any). */
const BOTTOM = 70;
const SIDE = 36;

const BANK_ROWS: [string, string][] = [
  ['Bank', 'TAMILNADU GRAMA BANK'],
  ['Account Name', 'PRIYA AGENCY'],
  ['Account No', '10299204555'],
  ['IFSC', 'TNGB0060375'],
  ['GPay', '9655657101'],
];
const BANK_ROW_H = 16;
const BANK_HEAD_H = 18;
const BANK_W = 290;
const BANK_H = BANK_HEAD_H + BANK_ROWS.length * BANK_ROW_H;


type Line = { t: string; bold?: boolean; gray?: boolean };

@Injectable({ providedIn: 'root' })
export class LetterpadPdfService {
  async render(data: LetterpadData): Promise<Blob> {
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');

    

    const res = await fetch(TEMPLATE_URL);
    if (!res.ok) throw new Error('Letterpad not found');
    const tpl = await PDFDocument.load(await res.arrayBuffer());

    const doc = await PDFDocument.create();
    const [tplPage] = await doc.embedPdf(tpl, [0]);

    // Titillium Web (falls back to Helvetica if the font files are missing)
    let font: any;
    let bold: any;
    try {
      const [fontkitMod, r, b] = await Promise.all([
        import('@pdf-lib/fontkit'),
        fetch(FONT_REGULAR_URL),
        fetch(FONT_BOLD_URL),
      ]);
      if (!r.ok || !b.ok) throw new Error('font files missing');
      doc.registerFontkit((fontkitMod as any).default ?? fontkitMod);
      font = await doc.embedFont(await r.arrayBuffer(), { subset: true });
      bold = await doc.embedFont(await b.arrayBuffer(), { subset: true });
    } catch {
      font = await doc.embedFont(StandardFonts.Helvetica);
      bold = await doc.embedFont(StandardFonts.HelveticaBold);
    }
    const { width, height } = tplPage;

    // keep to plain Latin characters so the font never fails on a missing glyph
    const safe = (s: string) =>
      (s ?? '').replace(/₹/g, 'Rs.').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');
    const rs = (n: number) => 'Rs. ' + (n ?? 0).toLocaleString('en-IN');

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

    const ink = rgb(0.07, 0.12, 0.11);
    const muted = rgb(0.4, 0.45, 0.44);
 const line = rgb(0.45, 0.48, 0.47);
    const head = rgb(0.93, 0.95, 0.94);

    const tableW = width - SIDE * 2;
    const fixed = { sno: 30, date: 58, awb: 92, dest: 150, sender: 128 };
    const cols = [
      { h: 'S.No', w: fixed.sno },
      { h: 'Date', w: fixed.date },
      { h: 'AWB / Courier', w: fixed.awb },
      { h: 'Destination', w: fixed.dest },
      { h: 'Sender', w: fixed.sender },
      { h: 'Price', w: tableW - fixed.sno - fixed.date - fixed.awb - fixed.dest - fixed.sender },
    ];
    const FS = 8.5;
    const LH = 11;
    const PAD = 4;

    let page = doc.addPage([width, height]);
    page.drawPage(tplPage);
    let y = height - TOP;

    const newPage = () => {
      page = doc.addPage([width, height]);
      page.drawPage(tplPage);
      y = height - TOP;
    };

    // ----- Heading block (first page only) -----
    page.drawText('CUSTOMER PARCEL DETAILS', { x: SIDE, y, size: 14, font: bold, color: ink });
    const dateTxt = `Date: ${safe(data.printDate)}`;
    page.drawText(dateTxt, { x: width - SIDE - font.widthOfTextAtSize(dateTxt, 10.5), y, size: 10.5, font, color: ink });
    y -= 20;

const period = data.fromDate && data.toDate ? `${data.fromDate}  to  ${data.toDate}`
  : data.fromDate ? `From ${data.fromDate}`
  : data.toDate ? `Up to ${data.toDate}` : '';

const info: [string, string][] = [
  ['Name', data.customerName || '-'],
  ['Phone', data.customerPhone || '-'],
  ['Address', data.customerAddress || '-'],
  ...(period ? [['Period', period] as [string, string]] : []),
  ['Total parcels', String(data.totalParcels)],
];
    for (const [k, v] of info) {
      page.drawText(k + ':', { x: SIDE, y, size: 10.5, font: bold, color: ink });
      const lines = wrap(v, 10.5, width - SIDE * 2 - 80);
      lines.forEach((l, i) => page.drawText(l, { x: SIDE + 80, y: y - i * 13, size: 10.5, font, color: ink }));
      y -= lines.length * 13 + 2;
    }
    y -= 10;

const drawHeader = () => {
  const h = 18;
  let x = SIDE;
  cols.forEach((c, i) => {
    page.drawRectangle({ x, y: y - h, width: c.w, height: h, color: head, borderColor: line, borderWidth: 0.7 });
    const tx = i === cols.length - 1 ? x + c.w - PAD - bold.widthOfTextAtSize(c.h, FS) : x + PAD;
    page.drawText(c.h, { x: tx, y: y - 12, size: FS, font: bold, color: ink });
    x += c.w;
  });
  y -= h;
};
    drawHeader();

    // ----- Rows -----
    let total = 0;
    for (const p of data.parcels) {
      total += p.amount ?? 0;
      const cells: Line[][] = [
        [{ t: String(p.sno) }],
        [{ t: p.date }],
        [{ t: p.awb, bold: true }, { t: p.courier, gray: true }],
        [
          { t: p.receiverName || '-', bold: true },
          { t: p.receiverPhone },
          ...wrap(p.receiverAddress, FS, cols[3].w - PAD * 2).map((t) => ({ t, gray: true })),
        ],
        [
          { t: p.senderName || '-', bold: true },
          { t: p.senderPhone },
          ...wrap(p.senderAddress, FS, cols[4].w - PAD * 2).map((t) => ({ t, gray: true })),
        ],
        [{ t: rs(p.amount), bold: true }],
      ];
      const rowH = Math.max(...cells.map((c) => c.length)) * LH + PAD * 2;

      if (y - rowH < BOTTOM) {
        newPage();
        drawHeader();
      }

let x = SIDE;
cells.forEach((lines, i) => {
  page.drawRectangle({ x, y: y - rowH, width: cols[i].w, height: rowH, borderColor: line, borderWidth: 0.7 });
  lines.forEach((l, k) => {
    const f = l.bold ? bold : font;
    const txt = wrap(l.t, FS, cols[i].w - PAD * 2, f)[0];
    const tx = i === cols.length - 1 ? x + cols[i].w - PAD - f.widthOfTextAtSize(txt, FS) : x + PAD;
    page.drawText(txt, { x: tx, y: y - PAD - 8 - k * LH, size: FS, font: f, color: l.gray ? muted : ink });
  });
  x += cols[i].w;
});
y -= rowH;
      page.drawLine({ start: { x: SIDE, y }, end: { x: width - SIDE, y }, thickness: 0.5, color: line });
    }

// ----- Total (must leave room for the bottom block, else move to a new page) -----
const TOTAL_H = 22;
if (y - TOTAL_H < BOTTOM + BANK_H + 12) newPage();
const priceW = cols[cols.length - 1].w;
const spanW = tableW - priceW;
page.drawRectangle({ x: SIDE, y: y - TOTAL_H, width: spanW, height: TOTAL_H, color: head, borderColor: line, borderWidth: 0.7 });
page.drawRectangle({ x: SIDE + spanW, y: y - TOTAL_H, width: priceW, height: TOTAL_H, color: head, borderColor: line, borderWidth: 0.7 });
const totalLabel = 'TOTAL AMOUNT';
page.drawText(totalLabel, { x: SIDE + spanW - PAD - bold.widthOfTextAtSize(totalLabel, 10.5), y: y - 15, size: 10.5, font: bold, color: ink });
const totalTxt = rs(total);
page.drawText(totalTxt, { x: SIDE + tableW - PAD - bold.widthOfTextAtSize(totalTxt, 10.5), y: y - 15, size: 10.5, font: bold, color: ink });
    // ----- Bank details table: bottom-left of the last page -----
    const top = BOTTOM + BANK_H;
    const labelW = 90;
    page.drawRectangle({ x: SIDE, y: top - BANK_HEAD_H, width: BANK_W, height: BANK_HEAD_H, color: head, borderColor: line, borderWidth: 0.6 });
    page.drawText('BANK DETAILS', { x: SIDE + PAD + 2, y: top - 13, size: 10, font: bold, color: ink });
    BANK_ROWS.forEach(([k, v], i) => {
      const ry = top - BANK_HEAD_H - (i + 1) * BANK_ROW_H;
      page.drawRectangle({ x: SIDE, y: ry, width: labelW, height: BANK_ROW_H, borderColor: line, borderWidth: 0.6 });
      page.drawRectangle({ x: SIDE + labelW, y: ry, width: BANK_W - labelW, height: BANK_ROW_H, borderColor: line, borderWidth: 0.6 });
      page.drawText(k, { x: SIDE + PAD + 2, y: ry + 4.5, size: 9.5, font: bold, color: ink });
      page.drawText(safe(v), { x: SIDE + labelW + PAD + 2, y: ry + 4.5, size: 9.5, font, color: ink });
    });

    // ----- Signature: bottom-right of the last page -----
    const forTxt = 'FOR: PRIYA AGENCY';
    const signTxt = 'AUTHORIZED SIGNATURE';
    page.drawText(forTxt, { x: width - SIDE - bold.widthOfTextAtSize(forTxt, 10.5), y: BOTTOM + BANK_H - 12, size: 10.5, font: bold, color: ink });
    page.drawText(signTxt, { x: width - SIDE - bold.widthOfTextAtSize(signTxt, 9.5), y: BOTTOM + 2, size: 9.5, font: bold, color: ink });

    // ----- Page numbers: only when there is more than one page -----
    const pages = doc.getPages();
    if (pages.length > 1) {
      pages.forEach((pg, i) => {
        const t = `Page ${i + 1} of ${pages.length}`;
        pg.drawText(t, { x: (width - font.widthOfTextAtSize(t, 8.5)) / 2, y: 36, size: 8.5, font, color: muted });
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