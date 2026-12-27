// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ActionsMenu } from "./ActionsMenu";
import type { MenuItem } from "./ActionsMenu";

afterEach(cleanup);

function setup(overrides: Partial<MenuItem>[] = []) {
  const items: MenuItem[] = ["Editar", "Arquivar", "Excluir"].map(
    (label, index) => ({
      label,
      ariaLabel: `${label} Projeto A`,
      onSelect: vi.fn(),
      ...overrides[index],
    }),
  );
  render(
    <ActionsMenu
      id="project-menu-a"
      triggerId="project-menu-trigger-a"
      label="Opções de Projeto A"
      menuLabel="Ações de Projeto A"
      disabled={false}
      items={items}
    />,
  );
  return {
    items,
    trigger: screen.getByRole("button", { name: "Opções de Projeto A" }),
  };
}

const focusedName = () => document.activeElement?.getAttribute("aria-label");
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key });

test("opens with ArrowDown and focuses the first item", () => {
  const { trigger } = setup();
  trigger.focus();
  press("ArrowDown");
  expect(screen.getByRole("menu", { name: "Ações de Projeto A" })).toBeTruthy();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(focusedName()).toBe("Editar Projeto A");
});

test("arrows wrap and Escape returns focus to the trigger", () => {
  const { trigger } = setup();
  fireEvent.click(trigger);
  press("ArrowUp");
  expect(focusedName()).toBe("Excluir Projeto A");
  press("ArrowDown");
  expect(focusedName()).toBe("Editar Projeto A");
  press("End");
  expect(focusedName()).toBe("Excluir Projeto A");
  press("Escape");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("a disabled item is skipped by the arrows and never selected", () => {
  const { items, trigger } = setup([{ disabled: true }]);
  fireEvent.click(trigger);
  expect(focusedName()).toBe("Arquivar Projeto A");
  press("ArrowUp");
  expect(focusedName()).toBe("Excluir Projeto A");
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar Projeto A" }));
  expect(items[0]?.onSelect).not.toHaveBeenCalled();
  expect(screen.getByRole("menu")).toBeTruthy();
});

test("choosing an item closes the menu before calling onSelect once", () => {
  const focused: (Element | null)[] = [];
  const onSelect = vi.fn(() => focused.push(document.activeElement));
  const { trigger } = setup([{ onSelect }]);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar Projeto A" }));
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(focused).toEqual([trigger]);
  expect(screen.queryByRole("menu")).toBeNull();
});

test.each([
  ["down when it fits below", 100, null],
  ["up when the bottom of the page would hide it", 600, "up"],
])("opens %s", (_, top, side) => {
  const height = 200;
  document.documentElement.style.scrollPaddingBottom = "64px";
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(700);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute("role") === "menu"
        ? new DOMRect(0, top + 44, 176, height)
        : new DOMRect(0, top, 44, 44);
    },
  );
  const { trigger } = setup();
  fireEvent.click(trigger);
  expect(screen.getByRole("menu").getAttribute("data-side")).toBe(side);
  vi.restoreAllMocks();
  document.documentElement.style.scrollPaddingBottom = "";
});
