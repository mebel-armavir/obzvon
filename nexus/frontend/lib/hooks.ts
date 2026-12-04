"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

/** Загрузка данных с API; refreshMs — автообновление (например, для выполняющихся миссий). */
export function useApi<T = any>(path: string | null, refreshMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      if (alive.current) {
        setData(d);
        setError(null);
      }
    } catch (e: any) {
      if (alive.current) setError(e.message);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    alive.current = true;
    setLoading(true);
    load();
    if (!refreshMs) return () => { alive.current = false; };
    const t = setInterval(load, refreshMs);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [load, refreshMs]);

  return { data, error, loading, reload: load, setData };
}

/** Выполнить действие с индикатором и сообщением об ошибке. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e: any) {
      setError(e.message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}
