import { useState } from "react";
import { fieldClass, primaryButton, secondaryButton } from "../cx";
import { format, type Copy } from "../i18n";
import { downloadGuestTemplate } from "../guestTemplate";
import { guestsFromPaste, guestsFromXlsx, type ImportResult } from "../importGuests";
import type { GuestPatch } from "../plan";
import { blankGuest, type Assignments, type Guest, type Lang } from "../types";
import { GuestSearch } from "./GuestSearch";
import { EmptyState, GuestList } from "./GuestList";

interface ImportPanelProps {
  guests: Guest[];
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  onAdd: (guests: Guest[]) => void;
  onUpdate: (id: string, patch: GuestPatch) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export function ImportPanel({ guests, assignments, copy, lang, onAdd, onUpdate, onDelete, onClear }: ImportPanelProps) {
  const [paste, setPaste] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({ name: "", title: "", company: "" });
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<"top" | "bottom" | null>(null);

  const applyResult = (result: ImportResult) => {
    if (result.error === "no-name-column") {
      setMessage({ tone: "error", text: copy.importNoName });
      return;
    }
    if (result.guests.length === 0) {
      setMessage({ tone: "error", text: copy.importEmpty });
      return;
    }
    onAdd(result.guests);
    const base =
      result.skipped > 0
        ? format(copy.importedSkipped, { count: result.guests.length, skipped: result.skipped })
        : format(copy.imported, { count: result.guests.length });
    const extra = result.truncated ? ` ${format(copy.truncated, { count: result.guests.length })}` : "";
    setMessage({ tone: "ok", text: `${base}${extra}` });
  };

  return (
    <div className="space-y-6">
      <p className="text-lg">{copy.importLead}</p>
      {guests.length > 0 && (
        <ClearGuests
          copy={copy}
          confirming={confirming === "top"}
          onAsk={() => setConfirming("top")}
          onConfirm={() => {
            onClear();
            setConfirming(null);
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-card p-4">
          <label className="block text-base font-medium" htmlFor="guest-paste">
            {copy.pasteLabel}
          </label>
          <textarea
            id="guest-paste"
            data-testid="paste-input"
            className={`${fieldClass} min-h-36`}
            placeholder={copy.pastePlaceholder}
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
          />
          <button
            type="button"
            data-testid="paste-import"
            className={`${primaryButton} mt-3`}
            onClick={() => {
              const result = guestsFromPaste(paste);
              applyResult(result);
              if (!result.error && result.guests.length > 0) setPaste("");
            }}
          >
            {copy.pasteAction}
          </button>
        </section>
        <section className="rounded-2xl border border-line bg-card p-4">
          <h2 className="text-base font-medium">{copy.fileAction}</h2>
          <p className="mt-1 text-sm text-muted">{copy.fileHint}</p>
          <button type="button" data-testid="blank-guest-list" className={`${secondaryButton} mt-3`} onClick={() => void downloadGuestTemplate(copy, lang)}>
            {copy.templateButton}
          </button>
          <p className="mt-2 text-sm text-muted" data-testid="template-hint">
            {copy.templateHint}
          </p>
          <label className={`${secondaryButton} mt-3 cursor-pointer`}>
            {copy.fileAction}
            <input
              data-testid="file-import"
              className="sr-only"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (!file) return;
                void (async () => {
                  try {
                    if (!file.name.toLowerCase().endsWith(".xlsx")) {
                      setMessage({ tone: "error", text: copy.importFailed });
                      return;
                    }
                    applyResult(await guestsFromXlsx(file));
                  } catch {
                    setMessage({ tone: "error", text: copy.importFailed });
                  } finally {
                    input.value = "";
                  }
                })();
              }}
            />
          </label>
          <form
            className="mt-6 space-y-2 border-t border-line pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.name.trim()) {
                setMessage({ tone: "error", text: copy.nameRequired });
                return;
              }
              onAdd([blankGuest(draft)]);
              setDraft({ name: "", title: "", company: "" });
              setMessage({ tone: "ok", text: format(copy.imported, { count: 1 }) });
            }}
          >
            <h2 className="text-base font-medium">{copy.addLegend}</h2>
            <label className="block text-sm text-muted">
              {copy.name}
              <input
                data-testid="add-name"
                className={fieldClass}
                value={draft.name}
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              />
            </label>
            <label className="block text-sm text-muted">
              {copy.titleField}
              <input
                data-testid="add-title"
                className={fieldClass}
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label className="block text-sm text-muted">
              {copy.company}
              <input
                data-testid="add-company"
                className={fieldClass}
                value={draft.company}
                onChange={(event) => setDraft((current) => ({ ...current, company: event.target.value }))}
              />
            </label>
            <button type="submit" data-testid="add-guest" className={`${primaryButton} mt-2`}>
              {copy.addGuest}
            </button>
          </form>
        </section>
      </div>
      {message && (
        <p
          role="status"
          data-testid="import-message"
          className={message.tone === "error" ? "text-base text-warn" : "text-base text-ink"}
        >
          {message.text}
        </p>
      )}
      {guests.length === 0 ? (
        <EmptyState copy={copy} />
      ) : (
        <>
          <GuestSearch
            copy={copy}
            lang={lang}
            query={query}
            onQuery={setQuery}
            guests={guests}
            assignments={assignments}
          />
          <GuestList
            guests={guests}
            assignments={assignments}
            copy={copy}
            lang={lang}
            mode="import"
            query={query}
            onUpdate={onUpdate}
            onDelete={onDelete}
          />
          <ClearGuests
            copy={copy}
            confirming={confirming === "bottom"}
            onAsk={() => setConfirming("bottom")}
            onConfirm={() => {
              onClear();
              setConfirming(null);
            }}
            onCancel={() => setConfirming(null)}
          />
        </>
      )}
    </div>
  );
}

function ClearGuests({
  copy,
  confirming,
  onAsk,
  onConfirm,
  onCancel,
}: {
  copy: Copy;
  confirming: boolean;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (confirming) {
    return (
      <div className="rounded-2xl border border-[#e7c4b8] bg-[#fff7f3] p-4" data-testid="clear-confirm">
        <p>{copy.clearConfirm}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" data-testid="confirm-clear" className={primaryButton} onClick={onConfirm}>
            {copy.confirmClear}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            {copy.cancel}
          </button>
        </div>
      </div>
    );
  }
  return (
    <button
      type="button"
      data-testid="clear-guests"
      className="text-base font-medium text-warn underline-offset-2 hover:underline"
      onClick={onAsk}
    >
      {copy.clearGuests}
    </button>
  );
}
