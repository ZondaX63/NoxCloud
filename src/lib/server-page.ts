import { useEffect, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

/** Page/size state for server-side pagination; resets to page 1 when filters or sort change. */
export function useServerPage(resetKey: unknown, initialSize = 25) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(initialSize);
  const key = JSON.stringify(resetKey);
  useEffect(() => setPage(1), [key, size]);
  const from = (page - 1) * size;
  return { page, size, setPage, setSize, from, to: from + size - 1 };
}

export const serverPageQuery = { placeholderData: keepPreviousData } as const;

export function pagerProps(p: ReturnType<typeof useServerPage>, total: number) {
  return { page: p.page, size: p.size, setPage: p.setPage, setSize: p.setSize, total, pages: Math.max(1, Math.ceil(total / p.size)) };
}
