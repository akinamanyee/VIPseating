import { useEffect, useState } from "react";
import { fieldClass, primaryButton, secondaryButton } from "../cx";
import { placeEditorNameBox } from "../editPrompt";
import { format, type Copy } from "../i18n";
import { formatWhen } from "../formatWhen";
import type { ProjectEvent } from "../projectTypes";
import type { Lang } from "../types";

interface ProjectChromeProps {
  copy: Copy;
  lang: Lang;
  code: string;
  name: string;
  canEdit: boolean;
  narrow: boolean;
  lockName: string | null;
  mine: boolean;
  events: ProjectEvent[];
  completedBy: string | null;
  completedAt: string | null;
  purgeAt: string | null;
  ownerCode: string;
  onName: (name: string) => void;
  onStart: (name: string) => Promise<string>;
  onTakeOver: (name: string, ownerCode: string) => Promise<string>;
  onRotate: (confirm: string) => Promise<string>;
  onDelete: (confirm: string) => Promise<string>;
  onComplete: (name: string, confirm: string) => Promise<string>;
  onUndo: (name: string, confirm: string) => Promise<string>;
  onBack: () => void;
  /** The name box is open beside a drag or a seat change, so the header copy stays hidden. */
  nameBoxElsewhere?: boolean;
}

export function ProjectChrome(props: ProjectChromeProps) {
  const { copy, lang, code, mine, narrow, lockName, purgeAt, completedAt, completedBy, ownerCode, events } = props;
  const [takeoverCode, setTakeoverCode] = useState("");
  const [origin, setOrigin] = useState("");
  const [editorName, setEditorName] = useState("");
  const [confirm, setConfirm] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"rotate" | "delete" | "complete" | "undo" | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const link = `${origin}/join/${code}`;

  return (
    <section className="no-print border-b border-line bg-card" data-testid="project-chrome">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <button type="button" className={secondaryButton} onClick={props.onBack}>
            {copy.backToProjects}
          </button>
          {props.canEdit ? (
            <label className="min-w-64 flex-1 text-sm text-muted">
              {copy.projectName}
              <input data-testid="open-project-name" className={fieldClass} value={props.name} onChange={(event) => props.onName(event.target.value)} />
            </label>
          ) : (
            <h2 className="text-2xl font-semibold" data-testid="open-project-name">
              {props.name}
            </h2>
          )}
        </div>
        <p data-testid="lock-status">
          {mine ? copy.youAreEditing : lockName ? format(copy.someoneEditing, { name: lockName }) : narrow ? copy.viewOnly : copy.nobodyEditing}
        </p>
        {!narrow && !mine && !lockName && !props.nameBoxElsewhere && (
          <NameAction
            copy={copy}
            testId="start-editing"
            label={copy.startEditing}
            name={editorName}
            onName={setEditorName}
            onSubmit={async () => setNote(await props.onStart(editorName))}
          />
        )}
        {!narrow && !mine && Boolean(lockName) && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void props.onTakeOver(editorName, takeoverCode || ownerCode).then(setNote);
            }}
          >
            <label className="text-sm text-muted">
              {copy.editorName}
              <input data-testid="editor-name" className={fieldClass} value={editorName} onChange={(event) => setEditorName(event.target.value)} />
            </label>
            <label className="text-sm text-muted">
              {copy.ownerCodeLabel}
              <input data-testid="takeover-owner" className={fieldClass} value={takeoverCode || ownerCode} onChange={(event) => setTakeoverCode(event.target.value)} autoCapitalize="characters" />
            </label>
            <button type="submit" data-testid="take-over" className={primaryButton}>
              {copy.takeOver}
            </button>
          </form>
        )}
        {note && (
          <p role="status" data-testid="chrome-note">
            {note}
          </p>
        )}
        <div className="rounded-2xl border border-line bg-paper p-4" data-testid="share-panel">
          <p>{copy.shareHint}</p>
          <p className="mt-3 text-sm text-muted">{copy.linkLabel}</p>
          <p className="break-all text-base" data-testid="share-link">
            {link}
          </p>
          <p className="mt-3 text-sm text-muted">{copy.codeLabel}</p>
          <p className="break-all font-mono text-base" data-testid="share-code">
            {code}
          </p>
          {ownerCode && (
            <>
              <p className="mt-3 text-sm text-muted">{copy.ownerCodeLabel}</p>
              <p className="break-all font-mono text-base" data-testid="owner-code">
                {ownerCode}
              </p>
              <p className="mt-1 text-sm text-muted">{copy.ownerCodeHint}</p>
            </>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={() => void copyText(link, copy, setNote)}>
              {copy.copyLink}
            </button>
            <button type="button" className={secondaryButton} onClick={() => void copyText(code, copy, setNote)}>
              {copy.copyCode}
            </button>
          </div>
        </div>
        {purgeAt && completedAt && (
          <p data-testid="purge-date" className="text-base text-warn">
            {completedBy ? `${format(copy.completedBy, { name: completedBy, when: formatWhen(completedAt, lang) })} ` : ""}
            {format(copy.purgeOn, { when: formatWhen(purgeAt, lang) })}
          </p>
        )}
        <div>
          <h3 className="text-lg font-semibold">{copy.editRecord}</h3>
          {events.length === 0 ? (
            <p data-testid="edit-record">{copy.noRecord}</p>
          ) : (
            <ul className="mt-2 space-y-1" data-testid="edit-record">
              {events.map((event, index) => (
                <li key={`${event.at}-${event.kind}-${index}`}>
                  {format(eventTemplate(copy, event.kind), { name: event.name })} · {formatWhen(event.at, lang)}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="rotate-code" className={secondaryButton} onClick={() => setMode(mode === "rotate" ? null : "rotate")}>
            {copy.newCode}
          </button>
          <button type="button" data-testid="mark-completed" className={secondaryButton} onClick={() => setMode(mode === "complete" ? null : "complete")}>
            {copy.markCompleted}
          </button>
          {completedAt && (
            <button type="button" data-testid="undo-completed" className={secondaryButton} onClick={() => setMode(mode === "undo" ? null : "undo")}>
              {copy.undoCompleted}
            </button>
          )}
          <button type="button" data-testid="delete-project" className={secondaryButton} onClick={() => setMode(mode === "delete" ? null : "delete")}>
            {copy.deleteProject}
          </button>
        </div>
        {mode === "rotate" && <p className="text-sm text-muted">{copy.newCodeHint}</p>}
        {mode === "complete" && <p className="text-sm text-muted">{copy.markCompletedHint}</p>}
        {mode === "delete" && <p className="text-sm text-muted">{copy.deleteHint}</p>}
        {mode && (
          <form
            className="rounded-2xl border border-line bg-paper p-4"
            data-testid="confirm-panel"
            onSubmit={(event) => {
              event.preventDefault();
              const current = mode;
              void (async () => {
                const message = await runMode(props, current, editorName, confirm);
                setNote(message);
                if (!message) {
                  setMode(null);
                  setConfirm("");
                }
              })();
            }}
          >
            {(mode === "complete" || mode === "undo") && (
              <label className="block text-sm text-muted">
                {copy.editorName}
                <input data-testid="confirm-name" className={fieldClass} value={editorName} onChange={(event) => setEditorName(event.target.value)} />
              </label>
            )}
            <label className="mt-2 block text-sm text-muted">
              {copy.confirmCode}
              <input data-testid="confirm-code" className={fieldClass} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoCapitalize="characters" />
            </label>
            <button type="submit" data-testid="confirm-action" className={`${primaryButton} mt-3`}>
              {mode === "delete" ? copy.confirmDelete : mode === "complete" ? copy.markCompleted : mode === "undo" ? copy.undoCompleted : copy.newCode}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

function eventTemplate(copy: Copy, kind: ProjectEvent["kind"]): string {
  if (kind === "started") return copy.eventStarted;
  if (kind === "finished") return copy.eventFinished;
  if (kind === "abandoned") return copy.eventAbandoned;
  if (kind === "takeover") return copy.eventTakeover;
  if (kind === "completed") return copy.eventCompleted;
  return copy.eventUndo;
}

async function copyText(value: string, copy: Copy, setNote: (note: string) => void) {
  try {
    await navigator.clipboard.writeText(value);
    setNote(copy.copied);
  } catch {
    setNote(copy.copyFailed);
  }
}

async function runMode(
  props: ProjectChromeProps,
  mode: "rotate" | "delete" | "complete" | "undo",
  name: string,
  confirm: string,
): Promise<string> {
  if (mode === "rotate") return props.onRotate(confirm);
  if (mode === "delete") return props.onDelete(confirm);
  if (mode === "complete") return props.onComplete(name, confirm);
  return props.onUndo(name, confirm);
}

function NameAction({
  copy,
  testId,
  label,
  name,
  onName,
  onSubmit,
  autoFocus = false,
  note = "",
}: {
  copy: Copy;
  testId: string;
  label: string;
  name: string;
  onName: (name: string) => void;
  onSubmit: () => Promise<void>;
  autoFocus?: boolean;
  note?: string;
}) {
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <label className="text-sm text-muted">
        {copy.editorName}
        <input
          data-testid="editor-name"
          className={fieldClass}
          value={name}
          autoFocus={autoFocus}
          onChange={(event) => onName(event.target.value)}
        />
      </label>
      <button type="submit" data-testid={testId} className={primaryButton}>
        {label}
      </button>
      {note && (
        <p role="status" data-testid="edit-prompt-note" className="w-full text-base text-warn">
          {note}
        </p>
      )}
    </form>
  );
}

/** The same name box, beside the drag or the seat they tried to change. */
export function PlaceEditPrompt({
  copy,
  x,
  y,
  onStart,
}: {
  copy: Copy;
  x: number;
  y: number;
  onStart: (name: string) => Promise<string>;
}) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const spot = placeEditorNameBox(x, y, 320, 148, window.innerWidth, window.innerHeight);
  return (
    <div
      data-testid="edit-prompt"
      className="pointer-events-auto fixed z-[60] w-80 rounded-2xl border border-line bg-card p-3 shadow-lg"
      style={{ left: spot.left, top: spot.top }}
    >
      <NameAction
        copy={copy}
        testId="start-editing"
        label={copy.startEditing}
        name={name}
        onName={setName}
        autoFocus
        note={note}
        onSubmit={async () => setNote(await onStart(name))}
      />
    </div>
  );
}
