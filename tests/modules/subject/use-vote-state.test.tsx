import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useVoteState } from "@/shared/voting/use-vote-state";
import type { VoteApi } from "@/shared/voting/vote-state";

type TestItem = {
  count: number;
  id: string;
  label: string;
};

type TestVoteState = {
  count: number;
  voted: boolean;
};

type TestResult = { ok: boolean };

const makeApi = (
  persist?: (item: TestItem, state: TestVoteState) => void
): VoteApi<TestVoteState, "up", TestItem, TestResult> => ({
  initial: (item) => ({ count: item.count, voted: false }),
  key: (item) => item.id,
  optimistic: (state) => ({ ...state, count: state.count + 1, voted: true }),
  persist: persist ?? (() => {}),
  resolve: (state) => state,
  serverInitial: (item) => ({ count: item.count, voted: false }),
  toItem: (item, state) => ({ ...item, count: state.count }),
  votedOf: (state) => (state.voted ? "up" : null),
});

const items: TestItem[] = [
  { count: 1, id: "a", label: "Alpha" },
  { count: 2, id: "b", label: "Beta" },
];

const TestHarness = ({
  persist,
}: {
  persist?: (item: TestItem, state: TestVoteState) => void;
}) => {
  const votes = useVoteState(items, makeApi(persist));
  const firstState = votes.getVoteState(items[0]);
  const secondState = votes.getVoteState(items[1]);
  const mergedFirst = votes.mergeVoteState(items[0]);

  return (
    <div>
      <button
        data-testid="update-first"
        onClick={() => votes.setVoteState(items[0], { count: 10, voted: true })}
        type="button"
      >
        update first
      </button>
      <button
        data-testid="persist-first"
        onClick={() =>
          votes.setVoteState(
            items[0],
            { count: 12, voted: true },
            { persist: true }
          )
        }
        type="button"
      >
        persist first
      </button>
      <button
        data-testid="reconcile"
        onClick={() =>
          votes.reconcileItems([
            { ...items[0], count: 25 },
            { ...items[1], count: 30 },
          ])
        }
        type="button"
      >
        reconcile
      </button>
      <span data-testid="first-state">
        {firstState.count}:{String(firstState.voted)}
      </span>
      <span data-testid="second-state">
        {secondState.count}:{String(secondState.voted)}
      </span>
      <span data-testid="merged-first">{mergedFirst.count}</span>
    </div>
  );
};

const renderHarness = (
  persist?: (item: TestItem, state: TestVoteState) => void
): HTMLElement => {
  const root = document.createElement("div");
  render(<TestHarness persist={persist} />, root);
  return root;
};

const SnapshotHarness = ({ items: snapshot }: { items: TestItem[] }) => {
  const votes = useVoteState(snapshot, makeApi());
  const [first] = snapshot;
  if (!first) {
    return null;
  }
  const state = votes.getVoteState(first);
  return (
    <>
      <button
        data-testid="update"
        onClick={() => votes.setVoteState(first, { count: 10, voted: true })}
        type="button"
      >
        update
      </button>
      <span data-testid="state">{`${state.count}:${String(state.voted)}`}</span>
    </>
  );
};

describe(useVoteState, () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("initializes vote state by item key", () => {
    const root = renderHarness();

    expect(root.querySelector('[data-testid="first-state"]')?.textContent).toBe(
      "1:false"
    );
    expect(
      root.querySelector('[data-testid="second-state"]')?.textContent
    ).toBe("2:false");
  });

  it("updates one keyed item without changing sibling state", async () => {
    const root = renderHarness();

    root
      .querySelector<HTMLButtonElement>('[data-testid="update-first"]')
      ?.click();
    await Promise.resolve();

    expect(root.querySelector('[data-testid="first-state"]')?.textContent).toBe(
      "10:true"
    );
    expect(
      root.querySelector('[data-testid="second-state"]')?.textContent
    ).toBe("2:false");
  });

  it("updates fresh server counts while preserving a local vote", async () => {
    const root = renderHarness();
    root
      .querySelector<HTMLButtonElement>('[data-testid="update-first"]')
      ?.click();
    root.querySelector<HTMLButtonElement>('[data-testid="reconcile"]')?.click();
    await Promise.resolve();

    expect(root.querySelector('[data-testid="first-state"]')?.textContent).toBe(
      "10:true"
    );
    expect(
      root.querySelector('[data-testid="second-state"]')?.textContent
    ).toBe("30:false");
  });

  it("merges current vote state into the item", async () => {
    const root = renderHarness();

    root
      .querySelector<HTMLButtonElement>('[data-testid="update-first"]')
      ?.click();
    await Promise.resolve();

    expect(
      root.querySelector('[data-testid="merged-first"]')?.textContent
    ).toBe("10");
  });

  it("persists only when requested", async () => {
    const persist = vi.fn<(item: TestItem, state: TestVoteState) => void>();
    const root = renderHarness(persist);

    root
      .querySelector<HTMLButtonElement>('[data-testid="update-first"]')
      ?.click();
    root
      .querySelector<HTMLButtonElement>('[data-testid="persist-first"]')
      ?.click();
    await Promise.resolve();

    expect(persist).toHaveBeenCalledExactlyOnceWith(items[0], {
      count: 12,
      voted: true,
    });
  });

  it("adopts a newer server snapshot without resetting an ordinary rerender", async () => {
    const root = document.createElement("div");
    render(<SnapshotHarness items={items} />, root);

    root.querySelector<HTMLButtonElement>('[data-testid="update"]')?.click();
    await Promise.resolve();
    expect(root.querySelector('[data-testid="state"]')?.textContent).toBe(
      "10:true"
    );

    render(
      <SnapshotHarness
        items={[{ count: 3, id: "a", label: "Alpha after login" }]}
      />,
      root
    );

    await vi.waitFor(() =>
      expect(root.querySelector('[data-testid="state"]')?.textContent).toBe(
        "3:false"
      )
    );
  });
});
