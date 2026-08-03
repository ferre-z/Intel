import cron from "node-cron";
import type { Source } from "./store.js";

export function clampMinutes(m: number): number {
  return Math.min(60, Math.max(15, m));
}

export function cronForMinutes(m: number): string {
  return `*/${clampMinutes(m)} * * * *`;
}

export interface Scheduler {
  start(sources: Source[]): void;
  stop(): void;
  reschedule(sources: Source[]): void;
  nextRuns(): Map<string, Date>;
}

export function createScheduler(
  runSource: (s: Source) => Promise<void>,
  onError: (e: unknown) => void,
): Scheduler {
  const jobs = new Map<string, ReturnType<typeof cron.schedule>>();
  const nextRun = new Map<string, Date>();

  const schedule = (s: Source) => {
    jobs.get(s.id)?.stop();
    nextRun.delete(s.id);
    if (!s.enabled) return;
    const job = cron.schedule(
      cronForMinutes(s.scheduleMinutes),
      () => {
        runSource(s).catch(onError);
      },
    );
    // Best-effort next-run estimate: now + scheduleMinutes.
    nextRun.set(s.id, new Date(Date.now() + clampMinutes(s.scheduleMinutes) * 60_000));
    jobs.set(s.id, job);
  };

  return {
    start: (sources) => {
      for (const s of sources) schedule(s);
    },
    stop: () => {
      for (const j of jobs.values()) j.stop();
      jobs.clear();
      nextRun.clear();
    },
    reschedule: (sources) => {
      for (const s of sources) schedule(s);
    },
    nextRuns: () => new Map(nextRun),
  };
}
