// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LibraryController } from "./library-controller";
import { LibraryScreen } from "./library-screen";

afterEach(cleanup);

function controllerFor(
  files: Record<string, string>,
  roots: readonly string[] = [],
): LibraryController {
  const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
  return new LibraryController(library, Promise.resolve(), () => roots);
}

function setup(files = testing.sampleCourseFiles(), roots: readonly string[] = []) {
  const onOpenLesson = vi.fn();
  const controller = controllerFor(files, roots);
  const view = render(<LibraryScreen controller={controller} onOpenLesson={onOpenLesson} />);
  return { onOpenLesson, controller, user: userEvent.setup(), ...view };
}

describe("LibraryScreen", () => {
  it("lists the course with its title, summary and lesson count", async () => {
    setup();
    expect(await screen.findByText("Demo")).toBeTruthy();
    expect(screen.getByText("A sample course.")).toBeTruthy();
    expect(screen.getByText("2 lessons")).toBeTruthy();
  });

  it("opens a lesson with the keyboard: Down, Right, Down, Enter", async () => {
    const { user, onOpenLesson } = setup();
    await screen.findByText("Demo");
    const tree = screen.getByRole("tree");
    await user.click(tree);
    await user.keyboard("{ArrowDown}{ArrowRight}");
    expect(await screen.findByText("Lesson grow")).toBeTruthy();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onOpenLesson).toHaveBeenCalledExactlyOnceWith("demo", "01-grow");
  });

  it("marks the focused row for assistive technology and shows lesson details", async () => {
    const { user } = setup();
    await screen.findByText("Demo");
    await user.click(screen.getByRole("tree"));
    await user.keyboard("{ArrowDown}{ArrowRight}");
    await screen.findByText("Lesson grow");
    const tree = screen.getByRole("tree");
    const activeId = tree.getAttribute("aria-activedescendant");
    expect(activeId).toBeTruthy();
    const items = screen.getAllByRole("treeitem");
    expect(items.some((i) => i.id === activeId && i.getAttribute("aria-expanded") === "true")).toBe(
      true,
    );
    expect(screen.getAllByText("difficulty 2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("20 XP").length).toBeGreaterThan(0);
    expect(screen.getAllByText("host").length).toBeGreaterThan(0);
  });

  it("opens a lesson by double-click, and expands a course by click", async () => {
    const { user, onOpenLesson } = setup();
    await user.click(await screen.findByText("Demo"));
    const lesson = await screen.findByText("Lesson shrink");
    await user.dblClick(lesson);
    expect(onOpenLesson).toHaveBeenCalledWith("demo", "02-shrink");
  });

  it("Enter on a course expands it instead of opening anything", async () => {
    const { user, onOpenLesson } = setup();
    await screen.findByText("Demo");
    await user.click(screen.getByRole("tree"));
    await user.keyboard("{ArrowDown}{Enter}");
    expect(await screen.findByText("Lesson grow")).toBeTruthy();
    expect(onOpenLesson).not.toHaveBeenCalled();
  });

  it("shows what needs attention, in plain words, for a broken lesson", async () => {
    const files = testing.sampleCourseFiles();
    const key = "demo/lessons/02-shrink/lesson.toml";
    files[key] = (files[key] ?? "").replace("difficulty = 2", "difficulty = 9");
    const { user } = setup(files);
    await user.click(await screen.findByText("Demo"));
    // One chip on the course and one on the broken lesson.
    expect(await screen.findAllByText("Needs attention", { selector: "span" })).toHaveLength(2);
    expect(screen.getByText(/lessons\/02-shrink\/lesson\.toml \(difficulty\)/)).toBeTruthy();
  });

  it("does not open a lesson that failed to load", async () => {
    const files = testing.sampleCourseFiles();
    const key = "demo/lessons/02-shrink/lesson.toml";
    files[key] = (files[key] ?? "").replace("difficulty = 2", "difficulty = 9");
    const { user, onOpenLesson } = setup(files);
    await user.click(await screen.findByText("Demo"));
    const bad = await screen.findByText("02-shrink");
    await user.dblClick(bad);
    expect(onOpenLesson).not.toHaveBeenCalled();
  });

  it("explains an empty library and says where to put courses", async () => {
    setup({}, ["~/questify/courses"]);
    expect(await screen.findByText("No courses yet")).toBeTruthy();
    expect(screen.getByText(/~\/questify\/courses/)).toBeTruthy();
  });

  it("falls back to the default folder name when no roots are configured", async () => {
    setup({});
    await screen.findByText("No courses yet");
    expect(screen.getByText(/~\/questify\/courses/)).toBeTruthy();
  });

  it("reloads when the controller is refreshed", async () => {
    const files: Record<string, string> = {};
    const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
    const controller = new LibraryController(library, Promise.resolve(), () => []);
    render(<LibraryScreen controller={controller} onOpenLesson={() => undefined} />);
    await screen.findByText("No courses yet");
    // A course appears on disk, then the owner reloads the library.
    Object.assign(files, testing.sampleCourseFiles());
    controller.refresh();
    expect(await screen.findByText("Demo")).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText("No courses yet")).toBeNull();
    });
  });
});

describe("LibraryScreen: reload and keys", () => {
  it("shows the lessons again when the library is reloaded while a course is open", async () => {
    const { user, controller } = setup();
    await user.click(await screen.findByText("Demo"));
    expect(await screen.findByText("Lesson grow")).toBeTruthy();
    controller.refresh();
    // Not stuck on "Reading lessons...": the open course reads its lessons again.
    expect(await screen.findByText("Lesson grow")).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText("Reading lessons...")).toBeNull();
    });
  });

  it("R reloads (in either case) and Space opens a lesson like Enter", async () => {
    const files: Record<string, string> = {};
    const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
    const controller = new LibraryController(library, Promise.resolve(), () => []);
    const onOpenLesson = vi.fn();
    render(<LibraryScreen controller={controller} onOpenLesson={onOpenLesson} />);
    const user = userEvent.setup();
    await screen.findByText("No courses yet");
    Object.assign(files, testing.sampleCourseFiles());
    await user.keyboard("R");
    await screen.findByText("Demo");
    await user.keyboard("{ArrowDown}{ArrowRight}");
    await screen.findByText("Lesson grow");
    await user.keyboard("{ArrowDown} ");
    expect(onOpenLesson).toHaveBeenCalledWith("demo", "01-grow");
  });

  it("End jumps to the last lesson and Home back to the course", async () => {
    const { user, onOpenLesson } = setup();
    await user.click(await screen.findByText("Demo"));
    await screen.findByText("Lesson shrink");
    await user.keyboard("{End}{Enter}");
    expect(onOpenLesson).toHaveBeenCalledWith("demo", "02-shrink");
    await user.keyboard("{Home}");
    const active = screen.getByRole("tree").getAttribute("aria-activedescendant");
    expect(active).toBe("course:demo");
  });

  it("Enter on a lesson that failed to load does not open it", async () => {
    const files = testing.sampleCourseFiles();
    const key = "demo/lessons/02-shrink/lesson.toml";
    files[key] = (files[key] ?? "").replace("difficulty = 2", "difficulty = 9");
    const { user, onOpenLesson } = setup(files);
    await user.click(await screen.findByText("Demo"));
    await screen.findByText("02-shrink");
    await user.keyboard("{End}{Enter}");
    expect(onOpenLesson).not.toHaveBeenCalled();
  });

  it("stays out of the way while another screen is showing", async () => {
    const onOpenLesson = vi.fn();
    const controller = controllerFor(testing.sampleCourseFiles());
    const view = render(
      <LibraryScreen controller={controller} onOpenLesson={onOpenLesson} active={false} />,
    );
    await screen.findByText("Demo");
    expect(document.activeElement).not.toBe(screen.getByRole("tree"));
    view.rerender(<LibraryScreen controller={controller} onOpenLesson={onOpenLesson} active />);
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("tree"));
    });
  });
});
