import { inject, Injectable } from '@angular/core';
import { DIRECTIONS, PARTNERS, PENDING_DELIVERY, STATUS_META } from '../constants/parcel.constants';
import { Direction, Parcel, ParcelStatus, Partner } from '../models/parcel.model';
import { addDays, toDay } from '../utils/date.util';
import { ParcelService } from './parcel.service';
import { fmtDay } from '../utils/date.util';
import { FileService } from './file.service';

export interface ReportFilter {
  from: string;
  to: string;
  partner: Partner | '';
  direction: Direction | '';
}
import { fmtDateTime } from '../utils/date.util';
export interface ReportResult {
  rows: Parcel[];
  total: number;
  delivered: number;
  outboundPending: number;
  pending: number;
  returned: number;
  inboundCount: number;
inboundCod: number;
  outbound: number;
  codToCollect: number;
  codCollected: number;
  codCash: number;
  codUpi: number;
  byStatus: { status: ParcelStatus; count: number }[];
  byDay: { day: string; inbound: number; delivered: number; outbound: number }[];
  byStaff: { name: string; delivered: number; collected: number }[];
  byPartner: { partner: Partner; count: number }[];
}

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly parcels = inject(ParcelService);
  private readonly files = inject(FileService);

  build(f: ReportFilter): ReportResult {
    const rows = this.parcels
      .sorted()
      .filter((p) => p.date >= f.from && p.date <= f.to && (!f.partner || p.partner === f.partner) && (!f.direction || p.direction === f.direction));

    const inbound = rows.filter((p) => p.direction === 'INBOUND');
    const collectedRows =
      f.direction === 'OUTBOUND'
        ? []
        : this.parcels.inbound().filter((p) => {
            if (p.status !== 'DELIVERED' || !p.deliveredAt || !(p.collectedAmount > 0)) return false;
            const day = toDay(new Date(p.deliveredAt));
            return day >= f.from && day <= f.to && (!f.partner || p.partner === f.partner);
          });

    const count = <K>(keyOf: (p: Parcel) => K) => {
      const m = new Map<K, number>();
      rows.forEach((p) => m.set(keyOf(p), (m.get(keyOf(p)) ?? 0) + 1));
      return m;
    };

    const days: string[] = [];
    for (let d = f.from; d <= f.to && days.length < 366; d = addDays(d, 1)) days.push(d);

    // Staff = whoever marked the parcel delivered
    const staffMap = new Map<string, { delivered: number; collected: number }>();
    inbound
      .filter((p) => p.status === 'DELIVERED' && p.assignedName)
      .forEach((p) => {
        const s = staffMap.get(p.assignedName!) ?? { delivered: 0, collected: 0 };
        s.delivered++;
        staffMap.set(p.assignedName!, s);
      });
    for (const p of collectedRows) {
      if (!p.assignedName) continue;
      const s = staffMap.get(p.assignedName) ?? { delivered: 0, collected: 0 };
      s.collected += p.collectedAmount;
      staffMap.set(p.assignedName, s);
    }

    const statusCount = count((p) => p.status);
    const partnerCount = count((p) => p.partner);

    return {
      rows,
      total: rows.length,
      delivered: inbound.filter((p) => p.status === 'DELIVERED').length,
      pending: inbound.filter((p) => PENDING_DELIVERY.includes(p.status)).length,
      inboundCount: inbound.length,
inboundCod: inbound.filter((p) => p.paymentMode === 'COD').reduce((s, p) => s + p.codAmount, 0),
      returned: inbound.filter((p) => p.status === 'RTO').length,
      outbound: rows.filter((p) => p.direction === 'OUTBOUND').length,
      outboundPending: rows.filter((p) => p.direction === 'OUTBOUND' && p.status === 'BOOKED').length,
      codToCollect: inbound.filter((p) => PENDING_DELIVERY.includes(p.status) && p.paymentMode === 'COD').reduce((s, p) => s + p.codAmount, 0),
      codCollected: collectedRows.reduce((s, p) => s + p.collectedAmount, 0),
      codCash: collectedRows.filter((p) => p.paidBy === 'CASH').reduce((s, p) => s + p.collectedAmount, 0),
      codUpi: collectedRows.filter((p) => p.paidBy === 'UPI').reduce((s, p) => s + p.collectedAmount, 0),
      byStatus: [...statusCount].map(([status, c]) => ({ status, count: c })).sort((a, b) => b.count - a.count),
      byDay: days.map((day) => ({
        day,
        inbound: inbound.filter((p) => p.date === day).length,
        delivered: inbound.filter((p) => p.date === day && p.status === 'DELIVERED').length,
        outbound: rows.filter((p) => p.direction === 'OUTBOUND' && p.date === day).length,
      })),
      byStaff: [...staffMap].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.delivered - a.delivered),
      byPartner: [...partnerCount].map(([partner, c]) => ({ partner, count: c })),
    };
  }

  async exportExcel(f: ReportFilter, r: ReportResult): Promise<void> {
    await exportReportWorkbook(f, r, this.files);
  }
}

const C = {
  brand: '0A6A5C', brandSoft: 'DAF0EC', ink: '12201E', muted: '566A66', line: 'D9E2DF', zebra: 'F5F8F7',
  tape: 'E8590C', ok: '14794A', okSoft: 'DCF3E6', warn: '8F5400', warnSoft: 'FDECCB',
  bad: 'B42318', badSoft: 'FDE4E1', info: '1F5FA8', infoSoft: 'DFEAFA', neutral: '7B8B88', neutralSoft: 'EEF1F0',
};
const argb = (hex: string) => ({ argb: 'FF' + hex });
const fill = (hex: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: argb(hex) });
const thin = { style: 'thin' as const, color: argb(C.line) };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const RUPEE = '"₹"#,##0.00';
const FONT = 'Segoe UI';

const TONE: Record<string, { bg: string; fg: string }> = {
  ok: { bg: C.okSoft, fg: C.ok }, warn: { bg: C.warnSoft, fg: C.warn }, bad: { bg: C.badSoft, fg: C.bad },
  info: { bg: C.infoSoft, fg: C.info }, neutral: { bg: C.neutralSoft, fg: C.neutral },
};

export async function exportReportWorkbook(f: ReportFilter, r: ReportResult, files: FileService): Promise<void> {
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Priya Agency';
  wb.created = new Date();

  const partnerLabel = (v: Partner) => PARTNERS.find((p) => p.value === v)?.label ?? v;
  const dirLabel = f.direction ? DIRECTIONS.find((d) => d.value === f.direction)?.label ?? f.direction : 'Inbound and booking';
  const subtitle = `${fmtDay(f.from)}  to  ${fmtDay(f.to)}   |   ${f.partner ? partnerLabel(f.partner) : 'All couriers'}   |   ${dirLabel}`;

  buildDashboard(wb, f, r, subtitle, partnerLabel);
  buildParcels(wb, r, partnerLabel);
  buildByDay(wb, r);
  buildByStaff(wb, r);

   const buf = await wb.xlsx.writeBuffer();
  await files.save(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `courier-report-${f.from}_to_${f.to || toDay()}.xlsx`,
  );
  // const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  // const a = document.createElement('a');
  // a.href = url;
  // a.download = `courier-report-${f.from}_to_${f.to || toDay()}.xlsx`;
  // a.click();
  // setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function banner(ws: any, lastCol: number, title: string, sub: string): void {
  ws.mergeCells(1, 1, 1, lastCol);
  ws.mergeCells(2, 1, 2, lastCol);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { name: FONT, size: 20, bold: true, color: argb('FFFFFF') };
  t.fill = fill(C.brand);
  t.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  const s = ws.getCell(2, 1);
  s.value = sub;
  s.font = { name: FONT, size: 10, color: argb(C.brandSoft) };
  s.fill = fill(C.brand);
  s.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 38;
  ws.getRow(2).height = 20;
  for (let c = 1; c <= lastCol; c++) ws.getCell(3, c).fill = fill(C.tape);
  ws.getRow(3).height = 4;
}

function headerRow(ws: any, row: number, col: number, labels: string[]): void {
  labels.forEach((text, i) => {
    const cell = ws.getCell(row, col + i);
    cell.value = text;
    cell.font = { name: FONT, bold: true, size: 10, color: argb('FFFFFF') };
    cell.fill = fill(C.brand);
    cell.border = BORDER;
    cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', wrapText: true };
  });
  ws.getRow(row).height = 24;
}

function bodyCell(cell: any, zebra: boolean, align: 'left' | 'center' | 'right' = 'left'): void {
  cell.font = { name: FONT, size: 10, color: argb(C.ink) };
  cell.border = BORDER;
  cell.alignment = { vertical: 'middle', horizontal: align };
  if (zebra) cell.fill = fill(C.zebra);
}

function totalRow(ws: any, row: number, col: number, values: (string | number | { formula: string; result: number })[]): void {
  values.forEach((v, i) => {
    const cell = ws.getCell(row, col + i);
    cell.value = v;
    cell.font = { name: FONT, bold: true, size: 10, color: argb(C.brand) };
    cell.fill = fill(C.brandSoft);
    cell.border = { ...BORDER, top: { style: 'medium', color: argb(C.brand) } };
    cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center' };
  });
}

function dataBar(ws: any, ref: string, hex: string): void {
  ws.addConditionalFormatting({
    ref,
    rules: [{ type: 'dataBar', gradient: true, showValue: true, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: argb(hex), priority: 1 }],
  });
}

function tile(ws: any, row: number, col: number, label: string, value: string | number, hint: string, tone: keyof typeof TONE, numFmt?: string): void {
  const { bg, fg } = TONE[tone];
  const white = { style: 'thick' as const, color: argb('FFFFFF') };
  for (let rr = row; rr < row + 3; rr++) {
    ws.mergeCells(rr, col, rr, col + 2);
    for (let cc = col; cc < col + 3; cc++) {
      const cell = ws.getCell(rr, cc);
      cell.fill = fill(bg);
      cell.border = { top: white, bottom: white, left: white, right: white };
      cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    }
  }
  const l = ws.getCell(row, col);
  l.value = label;
  l.font = { name: FONT, size: 10, bold: true, color: argb(fg) };
  const v = ws.getCell(row + 1, col);
  v.value = value;
  v.font = { name: FONT, size: 22, bold: true, color: argb(fg) };
  if (numFmt) v.numFmt = numFmt;
  v.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  const h = ws.getCell(row + 2, col);
  h.value = hint;
  h.font = { name: FONT, size: 9, color: argb(C.muted) };
  ws.getRow(row).height = 20;
  ws.getRow(row + 1).height = 34;
  ws.getRow(row + 2).height = 18;
}

function miniTable(ws: any, row: number, col: number, title: string, headers: string[], rows: (string | number)[][], fmts: (string | undefined)[] = []): number {
  ws.mergeCells(row, col, row, col + headers.length - 1);
  const t = ws.getCell(row, col);
  t.value = title;
  t.font = { name: FONT, size: 12, bold: true, color: argb(C.brand) };
  headerRow(ws, row + 1, col, headers);
  rows.forEach((vals, i) => {
    vals.forEach((v, j) => {
      const cell = ws.getCell(row + 2 + i, col + j);
      cell.value = v;
      bodyCell(cell, i % 2 === 1, j === 0 ? 'left' : 'center');
      if (fmts[j]) cell.numFmt = fmts[j]!;
    });
  });
  return row + 1 + rows.length;
}

function buildDashboard(wb: any, f: ReportFilter, r: ReportResult, subtitle: string, partnerLabel: (p: Partner) => string): void {
  const ws = wb.addWorksheet('Home', { views: [{ showGridLines: false }], properties: { tabColor: argb(C.brand) } });
  ws.columns = Array.from({ length: 12 }, () => ({ width: 14 }));
  banner(ws, 12, 'Courier Report', subtitle);

  tile(ws, 5, 1, 'TOTAL PARCELS', r.total, 'In this date range', 'info');
  tile(ws, 5, 4, 'DELIVERED', r.delivered, `${r.pending} waiting, ${r.returned} returned`, 'ok');
  tile(ws, 5, 7, 'COD COLLECTED', r.codCollected, 'By delivery date', 'warn', RUPEE);
  tile(ws, 5, 10, 'BOOKINGS', r.outbound, `${r.outboundPending} not yet sent`, 'neutral');
  tile(ws, 9, 1, 'WAITING TO DELIVER', r.pending, 'Waiting to deliver', 'info');
  tile(ws, 9, 4, 'RETURNED (RTO)', r.returned, 'Return to origin', 'bad');
  tile(ws, 9, 7, 'COD STILL TO COLLECT', r.codToCollect, 'On waiting parcels', 'bad', RUPEE);
  tile(ws, 9, 10, 'COLLECTED: CASH / UPI', `${Math.round(r.codCash).toLocaleString('en-IN')} / ${Math.round(r.codUpi).toLocaleString('en-IN')}`, 'Rupees', 'ok');

  const top = 13;
  const total = Math.max(1, r.total);
  const statusRows = r.byStatus.map((s) => [STATUS_META[s.status].label, s.count, s.count / total]);
  const sEnd = miniTable(ws, top, 1, 'By status', ['Status', 'Parcels', 'Share'], statusRows, [undefined, '0', '0%']);
  if (statusRows.length) dataBar(ws, `B${top + 2}:B${sEnd}`, '2BB5A0');

  const partnerRows = r.byPartner.map((p) => [partnerLabel(p.partner), p.count]);
  const pEnd = miniTable(ws, top, 5, 'By courier', ['Courier', 'Parcels'], partnerRows);
  if (partnerRows.length) dataBar(ws, `F${top + 2}:F${pEnd}`, 'E8590C');

  const coll = r.codCash + r.codUpi || 1;
  miniTable(ws, top, 8, 'COD collected', ['Mode', 'Amount', 'Share'], [
    ['Cash', r.codCash, r.codCash / coll],
    ['UPI', r.codUpi, r.codUpi / coll],
    ['Total', r.codCollected, r.codCash + r.codUpi ? 1 : 0],
  ], [undefined, RUPEE, '0%']);

  const chartRow = top + 11;
  const statusItems = r.byStatus.map((s) => ({ label: STATUS_META[s.status].label, value: s.count, color: '#' + TONE[STATUS_META[s.status].tone].fg }));
  addImage(wb, ws, barChart('Parcels by status', statusItems), 0, chartRow, 600, 300);
  addImage(wb, ws, donutChart('COD collected: cash vs UPI', [
    { label: 'Cash', value: r.codCash, color: '#' + C.ok },
    { label: 'UPI', value: r.codUpi, color: '#' + C.info },
  ]), 6, chartRow, 560, 300);

  const step = Math.ceil(r.byDay.length / 31) || 1;
  const days = r.byDay.filter((_, i) => i % step === 0);
  addImage(wb, ws, lineChart('Daily activity', days.map((d) => fmtDay(d.day).slice(0, 5)), [
    { name: 'Received', color: '#' + C.info, values: days.map((d) => d.inbound) },
    { name: 'Delivered', color: '#' + C.ok, values: days.map((d) => d.delivered) },
    { name: 'Booked', color: '#' + C.tape, values: days.map((d) => d.outbound) },
  ]), 0, chartRow + 16, 1180, 320);
}

function addImage(wb: any, ws: any, chart: { url: string; w: number; h: number }, col: number, row: number, w: number, h: number): void {
  const id = wb.addImage({ base64: chart.url, extension: 'png' });
  ws.addImage(id, { tl: { col, row }, ext: { width: w, height: h } });
}

function buildParcels(wb: any, r: ReportResult, partnerLabel: (p: Partner) => string): void {
  const ws = wb.addWorksheet('Parcels', { properties: { tabColor: argb(C.info) }, views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
  const cols: { h: string; w: number }[] = [
    { h: 'S.No', w: 7 }, { h: 'AWB', w: 18 }, { h: 'Date', w: 12 }, { h: 'Courier', w: 15 }, { h: 'Type', w: 10 }, { h: 'Status', w: 17 },
    { h: 'Receiver', w: 22 }, { h: 'Phone', w: 13 }, { h: 'Receiver address', w: 34 }, { h: 'Landmark', w: 20 }, { h: 'Pincode', w: 10 },
    { h: 'Sender', w: 20 }, { h: 'Sender phone', w: 13 }, { h: 'Sender address', w: 30 }, { h: 'Weight (kg)', w: 11 }, { h: 'Pieces', w: 8 },
    { h: 'Payment', w: 11 }, { h: 'COD amount', w: 13 }, { h: 'Prepaid amount', w: 14 }, { h: 'Collected', w: 13 }, { h: 'Paid by', w: 10 },
    { h: 'Delivered by', w: 18 }, { h: 'Delivered at', w: 18 }, { h: 'Remarks', w: 26 }, { h: 'Alternate phone', w: 15 },
  ];
  ws.columns = cols.map((c) => ({ width: c.w }));
  headerRow(ws, 1, 1, cols.map((c) => c.h));
  ws.getRow(1).height = 28;

  r.rows.forEach((p, i) => {
    const rowNo = i + 2;
    const vals: (string | number)[] = [
      i + 1, p.awb, fmtDay(p.date), partnerLabel(p.partner), p.direction === 'INBOUND' ? 'Inbound' : 'Booking', STATUS_META[p.status].label,
      p.receiverName, p.receiverPhone, p.receiverAddress, p.landmark ?? '', p.pincode,
      p.senderName, p.senderPhone, p.senderAddress, p.weightKg, p.pieces,
      p.paymentMode === 'COD' ? 'COD' : 'Prepaid', p.codAmount, p.prepaidAmount ?? 0, p.collectedAmount,
      p.paidBy === 'UPI' ? 'UPI' : p.paidBy === 'CASH' ? 'Cash' : '', p.assignedName ?? '',
     p.deliveredAt ? fmtDateTime(p.deliveredAt) : '',
      p.remarks, p.alternatePhone ?? '',
    ];
    vals.forEach((v, j) => {
      const cell = ws.getCell(rowNo, j + 1);
      cell.value = v;
      bodyCell(cell, i % 2 === 1, [0, 2, 4, 7, 10, 12, 14, 15, 16, 20].includes(j) ? 'center' : [17, 18, 19].includes(j) ? 'right' : 'left');
      if ([17, 18, 19].includes(j)) cell.numFmt = RUPEE;
    });
    const t = TONE[STATUS_META[p.status].tone];
    const st = ws.getCell(rowNo, 6);
    st.fill = fill(t.bg);
    st.font = { name: FONT, size: 10, bold: true, color: argb(t.fg) };
    st.alignment = { vertical: 'middle', horizontal: 'center' };
    const pay = ws.getCell(rowNo, 17);
    const pt = TONE[p.paymentMode === 'COD' ? 'warn' : 'ok'];
    pay.fill = fill(pt.bg);
    pay.font = { name: FONT, size: 10, bold: true, color: argb(pt.fg) };
  });

  const last = r.rows.length + 1;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  if (r.rows.length) {
    totalRow(ws, last + 1, 1, ['', 'TOTAL', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      { formula: `SUM(R2:R${last})`, result: r.rows.reduce((s, p) => s + p.codAmount, 0) },
      { formula: `SUM(S2:S${last})`, result: r.rows.reduce((s, p) => s + (p.prepaidAmount ?? 0), 0) },
      { formula: `SUM(T2:T${last})`, result: r.rows.reduce((s, p) => s + p.collectedAmount, 0) }]);
    [18, 19, 20].forEach((c) => (ws.getCell(last + 1, c).numFmt = RUPEE));
  }
}

function buildByDay(wb: any, r: ReportResult): void {
  const ws = wb.addWorksheet('By day', { properties: { tabColor: argb(C.tape) }, views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [{ width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }];
  headerRow(ws, 1, 1, ['Date', 'Received', 'Delivered', 'Booked']);
  r.byDay.forEach((d, i) => {
    [fmtDay(d.day), d.inbound, d.delivered, d.outbound].forEach((v, j) => {
      const cell = ws.getCell(i + 2, j + 1);
      cell.value = v;
      bodyCell(cell, i % 2 === 1, j === 0 ? 'left' : 'center');
    });
  });
  const last = r.byDay.length + 1;
  if (r.byDay.length) {
    dataBar(ws, `B2:B${last}`, '1F5FA8');
    dataBar(ws, `C2:C${last}`, '14794A');
    dataBar(ws, `D2:D${last}`, 'E8590C');
    totalRow(ws, last + 1, 1, ['TOTAL',
      { formula: `SUM(B2:B${last})`, result: r.byDay.reduce((s, d) => s + d.inbound, 0) },
      { formula: `SUM(C2:C${last})`, result: r.byDay.reduce((s, d) => s + d.delivered, 0) },
      { formula: `SUM(D2:D${last})`, result: r.byDay.reduce((s, d) => s + d.outbound, 0) }]);
  }
}

function buildByStaff(wb: any, r: ReportResult): void {
  const ws = wb.addWorksheet('Delivered by', { properties: { tabColor: argb(C.ok) }, views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [{ width: 24 }, { width: 12 }, { width: 18 }];
  headerRow(ws, 1, 1, ['Staff', 'Delivered', 'COD collected']);
  r.byStaff.forEach((s, i) => {
    [s.name, s.delivered, s.collected].forEach((v, j) => {
      const cell = ws.getCell(i + 2, j + 1);
      cell.value = v;
      bodyCell(cell, i % 2 === 1, j === 0 ? 'left' : j === 2 ? 'right' : 'center');
      if (j === 2) cell.numFmt = RUPEE;
    });
  });
  const last = r.byStaff.length + 1;
  if (r.byStaff.length) {
    dataBar(ws, `B2:B${last}`, '14794A');
    dataBar(ws, `C2:C${last}`, '2BB5A0');
    totalRow(ws, last + 1, 1, ['TOTAL',
      { formula: `SUM(B2:B${last})`, result: r.byStaff.reduce((s, x) => s + x.delivered, 0) },
      { formula: `SUM(C2:C${last})`, result: r.byStaff.reduce((s, x) => s + x.collected, 0) }]);
    ws.getCell(last + 1, 3).numFmt = RUPEE;
  }
}

type Chart = { url: string; w: number; h: number };
const FONT_CSS = 'Segoe UI, Arial, sans-serif';

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Chart {
  const c = document.createElement('canvas');
  const scale = 2;
  c.width = w * scale;
  c.height = h * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9e2df';
  g.strokeRect(0.5, 0.5, w - 1, h - 1);
  draw(g);
  return { url: c.toDataURL('image/png'), w, h };
}

function chartTitle(g: CanvasRenderingContext2D, text: string): void {
  g.fillStyle = '#0a6a5c';
  g.font = `bold 16px ${FONT_CSS}`;
  g.textAlign = 'left';
  g.fillText(text, 20, 28);
}

function barChart(title: string, items: { label: string; value: number; color: string }[]): Chart {
  const w = 600, h = 300;
  return canvas(w, h, (g) => {
    chartTitle(g, title);
    const L = 44, R = 20, T = 50, B = 48;
    const pw = w - L - R, ph = h - T - B;
    const max = Math.max(1, ...items.map((i) => i.value));
    g.font = `11px ${FONT_CSS}`;
    for (let k = 0; k <= 4; k++) {
      const y = T + ph - (ph * k) / 4;
      g.strokeStyle = '#e6ecea';
      g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke();
      g.fillStyle = '#566a66'; g.textAlign = 'right';
      g.fillText(String(Math.round((max * k) / 4)), L - 6, y + 4);
    }
    if (!items.length) { g.fillStyle = '#566a66'; g.textAlign = 'center'; g.fillText('No data', w / 2, h / 2); return; }
    const slot = pw / items.length, bw = Math.min(56, slot * 0.6);
    items.forEach((it, i) => {
      const bh = (it.value / max) * ph, x = L + slot * i + (slot - bw) / 2, y = T + ph - bh;
      g.fillStyle = it.color; g.fillRect(x, y, bw, bh);
      g.fillStyle = '#12201e'; g.textAlign = 'center'; g.font = `bold 12px ${FONT_CSS}`;
      g.fillText(String(it.value), x + bw / 2, y - 6);
      g.fillStyle = '#566a66'; g.font = `11px ${FONT_CSS}`;
      g.fillText(it.label.length > 14 ? it.label.slice(0, 13) + '…' : it.label, x + bw / 2, h - B + 18);
    });
  });
}

function donutChart(title: string, items: { label: string; value: number; color: string }[]): Chart {
  const w = 560, h = 300;
  return canvas(w, h, (g) => {
    chartTitle(g, title);
    const cx = 170, cy = 170, R = 100, r = 60;
    const total = items.reduce((s, i) => s + i.value, 0);
    if (!total) {
      g.strokeStyle = '#e6ecea'; g.lineWidth = 40; g.beginPath(); g.arc(cx, cy, 80, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;
      g.fillStyle = '#566a66'; g.font = `12px ${FONT_CSS}`; g.textAlign = 'center'; g.fillText('No collections', cx, cy + 4);
      return;
    }
    let a = -Math.PI / 2;
    items.forEach((it) => {
      const sweep = (it.value / total) * Math.PI * 2;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, a + sweep); g.closePath();
      g.fillStyle = it.color; g.fill();
      a += sweep;
    });
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.fillStyle = '#12201e'; g.textAlign = 'center'; g.font = `bold 15px ${FONT_CSS}`;
    g.fillText('₹' + Math.round(total).toLocaleString('en-IN'), cx, cy + 5);
    items.forEach((it, i) => {
      const y = 110 + i * 46;
      g.fillStyle = it.color; g.fillRect(320, y, 16, 16);
      g.fillStyle = '#12201e'; g.textAlign = 'left'; g.font = `bold 13px ${FONT_CSS}`;
      g.fillText(`${it.label}: ₹${Math.round(it.value).toLocaleString('en-IN')}`, 345, y + 13);
      g.fillStyle = '#566a66'; g.font = `11px ${FONT_CSS}`;
      g.fillText(`${Math.round((it.value / total) * 100)}% of collected`, 345, y + 30);
    });
  });
}

function lineChart(title: string, labels: string[], series: { name: string; color: string; values: number[] }[]): Chart {
  const w = 1180, h = 320;
  return canvas(w, h, (g) => {
    chartTitle(g, title);
    const L = 44, R = 24, T = 56, B = 44;
    const pw = w - L - R, ph = h - T - B;
    const max = Math.max(1, ...series.flatMap((s) => s.values));
    g.font = `11px ${FONT_CSS}`;
    for (let k = 0; k <= 4; k++) {
      const y = T + ph - (ph * k) / 4;
      g.strokeStyle = '#e6ecea'; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke();
      g.fillStyle = '#566a66'; g.textAlign = 'right'; g.fillText(String(Math.round((max * k) / 4)), L - 6, y + 4);
    }
    const n = labels.length;
    const x = (i: number) => L + (n <= 1 ? pw / 2 : (pw * i) / (n - 1));
    const every = Math.ceil(n / 16);
    labels.forEach((t, i) => { if (i % every === 0) { g.fillStyle = '#566a66'; g.textAlign = 'center'; g.fillText(t, x(i), h - B + 18); } });
    series.forEach((s) => {
      g.strokeStyle = s.color; g.lineWidth = 2.5; g.beginPath();
      s.values.forEach((v, i) => { const y = T + ph - (v / max) * ph; i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); });
      g.stroke();
      g.fillStyle = s.color;
      s.values.forEach((v, i) => { g.beginPath(); g.arc(x(i), T + ph - (v / max) * ph, 3, 0, Math.PI * 2); g.fill(); });
      g.lineWidth = 1;
    });
    series.forEach((s, i) => {
      const lx = w - R - 100 * (series.length - i);
      g.fillStyle = s.color; g.fillRect(lx, 17, 14, 14);
      g.fillStyle = '#12201e'; g.textAlign = 'left'; g.font = `12px ${FONT_CSS}`; g.fillText(s.name, lx + 20, 29);
    });
  });
}