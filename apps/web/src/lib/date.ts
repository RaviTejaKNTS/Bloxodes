export function monthYear(d = new Date()) {
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}
