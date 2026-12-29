"use client";

import { useEffect, useState } from "react";

/**
 * Registers `public/sw.js` and offers the update rather than taking it.
 *
 * A service worker that calls `skipWaiting()` on its own can swap the page's
 * assets out mid-session. In an app whose main screen is a story arriving one
 * word at a time, that is a real way to lose a bedtime. So the new worker sits
 * in `waiting` until someone taps the nudge below.
 */
export default function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    // Registering during load competes with the first paint and, more to the
    // point, with the first story request.
    const container = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    let observed = new Set<ServiceWorker>();

    const refreshWaiting = () => {
      if (disposed || !registration) return;
      const nextObserved = new Set<ServiceWorker>();
      if (registration.installing) nextObserved.add(registration.installing);
      if (registration.waiting) nextObserved.add(registration.waiting);
      for (const worker of observed) {
        if (!nextObserved.has(worker)) worker.removeEventListener("statechange", refreshWaiting);
      }
      for (const worker of nextObserved) {
        if (!observed.has(worker)) worker.addEventListener("statechange", refreshWaiting);
      }
      observed = nextObserved;

      const candidate = registration.waiting;
      const active = registration.active;
      const controller = container.controller;
      // A first install can briefly enter waiting, or its installed event can
      // arrive after it has become this page's controller. Only offer a real
      // waiting replacement for a different active, controlled worker. Also
      // clear the notice when another tab activates or supersedes it.
      setWaiting(candidate && candidate.state === "installed" && active && controller &&
        candidate !== active && candidate !== controller ? candidate : null);
    };

    const register = async () => {
      try {
        const result = await container.register("/sw.js", { scope: "/" });
        if (disposed) return;
        registration = result;
        registration.addEventListener("updatefound", refreshWaiting);
        container.addEventListener("controllerchange", refreshWaiting);
        refreshWaiting();
      } catch {
        // No service worker (private mode, insecure origin, unsupported).
        // Everything still works; it just will not work offline.
      }
    };
    const onLoad = () => void register();
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });

    return () => {
      disposed = true;
      window.removeEventListener("load", onLoad);
      registration?.removeEventListener("updatefound", refreshWaiting);
      container.removeEventListener("controllerchange", refreshWaiting);
      for (const worker of observed) worker.removeEventListener("statechange", refreshWaiting);
    };
  }, []);

  if (!waiting) return null;

  return (
    <div className="update-notice no-print">
      <div className="mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-amber/40 bg-surface-2 p-3 shadow-lg">
        <p role="status" className="text-sm text-starlight">
          A new version is ready.
        </p>
        <button
          type="button"
          onClick={() => {
            waiting.addEventListener("statechange", () => {
              if (waiting.state === "activated") window.location.reload();
            });
            waiting.postMessage("skip-waiting");
          }}
          className="min-h-11 rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-night hover:bg-amber-soft"
        >
          Reload to update
        </button>
      </div>
    </div>
  );
}
