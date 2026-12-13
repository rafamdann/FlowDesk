import { addMonths, format, parseISO, startOfMonth } from 'date-fns'
import type { StreamlineBatch, StreamlinePlan, StreamlineVideo } from '../../store/streamlineStore'

export const monthKey = (d: Date) => format(startOfMonth(d), 'yyyy-MM-01')

/**
 * Which of a batch's four steps are done: the date, the content plan, the
 * editing plan, the videos. The batch cards and the client picker both count
 * with this, so they always agree.
 */
export function stepsDone(
  batch: StreamlineBatch | undefined,
  plan: StreamlinePlan | undefined,
  videos: StreamlineVideo[],
): boolean[] {
  const internal = videos.filter((v) => v.internalApprovedAt).length
  const external = videos.filter((v) => v.externalApprovedAt).length
  return [
    // The date is set and approved, in one step.
    !!batch?.recordingDate && !!batch?.recordingApprovedAt,
    // Built in the builder, or from before it (a loaded PDF, or an old link).
    !!plan?.pdfPath || !!plan?.imported || !!batch?.contentPlanUrl,
    !!batch?.editPlanUrl,
    // The last step is done when every video is approved, inside and by the client.
    videos.length > 0 && internal === videos.length && external === videos.length,
  ]
}

/** The months the Workflow page shows for a client: from its earliest batch (or this month) up to next month. */
export function clientMonths(clientId: string, batches: StreamlineBatch[], today = new Date()): Date[] {
  const thisMonth = startOfMonth(today)
  const earliest = batches
    .filter((b) => b.clientId === clientId)
    .reduce((min, b) => (b.month < min ? b.month : min), monthKey(thisMonth))
  const months: Date[] = []
  for (let m = parseISO(earliest); m <= addMonths(thisMonth, 1); m = addMonths(m, 1)) months.push(m)
  return months
}

export type ClientProgress =
  | { complete: true }
  | { complete: false; month: Date; half: 1 | 2; done: boolean[] }

/**
 * The client's first batch that isn't finished, in the page's order (a
 * month's first half, then its second, then the next month), with its steps.
 * When every one is finished, the client is complete.
 */
export function clientProgress(
  clientId: string,
  batches: StreamlineBatch[],
  plans: StreamlinePlan[],
  videos: StreamlineVideo[],
): ClientProgress {
  for (const month of clientMonths(clientId, batches)) {
    for (const half of [1, 2] as const) {
      const batch = batches.find((b) => b.clientId === clientId && b.month === monthKey(month) && b.half === half)
      const plan = batch ? plans.find((p) => p.batchId === batch.id) : undefined
      const done = stepsDone(batch, plan, batch ? videos.filter((v) => v.batchId === batch.id) : [])
      if (done.some((d) => !d)) return { complete: false, month, half, done }
    }
  }
  return { complete: true }
}
