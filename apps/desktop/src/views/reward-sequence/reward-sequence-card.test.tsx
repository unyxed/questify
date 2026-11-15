// @vitest-environment jsdom
import { domain } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "../../motion";
import { RewardSequenceCard } from "./reward-sequence-card";

afterEach(cleanup);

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

describe("RewardSequenceCard", () => {
  it("renders lesson complete header and metrics, and settles immediately under reduceMotion", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const plan = domain.computeRewardPlan({ xpBefore: 100, awardXp: 50 });

    let completed = false;
    render(
      <RewardSequenceCard
        plan={plan}
        scheduler={scheduler}
        reduceMotion={true}
        onComplete={() => {
          completed = true;
        }}
      />,
    );

    expect(screen.getByText("Lesson Complete")).toBeTruthy();
    expect(screen.getByText("+50 XP")).toBeTruthy();
    expect(screen.getByText("150 XP total")).toBeTruthy();
    expect(completed).toBe(true);
    expect(fake.pending).toBe(0);
  });

  it("skips animation when clicked, settling to final XP and level", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const plan = domain.computeRewardPlan({ xpBefore: 20, awardXp: 80 });

    let completed = false;
    const { container } = render(
      <RewardSequenceCard
        plan={plan}
        scheduler={scheduler}
        reduceMotion={false}
        onComplete={() => {
          completed = true;
        }}
      />,
    );

    const card = container.querySelector(".reward-card");
    expect(card).toBeTruthy();
    expect(screen.getByText("Click or press Space to skip")).toBeTruthy();

    // Click to skip!
    if (card) fireEvent.click(card);

    expect(screen.getByText("+80 XP")).toBeTruthy();
    expect(screen.getByText("100 XP total")).toBeTruthy();
    expect(completed).toBe(true);
  });

  it("renders level-up fanfare when plan includes a level-up", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    // xpBefore: 80, awardXp: 50 -> level 1 to level 2
    const plan = domain.computeRewardPlan({ xpBefore: 80, awardXp: 50 });
    expect(plan.levelUp).toBe(true);

    render(<RewardSequenceCard plan={plan} scheduler={scheduler} reduceMotion={true} />);

    expect(screen.getByText(/LEVEL UP! Reached Level 2/)).toBeTruthy();
  });
});
