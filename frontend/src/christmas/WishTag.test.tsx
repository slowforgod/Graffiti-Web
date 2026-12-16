import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import WishTag from "./WishTag";

// 현 (2026-12-17): the tree shows the back of a tag, not the wish; the wish shows when the tag is pressed.
describe("WishTag", () => {
  it("shows only the back of the tag, never the text", () => {
    const { container } = render(<WishTag mine={false} onOpen={vi.fn()} />);
    const tag = screen.getByRole("button", { name: "소원 보기" });
    expect(tag).toHaveTextContent("");
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("marks my own tag (AC-17)", () => {
    render(<WishTag mine onOpen={vi.fn()} />);
    expect(screen.getByRole("button", { name: "내 소원 보기" })).toHaveClass(
      "mine",
    );
  });

  it("opens the wish when pressed", async () => {
    const onOpen = vi.fn();
    render(<WishTag mine={false} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("button", { name: "소원 보기" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
