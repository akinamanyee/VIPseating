"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FloorEditor } from "./components/FloorEditor";
import { GuestList } from "./components/GuestList";
import { GuestSearch } from "./components/GuestSearch";
import { ImportPanel } from "./components/ImportPanel";
import { PlaceStep, ViewPlan } from "./components/PlaceStep";
import { PrintSheet } from "./components/PrintSheet";
import { PlaceEditPrompt, ProjectChrome } from "./components/ProjectChrome";
import { ProjectHome } from "./components/ProjectHome";
import { cx, primaryButton, secondaryButton } from "./cx";
import { downloadSeatingWorkbook } from "./exportSheet";
import { format, getCopy, loadedNoticeText, type Copy, type LoadNotice } from "./i18n";
import { openPrecedencePage, PRECEDENCE_URL } from "./precedence";
import { createProject, getProject, listProjects, postProject } from "./projectClient";
import {
  dismissLocalOffer,
  forgetProject,
  localOfferDismissed,
  moveLockToken,
  moveOwnerCode,
  readLang,
  readLockToken,
  readOwnerCode,
  readProjectCodes,
  rememberOwnerCode,
  rememberProject,
  writeEditorName,
  writeLang,
  writeLockToken,
} from "./projectIndex";
import type { ProjectDetail, ProjectError, ProjectSummary } from "./projectTypes";
import {
  initialState,
  loadState,
  patchGuest,
  placeGuest,
  restoreGuest,
  sanitizeState,
  trashGuest,
  unseatGuest,
  withPlan,
  type GuestPatch,
} from "./plan";
import { isShareCode, normalizeShareCode } from "./shareCode";
import { STEPS, STORAGE_KEY, type Assignments, type Guest, type Lang, type PlannerState, type StepId } from "./types";
import { useViewOnly } from "./useViewOnly";

export default function App({ joinCode }: { joinCode?: string }) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>("zh");
  const [state, setState] = useState<PlannerState>(() => initialState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [precedenceBlocked, setPrecedenceBlocked] = useState(false);
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [homeMessage, setHomeMessage] = useState("");
  const [showLocal, setShowLocal] = useState(false);
  const [ready, setReady] = useState(!joinCode);
  const [loadError, setLoadError] = useState<"" | "wrong" | "store">("");
  const [projectName, setProjectName] = useState("");
  const [code, setCode] = useState("");
  const [mine, setMine] = useState(false);
  const [lockName, setLockName] = useState<string | null>(null);
  const [events, setEvents] = useState<ProjectDetail["events"]>([]);
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const [completedBy, setCompletedBy] = useState<string | null>(null);
  const [purgeAt, setPurgeAt] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "failed" | "lost">("idle");
  const [loadNotice, setLoadNotice] = useState<LoadNotice | null>(null);
  const [finishNote, setFinishNote] = useState("");
  const [editAt, setEditAt] = useState<{ x: number; y: number } | null>(null);
  const stepBarRef = useRef<HTMLElement | null>(null);
  const viewOnly = useViewOnly();
  const copy = getCopy(joinCode ? state.lang : lang);
  const canEdit = Boolean(joinCode) && mine && !viewOnly;
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;
  const nameRef = useRef(projectName);
  nameRef.current = projectName;
  const codeRef = useRef(code);
  codeRef.current = code;
  const dirty = useRef(false);
  const saveTimer = useRef<number | null>(null);

  const applyDetail = (detail: ProjectDetail, replacePlan: boolean, step?: StepId) => {
    setCode(detail.code);
    setProjectName(detail.name);
    setMine(Boolean(detail.lock?.mine));
    setLockName(detail.lock?.name ?? null);
    setEvents(detail.events);
    setCompletedAt(detail.completedAt);
    setCompletedBy(detail.completedBy);
    setPurgeAt(detail.purgeAt);
    if (replacePlan) {
      const plan = sanitizeState(detail.plan);
      setState(step ? { ...plan, step } : plan);
      setLang(plan.lang);
      writeLang(plan.lang);
    }
  };

  const persist = async () => {
    const current = codeRef.current;
    if (!current || !canEditRef.current) return;
    setSaveStatus("saving");
    const result = await postProject<ProjectDetail>(current, readLockToken(current), {
      action: "save",
      name: nameRef.current,
      plan: stateRef.current,
    });
    if (!result.ok || !result.data) {
      if (result.error === "locked" || result.error === "not_found") {
        writeLockToken(current, "");
        setMine(false);
        setSaveStatus("lost");
      } else {
        setSaveStatus("failed");
      }
      return;
    }
    dirty.current = false;
    setSaveStatus("saved");
    applyDetail(result.data, false);
  };

  const scheduleSave = () => {
    if (!canEditRef.current) return;
    dirty.current = true;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void persist();
    }, 800);
  };

  useEffect(() => {
    setLang(readLang());
    setShowLocal(hasStoredPlan() && !localOfferDismissed());
    if (!joinCode) void refreshList(setSummaries, setHomeMessage, getCopy(readLang()));
  }, [joinCode]);

  useEffect(() => {
    if (!joinCode) return;
    let cancel = false;
    setReady(false);
    setLoadError("");
    void (async () => {
      const result = await getProject(joinCode, readLockToken(joinCode));
      if (cancel) return;
      if (!result.ok || !result.data) {
        setLoadError(result.error === "unavailable" ? "store" : "wrong");
        setReady(true);
        return;
      }
      rememberProject(result.data.code);
      applyDetail(result.data, true);
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [joinCode]);

  useEffect(() => {
    if (!joinCode || !ready || !code) return;
    const timer = window.setInterval(() => {
      void (async () => {
        const current = codeRef.current;
        if (!current || dirty.current) return;
        const result = await getProject(current, readLockToken(current));
        if (!result.ok || !result.data) return;
        const stillMine = Boolean(result.data.lock?.mine);
        if (canEditRef.current && !stillMine) {
          writeLockToken(current, "");
          setSaveStatus("lost");
          applyDetail(result.data, true);
          return;
        }
        if (!canEditRef.current) applyDetail(result.data, true);
        else applyDetail(result.data, false);
      })();
    }, 12000);
    return () => window.clearInterval(timer);
  }, [joinCode, ready, code]);

  useEffect(() => {
    setLoadNotice(null);
    setFinishNote("");
  }, [joinCode]);

  useEffect(() => {
    document.title = copy.title;
    document.documentElement.lang = (joinCode ? state.lang : lang) === "zh" ? "zh-Hant" : "en";
  }, [copy.title, joinCode, lang, state.lang]);

  useEffect(() => {
    const nav = stepBarRef.current;
    if (!nav) return;
    const apply = () => {
      document.documentElement.style.setProperty("--step-bar-offset", `${nav.offsetHeight + 8}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(nav);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--step-bar-offset");
    };
  }, [ready, viewOnly, joinCode]);

  const update = (recipe: (current: PlannerState) => PlannerState) => {
    if (!canEditRef.current) return;
    setState((current) => recipe(current));
    scheduleSave();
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
    if (!canEditRef.current) return "missing";
    const result = placeGuest(stateRef.current, guestId, seatId);
    if (!result.ok) return result.reason;
    setState((current) => {
      const next = placeGuest(current, guestId, seatId);
      if (!next.ok) return current;
      return { ...current, assignments: next.assignments };
    });
    scheduleSave();
    return "ok";
  };

  const setLanguage = (next: Lang) => {
    writeLang(next);
    setLang(next);
    setState((current) => ({ ...current, lang: next }));
    if (canEditRef.current) scheduleSave();
  };

  const explain = (error: ProjectError | "", holder = "") => {
    if (error === "name_required") return copy.editorNameRequired;
    if (error === "bad_code") return copy.codeMismatch;
    if (error === "not_found") return copy.wrongCode;
    if (error === "unavailable") return copy.storeUnavailable;
    if (error === "locked") return holder ? format(copy.someoneEditing, { name: holder }) : copy.lockLost;
    return copy.saveFailed;
  };

  if (!joinCode) {
    return (
      <div className="min-h-screen">
        <Header copy={copy} />
        <ProjectHome
          copy={copy}
          lang={lang}
          summaries={summaries}
          message={homeMessage}
          showLocal={showLocal}
          onLang={setLanguage}
          onCreate={async (name) => {
            if (!name.trim()) {
              setHomeMessage(copy.projectNameRequired);
              return;
            }
            const result = await createProject(name.trim(), { ...initialState(), lang });
            if (!result.ok || !result.data) {
              setHomeMessage(explain(result.error));
              return;
            }
            rememberProject(result.data.code);
            rememberOwnerCode(result.data.code, result.data.ownerCode);
            router.push(`/join/${result.data.code}`);
          }}
          onOpenCode={(raw) => {
            const next = normalizeShareCode(raw);
            if (!isShareCode(next)) {
              setHomeMessage(copy.wrongCode);
              return;
            }
            router.push(`/join/${next}`);
          }}
          onOpen={(next) => router.push(`/join/${next}`)}
          onSaveLocal={async (name) => {
            if (!name.trim()) {
              setHomeMessage(copy.projectNameRequired);
              return;
            }
            const result = await createProject(name.trim(), loadState());
            if (!result.ok || !result.data) {
              setHomeMessage(explain(result.error));
              return;
            }
            localStorage.removeItem(STORAGE_KEY);
            setShowLocal(false);
            rememberProject(result.data.code);
            rememberOwnerCode(result.data.code, result.data.ownerCode);
            router.push(`/join/${result.data.code}`);
          }}
          onDismissLocal={() => {
            dismissLocalOffer();
            setShowLocal(false);
          }}
        />
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen">
        <Header copy={copy} />
        <p className="mx-auto max-w-3xl px-5 py-8 text-lg" data-testid="project-loading">
          {copy.projectLoading}
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen">
        <Header copy={copy} />
        <main className="mx-auto max-w-3xl px-5 py-8">
          <p className="text-lg text-warn" data-testid="wrong-code">
            {loadError === "store" ? copy.storeUnavailable : copy.wrongCode}
          </p>
          <a href="/" className={`${secondaryButton} mt-4 inline-flex`}>
            {copy.backToProjects}
          </a>
        </main>
      </div>
    );
  }

  const beginEditing = async (name: string, stayOnPlace = false) => {
    if (!name.trim()) return copy.editorNameRequired;
    const result = await postProject<{ token: string; project: ProjectDetail }>(code, readLockToken(code), { action: "lock", name });
    if (!result.ok || !result.data?.project || !result.data.token) return explain(result.error, result.holder);
    writeLockToken(code, result.data.token);
    writeEditorName(name.trim());
    applyDetail(result.data.project, true, stayOnPlace ? "place" : undefined);
    return "";
  };

  const askToEdit = (x: number, y: number) => {
    if (mine || viewOnly || lockName) return;
    setEditAt((current) => current ?? { x, y });
  };

  const chrome = (
    <ProjectChrome
      copy={copy}
      lang={state.lang}
      code={code}
      name={projectName}
      canEdit={canEdit}
      narrow={viewOnly}
      lockName={lockName}
      mine={mine}
      events={events}
      completedBy={completedBy}
      completedAt={completedAt}
      purgeAt={purgeAt}
      ownerCode={readOwnerCode(code)}
      onName={(name) => {
        setProjectName(name);
        scheduleSave();
      }}
      onStart={(name) => beginEditing(name)}
      nameBoxElsewhere={Boolean(editAt) && state.step === "place" && !mine && !lockName}
      onTakeOver={async (name, owner) => {
        if (!name.trim()) return copy.editorNameRequired;
        const result = await postProject<{ token: string; project: ProjectDetail }>(code, "", { action: "takeover", name, owner });
        if (!result.ok || !result.data?.project || !result.data.token) return explain(result.error, result.holder);
        writeLockToken(code, result.data.token);
        writeEditorName(name.trim());
        applyDetail(result.data.project, true);
        return "";
      }}
      onRotate={async (confirm) => {
        const token = readLockToken(code);
        const result = await postProject<{ code: string; project: ProjectDetail }>(code, token, { action: "rotate", confirm });
        if (!result.ok || !result.data?.code) return explain(result.error, result.holder);
        moveLockToken(code, result.data.code, token);
        moveOwnerCode(code, result.data.code);
        forgetProject(code);
        rememberProject(result.data.code);
        router.replace(`/join/${result.data.code}`);
        return "";
      }}
      onDelete={async (confirm) => {
        const result = await postProject<{ deleted: boolean }>(code, "", { action: "delete", confirm });
        if (!result.ok) return explain(result.error, result.holder);
        forgetProject(code);
        router.push("/");
        return "";
      }}
      onComplete={async (name, confirm) => {
        const result = await postProject<ProjectDetail>(code, "", { action: "complete", name, confirm });
        if (!result.ok || !result.data) return explain(result.error, result.holder);
        applyDetail(result.data, false);
        return "";
      }}
      onUndo={async (name, confirm) => {
        const result = await postProject<ProjectDetail>(code, readLockToken(code), { action: "undo", name, confirm });
        if (!result.ok || !result.data) return explain(result.error, result.holder);
        applyDetail(result.data, false);
        return "";
      }}
      onBack={() => {
        if (dirty.current && canEditRef.current) void persist();
        router.push("/");
      }}
    />
  );

  return (
    <div className="min-h-screen">
      <header className="no-print border-b border-line bg-card">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-5 px-5 py-5">
          <div className="max-w-3xl">
            <h1 className="text-4xl font-semibold tracking-tight">{copy.title}</h1>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <div role="group" aria-label={copy.language} className="inline-flex rounded-full border border-line bg-paper p-1">
              <LangButton pressed={state.lang === "zh"} onClick={() => setLanguage("zh")}>
                {copy.langZh}
              </LangButton>
              <LangButton pressed={state.lang === "en"} testId="lang-en" onClick={() => setLanguage("en")}>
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
      {chrome}
      {viewOnly ? (
        <main className="no-print mx-auto max-w-[1440px] px-5 py-6">
          <ViewPlan guests={state.guests} floor={state.floor} assignments={state.assignments} copy={copy} lang={state.lang} />
        </main>
      ) : (
        <>
          <nav
            ref={stepBarRef}
            aria-label={copy.steps.place}
            className="no-print sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur"
          >
            <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-5 py-3">
              <ol className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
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
                    onClick={() => {
                      setState((current) => ({ ...current, step }));
                      if (canEditRef.current) scheduleSave();
                    }}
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
              <StepNav
                copy={copy}
                step={state.step}
                onStep={(step) => {
                  setState((current) => ({ ...current, step }));
                  if (canEditRef.current) scheduleSave();
                }}
              />
              <SaveStatus copy={copy} status={saveStatus} canEdit={canEdit} onSave={() => void persist()} />
            </div>
            {loadNotice && (
              <div data-testid="loaded-bar" className="bg-ink text-white">
                <p className="mx-auto max-w-[1440px] px-5 py-3 text-xl font-medium">
                  {loadedNoticeText(copy, state.lang, loadNotice)}
                </p>
              </div>
            )}
          </nav>
          <main className="no-print mx-auto max-w-[1440px] px-5 py-6">
            <div className={!canEdit && state.step !== "export" ? "pointer-events-none select-none opacity-80" : undefined}>
              {state.step === "import" && (
                <ImportPanel
                  guests={state.guests}
                  assignments={state.assignments}
                  copy={copy}
                  lang={state.lang}
                  onAdd={addGuests}
                  onUpdate={updateGuest}
                  onDelete={(id) => update((current) => withPlan(current, { guests: current.guests.filter((guest) => guest.id !== id) }))}
                  onClear={() => {
                    setLoadNotice(null);
                    update((current) => withPlan(current, { guests: [], trash: [], assignments: {} }));
                  }}
                  onNotice={setLoadNotice}
                />
              )}
              {state.step === "priority" && (
                <PriorityStep guests={state.guests} assignments={state.assignments} copy={copy} lang={state.lang} onUpdate={updateGuest} />
              )}
              {state.step === "floor" && (
                <FloorEditor floor={state.floor} copy={copy} onChange={(floor) => update((current) => withPlan(current, { floor }))} />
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
                  editing={canEdit}
                  someoneHoldsLock={Boolean(lockName) && !mine}
                  onAskToEdit={askToEdit}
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
            </div>
          </main>
        </>
      )}
      {editAt && state.step === "place" && !canEdit && !lockName && !viewOnly && (
        <PlaceEditPrompt copy={copy} x={editAt.x} y={editAt.y} onStart={(name) => beginEditing(name, true)} />
      )}
      <PrintSheet preview={!viewOnly && state.step === "export"} state={state} copy={copy} />
      {!viewOnly && state.step === "export" && canEdit && (
        <div className="no-print mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-5 pt-2 pb-8">
          <button
            type="button"
            data-testid="finish-editing"
            className={primaryButton}
            onClick={() => {
              void (async () => {
                const result = await postProject<ProjectDetail>(code, readLockToken(code), { action: "finish" });
                if (!result.ok || !result.data) {
                  setFinishNote(explain(result.error, result.holder));
                  return;
                }
                writeLockToken(code, "");
                applyDetail(result.data, false);
                setMine(false);
                setFinishNote("");
              })();
            }}
          >
            {copy.finishEditing}
          </button>
          <p className="text-base">{copy.finishHint}</p>
          {finishNote && (
            <p role="status" data-testid="finish-note" className="text-base text-warn">
              {finishNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Header({ copy }: { copy: Copy }) {
  return (
    <header className="no-print border-b border-line bg-card">
      <div className="mx-auto max-w-[1440px] px-5 py-5">
        <h1 className="text-4xl font-semibold tracking-tight">{copy.title}</h1>
      </div>
    </header>
  );
}

async function refreshList(
  setSummaries: (projects: ProjectSummary[]) => void,
  setMessage: (message: string) => void,
  copy: Copy,
) {
  const known = readProjectCodes();
  if (known.length === 0) {
    setSummaries([]);
    return;
  }
  const result = await listProjects(known);
  if (!result.ok || !result.data) {
    setMessage(copy.storeUnavailable);
    return;
  }
  const byCode = new Map(result.data.projects.map((project) => [project.code, project]));
  for (const knownCode of known) {
    if (!byCode.has(knownCode)) forgetProject(knownCode);
  }
  setSummaries(known.flatMap((knownCode) => {
    const project = byCode.get(knownCode);
    return project ? [project] : [];
  }));
}

function hasStoredPlan(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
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
      <GuestSearch copy={copy} lang={lang} query={query} onQuery={setQuery} guests={guests} assignments={assignments} showPriority />
      <GuestList guests={guests} assignments={assignments} copy={copy} lang={lang} mode="priority" query={query} onUpdate={onUpdate} />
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

function SaveStatus({
  copy,
  status,
  canEdit,
  onSave,
}: {
  copy: Copy;
  status: "idle" | "saving" | "saved" | "failed" | "lost";
  canEdit: boolean;
  onSave: () => void;
}) {
  if (status === "idle") return null;
  if (status === "failed" && canEdit) {
    return (
      <div className="flex shrink-0 items-center gap-2">
        <p role="status" data-testid="save-status" className="text-base whitespace-nowrap text-warn">
          {copy.saveFailed}
        </p>
        <button type="button" data-testid="save-project" className={primaryButton} onClick={onSave}>
          {copy.saveProject}
        </button>
      </div>
    );
  }
  const text = status === "saving" ? copy.saving : status === "saved" ? copy.saved : status === "failed" ? copy.saveFailed : copy.lockLost;
  return (
    <p role="status" data-testid="save-status" className="shrink-0 text-base whitespace-nowrap">
      {text}
    </p>
  );
}

function StepNav({ copy, step, onStep }: { copy: Copy; step: StepId; onStep: (step: StepId) => void }) {
  const index = STEPS.indexOf(step);
  const previous = STEPS[index - 1];
  const next = STEPS[index + 1];
  return (
    <div className="flex shrink-0 items-center gap-2">
      {previous && (
        <button type="button" data-testid="step-back" className={secondaryButton} onClick={() => onStep(previous)}>
          {copy.back}
        </button>
      )}
      {next && (
        <button type="button" data-testid="step-next" className={primaryButton} onClick={() => onStep(next)}>
          {copy.next}
        </button>
      )}
    </div>
  );
}
