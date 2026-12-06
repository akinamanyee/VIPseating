export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-accent px-4 py-2 text-base font-medium text-white hover:bg-[#732626]";

export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-card px-4 py-2 text-base font-medium text-ink hover:bg-[#f7f1e6]";

export const fieldClass =
  "mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-lg text-ink";
