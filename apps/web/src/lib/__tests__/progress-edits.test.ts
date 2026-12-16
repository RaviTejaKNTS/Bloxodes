import { describe, expect, it } from "vitest";
import { ProgressEdits } from "@/lib/progress-edits";

describe("progress edits", () => {
  it("go on top of saved progress", () => {
    const edits = new ProgressEdits();
    edits.set("new", true);
    edits.set("old", false);
    expect(edits.applyTo(["old", "kept"])).toEqual(["kept", "new"]);
  });

  it("remember a reset and what came after it", () => {
    const edits = new ProgressEdits();
    edits.set("before", true);
    edits.reset();
    edits.set("after", true);
    expect(edits.applyTo(["saved"])).toEqual(["after"]);
    edits.discardRemovals();
    expect(edits.applyTo(["saved"])).toEqual(["saved", "after"]);
  });

  it("stay queued when they came after the save that was confirmed", () => {
    const edits = new ProgressEdits();
    edits.set("a", true);
    const mark = edits.mark();
    edits.set("a", false);
    edits.set("b", true);
    edits.confirm(mark);
    expect(edits.applyTo(["a"])).toEqual(["b"]);
    edits.confirm(edits.mark());
    expect(edits.waiting).toBe(false);
  });

  it("confirm one item without touching the others", () => {
    const edits = new ProgressEdits();
    edits.set("a", true);
    edits.set("b", true);
    edits.confirm(edits.mark(), "b");
    expect(edits.applyTo([])).toEqual(["a"]);
  });

  it("ignore a late confirmation from before they were discarded", () => {
    const edits = new ProgressEdits();
    edits.set("a", true);
    const mark = edits.mark();
    edits.discard();
    edits.set("a", true);
    edits.confirm(mark);
    expect(edits.waiting).toBe(true);
  });
});
