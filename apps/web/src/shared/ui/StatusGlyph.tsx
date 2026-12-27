export type GlyphTone = "open" | "progress" | "done" | "cancelled" | "paused";

export function StatusGlyph({ tone }: { tone: GlyphTone }) {
  return <span className="cherry-glyph" data-tone={tone} aria-hidden="true" />;
}
