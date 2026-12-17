import { Plugin } from "@opencode/plugin/tui"
import { buildTerminalTitle, encodeTerminalTitle, extractSessionID, extractUsableTitleBody, statusIcon, uniqueStatuses, updateSessionStatus, type OpencodeEvent, type SessionStatusState, type StatusKind } from "./status-core"

const BUSY_FRAMES = ["🔸", "🔶"]

export default Plugin.define({
  id: "opencode-status-plugin",
  setup(context) {
    const fallbackTitleBody = extractUsableTitleBody(process.title)
    const sessions = new Map<string, SessionStatusState>()
    let activeSessionID: string | null = null
    let lastAppliedTitle: string | null = null
    let eventQueue: Promise<void> = Promise.resolve()
    let busyFrameIndex = 0
    let busyAnimationTimer: ReturnType<typeof setInterval> | null = null
    const timeouts = new Set<ReturnType<typeof setTimeout>>()

    function sessionState(sessionID: string): SessionStatusState {
      let state = sessions.get(sessionID)
      if (!state) {
        state = {
          baseStatus: context.data.session.status(sessionID) === "running" ? "busy" : "idle",
          transientStatus: null,
          titleBody: context.data.session.get(sessionID)?.title?.trim() || null,
        }
        sessions.set(sessionID, state)
      }
      return state
    }

    function later(callback: () => void, delay: number): void {
      const timer = setTimeout(() => {
        timeouts.delete(timer)
        callback()
      }, delay)
      timeouts.add(timer)
    }

    function stopBusyAnimation(): void {
      if (busyAnimationTimer) {
        clearInterval(busyAnimationTimer)
        busyAnimationTimer = null
      }
      busyFrameIndex = 0
    }

    function applyTitle(): void {
      const state = activeSessionID ? sessionState(activeSessionID) : undefined
      const titleBody = state?.titleBody ?? fallbackTitleBody
      if (!titleBody) return

      const tabs = context.ui.tabs.list()
      const visibleTabs = [
        ...tabs.filter((tab) => tab.active),
        ...tabs.filter((tab) => !tab.active && (tab.unread || tab.attention)),
      ]
      const visibleSessionIDs = visibleTabs.map((tab) => tab.sessionID)
      if (activeSessionID && !visibleSessionIDs.includes(activeSessionID)) {
        visibleSessionIDs.unshift(activeSessionID)
      }
      if (visibleSessionIDs.length === 0) visibleSessionIDs.push("")

      function tabStatus(sessionID: string): StatusKind {
        if (!sessionID) return "idle"
        const tab = tabs.find((item) => item.sessionID === sessionID)
        const session = sessionState(sessionID)
        if (session.transientStatus) return session.transientStatus
        if (tab?.attention) {
          if (context.data.session.form.list(sessionID, context.location)?.length) return "question"
          return "permission"
        }
        if (tab?.unread === "error" || session.baseStatus === "error") return "error"
        if (tab) return tab.busy ? "busy" : "idle"
        if (session.baseStatus === "busy") return "busy"
        return "idle"
      }

      const statuses = uniqueStatuses(visibleSessionIDs.map(tabStatus))
      if (statuses.includes("busy")) {
        if (!busyAnimationTimer) {
          busyAnimationTimer = setInterval(() => {
            busyFrameIndex = (busyFrameIndex + 1) % BUSY_FRAMES.length
            applyTitle()
          }, 250)
        }
      } else {
        stopBusyAnimation()
      }

      const icons = statuses
        .map((status) => (status === "busy" ? (BUSY_FRAMES[busyFrameIndex] ?? BUSY_FRAMES[0]) : statusIcon(status)))
        .join("")
      const title = buildTerminalTitle(state?.transientStatus ?? state?.baseStatus ?? "idle", titleBody, icons)
      if (title === lastAppliedTitle) return

      lastAppliedTitle = title
      process.title = title
      process.stdout.write(encodeTerminalTitle(title))
    }

    function scheduleReapply(): void {
      for (const delay of [0, 150]) {
        later(() => {
          applyTitle()
        }, delay)
      }
    }

    function handleEvent(event: OpencodeEvent): void {
      const sessionID = extractSessionID(event)
      if (!sessionID) return

      eventQueue = eventQueue.then(async () => {
        sessions.set(sessionID, updateSessionStatus(sessionState(sessionID), event))

        applyTitle()
        scheduleReapply()
      })
    }

    const stopListening = context.data.listen(({ details }) => handleEvent(details))
    const removeSlot = context.ui.slot({
      append: "app",
      render: () => {
        const activeTab = context.ui.tabs.list().find((tab) => tab.active)
        const route = context.ui.router.current()
        const nextSessionID = activeTab?.sessionID ?? (route.type === "session" ? route.sessionID : null)
        activeSessionID = nextSessionID
        applyTitle()
        return null
      },
    })

    return () => {
      stopListening()
      removeSlot()
      stopBusyAnimation()
      for (const timer of timeouts) clearTimeout(timer)
      timeouts.clear()
      sessions.clear()
    }
  },
})
