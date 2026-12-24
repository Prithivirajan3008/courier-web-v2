/** Shared text clean-up rules, used by the live input directives AND when saving/importing data. */

/** First letter of every word in capitals ("ravi kumar" -> "Ravi Kumar"). Other letters are left as typed. */
export const titleCase = (v: string): string => v.replace(/(^|[\s.\-'/(])([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());

export const upperCase = (v: string): string => v.toUpperCase();

export const onlyDigits = (v: string): string => v.replace(/\D/g, '');

/** Exactly up to 10 digits. Handles pasted "+91 98765 43210" and "098765 43210". */
export function cleanPhone(v: string): string {
  let d = onlyDigits(v);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** Up to 6 digits. */
export const cleanPincode = (v: string): string => onlyDigits(v).slice(0, 6);

export const PHONE_PATTERN = /^\d{10}$/;
export const PINCODE_PATTERN = /^\d{6}$/;
export const AWB_PATTERN = /^\d{11}$/;
export const LANDLINE_PATTERN = /^\d{8,13}$/;