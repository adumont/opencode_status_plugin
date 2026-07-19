export type StatusKind = "busy" | "idle" | "error" | "permission" | "question"

export type OpencodeEvent = {
  type?: string
  properties?: {
    info?: {
      sessionID?: string
      title?: string
    }
    sessionID?: string
    status?: {
      type?: string
    }
  }
  event?: OpencodeEvent
}

export type SessionInfo = {
  directory?: string
  title?: string
  time?: {
    updated?: number
    created?: number
  }
}

const STATUS_ICONS: Record<StatusKind, string> = {
  busy: "🏃‍♂️",
  idle: "🟢",
  error: "🔴",
  permission: "⚠️",
  question: "❓",
}

const EXTRA_STATUS_PREFIXES = ["🔸", "🔶"]
const TRANSIENT_STATUSES = new Set<StatusKind>(["permission", "question"])

export function statusIcon(status: StatusKind): string {
  return STATUS_ICONS[status]
}

const IDLE_EVENTS = new Set(["session.idle", "session.compacted"])

function unwrapEvent(event: OpencodeEvent | null | undefined): OpencodeEvent | null {
  if (!event) {
    return null
  }

  if (event.event) {
    return event.event
  }

  return event
}

function statusFromSessionStatus(sessionStatusType?: string): StatusKind | null {
  if (sessionStatusType === "idle") {
    return "idle"
  }

  if (sessionStatusType === "busy" || sessionStatusType === "retry") {
    return "busy"
  }

  return null
}

export function eventTypeToStatusKind(eventType?: string): StatusKind | null {
  if (!eventType || eventType === "server.connected") {
    return null
  }

  if (eventType === "permission.asked") {
    return "permission"
  }

  if (eventType.endsWith(".error")) {
    return "error"
  }

  if (IDLE_EVENTS.has(eventType)) {
    return "idle"
  }

  return null
}

export function eventToStatusKind(event: OpencodeEvent | null | undefined): StatusKind | null {
  const normalized = unwrapEvent(event)

  if (!normalized) {
    return null
  }

  if (normalized.type === "session.status") {
    const statusKind = statusFromSessionStatus(normalized.properties?.status?.type)

    if (statusKind) {
      return statusKind
    }
  }

  return eventTypeToStatusKind(normalized.type)
}

export function toolNameToStatusKind(toolName?: string): StatusKind | null {
  if (toolName === "question") {
    return "question"
  }

  return null
}

export function isTransientStatus(status: StatusKind): boolean {
  return TRANSIENT_STATUSES.has(status)
}

export function buildStatusTitle(status: StatusKind, label = "opencode", icon = statusIcon(status)): string {
  return `${icon} ${label}`
}

export function buildProcessTitle(status: StatusKind, currentTitle: string): string {
  const statusLabel = statusIcon(status)

  const pipeIndex = currentTitle.indexOf("|")
  if (pipeIndex === -1) {
    return `${statusLabel} ${currentTitle}`.trim()
  }

  const rest = currentTitle.slice(pipeIndex)
  return `${statusLabel} ${rest}`.trim()
}

export function extractProcessTitleBody(currentTitle: string): string {
  const pipeIndex = currentTitle.indexOf("|")

  if (pipeIndex === -1) {
    return currentTitle.trim()
  }

  return currentTitle.slice(pipeIndex + 1).trim()
}

export function stripStatusPrefix(currentTitle: string): string {
  let title = currentTitle.trim()
  const prefixes = [...Object.values(STATUS_ICONS), ...EXTRA_STATUS_PREFIXES]

  while (title.length > 0) {
    let stripped = false

    for (const icon of prefixes) {
      if (title === icon) {
        return ""
      }

      if (title.startsWith(`${icon} `)) {
        title = title.slice(icon.length + 1).trim()
        stripped = true
        break
      }
    }

    if (!stripped) {
      return title
    }
  }

  return ""
}

export function isGenericShellTitle(title: string): boolean {
  const normalized = title.trim().toLowerCase()

  return (
    normalized.length === 0 ||
    normalized === "opencode" ||
    normalized === "open code" ||
    normalized.startsWith("command prompt") ||
    normalized.startsWith("windows powershell") ||
    normalized.startsWith("powershell")
  )
}

export function extractUsableTitleBody(currentTitle: string): string | null {
  const withoutStatus = stripStatusPrefix(currentTitle)
  const body = extractProcessTitleBody(withoutStatus)

  if (isGenericShellTitle(body)) {
    return null
  }

  return body
}

export function buildTerminalTitle(status: StatusKind, titleBody: string, icon = statusIcon(status)): string {
  return titleBody ? `${icon} ${titleBody}` : icon
}

export function encodeTerminalTitle(title: string): string {
  return `\u001b]0;${title}\u0007`
}

export function extractSessionTitle(event: OpencodeEvent | null | undefined): string | null {
  const normalized = unwrapEvent(event)

  if (!normalized) {
    return null
  }

  if (normalized.type === "session.created" || normalized.type === "session.updated" || normalized.type === "session.deleted") {
    return normalized.properties?.info?.title?.trim() ?? null
  }

  return null
}

export function extractSessionID(event: OpencodeEvent | null | undefined): string | null {
  const normalized = unwrapEvent(event)

  if (!normalized) {
    return null
  }

  return normalized.properties?.sessionID ?? normalized.properties?.info?.sessionID ?? null
}

export function pickMostRecentSessionTitle(sessions: SessionInfo[], directory: string): string | null {
  const matchingSessions = sessions.filter((session) => {
    return session.directory === directory && typeof session.title === "string" && session.title.trim().length > 0
  })

  if (matchingSessions.length === 0) {
    return null
  }

  matchingSessions.sort((left, right) => {
    const leftTime = left.time?.updated ?? left.time?.created ?? 0
    const rightTime = right.time?.updated ?? right.time?.created ?? 0
    return rightTime - leftTime
  })

  return matchingSessions[0]?.title?.trim() ?? null
}
