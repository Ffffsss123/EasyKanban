export function formatHashtagLabel(label: string) {
  const trimmed = label.trim();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}
