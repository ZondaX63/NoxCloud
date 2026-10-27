/** Days past due for an open balance; 0 when not overdue, paid or cancelled. */
export function overdueDays(dueDate: string | null | undefined, remaining: number, status: string, now = new Date()): number {
  if (!dueDate || remaining <= 0.004 || status === "cancelled" || status === "draft") return 0;
  const due = new Date(dueDate);
  const diff = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(due.getFullYear(), due.getMonth(), due.getDate())) / 86400000);
  return diff > 0 ? diff : 0;
}
