/** Kelime sırasından bağımsız arama: sorgudaki her kelime metinde geçmeli. */
export function tokens(q: string): string[] {
  return q.trim().toLocaleLowerCase("tr-TR").split(/\s+/).filter(Boolean);
}
export function matchesAll(text: string, q: string): boolean {
  const t = text.toLocaleLowerCase("tr-TR");
  return tokens(q).every((k) => t.includes(k));
}
