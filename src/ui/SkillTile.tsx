import type { SkillDisplay } from "../engine/types";

/** Renders one answer option / prompt visual from a SkillDisplay. */
export function SkillVisual({ display }: { display: SkillDisplay }) {
  if (display.kind === "colour") {
    return <div className="colour-swatch" style={{ background: display.colour }} />;
  }
  if (display.kind === "quantity") {
    return (
      <div className="quantity-box">
        {Array.from({ length: display.count ?? 1 }, (_, i) => (
          <span key={i}>{display.value}</span>
        ))}
      </div>
    );
  }
  return <span>{display.value}</span>;
}
