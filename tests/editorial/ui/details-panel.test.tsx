/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DetailsPanel } from "@/components/admin/editorial/workspace/DetailsPanel";
import { createFixtureEnvironment, type FixtureEnvironment } from "@/lib/editorial/adapters/fixture/environment";
import type { CommandResult } from "@/lib/editorial/contracts/errors";
import type { EditorialMetadata } from "@/lib/editorial/contracts/metadata";
import type { IdeaDetail, RevisionView } from "@/lib/editorial/contracts/views";

// @testing-library/react does not auto-cleanup in this vitest setup (globals
// off), so unmount each render or later tests query stale elements.
afterEach(() => cleanup());

const NOW = Date.parse("2026-09-27T12:00:00Z");
let env: FixtureEnvironment;

beforeAll(async () => {
  env = await createFixtureEnvironment({ nowMs: NOW });
});

function unwrap<T>(result: CommandResult<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

async function workspace(): Promise<{ detail: IdeaDetail; view: RevisionView }> {
  const repository = env.editor();
  const ideaId = env.scenarios.flagshipLiveWithDraft;
  const detail = unwrap(await repository.getIdea(ideaId));
  const revisionId = detail.idea.workingRevision?.id;
  if (!revisionId) throw new Error("no working revision");
  const view = unwrap(await repository.getRevision(ideaId, revisionId));
  return { detail, view };
}

const SCORES = { opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 };
const SCORE_LABELS = ["Opportunity", "Pain", "Timing", "Builder confidence"] as const;

function renderPanel(metadata: EditorialMetadata, detail: IdeaDetail, view: RevisionView, readOnly = false) {
  const onMetadata = vi.fn();
  const onValidityChange = vi.fn();
  render(
    <DetailsPanel
      detail={detail}
      view={view}
      metadata={metadata}
      readOnly={readOnly}
      onMetadata={onMetadata}
      onValidityChange={onValidityChange}
    />,
  );
  return { onMetadata, onValidityChange };
}

/** The per-field error <p> for a score field (the same message also appears in the summary, so query by id). */
function fieldError(key: string): string | null {
  return document.getElementById(`meta-scores-${key}-error`)?.textContent ?? null;
}

function inputValue(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

async function fillScores(user: ReturnType<typeof userEvent.setup>, values: [string, string, string, string]) {
  for (let i = 0; i < SCORE_LABELS.length; i += 1) {
    // user.type("") throws, so only type non-empty values.
    if (values[i] !== "") await user.type(screen.getByLabelText(SCORE_LABELS[i]), values[i]);
  }
}

describe("DetailsPanel — scores (WP113)", () => {
  test("renders the four score inputs pre-filled from existing metadata", async () => {
    const { detail, view } = await workspace();
    renderPanel({ ...view.metadata, scores: SCORES }, detail, view);
    expect(inputValue("Opportunity")).toBe("8");
    expect(inputValue("Pain")).toBe("3");
    expect(inputValue("Timing")).toBe("3");
    expect(inputValue("Builder confidence")).toBe("4");
  });

  test("read-only summary shows the scores", async () => {
    const { detail, view } = await workspace();
    renderPanel({ ...view.metadata, scores: SCORES }, detail, view, true);
    expect(screen.getByText(/Opportunity 8 · Pain 3 · Timing 3 · Builder confidence 4/)).toBeDefined();
  });

  test("read-only summary shows None when the revision carries no scores", async () => {
    const { detail, view } = await workspace();
    const unscored = { ...view.metadata };
    delete unscored.scores;
    const { container } = render(
      <DetailsPanel
        detail={detail}
        view={view}
        metadata={unscored}
        readOnly
        onMetadata={vi.fn()}
        onValidityChange={vi.fn()}
      />,
    );
    expect(container.textContent).toMatch(/Scores\s*None/);
  });

  test("saving with all four scores includes them in the metadata", async () => {
    const user = userEvent.setup();
    const { detail, view } = await workspace();
    const unscored = { ...view.metadata };
    delete unscored.scores;
    const { onMetadata } = renderPanel(unscored, detail, view);
    await fillScores(user, ["8", "3", "3", "4"]);
    expect(onMetadata).toHaveBeenCalledTimes(1);
    expect(onMetadata).toHaveBeenLastCalledWith(expect.objectContaining({ scores: SCORES }));
  });

  test("clearing all four scores omits them from the metadata", async () => {
    const user = userEvent.setup();
    const { detail, view } = await workspace();
    const { onMetadata } = renderPanel({ ...view.metadata, scores: SCORES }, detail, view);
    for (const label of SCORE_LABELS) {
      await user.clear(screen.getByLabelText(label));
    }
    expect(onMetadata).toHaveBeenCalledTimes(1);
    const saved = onMetadata.mock.calls[0][0] as EditorialMetadata;
    expect(saved).not.toHaveProperty("scores");
  });

  test("a partial set is rejected: all four or none", async () => {
    const user = userEvent.setup();
    const { detail, view } = await workspace();
    const unscored = { ...view.metadata };
    delete unscored.scores;
    const { onMetadata } = renderPanel(unscored, detail, view);
    await fillScores(user, ["8", "3", "3", ""]);
    expect(fieldError("builder_confidence")).toBe("Enter all four scores, or leave them all blank.");
    expect(onMetadata).not.toHaveBeenCalled();
  });

  test("an out-of-range score is rejected with a message and never saved", async () => {
    const user = userEvent.setup();
    const { detail, view } = await workspace();
    const unscored = { ...view.metadata };
    delete unscored.scores;
    const { onMetadata } = renderPanel(unscored, detail, view);
    await user.type(screen.getByLabelText("Opportunity"), "11");
    expect(fieldError("opportunity")).toBe("Opportunity must be between 0 and 10.");
    expect(onMetadata).not.toHaveBeenCalled();
  });

  test("a non-integer score is rejected with a message and never saved", async () => {
    const user = userEvent.setup();
    const { detail, view } = await workspace();
    const unscored = { ...view.metadata };
    delete unscored.scores;
    const { onMetadata } = renderPanel(unscored, detail, view);
    await user.type(screen.getByLabelText("Opportunity"), "8.5");
    expect(fieldError("opportunity")).toBe("Opportunity must be a whole number.");
    expect(onMetadata).not.toHaveBeenCalled();
  });
});
