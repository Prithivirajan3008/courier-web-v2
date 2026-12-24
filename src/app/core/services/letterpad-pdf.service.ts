import { Injectable, inject } from '@angular/core';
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
  hidePhone?: { details?: boolean; destination?: boolean; sender?: boolean };
  parcels: LetterpadParcel[];
}

/** First page template (shop header + customer details table). */
const PAGE1_URL = 'docs/1.pdf';
/** Final page template (bottom bank details + QR + signature). */
const PAGE2_URL = 'docs/2.pdf';
const FONT_REGULAR_URL = 'fonts/TitilliumWeb-Regular.ttf';
const FONT_BOLD_URL = 'fonts/TitilliumWeb-Bold.ttf';

/** Top-based y (from top edge) where the parcel table starts on page 1. */
const PAGE1_TABLE_TOP = 316;
/** Top-based y where the parcel table starts on later pages. */
const PAGE_OTHER_TABLE_TOP = 40;
/** Top-based y where the bottom block (bank + QR + signature) starts on 2.pdf. */
const FINAL_BLOCK_TOP = 560;
/** Bottom-based y: lowest point for rows on pages without the bottom block. */
const BOTTOM_LIMIT = 50;
const TOTAL_H = 22;
const GAP_ABOVE_FINAL = 4;

/** Customer info table lines on 1.pdf (top-based y, from top to bottom). */
const INFO_LINES_TOP = [229.9, 255.8, 281.3, 306.7];
const INFO_LEFT_X = 137;
const INFO_LEFT_X1 = 296;
const INFO_RIGHT_X = 389;
const INFO_RIGHT_X1 = 549;

const SIDE = 45;
const HEADER_H = 18;

type Line = { t: string; bold?: boolean; gray?: boolean };
type PagePlan = {
  kind: 'first' | 'middle' | 'last';
  headerY: number;
  rows: { index: number; y: number }[];
  totalY?: number;
};

@Injectable({ providedIn: 'root' })
export class LetterpadPdfService {
  private readonly files = inject(FileService);

  async render(data: LetterpadData): Promise<Blob> {
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');

    const [res1, res2] = await Promise.all([fetch(PAGE1_URL), fetch(PAGE2_URL)]);
    if (!res1.ok || !res2.ok) throw new Error('Template not found');
    const tpl1 = await PDFDocument.load(await res1.arrayBuffer());
    const tpl2 = await PDFDocument.load(await res2.arrayBuffer());

    const doc = await PDFDocument.create();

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

    const { width, height } = tpl1.getPage(0).getSize();
    // The templates do not start at y = 0. Shift all drawing by the page origin.
    const t1mb = tpl1.getPage(0).getMediaBox();
    const t2mb = tpl2.getPage(0).getMediaBox();
    const ox = t1mb.x;
    const oy = t1mb.y;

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
    const fixed = { sno: 28, date: 56, awb: 90, dest: 142, sender: 118 };
    const cols = [
      { h: 'S.No', w: fixed.sno },
      { h: 'Date', w: fixed.date },
      { h: 'AWB / Courier', w: fixed.awb },
      { h: 'Destination', w: fixed.dest },
      { h: 'Sender', w: fixed.sender },
      { h: 'Price', w: tableW - fixed.sno - fixed.date - fixed.awb - fixed.dest - fixed.sender },
    ];
    const FS = 8.5;
    const LH = 10;
    const PAD = 3;

    // ----- Build parcel rows and total -----
    let total = 0;
    const rowDefs = data.parcels.map((p) => {
      total += p.amount ?? 0;
      const cells: Line[][] = [
        [{ t: String(p.sno) }],
        [{ t: p.date }],
        [{ t: p.awb, bold: true }, { t: p.courier, gray: true }],
        [
          { t: p.receiverName || '-', bold: true },
          ...(data.hidePhone?.destination ? [] : [{ t: p.receiverPhone }]),
          ...wrap(p.receiverAddress, FS, cols[3].w - PAD * 2).map((t) => ({ t, gray: true })),
        ],
        [
          { t: p.senderName || '-', bold: true },
          ...(data.hidePhone?.sender ? [] : [{ t: p.senderPhone }]),
          ...wrap(p.senderAddress, FS, cols[4].w - PAD * 2).map((t) => ({ t, gray: true })),
        ],
        [{ t: rs(p.amount), bold: true }],
      ];
      const h = Math.max(...cells.map((c) => c.length)) * LH + PAD * 2;
      return { cells, h };
    });

    // ----- Page layout -----
    // Bottom block (from 2.pdf) sits at the bottom of the final page.
    const finalH = height - FINAL_BLOCK_TOP;
    // Rows on the final page must stay above the bottom block + total row.
    const minYLast = finalH + TOTAL_H + GAP_ABOVE_FINAL;
    const firstTableY = height - PAGE1_TABLE_TOP;
    const otherTableY = height - PAGE_OTHER_TABLE_TOP;

    const makePlan = (numPages: number): PagePlan[] | null => {
      const plan: PagePlan[] = [];
      let r = 0;
      for (let p = 0; p < numPages; p++) {
        const isFirst = p === 0;
        const isLast = p === numPages - 1;
        const headerY = isFirst ? firstTableY : otherTableY;
        const limit = isLast ? minYLast : BOTTOM_LIMIT;
        let y = headerY - HEADER_H;
        const placed: { index: number; y: number }[] = [];
        while (r < rowDefs.length && y - rowDefs[r].h >= limit) {
          placed.push({ index: r, y });
          y -= rowDefs[r].h;
          r++;
        }
        const kind: PagePlan['kind'] = isFirst ? 'first' : isLast ? 'last' : 'middle';
        const pg: PagePlan = { kind, headerY, rows: placed };
        if (isLast) {
          if (y - TOTAL_H < finalH + 4) return null;
          pg.totalY = y;
        }
        plan.push(pg);
      }
      return r < rowDefs.length ? null : plan;
    };

    let plan: PagePlan[] | null = null;
    for (let n = 1; n <= rowDefs.length + 2 && !plan; n++) plan = makePlan(n);
    if (!plan) plan = makePlan(rowDefs.length + 2);
    if (!plan) throw new Error('Could not layout PDF');

    // ----- Create pages from templates -----
    const pages: any[] = [];
    for (let i = 0; i < plan.length; i++) {
      if (i === 0) {
        const [pg] = await doc.copyPages(tpl1, [0]);
        doc.addPage(pg);
        pages.push(pg);
      } else if (i === plan.length - 1) {
        const [pg] = await doc.copyPages(tpl2, [0]);
        doc.addPage(pg);
        pages.push(pg);
      } else {
        const pg = doc.addPage([width, height]);
        pg.setMediaBox(ox, oy, width, height);
        pages.push(pg);
      }
    }

    // ----- Draw a value inside a customer info cell -----
    const drawCell = (
      page: any,
      text: string,
      x: number,
      x1: number,
      bottom: number,
      top: number,
      maxLines: number,
    ) => {
      const maxW = x1 - x - 6;
      const t = safe(text || '-');
      const center = (bottom + top) / 2;
      if (maxLines === 1) {
        let size = 10;
        while (size > 6.5 && font.widthOfTextAtSize(t, size) > maxW) size -= 0.5;
        let txt = t;
        if (font.widthOfTextAtSize(txt, size) > maxW) {
          while (txt.length > 1 && font.widthOfTextAtSize(txt + '...', size) > maxW) txt = txt.slice(0, -1);
          txt += '...';
        }
        const tx = x + (x1 - x - font.widthOfTextAtSize(txt, size)) / 2;
        page.drawText(txt, { x: tx, y: oy + center - size * 0.35, size, font, color: ink });
        return;
      }
      let size = 9;
      let lines = wrap(t, size, maxW);
      if (lines.length > 2) {
        size = 7.5;
        lines = wrap(t, size, maxW);
        if (lines.length > 2) {
          lines = lines.slice(0, 2);
          let last = lines[1];
          while (last.length > 1 && font.widthOfTextAtSize(last + '...', size) > maxW) last = last.slice(0, -1);
          lines[1] = last + '...';
        }
      }
      const lh = size + 1.5;
      const first = center + ((lines.length - 1) * lh) / 2 - size * 0.35;
      lines.forEach((l, i) => {
        const tx = x + (x1 - x - font.widthOfTextAtSize(l, size)) / 2;
        page.drawText(l, { x: tx, y: oy + first - i * lh, size, font, color: ink });
      });
    };

    const drawInfo = (page: any) => {
      const rows = [0, 1, 2].map((r) => ({
        top: height - INFO_LINES_TOP[r],
        bottom: height - INFO_LINES_TOP[r + 1],
      }));
      drawCell(page, data.customerName, INFO_LEFT_X, INFO_LEFT_X1, rows[0].bottom, rows[0].top, 1);
      drawCell(page, data.hidePhone?.details ? '' : data.customerPhone, INFO_LEFT_X, INFO_LEFT_X1, rows[1].bottom, rows[1].top, 1);
      drawCell(page, data.customerAddress, INFO_LEFT_X, INFO_LEFT_X1, rows[2].bottom, rows[2].top, 2);

      const period = data.fromDate && data.toDate ? `${data.fromDate}  to  ${data.toDate}`
        : data.fromDate ? `From ${data.fromDate}`
        : data.toDate ? `Up to ${data.toDate}` : '';
      drawCell(page, data.printDate, INFO_RIGHT_X, INFO_RIGHT_X1, rows[0].bottom, rows[0].top, 1);
      drawCell(page, period, INFO_RIGHT_X, INFO_RIGHT_X1, rows[1].bottom, rows[1].top, 1);
      drawCell(page, String(data.totalParcels), INFO_RIGHT_X, INFO_RIGHT_X1, rows[2].bottom, rows[2].top, 1);
    };

    const drawHeader = (page: any, y: number) => {
      let x = SIDE;
      cols.forEach((c, i) => {
        page.drawRectangle({ x, y: oy + y - HEADER_H, width: c.w, height: HEADER_H, color: head, borderColor: line, borderWidth: 0.7 });
        const tx = i === cols.length - 1 ? x + c.w - PAD - bold.widthOfTextAtSize(c.h, FS) : x + PAD;
        page.drawText(c.h, { x: tx, y: oy + y - 12, size: FS, font: bold, color: ink });
        x += c.w;
      });
    };

    const drawRow = (page: any, index: number, y: number) => {
      const { cells, h: rowH } = rowDefs[index];
      let x = SIDE;
      cells.forEach((lines, i) => {
        page.drawRectangle({ x, y: oy + y - rowH, width: cols[i].w, height: rowH, borderColor: line, borderWidth: 0.7 });
        lines.forEach((l, k) => {
          const f = l.bold ? bold : font;
          const txt = wrap(l.t, FS, cols[i].w - PAD * 2, f)[0];
          const tx = i === cols.length - 1 ? x + cols[i].w - PAD - f.widthOfTextAtSize(txt, FS) : x + PAD;
          page.drawText(txt, { x: tx, y: oy + y - PAD - 8 - k * LH, size: FS, font: f, color: l.gray ? muted : ink });
        });
        x += cols[i].w;
      });
      page.drawLine({ start: { x: SIDE, y: oy + y - rowH }, end: { x: width - SIDE, y: oy + y - rowH }, thickness: 0.5, color: line });
    };

    const drawTotal = (page: any, y: number) => {
      const priceW = cols[cols.length - 1].w;
      const spanW = tableW - priceW;
      page.drawRectangle({ x: SIDE, y: oy + y - TOTAL_H, width: spanW, height: TOTAL_H, color: head, borderColor: line, borderWidth: 0.7 });
      page.drawRectangle({ x: SIDE + spanW, y: oy + y - TOTAL_H, width: priceW, height: TOTAL_H, color: head, borderColor: line, borderWidth: 0.7 });
      const totalLabel = 'TOTAL AMOUNT';
      page.drawText(totalLabel, { x: SIDE + spanW - PAD - bold.widthOfTextAtSize(totalLabel, 10.5), y: oy + y - 15, size: 10.5, font: bold, color: ink });
      const totalTxt = rs(total);
      page.drawText(totalTxt, { x: SIDE + tableW - PAD - bold.widthOfTextAtSize(totalTxt, 10.5), y: oy + y - 15, size: 10.5, font: bold, color: ink });
    };

    // ----- Draw pages -----
    plan.forEach((pg, i) => {
      const page = pages[i];
      if (i === 0) drawInfo(page);
      drawHeader(page, pg.headerY);
      pg.rows.forEach((r) => drawRow(page, r.index, r.y));
      if (pg.totalY !== undefined) drawTotal(page, pg.totalY);
    });

    // Single page: patch the bottom block (bank + QR + signature) from 2.pdf
    if (plan.length === 1) {
      const cut = await doc.embedPage(tpl2.getPages()[0], {
        left: t2mb.x,
        bottom: t2mb.y,
        right: t2mb.x + width,
        top: t2mb.y + finalH,
      });
      pages[0].drawPage(cut, { x: ox, y: oy, width, height: finalH });
    }

    // ----- Page numbers -----
    const totalPages = pages.length;
    pages.forEach((page, i) => {
      const t = `Page ${i + 1} of ${totalPages}`;
      page.drawText(t, { x: (width - font.widthOfTextAtSize(t, 8.5)) / 2, y: oy + 12, size: 8.5, font, color: muted });
    });

    const bytes = await doc.save();
    return new Blob([bytes as BlobPart], { type: 'application/pdf' });
  }

  save(blob: Blob, fileName: string): void { void this.files.save(blob, fileName); }
}
