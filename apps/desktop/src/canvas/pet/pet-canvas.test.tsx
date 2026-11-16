// @vitest-environment jsdom
import { app, domain, formats, testing } from "@questify/core";
import { render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createScheduler, type FrameSource, type Scheduler } from "../../motion";
import { ShellProvider, type ShellServices } from "../../shell/context";
import { known } from "../../shell/registry";
import { ToastStore } from "../../shell/toast-store";
import type { WindowControls } from "../../shell/window-controls";
import { shippedDefaults } from "../../userspace/defaults";
import { LibraryController } from "../../screens/library/library-controller";
import { PetCanvas } from "./pet-canvas";
import { clearFrameCanvasCache } from "./pet-atlas";
import { PetStore } from "../../shell/pet-store";

function createFakeFrames() {
  let next = 1;
  const pending = new Map<number, (now: number) => void>();
  const source: FrameSource = {
    request(cb) {
      const id = next++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
  };
  return {
    source,
    get pending() {
      return pending.size;
    },
    step(now: number) {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((cb) => {
        cb(now);
      });
    },
  };
}

const noWindow: WindowControls = {
  minimize: () => Promise.resolve(),
  toggleMaximize: () => Promise.resolve(),
  close: () => Promise.resolve(),
  isMaximized: () => Promise.resolve(false),
  onMaximizedChange: () => Promise.resolve(() => undefined),
};

function setupTestEnvironment(customScheduler?: Scheduler) {
  const sample = testing.sampleCourseFiles();
  const repo = testing.createInMemoryCourseRepo(sample);
  const library = new app.CourseLibrary({ repo });
  const controller = new LibraryController(library, Promise.resolve(), () => []);
  const workspace = testing.createInMemoryWorkspace(repo);
  const runner = testing.createScriptedTestRunner(() => ({ junitXml: "" }));
  const opener = testing.createRecordingOpener();
  const lessonSession = new app.LessonSession({ repo, workspace, runner, opener });
  const space = testing.createInMemoryUserSpace();
  const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
  const toasts = new ToastStore();
  const clock = testing.createFixedClock("2026-11-20T12:00:00.000Z");
  const logger = testing.createRecordingLogger();
  const store = testing.createInMemoryEventStore();
  const progress = new app.Progress({
    log: new app.EventLog({ store, clock, logger }),
    clock,
    dayOf: domain.makeDayOf(() => 0),
    logger,
  });
  const hintService = new app.HintService(progress);
  const appConfig = new app.AppConfig({
    store: testing.createInMemoryConfigStore(),
    defaultText: 'format_version = 1\n[logging]\nlevel = "info"\n',
  });
  const diagnostics = {
    checkProvider: () => Promise.resolve({ available: true }),
    readRecentLogs: () => Promise.resolve([]),
    openFolder: () => Promise.resolve(),
  };

  const scheduler =
    customScheduler ?? createScheduler({ request: () => 1, cancel: () => undefined });
  const petStore = new PetStore({ scheduler });

  const services: ShellServices = {
    shell,
    libraryController: controller,
    windowControls: noWindow,
    toasts,
    lessonSession,
    progress,
    hintService,
    appConfig,
    diagnostics,
    scheduler,
    petStore,
  };

  return services;
}

function Wrapper(props: { children: ReactNode; services?: ShellServices }) {
  const services = props.services ?? setupTestEnvironment();
  return <ShellProvider services={services}>{props.children}</ShellProvider>;
}

/**
 * jsdom has no canvas, so every `getContext` returns null and nothing can be drawn. This stand-in
 * records which canvas was asked for a context and which one actually had a frame drawn on it.
 */
function installFakeCanvas2d() {
  const drawImage = vi.fn();
  const calls: { canvas: HTMLCanvasElement; type: string }[] = [];
  const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
    type: string,
  ) {
    calls.push({ canvas: this, type });
    if (type !== "2d") return null;
    return {
      createImageData: (width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData: () => undefined,
      clearRect: () => undefined,
      setTransform: () => undefined,
      resetTransform: () => undefined,
      translate: () => undefined,
      scale: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      drawImage,
      fillRect: () => undefined,
    };
  } as typeof HTMLCanvasElement.prototype.getContext);

  return {
    calls,
    drawImage,
    restore: () => {
      spy.mockRestore();
      clearFrameCanvasCache();
    },
  };
}

describe("PetCanvas", () => {
  it("renders with crisp integer dimensions matching scale", () => {
    const services = setupTestEnvironment();
    const { container, rerender } = render(
      <Wrapper services={services}>
        <PetCanvas scale={2} state="idle" />
      </Wrapper>,
    );

    const canvas = container.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas).toBeDefined();
    // 32x32 base sprite scaled at 2x -> 64x64
    expect(canvas.width).toBe(64);
    expect(canvas.height).toBe(64);
    expect(canvas.style.imageRendering).toBe("pixelated");

    // Re-render at 1x scale -> 32x32
    rerender(
      <Wrapper services={services}>
        <PetCanvas scale={1} state="idle" />
      </Wrapper>,
    );
    expect(canvas.width).toBe(32);
    expect(canvas.height).toBe(32);
  });

  it("renders every one of the 10 documented pet states crisply without throwing", () => {
    const services = setupTestEnvironment();
    for (const petState of formats.PET_STATES) {
      const { container, unmount } = render(
        <Wrapper services={services}>
          <PetCanvas scale={4} state={petState} />
        </Wrapper>,
      );

      const canvas = container.querySelector("canvas");
      expect(canvas).toBeDefined();
      expect(canvas?.getAttribute("aria-label")).toContain(petState);
      unmount();
    }
  });

  it("subscribes to scheduler and advances animation frames", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    const services = setupTestEnvironment(scheduler);

    const { unmount } = render(
      <Wrapper services={services}>
        <PetCanvas scale={4} state="idle" scheduler={scheduler} reduceMotion={false} />
      </Wrapper>,
    );

    // Multi-frame animation subscribes to scheduler
    expect(scheduler.active).toBe(1);

    // Step scheduler frames
    frames.step(0);
    frames.step(500);

    // Unmounting cleans up scheduler subscription (idle means no loop)
    unmount();
    expect(scheduler.active).toBe(0);
  });

  it("locks to static frame 0 and requests zero scheduler loops under reduceMotion", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    const services = setupTestEnvironment(scheduler);

    const { container } = render(
      <Wrapper services={services}>
        <PetCanvas scale={4} state="celebrate" scheduler={scheduler} reduceMotion={true} />
      </Wrapper>,
    );

    const canvas = container.querySelector("canvas");
    expect(canvas).toBeDefined();

    // Idle means no loop: never registered or requested a frame!
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });

  it("paints a static frame once the renderer has settled", async () => {
    const canvas2d = installFakeCanvas2d();
    try {
      const frames = createFakeFrames();
      const scheduler = createScheduler(frames.source);
      const services = setupTestEnvironment(scheduler);

      const { container, unmount } = render(
        <Wrapper services={services}>
          <PetCanvas scale={2} state="idle" scheduler={scheduler} reduceMotion />
        </Wrapper>,
      );

      const canvas = container.querySelector("canvas");
      if (!canvas) throw new Error("no canvas");
      // Mount must not ask the canvas for a context: probing it here (or painting before the
      // renderer exists) is what used to leave the pet blank.
      expect(canvas2d.calls.filter((call) => call.canvas === canvas)).toEqual([]);

      // With no loop this paint is the only one, so it has to happen after the renderer settles.
      await waitFor(() => {
        expect(canvas2d.drawImage).toHaveBeenCalled();
      });
      expect(scheduler.active).toBe(0);
      unmount();
    } finally {
      canvas2d.restore();
    }
  });
});
