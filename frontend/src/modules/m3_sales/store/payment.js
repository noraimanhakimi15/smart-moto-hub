export const BANKS = ['Maybank2u', 'CIMB Clicks', 'Bank Islam', 'RHB Now', 'Public Bank', 'BSN'];

export function paymentDeadline(order) {
  const utc = String(order.created_at).slice(0, 19).replace(' ', 'T');
  return Date.parse(utc + 'Z') + 180000;
}

export function cartSignature(items) {
  return JSON.stringify(items.map(item => [item.key, item.quantity]));
}
