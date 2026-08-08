/**
 * Shared section spine: a numbered mark above each heading and a handoff
 * line at the foot of each section, so the page reads as one argument
 * rather than a stack of unrelated panels.
 */

export function SectionMark({ label }: { label: string }) {
  return (
    <p className="meta mb-5 flex items-center gap-3 text-grey-card">
      <span aria-hidden className="h-px w-6 bg-safelight" />
      {label}
    </p>
  );
}

export function Handoff({
  to,
  index,
  title,
  line,
}: {
  to: string;
  index: string;
  title: string;
  line: string;
}) {
  return (
    <a
      href={`#${to}`}
      className="group mt-16 flex items-baseline justify-between gap-6 border-t border-rule pt-5 lg:col-span-12"
    >
      <span className="measure meta text-grey-card">{line}</span>
      <span className="meta flex shrink-0 items-center gap-3 text-grey-card transition-colors group-hover:text-safelight">
        {index} · {title}
        <span
          aria-hidden
          className="h-px w-6 bg-rule transition-[width,background-color] duration-500 group-hover:w-10 group-hover:bg-safelight"
        />
      </span>
    </a>
  );
}
