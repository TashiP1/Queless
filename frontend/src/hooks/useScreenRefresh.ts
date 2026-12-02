import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ApiError } from '../services/api';

export type RefreshJob = {
  key: string;
  token?: string;
  interval?: number;
  maxAge?: number;
  load: (signal: AbortSignal) => Promise<void>;
};

export function useScreenRefresh(jobs: RefreshJob[], onSessionExpired: (token: string) => void) {
  const lastFetched = useRef(new Map<string, number>());
  const [failures, setFailures] = useState<Set<string>>(new Set());
  const refreshCurrent = useRef<() => Promise<void>>(async () => {});
  const invalidateCurrent = useRef<(key: string) => void>(() => {});
  const refresh = useCallback(() => refreshCurrent.current(), []);
  const invalidate = useCallback((key: string) => invalidateCurrent.current(key), []);

  useEffect(() => {
    let foreground = AppState.currentState !== 'inactive' && AppState.currentState !== 'background';
    let disposed = false;
    const tasks = jobs.map(job => ({
      job, controller: undefined as AbortController | undefined,
      timer: undefined as ReturnType<typeof setTimeout> | undefined,
    }));
    setFailures(previous => new Set(jobs.filter(job => previous.has(job.key)).map(job => job.key)));

    function stop(task: typeof tasks[number]) {
      clearTimeout(task.timer);
      task.controller?.abort();
      task.controller = undefined;
    }

    async function run(task: typeof tasks[number], force = false) {
      if (disposed || !foreground) return;
      const { job } = task;
      if (task.controller && !force) return;
      stop(task);
      const age = Date.now() - (lastFetched.current.get(job.key) ?? 0);
      if (!force && job.maxAge && age < job.maxAge) {
        if (job.interval) task.timer = setTimeout(() => void run(task), Math.max(0, job.interval - age));
        return;
      }

      const controller = new AbortController();
      task.controller = controller;
      try {
        await job.load(controller.signal);
        if (controller.signal.aborted) return;
        if (job.maxAge) lastFetched.current.set(job.key, Date.now());
        setFailures(previous => {
          if (!previous.has(job.key)) return previous;
          const next = new Set(previous);
          next.delete(job.key);
          return next;
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (job.token && error instanceof ApiError && error.status === 401) {
          onSessionExpired(job.token);
        } else {
          setFailures(previous => previous.has(job.key) ? previous : new Set([...previous, job.key]));
        }
      } finally {
        if (task.controller === controller) {
          task.controller = undefined;
          if (job.interval && foreground && !disposed) task.timer = setTimeout(() => void run(task), job.interval);
        }
      }
    }

    const runAll = async (force = false) => { await Promise.all(tasks.map(task => run(task, force))); };
    refreshCurrent.current = () => runAll(true);
    invalidateCurrent.current = key => {
      lastFetched.current.delete(key);
      for (const task of tasks) {
        if (task.job.key === key) stop(task);
      }
    };
    void runAll();
    const subscription = AppState.addEventListener('change', state => {
      foreground = state === 'active';
      if (foreground) void runAll();
      else tasks.forEach(stop);
    });
    return () => {
      disposed = true;
      tasks.forEach(stop);
      subscription.remove();
    };
  }, [jobs, onSessionExpired]);

  return { connected: jobs.every(job => !failures.has(job.key)), refresh, invalidate };
}
