"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export function useListPage() {
  const params = useSearchParams();
  const [page, setPage] = useState(() => {
    const value = Number(params.get("page"));
    return Number.isInteger(value) && value > 0 && value <= 21474836 ? value : 1;
  });
  const [pageSize, setPageSize] = useState(() => {
    const value = Number(params.get("pageSize"));
    return [15, 30, 50, 100].includes(value) ? value : 15;
  });
  return { params, page, setPage, pageSize, setPageSize };
}

// Replace the list entry so browser Back from a detail restores the last page.
export function useListUrl(page: number, pageSize: number, filters: Record<string, string> = {}) {
  const params = new URLSearchParams(useSearchParams().toString());
  params.set("page", String(page));
  if (pageSize === 15) params.delete("pageSize");
  else params.set("pageSize", String(pageSize));
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const query = params.toString();
  useEffect(() => {
    if (window.location.search !== "?" + query) {
      window.history.replaceState(null, "", window.location.pathname + "?" + query + window.location.hash);
    }
  }, [query]);
  return query;
}

export function useListReturn(fallback: string) {
  const params = useSearchParams();
  const query = params.get("list");
  const path = params.get("from") === "applications" ? "/admin/applications" : fallback;
  return query ? path + "?" + new URLSearchParams(query).toString() : fallback;
}
