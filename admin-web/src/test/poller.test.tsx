import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useProcessingStatusPoller } from '../components/admin/ProcessingStatusPoller';
import type { EvidenceMetadata } from '../lib/schemas';

type PollerItem = Pick<EvidenceMetadata, 'id' | 'processing_status'>;

describe('ProcessingStatusPoller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls every 3s while PENDING/PROCESSING and stops when all items reach COMPLETED', () => {
    const onPoll = vi.fn();
    const initialItems: PollerItem[] = [
      { id: '1', processing_status: 'PENDING' },
    ];

    const { result, rerender } = renderHook(
      ({ items }: { items: PollerItem[] }) =>
        useProcessingStatusPoller({
          evidenceItems: items,
          onPoll,
          intervalMs: 3_000,
          timeoutMs: 60_000,
        }),
      { initialProps: { items: initialItems } },
    );

    expect(result.current.isPolling).toBe(true);
    expect(result.current.pendingCount).toBe(1);

    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(1);

    // Transition to PROCESSING -> still polls
    rerender({ items: [{ id: '1', processing_status: 'PROCESSING' }] });
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(2);

    // Transition to COMPLETED -> stops polling
    rerender({ items: [{ id: '1', processing_status: 'COMPLETED' }] });
    expect(result.current.isPolling).toBe(false);
    expect(result.current.pendingCount).toBe(0);

    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(2);
  });

  it('times out after 60s and resumes cleanly when manualRefresh is triggered', () => {
    const onPoll = vi.fn();
    const items: PollerItem[] = [{ id: '1', processing_status: 'PROCESSING' }];

    const { result } = renderHook(() =>
      useProcessingStatusPoller({
        evidenceItems: items,
        onPoll,
        intervalMs: 3_000,
        timeoutMs: 60_000,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(result.current.timedOut).toBe(true);
    expect(result.current.isPolling).toBe(false);

    const callsAtTimeout = onPoll.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(callsAtTimeout);

    act(() => {
      result.current.manualRefresh();
    });
    expect(result.current.timedOut).toBe(false);
    expect(result.current.isPolling).toBe(true);
    expect(onPoll).toHaveBeenCalledTimes(callsAtTimeout + 1);
  });

  it('stops polling and exposes failedCount when extraction transitions to FAILED', () => {
    const onPoll = vi.fn();
    const { result, rerender } = renderHook(
      ({ items }: { items: PollerItem[] }) =>
        useProcessingStatusPoller({
          evidenceItems: items,
          onPoll,
          intervalMs: 3_000,
          timeoutMs: 60_000,
        }),
      { initialProps: { items: [{ id: '1', processing_status: 'PROCESSING' as const }] as PollerItem[] } },
    );

    rerender({ items: [{ id: '1', processing_status: 'FAILED' }] });
    expect(result.current.isPolling).toBe(false);
    expect(result.current.failedCount).toBe(1);

    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(onPoll).not.toHaveBeenCalled();
  });
});
