// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LoadState } from "./LoadState";

afterEach(cleanup);

test("announces the loading once and hides the waiting rows", () => {
  const { container } = render(
    <LoadState
      loading
      error=""
      rows={3}
      loadingLabel="Carregando áreas…"
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getAllByText("Carregando áreas…")).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toBe("Carregando áreas…");
  const rows = container.querySelectorAll(".cherry-skeleton-row");
  expect(rows).toHaveLength(3);
  for (const row of rows)
    expect(row.closest('[aria-hidden="true"]')).not.toBeNull();
});

test("the error is an alert with a way to try again", () => {
  const onRetry = vi.fn();
  render(
    <LoadState
      loading={false}
      error="Não foi possível carregar as áreas."
      loadingLabel="Carregando áreas…"
      onRetry={onRetry}
    />,
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "Não foi possível carregar as áreas.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("status")).toBeNull();
});

test("renders nothing once loaded", () => {
  const { container } = render(
    <LoadState loading={false} error="" loadingLabel="" onRetry={vi.fn()} />,
  );
  expect(container.childElementCount).toBe(0);
});
