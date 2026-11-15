export function formatSourceDate(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return 'Date not provided'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(value))
}
