const HAN = /\p{Script=Han}/u;

export interface SeatNamePart {
  script: "zh" | "en";
  text: string;
}

/** Chinese runs go down the seat. Everything else stays across, in the stored order. */
export function seatNameParts(name: string): SeatNamePart[] {
  const parts: SeatNamePart[] = [];
  let current: SeatNamePart | null = null;
  const push = () => {
    if (!current) return;
    const text = current.text.trim();
    if (text) parts.push({ script: current.script, text });
    current = null;
  };
  for (const char of name) {
    if (/\s/u.test(char)) {
      if (current?.script === "en") current.text += char;
      else push();
      continue;
    }
    const script = HAN.test(char) ? "zh" : "en";
    if (!current || current.script !== script) {
      push();
      current = { script, text: char };
    } else {
      current.text += char;
    }
  }
  push();
  return parts;
}

/**
 * Print seats are narrow and equal width. Break at each space so the words stack
 * inside the box. A single word stays whole and is drawn smaller when it is long.
 */
export function printEnglishLines(text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 ? words : [];
}

export function printEnglishIsLong(text: string): boolean {
  return text.split(/\s+/).some((word) => [...word].length >= 8);
}

/** A short English name stays one line. A long one uses a second line, not one letter per line. */
export function englishSeatLines(text: string): string[] {
  if (text.length <= 10) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    let splitAt = 1;
    let smallestGap = Number.POSITIVE_INFINITY;
    for (let index = 1; index < words.length; index += 1) {
      const gap = Math.abs(words.slice(0, index).join(" ").length - words.slice(index).join(" ").length);
      if (gap < smallestGap) {
        smallestGap = gap;
        splitAt = index;
      }
    }
    return [words.slice(0, splitAt).join(" "), words.slice(splitAt).join(" ")];
  }
  const mid = Math.ceil(text.length / 2);
  return [text.slice(0, mid), text.slice(mid)];
}

export function SeatName({ name, layout = "place" }: { name: string; layout?: "place" | "print" }) {
  const parts = seatNameParts(name);
  if (parts.length === 0) return null;
  return (
    <span data-testid="seat-name" className="mt-1 flex w-full min-w-0 flex-col items-center gap-0.5 overflow-hidden font-semibold">
      {parts.map((part, index) =>
        part.script === "zh" ? (
          <span key={index} data-name-script="zh" className="flex flex-col items-center text-lg leading-none">
            {[...part.text].map((char, charIndex) => (
              <span key={charIndex}>{char}</span>
            ))}
          </span>
        ) : (
          <span
            key={index}
            data-name-script="en"
            data-en-long={layout === "print" && printEnglishIsLong(part.text) ? "true" : undefined}
            className={
              layout === "print"
                ? "w-full min-w-0 overflow-hidden text-center text-[11px] leading-tight"
                : "w-full min-w-0 text-center text-base leading-tight"
            }
          >
            {(layout === "print" ? printEnglishLines(part.text) : englishSeatLines(part.text)).map((line, lineIndex) => (
              <span key={lineIndex} className="block max-w-full overflow-hidden">
                {line}
              </span>
            ))}
          </span>
        ),
      )}
    </span>
  );
}
