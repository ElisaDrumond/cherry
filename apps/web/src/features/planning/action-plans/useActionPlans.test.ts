// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import * as api from "./action-plans-api";
import { useActionPlans } from "./useActionPlans";
vi.mock("./action-plans-api");
test("loads the first page of plans", async () => {
  vi.mocked(api.listActionPlans).mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  const { result } = renderHook(() =>
    useActionPlans("p", vi.fn(), vi.fn(), vi.fn()),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.page).toEqual({ items: [], nextCursor: null });
});
