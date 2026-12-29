import { afterEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ setWaiting: vi.fn(), cleanup: undefined as (() => void) | undefined }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: () => [null, hooks.setWaiting],
  useEffect: (effect: () => void | (() => void)) => { hooks.cleanup = effect() || undefined; },
}));

import ServiceWorkerNotice from "../../components/ServiceWorker";

class Worker extends EventTarget {
  constructor(public state: ServiceWorkerState) { super(); }
  change(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}
class Registration extends EventTarget {
  active: Worker | null = null;
  waiting: Worker | null = null;
  installing: Worker | null = null;
}
class Container extends EventTarget {
  controller: Worker | null = null;
  constructor(readonly registration: Registration) { super(); }
  register = vi.fn(async () => this.registration);
}

function fixture() {
  const registration = new Registration();
  const container = new Container(registration);
  vi.stubGlobal("navigator", { serviceWorker: container });
  vi.stubGlobal("document", { readyState: "complete" });
  vi.stubGlobal("window", new EventTarget());
  return { registration, container };
}
const shown = () => hooks.setWaiting.mock.calls.at(-1)?.[0] ?? null;
async function mount() {
  ServiceWorkerNotice();
  // Registration is the only await in the effect's setup.
  await Promise.resolve();
  await Promise.resolve();
}
afterEach(() => {
  hooks.cleanup?.();
  hooks.cleanup = undefined;
  hooks.setWaiting.mockClear();
  vi.unstubAllGlobals();
});

describe("update notice registration lifecycle", () => {
  it("does not offer the transient waiting state on the first install", async () => {
    const { registration } = fixture();
    registration.waiting = new Worker("installed");
    await mount();
    expect(shown()).toBeNull();
  });
  it("does not mistake a delayed first-install event for a replacement", async () => {
    const { registration, container } = fixture();
    const first = new Worker("installing");
    await mount();
    registration.installing = first;
    registration.dispatchEvent(new Event("updatefound"));
    // The page is now controlled by the same worker when a late installed
    // notification arrives. There is no distinct waiting replacement.
    registration.installing = null;
    registration.active = first;
    container.controller = first;
    first.change("installed");
    expect(shown()).toBeNull();
  });
  it("offers an actual distinct waiting replacement already present at registration", async () => {
    const { registration, container } = fixture();
    registration.active = container.controller = new Worker("activated");
    registration.waiting = new Worker("installed");
    await mount();
    expect(shown()).toBe(registration.waiting);
  });
  it("offers a real later replacement, then clears it after another tab activates it", async () => {
    const { registration, container } = fixture();
    registration.active = container.controller = new Worker("activated");
    await mount();
    const next = new Worker("installing");
    registration.installing = next;
    registration.dispatchEvent(new Event("updatefound"));
    registration.installing = null;
    registration.waiting = next;
    next.change("installed");
    expect(shown()).toBe(next);
    registration.waiting = null;
    registration.active = next;
    next.change("activating");
    expect(shown()).toBeNull();
    next.change("activated");
    container.controller = next;
    container.dispatchEvent(new Event("controllerchange"));
    expect(shown()).toBeNull();
  });
  it("clears an obsolete waiting worker without offering another one", async () => {
    const { registration, container } = fixture();
    registration.active = container.controller = new Worker("activated");
    const next = registration.waiting = new Worker("installed");
    await mount();
    expect(shown()).toBe(next);
    registration.waiting = null;
    next.change("redundant");
    expect(shown()).toBeNull();
  });
});
