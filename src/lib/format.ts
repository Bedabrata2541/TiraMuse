const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
})

export function formatINR(value: number): string {
  return inr.format(Math.round(value))
}

export function formatDelta(value: number): string {
  return value > 0 ? `+${formatINR(value)}` : ''
}
