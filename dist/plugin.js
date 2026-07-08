// @bun
// src/status-core.ts
var STATUS_ICONS = {
  busy: "\uD83C\uDFC3\u200D\u2642\uFE0F",
  idle: "\uD83D\uDFE2",
  error: "\uD83D\uDD34"
};
function statusIcon(status) {
  return STATUS_ICONS[status];
}
var IDLE_EVENTS = new Set(["session.idle", "session.compacted"]);
function unwrapEvent(event) {
  if (!event) {
    return null;
  }
  if (event.event) {
    return event.event;
  }
  return event;
}
function statusFromSessionStatus(sessionStatusType) {
  if (sessionStatusType === "idle") {
    return "idle";
  }
  if (sessionStatusType === "busy" || sessionStatusType === "retry") {
    return "busy";
  }
  return null;
}
function eventTypeToStatusKind(eventType) {
  if (!eventType || eventType === "server.connected") {
    return null;
  }
  if (eventType.endsWith(".error")) {
    return "error";
  }
  if (IDLE_EVENTS.has(eventType)) {
    return "idle";
  }
  return null;
}
function eventToStatusKind(event) {
  const normalized = unwrapEvent(event);
  if (!normalized) {
    return null;
  }
  if (normalized.type === "session.status") {
    const statusKind = statusFromSessionStatus(normalized.properties?.status?.type);
    if (statusKind) {
      return statusKind;
    }
  }
  return eventTypeToStatusKind(normalized.type);
}
function extractProcessTitleBody(currentTitle) {
  const pipeIndex = currentTitle.indexOf("|");
  if (pipeIndex === -1) {
    return currentTitle.trim();
  }
  return currentTitle.slice(pipeIndex + 1).trim();
}
function stripStatusPrefix(currentTitle) {
  const title = currentTitle.trim();
  for (const icon of Object.values(STATUS_ICONS)) {
    if (title === icon) {
      return "";
    }
    if (title.startsWith(`${icon} `)) {
      return title.slice(icon.length + 1).trim();
    }
  }
  return title;
}
function isGenericShellTitle(title) {
  const normalized = title.trim().toLowerCase();
  return normalized.length === 0 || normalized === "opencode" || normalized === "open code" || normalized.startsWith("command prompt") || normalized.startsWith("windows powershell") || normalized.startsWith("powershell");
}
function extractUsableTitleBody(currentTitle) {
  const withoutStatus = stripStatusPrefix(currentTitle);
  const body = extractProcessTitleBody(withoutStatus);
  if (isGenericShellTitle(body)) {
    return null;
  }
  return body;
}
function buildTerminalTitle(status, titleBody) {
  return titleBody ? `${statusIcon(status)} ${titleBody}` : statusIcon(status);
}
function encodeTerminalTitle(title) {
  return `\x1B]0;${title}\x07`;
}
function extractSessionTitle(event) {
  const normalized = unwrapEvent(event);
  if (!normalized) {
    return null;
  }
  if (normalized.type === "session.created" || normalized.type === "session.updated" || normalized.type === "session.deleted") {
    return normalized.properties?.info?.title?.trim() ?? null;
  }
  return null;
}

// src/plugin.ts
var titleBody = extractUsableTitleBody(process.title);
var currentStatus = "idle";
var lastAppliedTitle = null;
var eventQueue = Promise.resolve();
async function applyTitle(_client, _reason) {
  if (!titleBody) {
    return;
  }
  const title = buildTerminalTitle(currentStatus, titleBody);
  if (title === lastAppliedTitle) {
    return;
  }
  lastAppliedTitle = title;
  process.title = title;
  process.stdout.write(encodeTerminalTitle(title));
}
async function refreshTitleBodyFromProcessTitle(_client, _reason) {
  const processTitleBody = extractUsableTitleBody(process.title);
  if (processTitleBody) {
    titleBody = processTitleBody;
  }
}
function scheduleReapply(client, reason) {
  setTimeout(() => {
    refreshTitleBodyFromProcessTitle(client, `${reason}:timeout-0`).then(() => applyTitle(client, `${reason}:timeout-0`));
  }, 0);
  setTimeout(() => {
    refreshTitleBodyFromProcessTitle(client, `${reason}:timeout-150`).then(() => applyTitle(client, `${reason}:timeout-150`));
  }, 150);
}
async function statusPlugin({ client }) {
  for (const delay of [0, 150, 500, 1000, 2000]) {
    setTimeout(() => {
      refreshTitleBodyFromProcessTitle(client, `startup:${delay}`).then(() => applyTitle(client, `startup:${delay}`));
    }, delay);
  }
  return {
    event: async ({ event }) => {
      eventQueue = eventQueue.then(async () => {
        await refreshTitleBodyFromProcessTitle(client, `event:${event?.type ?? "unknown"}`);
        const sessionTitle = extractSessionTitle(event);
        if (sessionTitle) {
          titleBody = sessionTitle;
        }
        const status = eventToStatusKind(event);
        if (status) {
          currentStatus = status;
        }
        await applyTitle(client, `event:${event?.type ?? "unknown"}`);
        scheduleReapply(client, `event:${event?.type ?? "unknown"}`);
      });
      await eventQueue;
    }
  };
}
export {
  statusPlugin,
  statusPlugin as default
};
