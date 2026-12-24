import { PARTNERS, STATUS_META } from '../constants/parcel.constants';
import { Parcel } from '../models/parcel.model';
import { fmtDay } from './date.util';

function parcelRows(p: Parcel): string {
  const weight = p.weightKg > 0 ? (p.weightKg < 1 ? `${Math.round(p.weightKg * 1000)} g` : `${p.weightKg} kg`) : '';
  const address = [p.receiverAddress, p.landmark ? `Near ${p.landmark}` : '', p.pincode].filter(Boolean).join(', ');
  const rows: [string, string][] = [
    ['Courier', PARTNERS.find((x) => x.value === p.partner)?.label ?? p.partner],
    ['Date', p.date],
    ['AWB', p.awb],
    ['Status', STATUS_META[p.status].label],
    ['Receiver', p.receiverName],
    ['Phone', p.receiverPhone],
    ['Address', address],
    ['Sent by', p.senderName],
    ['Weight', weight],
  ];
  return rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
}

export function buildParcelWhatsapp(p: Parcel, officeName: string, officePhone = ''): string {
  const body = parcelRows(p);
  const title = p.direction === 'OUTBOUND' ? 'Parcel booking details' : 'Parcel details';
  const phone = officePhone.trim() ? `\n\u260e\ufe0f Contact: ${officePhone.trim()}` : '';
  return `*${officeName.toUpperCase()}*\n${title}\n\n${body}\n\nThank you.\n\n` +
    `Thank you for choosing *${officeName}* for your booking!\n\n` +
    `For further information, please feel free to contact us.\n\n` +
    `\u2708\ufe0f*${officeName}*\ud83d\ude9a${phone}\n\n` +
    `We appreciate your trust and look forward to serving you!`;
}

/** Many booking parcels in one message, numbered 1, 2, 3, ... */
export function buildParcelsWhatsapp(parcels: Parcel[], officeName: string, officePhone = ''): string {
  const blocks = parcels.map((p, i) => `*${i + 1}. ${p.awb}*\n${parcelRows(p)}`).join('\n\n');
  const phone = officePhone.trim() ? `\n\u260e\ufe0f Contact: ${officePhone.trim()}` : '';
  return `*${officeName.toUpperCase()}*\nParcel booking details\n\n${blocks}\n\n` +
    `Thank you for choosing *${officeName}* for your booking!\n\n` +
    `For further information, please feel free to contact us.\n\n` +
    `\u2708\ufe0f*${officeName}*\ud83d\ude9a${phone}\n\n` +
    `We appreciate your trust and look forward to serving you!`;
}

export type WaLang = 'en' | 'ta';

export function buildReceivedWhatsapp(p: Parcel, officeName: string, officeAddress: string, lang: WaLang, mapUrl = '', officePhone = ''): string {
  const L = lang === 'ta'
    ? { hello: 'உங்கள் பார்சல் வந்துள்ளது.', courier: 'கூரியர்', awb: 'AWB எண்', receiver: 'பெறுநர்', date: 'பெறப்பட்ட தேதி',
        cod: 'COD தொகை', at: 'பார்சல் பெறப்பட்ட முகவரி', thanks: 'பார்சலை பெற்றுக்கொள்ள தொடர்பு கொள்ளவும். நன்றி.' }
    : { hello: 'Your parcel has arrived.', courier: 'Courier', awb: 'AWB', receiver: 'Receiver', date: 'Received on',
        cod: 'COD amount', at: 'Parcel received at', thanks: 'Please contact us to collect your parcel. Thank you.' };

  const rows: [string, string][] = [
    [L.courier, PARTNERS.find((x) => x.value === p.partner)?.label ?? p.partner],
    [L.awb, p.awb],
    [L.receiver, p.receiverName],
    [L.date, fmtDay(p.date)],
  ];
  if (p.paymentMode === 'COD' && p.codAmount > 0) rows.push([L.cod, 'Rs. ' + p.codAmount.toLocaleString('en-IN')]);

  const body = rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
  const addr = officeAddress.trim() ? `\n\n${L.at}:\n${officeAddress.trim()}` : '';
  const mapLabel = lang === 'ta' ? 'வரைபடம்' : 'Map location';
  const map = mapUrl.trim() ? `\n${mapLabel}:\n${mapUrl.trim()}` : '';
  const phoneLabel = lang === 'ta' ? 'தொடர்புக்கு' : 'Contact';
  const phone = officePhone.trim() ? `\n${phoneLabel}: ${officePhone.trim()}` : '';
  return `*${officeName.toUpperCase()}*\n${L.hello}\n\n${body}${addr}${map}${phone}\n\n${L.thanks}`;
}
