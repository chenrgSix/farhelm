import { afterEach, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import TerminalPanel from "../src/components/TerminalPanel.vue";
import { api } from "../src/api/client";
import type { TerminalSession } from "../src/api/types";
const mocks = vi.hoisted(() => ({
  term: undefined as any,
  ws: undefined as any,
}));
vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    options: any;
    cols = 80;
    rows = 24;
    data: any;
    parser = { registerOscHandler() {} };
    constructor(options: any) {
      this.options = options;
      mocks.term = this;
    }
    loadAddon() {}
    open() {}
    reset() {}
    resize() {}
    focus() {}
    dispose() {}
    onData(fn: any) {
      this.data = fn;
    }
    onBinary() {}
    onResize() {}
    write(_data: any, done: any) {
      done?.();
    }
  },
}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function mountTerminal() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      static OPEN = 1;
      readyState = 1;
      bufferedAmount = 0;
      onopen: any;
      onmessage: any;
      onclose: any;
      send = vi.fn();
      close = vi.fn();
      constructor() {
        mocks.ws = this;
      }
    },
  );
  vi.spyOn(api, "request").mockResolvedValue({
    session_id: "session",
    ticket: "ticket",
  });
  const wrapper = mount(TerminalPanel, {
    props: { deviceId: "device", deviceName: "test" },
  });
  await flushPromises();
  const ws = mocks.ws;
  const receive = async (type: string, body = {}) => {
    ws.onmessage({ data: JSON.stringify({ v: 1, type, body }) });
    await flushPromises();
  };
  ws.onopen();
  return { wrapper, ws, receive };
}

it("shows a frequency warning before the terminal opens and keeps it visible after disconnect", async () => {
  const { wrapper, ws, receive } = await mountTerminal();
  try {
    const status = wrapper.get('[role="status"]');
    expect(status.text()).toBe("");
    const message = "你的账号在 1 分钟内频繁打开、关闭或断开终端。";
    await receive("terminal.activity_warning", { message });
    expect(status.text()).toBe(message);
    expect(ws.close).not.toHaveBeenCalled();
    await receive("terminal.ready", { backend: "agent" });
    expect(mocks.term.options.disableStdin).toBe(false);
    await receive("terminal.closed", {
      reason: "SSH_DISCONNECTED",
      audit_complete: false,
    });
    ws.onclose();
    await flushPromises();
    expect(status.text()).toBe(message);
    expect(wrapper.text()).toContain("连接已断开");
  } finally {
    wrapper.unmount();
  }
});

it("preserves the existing socket while reconnecting, blocks input and restores it only after resume", async () => {
  const { wrapper, ws, receive } = await mountTerminal();
  await receive("terminal.ready", { backend: "agent" });
  mocks.term.data("first");
  expect(ws.send).toHaveBeenCalled();
  ws.send.mockClear();
  await receive("terminal.reconnecting", { retry_until: Date.now() + 60000 });
  expect(wrapper.text()).toContain("正在自动重连");
  expect(wrapper.findAll("button").some((b) => b.text() === "重新连接")).toBe(
    false,
  );
  expect(mocks.term.options.disableStdin).toBe(true);
  mocks.term.data("discard");
  expect(ws.send).not.toHaveBeenCalled();
  expect(ws.close).not.toHaveBeenCalled();
  await receive("terminal.resumed");
  expect(mocks.ws).toBe(ws);
  expect(mocks.term.options.disableStdin).toBe(false);
  expect(wrapper.text()).toContain("已恢复原终端连接");
  ws.send.mockClear();
  mocks.term.data("next");
  expect(ws.send).toHaveBeenCalledOnce();
  await receive("terminal.reconnecting");
  ws.onclose();
  await flushPromises();
  expect(wrapper.text()).toContain("连接已断开");
  expect(wrapper.findAll("button").some((b) => b.text() === "重新连接")).toBe(
    true,
  );
  expect(mocks.term.options.disableStdin).toBe(true);
  wrapper.unmount();
});

const recording: TerminalSession = {
  id: "recorded",
  device_id: "device",
  actor_id: "owner",
  status: "OPEN",
  created_at: 1,
  ended_at: null,
  reason: null,
  audit_complete: 0,
  cols: 80,
  rows: 24,
  last_seq: 3,
};
const recordedOutput = (seq: number) => ({
  seq,
  at: 1,
  kind: "output",
  data: { data: "YQ==" },
});
function mountRecording(session = recording) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const wrapper = mount(TerminalPanel, {
    props: { deviceId: "device", deviceName: "test", recording: session },
  });
  const exportButton = () =>
    wrapper.findAll("button").find((button) => button.text() === "导出记录")!;
  return { wrapper, exportButton };
}

it("exports a complete snapshot and audits exactly its final sequence", async () => {
  const newerSession = { ...recording, last_seq: 4 };
  const lastPage = {
    session: newerSession,
    events: [recordedOutput(3), recordedOutput(4)],
    next: 4,
  };
  let deliverPage!: (page: typeof lastPage) => void;
  const remaining = new Promise<typeof lastPage>((resolve) => {
    deliverPage = resolve;
  });
  const request = vi
    .spyOn(api, "request")
    .mockResolvedValueOnce({
      session: newerSession,
      events: [recordedOutput(1), recordedOutput(2)],
      next: 2,
    })
    .mockReturnValueOnce(remaining)
    .mockResolvedValueOnce({ v: 1, ok: true });
  const { wrapper, exportButton } = mountRecording();
  try {
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith(
      "/terminal-sessions/recorded/recording?after=2",
    );
    expect(exportButton().element.disabled).toBe(true);
    deliverPage(lastPage);
    await flushPromises();
    expect(exportButton().element.disabled).toBe(false);

    const createObjectURL = vi.fn((_data: Blob) => "blob:complete-recording");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await exportButton().trigger("click");
    await flushPromises();
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    expect(request).toHaveBeenLastCalledWith(
      "/terminal-sessions/recorded/export",
      {
        method: "POST",
        body: { v: 1, last_seq: 3 },
      },
    );
    const blob = createObjectURL.mock.calls[0]![0];
    const file = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(JSON.parse(file)).toEqual({
      version: 1,
      session: recording,
      events: [1, 2, 3].map(recordedOutput),
    });
  } finally {
    vi.useRealTimers();
    wrapper.unmount();
  }
});

it("keeps export disabled if a later recording page fails", async () => {
  const request = vi
    .spyOn(api, "request")
    .mockResolvedValueOnce({
      session: recording,
      events: [recordedOutput(1)],
      next: 1,
    })
    .mockRejectedValueOnce(new Error("读取下一页失败"));
  const { wrapper, exportButton } = mountRecording({
    ...recording,
    last_seq: undefined,
  });
  try {
    await flushPromises();
    expect(wrapper.text()).toContain("读取下一页失败");
    expect(exportButton().element.disabled).toBe(true);
    await exportButton().trigger("click");
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    wrapper.unmount();
  }
});
