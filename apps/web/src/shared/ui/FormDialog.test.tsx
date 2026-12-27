// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../test/dialog";
import { FormDialog } from "./FormDialog";
import { useDirty } from "./useDirty";

const onSubmit = vi.fn();
const onClose = vi.fn();
beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
});
afterEach(cleanup);

function Host({
  pending = false,
  error = "",
}: {
  pending?: boolean;
  error?: string;
}) {
  const [name, setName] = useState("Casa");
  const dirty = useDirty({ name: name.trim() });
  return (
    <FormDialog
      title="Editar área"
      titleId="area-form-title"
      dirty={dirty}
      pending={pending}
      canSubmit={name !== ""}
      submitLabel="Salvar área"
      error={error}
      onSubmit={() => onSubmit(name)}
      onClose={onClose}
    >
      <label htmlFor="name">Nome</label>
      <input
        id="name"
        data-dialog-initial-focus
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
    </FormDialog>
  );
}

const field = () => screen.getByLabelText<HTMLInputElement>("Nome");
const type = (value: string) =>
  fireEvent.change(field(), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const escape = () => fireEvent.keyDown(field(), { key: "Escape" });
const question = () => screen.queryByText("Descartar o que você preencheu?");

test("the dialog is named by its title and starts on the first field", () => {
  render(<Host />);
  expect(screen.getByRole("dialog", { name: "Editar área" })).toBeTruthy();
  expect(document.activeElement).toBe(field());
});

test("closing a clean form does not ask", () => {
  render(<Host />);
  press("Cancelar");
  press("Fechar sem salvar");
  escape();
  expect(question()).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(3);
});

test.each(["Cancelar", "Fechar sem salvar", "Escape"])(
  "%s with changes asks before discarding",
  (way) => {
    render(<Host />);
    type("Casa nova");
    if (way === "Escape") escape();
    else press(way);
    expect(question()?.closest("[role=alert]")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    // Staying keeps every value.
    expect(document.activeElement?.textContent).toBe("Continuar editando");
    press("Continuar editando");
    expect(question()).toBeNull();
    expect(field().value).toBe("Casa nova");
    expect(document.activeElement).toBe(field());
    press("Cancelar");
    press("Descartar");
    expect(onClose).toHaveBeenCalledTimes(1);
  },
);

test("Escape on the question keeps editing", () => {
  render(<Host />);
  type("Casa nova");
  escape();
  escape();
  expect(question()).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test("typing and undoing a change leaves the form clean", () => {
  render(<Host />);
  type("Casa nova");
  type("Casa ");
  escape();
  expect(question()).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("while pending, neither Escape nor the close button acts", () => {
  render(<Host pending />);
  escape();
  press("Fechar sem salvar");
  fireEvent.submit(field());
  expect(onClose).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("an error stays inside the dialog and keeps the values", () => {
  const { rerender } = render(<Host />);
  type("Casa nova");
  fireEvent.submit(field());
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith("Casa nova");
  rerender(<Host error="Não foi possível salvar." />);
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toBe("Não foi possível salvar.");
  expect(alert.closest("dialog")).toBeTruthy();
  expect(field().value).toBe("Casa nova");
});
