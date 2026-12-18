import { hrefFor, splitLinks } from "./linkify";

export function LinkifiedText({ text }: { text: string }): React.ReactNode {
  return (
    <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {splitLinks(text).map((part, index) =>
        part.kind === "link" ? (
          <a
            // biome-ignore lint/suspicious/noArrayIndexKey: parts are positional and never reordered
            key={index}
            href={hrefFor(part.value)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="underline underline-offset-2"
          >
            {part.value}
          </a>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are positional and never reordered
          <span key={index}>{part.value}</span>
        ),
      )}
    </p>
  );
}
