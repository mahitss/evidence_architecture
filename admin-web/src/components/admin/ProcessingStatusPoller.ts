import { useCallback, useEffect, useRef, useState } from 'react';
import type { EvidenceMetadata } from '../../lib/schemas';

export const DEFAULT_POLL_INTERVAL_MS = 3_000;
export const DEFAULT_POLL_TIMEOUT_MS = 60_000;

export interface ProcessingPollerOptions {
  evidenceItems: ReadonlyArray<Pick<EvidenceMetadata, 'id' | 'processing_status'>>;
  onPoll: () => Promise<unknown> | void;
  intervalMs?: number;
  timeoutMs?: number;
  enabled?: boolean;
}

export interface ProcessingPollerState {
  isPolling: boolean;
  pendingCount: number;
  failedCount: number;
  timedOut: boolean;
  elapsedMs: number;
  manualRefresh: () => void;
}

export function hasInFlightEvidence(
  items: ReadonlyArray<Pick<EvidenceMetadata, 'processing_status'>>,
): boolean {
  return items.some(
    (item) =>
      item.processing_status === 'PENDING' || item.processing_status === 'PROCESSING',
  );
}

/**
 * Polls GET /api/v1/admin/cases/{id} every 3 seconds while any evidence item is
 * PENDING or PROCESSING. Automatically stops once all items reach COMPLETED or FAILED,
 * or after 60 seconds (surfacing a "taking longer than expected" state with manual refresh).
 */
export function useProcessingStatusPoller({
  evidenceItems,
  onPoll,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
  timeoutMs = DEFAULT_POLL_TIMEOUT_MS,
  enabled = true,
}: ProcessingPollerOptions): ProcessingPollerState {
  const pendingCount = evidenceItems.filter(
    (item) =>
      item.processing_status === 'PENDING' || item.processing_status === 'PROCESSING',
  ).length;
  const failedCount = evidenceItems.filter(
    (item) => item.processing_status === 'FAILED',
  ).length;
  const needsPolling = enabled && pendingCount > 0;

  const [timedOut, setTimedOut] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);

  const onPollRef = useRef(onPoll);
  onPollRef.current = onPoll;

  useEffect(() => {
    if (!needsPolling) {
      setTimedOut(false);
      setElapsedMs(0);
      return;
    }

    setTimedOut(false);
    setElapsedMs(0);

    const startedAt = Date.now();
    let active = true;

    const timer = window.setInterval(() => {
      if (!active) return;
      const elapsed = Date.now() - startedAt;
      setElapsedMs(elapsed);

      if (elapsed >= timeoutMs) {
        setTimedOut(true);
        window.clearInterval(timer);
        return;
      }

      void onPollRef.current();
    }, intervalMs);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [needsPolling, intervalMs, timeoutMs, cycleKey]);

  const manualRefresh = useCallback(() => {
    setTimedOut(false);
    setElapsedMs(0);
    setCycleKey((prev) => prev + 1);
    void onPollRef.current();
  }, []);

  return {
    isPolling: needsPolling && !timedOut,
    pendingCount,
    failedCount,
    timedOut,
    elapsedMs,
    manualRefresh,
  };
}
