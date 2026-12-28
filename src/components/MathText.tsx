import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return tex;
  }
}

function renderInlineFormatting(segment: string, keyPrefix: string): React.ReactNode[] {
  // Split inline math ($...$, \(...\)), inline code (`...`), bold (**...**), italic (*...*)
  const tokenRegex =
    /(\\\([^)]+\\\)|\$[^$\n]+\$|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  const parts = segment.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const tex = part.slice(1, -1);
      return (
        <span
          key={key}
          className="inline-block align-middle mx-0.5"
          dangerouslySetInnerHTML={{ __html: renderKatexSafe(tex, false) }}
        />
      );
    }

    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      const tex = part.slice(2, -2);
      return (
        <span
          key={key}
          className="inline-block align-middle mx-0.5"
          dangerouslySetInnerHTML={{ __html: renderKatexSafe(tex, false) }}
        />
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="font-mono text-[0.9em] bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded border border-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  // First extract fenced code blocks and display math blocks ($$...$$ or \[...\])
  const blockRegex = /(```[\w-]*\n[\s\S]*?```|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g;
  const blocks = text.split(blockRegex);

  return (
    <div className={`space-y-2 leading-relaxed ${className}`}>
      {blocks.map((block, bIdx) => {
        if (!block) return null;

        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const code = firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner;
          return (
            <pre
              key={`b-${bIdx}`}
              className="font-mono text-[13px] leading-relaxed bg-slate-900 text-slate-100 p-4 rounded-md overflow-x-auto border border-slate-700"
            >
              <code>{code.replace(/\n$/, '')}</code>
            </pre>
          );
        }

        if (block.startsWith('$$') && block.endsWith('$$')) {
          const tex = block.slice(2, -2);
          return (
            <div
              key={`b-${bIdx}`}
              className="my-2 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: renderKatexSafe(tex, true) }}
            />
          );
        }

        if (block.startsWith('\\[') && block.endsWith('\\]')) {
          const tex = block.slice(2, -2);
          return (
            <div
              key={`b-${bIdx}`}
              className="my-2 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: renderKatexSafe(tex, true) }}
            />
          );
        }

        const lines = block.split('\n');
        return (
          <div key={`b-${bIdx}`} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={`l-${bIdx}-${lIdx}`} className="flex gap-2 pl-2">
                    <span className="text-slate-400 select-none">•</span>
                    <div className="flex-1">
                      {renderInlineFormatting(trimmed.slice(2), `li-${bIdx}-${lIdx}`)}
                    </div>
                  </div>
                );
              }
              return (
                <p key={`l-${bIdx}-${lIdx}`}>
                  {renderInlineFormatting(line, `p-${bIdx}-${lIdx}`)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
