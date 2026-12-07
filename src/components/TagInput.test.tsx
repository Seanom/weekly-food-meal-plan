import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TagInput } from "./TagInput";

function Harness({ initial = [] as string[] }) {
  const [tags, setTags] = useState(initial);
  return <TagInput label="Exclude ingredients" tags={tags} onChange={setTags} />;
}

describe("TagInput", () => {
  it("adds a tag on Enter and clears the box", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Exclude ingredients");
    fireEvent.change(input, { target: { value: "Fish" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("fish")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("splits comma-separated input and ignores duplicates", () => {
    render(<Harness initial={["fish"]} />);
    const input = screen.getByLabelText("Exclude ingredients");
    fireEvent.change(input, { target: { value: "pasta, fish, broccoli" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "fish×",
      "pasta×",
      "broccoli×",
    ]);
  });

  it("removes a tag with its button and with Backspace", () => {
    render(<Harness initial={["fish", "pasta"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove fish" }));
    expect(screen.queryByText("fish")).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByLabelText("Exclude ingredients"), { key: "Backspace" });
    expect(screen.queryByText("pasta")).not.toBeInTheDocument();
  });
});
