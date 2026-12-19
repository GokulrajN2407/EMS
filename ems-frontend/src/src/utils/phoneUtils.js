// Helper to ensure all phone numbers consistently display +91 prefix
export const formatPhoneNumber = (phone) => {
  if (!phone) return '—';
  const digits = String(phone).replace(/\D/g, '');
  const core = digits.length > 10 ? digits.slice(-10) : digits;
  if (core.length === 10) {
    return `+91 ${core}`;
  }
  const str = String(phone).trim();
  return str.startsWith('+91') ? str : `+91 ${str}`;
};

export const getPureDigits = (phone) => {
  if (!phone) return '';
  let str = String(phone).trim();
  // Strip out any country code prefix (+91 or 91 with spaces/dashes)
  if (str.startsWith('+91')) {
    str = str.slice(3).trim();
  }
  const digits = str.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
};

