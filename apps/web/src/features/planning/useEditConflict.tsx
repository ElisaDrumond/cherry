import { useState } from "react";
import { changedFields, mergeOntoLatest } from "./edit-conflict";
import type { SaveResult } from "./edit-conflict";
import { EditConflictNotice } from "./EditConflictNotice";

export type FieldView<F> = {
  key: keyof F;
  label: string;
  show: (fields: F) => string;
};

// Sends a form and, when the record changed elsewhere, keeps what was typed
// and offers the ways out.
export function useEditConflict<
  R extends { version: number },
  F extends object,
>({
  noun,
  record,
  fields,
  toFields,
  views,
  pending,
  onSave,
  onUseLatest,
  onClose,
}: {
  noun: string;
  record: R | undefined;
  fields: F;
  toFields: (record: R) => F;
  views: FieldView<F>[];
  pending: boolean;
  onSave: (fields: F, record?: R) => Promise<SaveResult<R>>;
  onUseLatest: (latest: R) => void;
  onClose: () => void;
}) {
  const [conflict, setConflict] = useState<
    { kind: "gone" } | { kind: "conflict"; latest: R } | null
  >(null);

  async function send(value: F, base?: R) {
    const result = await onSave(value, base);
    if (result.kind === "conflict" || result.kind === "gone")
      setConflict(result);
  }

  if (!record || !conflict)
    return { notice: null, submit: () => void send(fields, record) };

  if (conflict.kind === "gone")
    return {
      notice: (
        <EditConflictNotice
          noun={noun}
          rows={[]}
          gone
          pending={pending}
          onUseLatest={onClose}
          onClose={onClose}
        />
      ),
      submit: () => {},
    };

  const { latest } = conflict;
  const initial = toFields(record);
  const current = toFields(latest);
  const mine = changedFields(initial, fields);
  const theirs = changedFields(initial, current);
  const keepMine = () =>
    void send(mergeOntoLatest(initial, fields, current), latest);
  return {
    notice: (
      <EditConflictNotice
        key={latest.version}
        noun={noun}
        rows={views
          .filter(({ key }) => mine.includes(key) || theirs.includes(key))
          .map(({ key, label, show }) => ({
            label,
            latest: show(current),
            ...(mine.includes(key) ? { mine: show(fields) } : {}),
          }))}
        gone={false}
        pending={pending}
        onKeepMine={mine.length > 0 ? keepMine : undefined}
        onUseLatest={() => onUseLatest(latest)}
        onClose={onClose}
      />
    ),
    submit: mine.length > 0 ? keepMine : () => {},
  };
}
