"use client";

import { useMemo, useState } from "react";

export function useSort<T extends Record<string, unknown>>(rows: T[], initialKey: keyof T, initialDir: "asc" | "desc" = "asc") {
  const [key, setKey] = useState<keyof T>(initialKey);
  const [dir, setDir] = useState<"asc" | "desc">(initialDir);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
      return dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, key, dir]);

  function toggle(k: keyof T) {
    if (k === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setKey(k);
      setDir("asc");
    }
  }

  function arrow(k: keyof T) {
    return k === key ? (dir === "asc" ? " ▲" : " ▼") : "";
  }

  return { sorted, toggle, arrow };
}
