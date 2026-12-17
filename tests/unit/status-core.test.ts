import { describe, expect, test } from "bun:test"
import { buildProcessTitle, buildStatusTitle, buildTerminalTitle, encodeTerminalTitle, eventToStatusKind, eventTypeToStatusKind, extractProcessTitleBody, extractSessionID, extractSessionTitle, extractUsableTitleBody, isGenericShellTitle, isTransientStatus, pickMostRecentSessionTitle, sessionTabStatus, shouldShowSessionTab, stripStatusPrefix, toolNameToStatusKind, uniqueStatuses, updateSessionStatus } from "../../src/status-core"

describe("status-core", () => {
  test("ignores server connected", () => {
    expect(eventTypeToStatusKind("server.connected")).toBeNull()
  })

  test("maps idle events to green", () => {
    expect(eventTypeToStatusKind("session.idle")).toBe("idle")
    expect(eventTypeToStatusKind("session.compacted")).toBe("idle")
  })

  test("maps permission requests to warning", () => {
    expect(eventTypeToStatusKind("permission.asked")).toBe("permission")
    expect(isTransientStatus("permission")).toBe(true)
  })

  test("maps error events to red", () => {
    expect(eventTypeToStatusKind("session.error")).toBe("error")
    expect(eventTypeToStatusKind("tool.execute.error")).toBe("error")
  })

  test("maps active events to running", () => {
    expect(eventToStatusKind({ type: "session.status", properties: { status: { type: "busy" } } })).toBe("busy")
    expect(eventTypeToStatusKind("message.updated")).toBeNull()
  })

  test("maps session status payloads", () => {
    expect(eventToStatusKind({ type: "session.status", properties: { status: { type: "idle" } } })).toBe("idle")
    expect(eventToStatusKind({ type: "session.status", properties: { status: { type: "retry" } } })).toBe("busy")
    expect(eventToStatusKind({ type: "session.status", data: { status: { type: "busy" } } })).toBe("busy")
    expect(eventToStatusKind({ type: "session.execution.started" })).toBe("busy")
    expect(eventToStatusKind({ type: "session.execution.succeeded" })).toBe("idle")
    expect(eventToStatusKind({ type: "session.execution.failed" })).toBe("error")
    expect(eventToStatusKind({ type: "form.created" })).toBe("question")
  })

  test("builds cmd title text", () => {
    expect(buildStatusTitle("busy")).toBe("🏃‍♂️ opencode")
    expect(buildStatusTitle("idle", "status")).toBe("🟢 status")
    expect(buildStatusTitle("permission", "status")).toBe("⚠️ status")
    expect(buildStatusTitle("question", "status")).toBe("❓ status")
    expect(buildStatusTitle("busy", "opencode", "🔸")).toBe("🔸 opencode")
  })

  test("preserves suffix after pipe in process title", () => {
    expect(buildProcessTitle("busy", "OC | Code review: fix 1.2 mark")).toBe("🏃‍♂️ | Code review: fix 1.2 mark")
    expect(buildProcessTitle("idle", "opencode")).toBe("🟢 opencode")
  })

  test("extracts process title body", () => {
    expect(extractProcessTitleBody("OC | Code review: fix 1.2 mark")).toBe("Code review: fix 1.2 mark")
    expect(extractProcessTitleBody("opencode")).toBe("opencode")
  })

  test("strips status prefix", () => {
    expect(stripStatusPrefix("🟢 Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(stripStatusPrefix("🏃‍♂️ OC | Plugin development kickoff")).toBe("OC | Plugin development kickoff")
    expect(stripStatusPrefix("⚠️ Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(stripStatusPrefix("❓ Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(stripStatusPrefix("🔸 Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(stripStatusPrefix("🔶 🔸 Plugin development kickoff")).toBe("Plugin development kickoff")
  })

  test("detects generic shell titles", () => {
    expect(isGenericShellTitle("Command Prompt - opencode")).toBe(true)
    expect(isGenericShellTitle("Windows PowerShell")).toBe(true)
    expect(isGenericShellTitle("Plugin development kickoff")).toBe(false)
  })

  test("extracts only usable title bodies", () => {
    expect(extractUsableTitleBody("OC | Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(extractUsableTitleBody("🟢 Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(extractUsableTitleBody("🔶 🔸 Plugin development kickoff")).toBe("Plugin development kickoff")
    expect(extractUsableTitleBody("Command Prompt - opencode")).toBeNull()
  })

  test("builds terminal title and escape sequence", () => {
    expect(buildTerminalTitle("idle", "Code review: fix 1.2 mark")).toBe("🟢 Code review: fix 1.2 mark")
    expect(buildTerminalTitle("busy", "Code review: fix 1.2 mark", "🔶")).toBe("🔶 Code review: fix 1.2 mark")
    expect(buildTerminalTitle("idle", "Session A", "🟢❓🔴")).toBe("🟢❓🔴 Session A")
    expect(buildTerminalTitle("question", "Need approval")).toBe("❓ Need approval")
    expect(encodeTerminalTitle("🟢 Code review: fix 1.2 mark")).toBe("\u001b]0;🟢 Code review: fix 1.2 mark\u0007")
  })

  test("maps question tool executions", () => {
    expect(toolNameToStatusKind("question")).toBe("question")
    expect(toolNameToStatusKind("bash")).toBeNull()
    expect(isTransientStatus("question")).toBe(true)
    expect(isTransientStatus("busy")).toBe(false)
  })

  test("extracts session title from session events", () => {
    expect(extractSessionTitle({ type: "session.created", properties: { info: { title: "Plugin development kick" } } })).toBe("Plugin development kick")
    expect(extractSessionTitle({ type: "session.updated", properties: { info: { title: "  Plugin development kick  " } } })).toBe("Plugin development kick")
    expect(extractSessionTitle({ type: "session.idle", properties: { sessionID: "abc" } })).toBeNull()
    expect(extractSessionTitle({ type: "session.created", data: { sessionID: "abc", title: "V2 title" } })).toBe("V2 title")
    expect(extractSessionTitle({ type: "session.renamed", data: { sessionID: "abc", title: "Renamed" } })).toBe("Renamed")
  })

  test("extracts session id from events", () => {
    expect(extractSessionID({ type: "session.idle", properties: { sessionID: "abc" } })).toBe("abc")
    expect(extractSessionID({ type: "session.created", properties: { info: { sessionID: "def", title: "Hello" } } })).toBe("def")
    expect(extractSessionID({ type: "message.updated", properties: { info: { title: "Hello" } } })).toBeNull()
    expect(extractSessionID({ type: "session.idle", data: { sessionID: "v2-abc" } })).toBe("v2-abc")
  })

  test("keeps statuses isolated per session and clears transient prompts", () => {
    const initial = { baseStatus: "idle" as const, transientStatus: null, titleBody: null }
    const first = updateSessionStatus(initial, { type: "session.status", data: { sessionID: "first", status: { type: "busy" } } })
    const second = updateSessionStatus(initial, { type: "session.status", data: { sessionID: "second", status: { type: "idle" } } })
    const waiting = updateSessionStatus(first, { type: "form.created", data: { sessionID: "first" } })
    const answered = updateSessionStatus(waiting, { type: "form.replied", data: { sessionID: "first" } })

    expect(first.baseStatus).toBe("busy")
    expect(second.baseStatus).toBe("idle")
    expect(waiting.transientStatus).toBe("question")
    expect(answered.transientStatus).toBeNull()
  })

  test("deduplicates visible tab statuses but preserves their order", () => {
    expect(uniqueStatuses(["idle", "idle", "permission", "question", "permission", "error"])).toEqual([
      "idle",
      "permission",
      "question",
      "error",
    ])
  })

  test("shows busy tabs even without unread or attention flags", () => {
    const busy = { baseStatus: "busy" as const, transientStatus: null, titleBody: null }
    const tab = { active: false, busy: false, attention: false }

    expect(shouldShowSessionTab(tab, busy)).toBe(true)
    expect(sessionTabStatus(busy, tab)).toBe("busy")
    expect(shouldShowSessionTab({ ...tab, busy: true }, { ...busy, baseStatus: "idle" })).toBe(true)
    expect(sessionTabStatus({ ...busy, baseStatus: "idle" }, { ...tab, busy: true })).toBe("busy")
  })

  test("removes idle status when its tab is no longer unread", () => {
    const idle = { baseStatus: "idle" as const, transientStatus: null, titleBody: null }

    expect(shouldShowSessionTab({ busy: false, attention: false, unread: "activity" }, idle)).toBe(true)
    expect(shouldShowSessionTab({ busy: false, attention: false }, idle)).toBe(false)
    expect(shouldShowSessionTab({ busy: true, attention: false }, idle)).toBe(true)
  })

  test("picks most recent session title for directory", () => {
    expect(
      pickMostRecentSessionTitle(
        [
          { directory: "C:/work", title: "Old", time: { updated: 1 } },
          { directory: "C:/work", title: "New", time: { updated: 2 } },
          { directory: "C:/other", title: "Other", time: { updated: 999 } },
        ],
        "C:/work",
      ),
    ).toBe("New")

    expect(pickMostRecentSessionTitle([{ directory: "C:/other", title: "Other", time: { updated: 1 } }], "C:/work")).toBeNull()
  })
})
