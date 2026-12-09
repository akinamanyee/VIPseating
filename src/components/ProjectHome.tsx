import { useState } from "react";
import { fieldClass, primaryButton, secondaryButton } from "../cx";
import { downloadGuestTemplate } from "../guestTemplate";
import { format, type Copy } from "../i18n";
import { formatWhen } from "../formatWhen";
import type { ProjectSummary } from "../projectTypes";
import type { Lang } from "../types";

interface ProjectHomeProps {
  copy: Copy;
  lang: Lang;
  summaries: ProjectSummary[];
  message: string;
  showLocal: boolean;
  onLang: (lang: Lang) => void;
  onCreate: (name: string) => Promise<void>;
  onOpenCode: (code: string) => void;
  onOpen: (code: string) => void;
  onSaveLocal: (name: string) => Promise<void>;
  onDismissLocal: () => void;
}

export function ProjectHome({
  copy,
  lang,
  summaries,
  message,
  showLocal,
  onLang,
  onCreate,
  onOpenCode,
  onOpen,
  onSaveLocal,
  onDismissLocal,
}: ProjectHomeProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [localName, setLocalName] = useState("");

  return (
    <main className="mx-auto max-w-3xl px-5 py-6">
      <div className="mb-4 flex justify-end">
        <div role="group" aria-label={copy.language} className="inline-flex rounded-full border border-line bg-paper p-1">
          <button type="button" aria-pressed={lang === "zh"} className={langButton(lang === "zh")} onClick={() => onLang("zh")}>
            {copy.langZh}
          </button>
          <button type="button" data-testid="lang-en" aria-pressed={lang === "en"} className={langButton(lang === "en")} onClick={() => onLang("en")}>
            {copy.langEn}
          </button>
        </div>
      </div>
      <p className="text-lg">{copy.projectsLead}</p>
      {message && (
        <p role="status" data-testid="home-message" className="mt-3 text-base text-warn">
          {message}
        </p>
      )}
      {showLocal && (
        <form
          data-testid="save-local-plan"
          className="mt-4 rounded-2xl border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void onSaveLocal(localName);
          }}
        >
          <p>{copy.localOffer}</p>
          <label className="mt-3 block text-sm text-muted">
            {copy.projectName}
            <input data-testid="local-project-name" className={fieldClass} value={localName} onChange={(event) => setLocalName(event.target.value)} />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>
              {copy.saveLocal}
            </button>
            <button type="button" className={secondaryButton} onClick={onDismissLocal}>
              {copy.dismissLocal}
            </button>
          </div>
        </form>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <form
          data-testid="new-project"
          className="rounded-2xl border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate(name);
          }}
        >
          <h2 className="text-xl font-semibold">{copy.newProject}</h2>
          <label className="mt-3 block text-sm text-muted">
            {copy.projectName}
            <input data-testid="project-name" className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="submit" data-testid="create-project" className={`${primaryButton} mt-3`}>
            {copy.createProject}
          </button>
        </form>
        <form
          data-testid="open-code"
          className="rounded-2xl border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            onOpenCode(code);
          }}
        >
          <h2 className="text-xl font-semibold">{copy.openCode}</h2>
          <label className="mt-3 block text-sm text-muted">
            {copy.codeLabel}
            <input data-testid="code-input" className={fieldClass} value={code} onChange={(event) => setCode(event.target.value)} autoCapitalize="characters" />
          </label>
          <button type="submit" data-testid="open-code-submit" className={`${primaryButton} mt-3`}>
            {copy.openCodeAction}
          </button>
        </form>
      </div>
      <div className="mt-4">
        <p className="text-lg" data-testid="column-rule">
          {copy.columnRule}
        </p>
        <button type="button" data-testid="blank-guest-list" className={`${secondaryButton} mt-3`} onClick={() => void downloadGuestTemplate(copy, lang)}>
          {copy.templateButton}
        </button>
        <p className="mt-2 text-sm text-muted" data-testid="template-hint">
          {copy.templateHint}
        </p>
      </div>
      {summaries.length === 0 ? (
        <p className="mt-8 text-lg" data-testid="project-empty">
          {copy.projectEmpty}
        </p>
      ) : (
        <ul className="mt-8 space-y-3" data-testid="project-list">
          {summaries.map((project) => (
            <li key={project.code}>
              <button
                type="button"
                data-testid={`open-${project.code}`}
                className="w-full rounded-2xl border border-line bg-card p-4 text-left"
                onClick={() => onOpen(project.code)}
              >
                <span className="block text-xl font-semibold">{project.name}</span>
                <span className="mt-1 block text-sm text-muted">{project.code}</span>
                <span className="mt-1 block text-base">
                  {project.finished
                    ? format(copy.lastFinished, { name: project.finished.name, when: formatWhen(project.finished.at, lang) })
                    : copy.notFinished}
                </span>
                {project.purgeAt && (
                  <span className="mt-1 block text-base text-warn">{format(copy.purgeOn, { when: formatWhen(project.purgeAt, lang) })}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function langButton(pressed: boolean): string {
  return `min-h-10 rounded-full px-4 py-1 text-base ${pressed ? "bg-accent text-white" : "text-ink"}`;
}
