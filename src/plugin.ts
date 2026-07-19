import { buildTerminalTitle, encodeTerminalTitle, eventToStatusKind, extractSessionTitle, extractUsableTitleBody, isTransientStatus, toolNameToStatusKind, type StatusKind } from "./status-core"

let titleBody = extractUsableTitleBody(process.title)
let baseStatus: StatusKind = "idle"
let transientStatus: StatusKind | null = null
let lastAppliedTitle: string | null = null
let eventQueue: Promise<void> = Promise.resolve()
let busyFrameIndex = 0
let busyAnimationTimer: ReturnType<typeof setInterval> | null = null

const BUSY_FRAMES = ["🔸", "🔶"]

function currentBusyFrame(): string {
  return BUSY_FRAMES[busyFrameIndex % BUSY_FRAMES.length] ?? BUSY_FRAMES[0] ?? "🏃‍♂️"
}

function currentStatus(): StatusKind {
  return transientStatus ?? baseStatus
}

function stopBusyAnimation(): void {
  if (busyAnimationTimer) {
    clearInterval(busyAnimationTimer)
    busyAnimationTimer = null
  }

  busyFrameIndex = 0
}

function startBusyAnimation(client: any): void {
  if (busyAnimationTimer || !titleBody) {
    return
  }

  busyAnimationTimer = setInterval(() => {
    busyFrameIndex = (busyFrameIndex + 1) % BUSY_FRAMES.length
    void applyTitle(client, "busy-animation")
  }, 250)
}

function syncBusyAnimation(client: any): void {
  if (currentStatus() === "busy") {
    startBusyAnimation(client)
    return
  }

  stopBusyAnimation()
}

function enqueueUpdate(update: () => Promise<void>): Promise<void> {
  eventQueue = eventQueue.then(update)
  return eventQueue
}

async function applyTitle(_client: any, _reason: string): Promise<void> {
  if (!titleBody) {
    return
  }

  const status = currentStatus()

  syncBusyAnimation(_client)

  const title = buildTerminalTitle(status, titleBody, status === "busy" ? currentBusyFrame() : undefined)
  if (title === lastAppliedTitle) {
    return
  }

  lastAppliedTitle = title
  process.title = title
  process.stdout.write(encodeTerminalTitle(title))
}

async function refreshTitleBodyFromProcessTitle(_client: any, _reason: string): Promise<void> {
  const processTitleBody = extractUsableTitleBody(process.title)
  if (processTitleBody) {
    titleBody = processTitleBody
  }
}

function scheduleReapply(client: any, reason: string): void {
  setTimeout(() => {
    void refreshTitleBodyFromProcessTitle(client, `${reason}:timeout-0`).then(() => applyTitle(client, `${reason}:timeout-0`))
  }, 0)

  setTimeout(() => {
    void refreshTitleBodyFromProcessTitle(client, `${reason}:timeout-150`).then(() => applyTitle(client, `${reason}:timeout-150`))
  }, 150)
}

export default async function statusPlugin({ client }: { client: any, directory: string }) {
  syncBusyAnimation(client)

  for (const delay of [0, 150, 500, 1000, 2000]) {
    setTimeout(() => {
      void refreshTitleBodyFromProcessTitle(client, `startup:${delay}`).then(() => applyTitle(client, `startup:${delay}`))
    }, delay)
  }

  return {
    event: async ({ event }: { event?: { type?: string } }) => {
      await enqueueUpdate(async () => {
        await refreshTitleBodyFromProcessTitle(client, `event:${event?.type ?? "unknown"}`)

        const sessionTitle = extractSessionTitle(event)
        if (sessionTitle) {
          titleBody = sessionTitle
        }

        const status = eventToStatusKind(event)

        if (status) {
          if (isTransientStatus(status)) {
            transientStatus = status
          } else {
            baseStatus = status

            if (status === "error") {
              transientStatus = null
            }
          }
        }

        if (event?.type === "permission.replied" && transientStatus === "permission") {
          transientStatus = null
        }

        await applyTitle(client, `event:${event?.type ?? "unknown"}`)
        scheduleReapply(client, `event:${event?.type ?? "unknown"}`)
      })
    },
    "tool.execute.before": async (input: { tool?: string }) => {
      await enqueueUpdate(async () => {
        const status = toolNameToStatusKind(input.tool)

        if (!status) {
          return
        }

        transientStatus = status
        await refreshTitleBodyFromProcessTitle(client, `tool.execute.before:${input.tool}`)
        await applyTitle(client, `tool.execute.before:${input.tool}`)
      })
    },
    "tool.execute.after": async (input: { tool?: string }) => {
      await enqueueUpdate(async () => {
        const status = toolNameToStatusKind(input.tool)

        if (!status || transientStatus !== status) {
          return
        }

        transientStatus = null
        await refreshTitleBodyFromProcessTitle(client, `tool.execute.after:${input.tool}`)
        await applyTitle(client, `tool.execute.after:${input.tool}`)
      })
    },
  }
}

export { statusPlugin }
