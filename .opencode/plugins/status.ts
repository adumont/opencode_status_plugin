import { buildTerminalTitle, encodeTerminalTitle, eventToStatusKind, extractSessionID, extractSessionTitle, extractUsableTitleBody, pickMostRecentSessionTitle, type StatusKind } from "../../src/status-core"

let titleBody = extractUsableTitleBody(process.title)
let currentStatus: StatusKind = "idle"
let lastAppliedTitle: string | null = null
let eventQueue: Promise<void> = Promise.resolve()

async function applyTitle(client: any, reason: string): Promise<void> {
  if (!titleBody) {
    return
  }

  const title = buildTerminalTitle(currentStatus, titleBody)
  if (title === lastAppliedTitle) {
    return
  }

  lastAppliedTitle = title
  process.title = title
  process.stdout.write(encodeTerminalTitle(title))
}

async function refreshTitleBodyFromProcessTitle(client: any, reason: string): Promise<void> {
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

async function refreshSessionTitle(client: any, sessionID: string): Promise<string | null> {
  try {
    const result = await client.session.get({ path: { id: sessionID } })
    const title = result?.data?.title ?? result?.title ?? null

    if (typeof title !== "string") {
      return null
    }

    const trimmed = title.trim()
    return trimmed || null
  } catch {
    return null
  }
}

async function refreshRecentSessionTitle(client: any, directory: string): Promise<string | null> {
  try {
    const result = await client.session.list()
    const sessions = result?.data ?? result ?? []

    if (!Array.isArray(sessions)) {
      return null
    }

    return pickMostRecentSessionTitle(sessions, directory)
  } catch {
    return null
  }
}

function scheduleStartupBootstrap(client: any, directory: string): void {
  setTimeout(() => {
    void (async () => {
      await refreshTitleBodyFromProcessTitle(client, "startup:bootstrap")

      if (!titleBody) {
        const recentSessionTitle = await refreshRecentSessionTitle(client, directory)

        if (recentSessionTitle) {
          titleBody = recentSessionTitle
        }
      }

      await applyTitle(client, "startup:bootstrap")
    })()
  }, 0)
}

export default async function statusPlugin({ client, directory }: { client: any, directory: string }) {
  scheduleStartupBootstrap(client, directory)

  for (const delay of [0, 150, 500, 1000, 2000]) {
    setTimeout(() => {
      void refreshTitleBodyFromProcessTitle(client, `startup:${delay}`).then(() => applyTitle(client, `startup:${delay}`))
    }, delay)
  }

  return {
    event: async ({ event }: { event?: { type?: string } }) => {
      eventQueue = eventQueue.then(async () => {
        await refreshTitleBodyFromProcessTitle(client, `event:${event?.type ?? "unknown"}`)

        const sessionTitle = extractSessionTitle(event)
        if (sessionTitle) {
          titleBody = sessionTitle
        }

        const sessionID = extractSessionID(event)
        if (sessionID && !titleBody) {
          const fetchedTitle = await refreshSessionTitle(client, sessionID)

          if (fetchedTitle) {
            titleBody = fetchedTitle
          }
        }

        const status = eventToStatusKind(event)

        if (status) {
          currentStatus = status
        }

        await applyTitle(client, `event:${event?.type ?? "unknown"}`)
        scheduleReapply(client, `event:${event?.type ?? "unknown"}`)
      })

      await eventQueue
    },
  }
}
