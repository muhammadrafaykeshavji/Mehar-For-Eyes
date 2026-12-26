/**
 * Build a WhatsApp click-to-chat link.
 * Number must be digits only in Pakistan format:
 * 92XXXXXXXXXX (no + and no leading 0).
 */
export function buildWhatsAppLink(
  message: string,
  overrideNumber?: string,
): string {
  const raw = (
    overrideNumber ??
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ??
    ""
  ).trim();

  if (!raw) {
    throw new Error(
      "WhatsApp number is not set. Configure it in /admin/settings or .env.local.",
    );
  }

  const number = normalizePakistanPhone(raw) ?? raw;

  if (!/^92\d{10}$/.test(number)) {
    throw new Error(
      "WhatsApp number must look like 92XXXXXXXXXX (no + or leading 0).",
    );
  }

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** Normalize Pakistan phone strings (+92, spaces, dashes, 03XX...) to 92XXXXXXXXXX. */
export function normalizePakistanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0092") && digits.length === 14) {
    return digits.slice(2);
  }
  if (digits.startsWith("92") && digits.length === 12) {
    return digits;
  }
  if (digits.startsWith("03") && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith("3") && digits.length === 10) {
    return `92${digits}`;
  }
  return null;
}

/** Shop phone for tel: links. Uses overrideNumber, NEXT_PUBLIC_PHONE_NUMBER, else the WhatsApp number. */
export function getShopTelHref(overrideNumber?: string): string | null {
  const raw = (
    overrideNumber ??
    process.env.NEXT_PUBLIC_PHONE_NUMBER ??
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ??
    ""
  ).trim();

  if (!raw) return null;

  const pk = normalizePakistanPhone(raw);
  if (pk) {
    return `tel:+${pk}`;
  }

  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 10 && digits.length <= 15) {
    return `tel:+${digits}`;
  }

  return null;
}

/** Formatted display phone number (e.g. +92 321 3763432). */
export function formatDisplayPhone(overrideNumber?: string): string | null {
  const raw = (
    overrideNumber ??
    process.env.NEXT_PUBLIC_PHONE_NUMBER ??
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ??
    ""
  ).trim();

  if (!raw) return null;

  const pk = normalizePakistanPhone(raw);
  if (pk) {
    return `+${pk.slice(0, 2)} ${pk.slice(2, 5)} ${pk.slice(5)}`;
  }

  return raw;
}

export function tryBuildWhatsAppLink(
  message: string,
  overrideNumber?: string,
): string | null {
  try {
    return buildWhatsAppLink(message, overrideNumber);
  } catch {
    return null;
  }
}
