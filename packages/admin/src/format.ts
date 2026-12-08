export function formatCount(value: number): string {
  return value.toLocaleString();
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString();
}
