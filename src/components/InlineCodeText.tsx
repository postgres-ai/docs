import React from "react";

/**
 * Converts inline markdown backtick spans (`code`) in plain strings into
 * React <code> nodes without dangerouslySetInnerHTML, so literal backticks
 * never leak into rendered component prose.
 */
export function renderInlineCode(text: string): React.ReactNode {
  if (!text || !text.includes("`")) {
    return text;
  }
  const parts = text.split(/(`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

export function InlineCodeText({ text }: { text: string }): JSX.Element {
  return <>{renderInlineCode(text)}</>;
}

export default InlineCodeText;
