import { useEffect, useRef, useState } from "react";
import { FloorEditor } from "./components/FloorEditor";
import { GuestList } from "./components/GuestList";
import { GuestSearch } from "./components/GuestSearch";
import { ImportPanel } from "./components/ImportPanel";
import { PlaceStep, ViewPlan } from "./components/PlaceStep";
import { PrintSheet } from "./components/PrintSheet";
import { cx, primaryButton, secondaryButton } from "./cx";
import { downloadSeatingWorkbook } from "./exportSheet";
import { getCopy, type Copy } from "./i18n";
import { openPrecedencePage, PRECEDENCE_URL } from "./precedence";
import {
  loadState,
  patchGuest,
  placeGuest,
  restoreGuest,
  saveState,
  trashGuest,
  unseatGuest,
  withPlan,
  type GuestPatch,
} from "./plan";
import { STEPS, type Assignments, type Guest, type Lang, type PlannerState, type StepId } from "./types";
import { useViewOnly } from "./useViewOnly";

export default function App() {
  const [state, setState] = useState<PlannerState>(() => loadState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [precedenceBlocked, setPrecedenceBlocked] = useState(false);
  const viewOnly = useViewOnly();
  const copy = getCopy(state.lang);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    document.title = copy.title;
    document.documentElement.lang = state.lang === "zh" ? "zh-Hant" : "en";
  }, [copy.title, state.lang]);

  const update = (recipe: (current: PlannerState) => PlannerState) => {
    setState((current) => recipe(current));
  };

  const addGuests = (incoming: Guest[]) => {
    update((current) => withPlan(current, { guests: [...current.guests, ...incoming.filter((guest) => guest.name.trim())] }));
  };

  const updateGuest = (id: string, patch: GuestPatch) => {
    update((current) =>
      withPlan(current, {
        guests: current.guests.map((guest) => (guest.id === id ? patchGuest(guest, patch) : guest)),
      }),
    );
  };

  const place = (guestId: string, seatId: string): "ok" | "occupied" | "missing" => {
    const result = placeGuest(stateRef.current, guestId, seatId);
    if (!result.ok) return result.reason;
    setState((current) => {
      const next = placeGuest(current, guestId, seatId);
      if (!next.ok) return current;
      return { ...current, assignments: next.assignments };
    });
    return "ok";
  };

  return (
    <div className="min-h-screen">
      <header className="no-print border-b border-line bg-card">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-5 px-5 py-5">
          <div className="max-w-3xl">
            <p className="text-sm font-medium tracking-[0.18em] text-accent">{copy.kicker}</p>
            <h1 className="mt-1 text-4xl font-semibold tracking-tight">{copy.title}</h1>
            <p className="mt-2 text-lg text-muted">{copy.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <div role="group" aria-label={copy.language} className="inline-flex rounded-full border border-line bg-paper p-1">
              <LangButton pressed={state.lang === "zh"} onClick={() => update((current) => ({ ...current, lang: "zh" }))}>
                {copy.langZh}
              </LangButton>
              <LangButton pressed={state.lang === "en"} testId="lang-en" onClick={() => update((current) => ({ ...current, lang: "en" }))}>
                {copy.langEn}
              </LangButton>
            </div>
            <div className="max-w-xs">
              <a
                href={PRECEDENCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="precedence-link"
                className={secondaryButton}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                  event.preventDefault();
                  setPrecedenceBlocked(!openPrecedencePage());
                }}
              >
                {copy.precedence}
              </a>
              <p className="mt-2 text-sm text-muted">{copy.precedenceHint}</p>
            </div>
          </div>
        </div>
        {precedenceBlocked && (
          <p role="status" data-testid="precedence-blocked" className="mx-auto max-w-[1440px] px-5 pb-4 text-base text-warn">
            {copy.precedenceBlocked}
          </p>
        )}
      </header>

      {viewOnly ? (
          <main className="no-print mx-auto max-w-[1440px] px-5 py-6">
          <ViewPlan
            guests={state.guests}
            floor={state.floor}
            assignments={state.assignments}
            copy={copy}
            lang={state.lang}
          />
        </main>
      ) : (
        <>
          <nav aria-label={copy.steps.place} className="no-print sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
            <ol className="mx-auto flex max-w-[1440px] gap-2 overflow-x-auto px-5 py-3">
              {STEPS.map((step, index) => (
                <li key={step}>
                  <button
                    type="button"
                    data-testid={`step-${step}`}
                    aria-current={state.step === step ? "step" : undefined}
                    className={cx(
                      "flex items-center gap-2 rounded-full px-3 py-2 text-base whitespace-nowrap",
                      state.step === step ? "bg-accent text-white" : "bg-card text-ink hover:bg-white",
                    )}
                    onClick={() => update((current) => ({ ...current, step }))}
                  >
                    <span className={cx("grid h-7 w-7 place-items-center rounded-full text-sm", state.step === step ? "bg-white/20" : "bg-paper")}>
                      {index + 1}
                    </span>
                    {copy.steps[step]}
                    {step === "priority" && <span className="text-sm opacity-80">{copy.stepOptional}</span>}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <main className="no-print mx-auto max-w-[1440px] px-5 py-6">
            {state.step === "import" && (
              <ImportPanel
                guests={state.guests}
                assignments={state.assignments}
                copy={copy}
                lang={state.lang}
                onAdd={addGuests}
                onUpdate={updateGuest}
                onDelete={(id) => update((current) => withPlan(current, { guests: current.guests.filter((guest) => guest.id !== id) }))}
                onClear={() => update((current) => withPlan(current, { guests: [], trash: [], assignments: {} }))}
              />
            )}
            {state.step === "priority" && (
              <PriorityStep
                guests={state.guests}
                assignments={state.assignments}
                copy={copy}
                lang={state.lang}
                onUpdate={updateGuest}
              />
            )}
            {state.step === "floor" && (
              <FloorEditor
                floor={state.floor}
                copy={copy}
                onChange={(floor) => update((current) => withPlan(current, { floor }))}
              />
            )}
            {state.step === "place" && (
              <PlaceStep
                guests={state.guests}
                trash={state.trash}
                floor={state.floor}
                assignments={state.assignments}
                copy={copy}
                lang={state.lang}
                onPlace={place}
                onUnseat={(guestId) => update((current) => ({ ...current, assignments: unseatGuest(current.assignments, guestId) }))}
                onTrash={(guestId) => update((current) => trashGuest(current, guestId))}
                onRestore={(guestId) => update((current) => restoreGuest(current, guestId))}
                onUpdate={updateGuest}
                onAdd={addGuests}
              />
            )}
            {state.step === "export" && (
              <div className="space-y-4">
                <p className="text-lg">{copy.exportLead}</p>
                <div className="flex flex-wrap items-start gap-3">
                  <button type="button" data-testid="print-button" className={primaryButton} onClick={() => window.print()}>
                    {copy.print}
                  </button>
                  <div className="max-w-sm">
                    <button type="button" data-testid="save-pdf" className={secondaryButton} onClick={() => window.print()}>
                      {copy.savePdf}
                    </button>
                    <p className="mt-2 text-sm text-muted" data-testid="save-pdf-hint">
                      {copy.savePdfHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="save-excel"
                    className={secondaryButton}
                    onClick={() => {
                      void downloadSeatingWorkbook(state.floor, state.guests, state.assignments, copy, state.lang);
                    }}
                  >
                    {copy.saveExcel}
                  </button>
                </div>
              </div>
            )}
            <StepNav copy={copy} step={state.step} onStep={(step) => update((current) => ({ ...current, step }))} />
          </main>
        </>
      )}
      <PrintSheet preview={!viewOnly && state.step === "export"} state={state} copy={copy} />
    </div>
  );
}

function PriorityStep({
  guests,
  assignments,
  copy,
  lang,
  onUpdate,
}: {
  guests: Guest[];
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  onUpdate: (id: string, patch: GuestPatch) => void;
}) {
  const [query, setQuery] = useState("");
  return (
    <div className="space-y-4">
      <p className="text-lg">{copy.priorityLead}</p>
      <GuestSearch
        copy={copy}
        lang={lang}
        query={query}
        onQuery={setQuery}
        guests={guests}
        assignments={assignments}
        showPriority
      />
      <GuestList
        guests={guests}
        assignments={assignments}
        copy={copy}
        lang={lang}
        mode="priority"
        query={query}
        onUpdate={onUpdate}
      />
    </div>
  );
}

function LangButton({
  pressed,
  onClick,
  children,
  testId,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={pressed}
      className={cx("min-h-10 rounded-full px-4 py-1 text-base", pressed ? "bg-accent text-white" : "text-ink")}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function StepNav({ copy, step, onStep }: { copy: Copy; step: StepId; onStep: (step: StepId) => void }) {
  const index = STEPS.indexOf(step);
  const previous = STEPS[index - 1];
  const next = STEPS[index + 1];
  return (
    <div className="mt-8 flex items-center justify-between gap-3">
      {previous ? (
        <button type="button" className={secondaryButton} onClick={() => onStep(previous)}>
          {copy.back}
        </button>
      ) : (
        <span />
      )}
      {next && (
        <button type="button" data-testid="step-next" className={primaryButton} onClick={() => onStep(next)}>
          {copy.next}
        </button>
      )}
    </div>
  );
}
