export const PAGE_SIZES = [10, 25, 50, 100] as const;

export function pageSlice<T>(rows: T[], page: number, size: number) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages, total };
}
