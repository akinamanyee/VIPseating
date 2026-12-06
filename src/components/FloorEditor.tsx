import { useEffect, useState } from "react";
import { fieldClass, secondaryButton } from "../cx";
import { format, type Copy } from "../i18n";
import { setAllSeats, setRowCount, setRowSeats, setRowVip, setStage, swatchForRow } from "../plan";
import type { FloorPlan } from "../types";

interface FloorEditorProps {
  floor: FloorPlan;
  copy: Copy;
  onChange: (floor: FloorPlan) => void;
}

export function FloorEditor({ floor, copy, onChange }: FloorEditorProps) {
  const [seatDraft, setSeatDraft] = useState("10");

  return (
    <div className="space-y-6">
      <p className="text-lg">{copy.floorLead}</p>
      <div className="grid gap-4 rounded-2xl border border-line bg-card p-4 md:grid-cols-2">
        <CountField
          label={copy.rows}
          value={floor.rows.length}
          testId="row-count"
          onCommit={(count) => onChange(setRowCount(floor, count))}
        />
        <div>
          <label className="block text-sm text-muted" htmlFor="seat-draft">
            {copy.seats}
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id="seat-draft"
              data-testid="seat-draft"
              className={`${fieldClass} mt-0 max-w-28`}
              inputMode="numeric"
              value={seatDraft}
              onChange={(event) => setSeatDraft(event.target.value.replace(/[^\d]/g, ""))}
            />
            <button
              type="button"
              data-testid="apply-seats"
              className={secondaryButton}
              onClick={() => {
                if (!seatDraft.trim()) return;
                onChange(setAllSeats(floor, Number(seatDraft)));
              }}
            >
              {copy.applySeats}
            </button>
          </div>
        </div>
        <fieldset className="md:col-span-2">
          <legend className="text-sm text-muted">{copy.stage}</legend>
          <div className="mt-2 flex flex-wrap gap-4 text-base">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="stage"
                checked={floor.stage === "front"}
                onChange={() => onChange(setStage(floor, "front"))}
              />
              {copy.stageFront}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="stage"
                data-testid="stage-back"
                checked={floor.stage === "back"}
                onChange={() => onChange(setStage(floor, "back"))}
              />
              {copy.stageBack}
            </label>
          </div>
        </fieldset>
      </div>
      <ul className="space-y-3">
        {floor.rows.map((row, index) => {
          const swatch = swatchForRow(floor.rows, index);
          const rowNumber = index + 1;
          return (
            <li key={rowNumber} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-card px-4 py-3">
              <span className="min-w-24 text-lg font-medium">{format(copy.rowLabel, { row: rowNumber })}</span>
              <CountField
                label={copy.seats}
                value={row.seats}
                testId={`row-${rowNumber}-seats`}
                onCommit={(seats) => onChange(setRowSeats(floor, index, seats))}
              />
              <label className="flex items-center gap-2 text-base">
                <input
                  type="checkbox"
                  data-testid={`vip-row-${rowNumber}`}
                  checked={row.vip}
                  onChange={(event) => onChange(setRowVip(floor, index, event.target.checked))}
                />
                {copy.vipRow}
              </label>
              {swatch && (
                <span
                  data-testid={`vip-swatch-${rowNumber}`}
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm text-white"
                  style={{ backgroundColor: swatch.chip }}
                >
                  {copy.vipRow}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CountField({
  label,
  value,
  testId,
  onCommit,
}: {
  label: string;
  value: number;
  testId: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    if (!draft.trim()) {
      setDraft(String(value));
      return;
    }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    onCommit(parsed);
  };

  return (
    <label className="block text-sm text-muted">
      {label}
      <input
        data-testid={testId}
        className={`${fieldClass} max-w-28`}
        inputMode="numeric"
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ""))}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </label>
  );
}
