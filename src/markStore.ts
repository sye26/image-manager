import { invoke } from "@tauri-apps/api/core";
import { desktop, type Mark } from "./library";
import { useRef, useState, useEffect } from "react";

export type Marks = Record<string, Mark>;
export function readLegacy(): Marks {
  return JSON.parse(localStorage.getItem("marks") || "{}");
}
export async function initialMarks() {
  const legacy = readLegacy();
  if (!desktop) return legacy;
  const marks = await invoke<Marks>("load_marks", { legacy });
  localStorage.removeItem("marks");
  return marks;
}
export function useMarks(initial: Marks, failed: (e: unknown) => void) {
  const [marks, setMarks] = useState(initial);
  const previous = useRef(initial);
  const pending = useRef(Promise.resolve());
  useEffect(() => {
    if (previous.current === marks) return;
    if (!desktop) {
      try {
        localStorage.setItem("marks", JSON.stringify(marks));
      } catch (e) {
        failed(e);
      }
      return;
    }
    // Serialise writes so a slower batch never overwrites a newer edit.
    pending.current = pending.current
      .catch(() => {})
      .then(async () => {
        const changes: Record<string, Mark | null> = {};
        for (const [key, m] of Object.entries(marks))
          if (previous.current[key] !== m) changes[key] = m;
        for (const key of Object.keys(previous.current))
          if (!marks[key]) changes[key] = null;
        if (Object.keys(changes).length)
          await invoke("save_marks", { changes });
        previous.current = marks;
      });
    void pending.current.catch(failed);
  }, [marks]);
  return { marks, setMarks, flush: () => pending.current };
}
export function relocate(marks: Marks, moves: [string, string][]) {
  const next = { ...marks };
  for (const [from, to] of moves)
    if (next[from] && !next[to]) {
      next[to] = next[from];
      delete next[from];
    }
  return next;
}
