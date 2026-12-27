// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { OptionChips } from "./OptionChips";

afterEach(cleanup);

function Host({ disabled }: { disabled?: boolean }) {
  const [value, setValue] = useState<"a" | "b">("a");
  return (
    <OptionChips
      legend="Status"
      name="status"
      value={value}
      disabled={disabled}
      options={[
        { value: "a", label: "Planejado" },
        { value: "b", label: "Ativo" },
      ]}
      onChange={setValue}
    />
  );
}

test("the options are native radios in a group named by its legend", () => {
  render(<Host />);
  // Native radios of one name bring the arrow keys with them.
  expect(screen.getByRole("group", { name: "Status" })).toBeTruthy();
  const radios = screen.getAllByRole<HTMLInputElement>("radio");
  expect(radios.map(({ name, type }) => [name, type])).toEqual([
    ["status", "radio"],
    ["status", "radio"],
  ]);
  fireEvent.click(screen.getByRole("radio", { name: "Ativo" }));
  expect(
    screen.getByRole<HTMLInputElement>("radio", { name: "Ativo" }).checked,
  ).toBe(true);
  expect(
    screen.getByRole<HTMLInputElement>("radio", { name: "Planejado" }).checked,
  ).toBe(false);
});

test("a disabled group cannot be changed", () => {
  render(<Host disabled />);
  expect(
    screen.getByRole<HTMLFieldSetElement>("group", { name: "Status" }).disabled,
  ).toBe(true);
});
