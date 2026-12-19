import { useEffect, useRef, useState } from 'react';
import Quill from 'quill';
import Bold from 'lucide-react/icons/bold';
import Italic from 'lucide-react/icons/italic';
import Underline from 'lucide-react/icons/underline';
import Strikethrough from 'lucide-react/icons/strikethrough';
import Undo2 from 'lucide-react/icons/undo-2';
import Redo2 from 'lucide-react/icons/redo-2';
import AlignLeft from 'lucide-react/icons/align-left';
import AlignCenter from 'lucide-react/icons/align-center';
import AlignRight from 'lucide-react/icons/align-right';
import Quote from 'lucide-react/icons/quote';
import Heading2 from 'lucide-react/icons/heading-2';
import RemoveFormatting from 'lucide-react/icons/remove-formatting';
import Highlighter from 'lucide-react/icons/highlighter';

import type { Chapter, Mark } from '../../shared/types/domain';
import { useAppTheme } from '../../shared/design/AppTheme';

const fonts = {
  Serif: 'Georgia, "Times New Roman", serif',
  Playfair: 'PlayfairDisplay_500Medium, Georgia, serif',
  Manrope: 'Manrope_400Regular, Arial, sans-serif',
  Mono: '"Courier New", monospace',
};
const css = `
.w-paper{min-width:0;--ink:inherit;color:var(--ink);border:1px solid var(--rule);border-radius:16px;box-shadow:0 8px 24px #27184207}
.w-tools{display:flex;align-items:center;gap:3px;flex-wrap:wrap;background:var(--tools);padding:9px;border-radius:16px 16px 0 0;border-bottom:1px solid var(--rule);font:13px Manrope_600SemiBold,sans-serif;position:sticky;top:0;z-index:3}
.w-tools select,.w-tools button{cursor:pointer;height:34px;border:none;background:transparent;color:inherit;font:inherit;border-radius:7px}
.w-tools select{padding:0 5px;background:var(--paper);border:1px solid var(--rule);max-width:110px}
.w-tools button{display:grid;place-items:center;width:32px}
.w-tools button:hover,.w-tools button[aria-pressed=true]{background:var(--selected);color:var(--accent)}
.w-tools button.w-type{display:none}.w-tools i{width:1px;height:19px;background:var(--rule);margin:0 3px}
.w-page{background:var(--paper);padding:clamp(20px,4vw,58px) clamp(18px,5vw,74px);border-radius:0 0 16px 16px}
.w-page input{outline:none;background:none;color:inherit;font:clamp(24px,3vw,36px) PlayfairDisplay_700Bold,serif;width:100%;box-sizing:border-box;padding:0 0 16px;border:0;border-bottom:1px solid var(--rule);margin-bottom:22px}
.w-page .ql-editor{outline:none;white-space:pre-wrap;overflow-wrap:anywhere;min-height:390px;cursor:text;user-select:text;position:relative}
.w-page .ql-editor p{margin:0 0 .25em}.w-page .ql-editor p:has(>br:only-child){line-height:.6;margin:0}.w-page .ql-editor h2{font:1.45em PlayfairDisplay_700Bold,serif;margin:.9em 0 .55em}
.w-page blockquote{border-left:3px solid #9978f6;margin:1em 0;padding-left:1em;font-style:italic}
.w-page .ql-align-center{text-align:center}.w-page .ql-align-right{text-align:right}
.w-page .ql-blank:before{content:attr(data-placeholder);color:var(--subtle);position:absolute;pointer-events:none;font-style:italic}
.w-page .ql-clipboard,.w-page .ql-tooltip{display:none}
@media(max-width:879px){
.w-tools{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin;padding:7px;overscroll-behavior-x:contain}
.w-tools>*{flex-shrink:0}.w-tools button{width:36px;height:36px}
.w-tools select{max-width:88px}.w-tools button.w-type{display:grid;font-weight:bold}
.w-tools select{display:none}.w-tools.show-type select{display:block}
.w-tools.show-type{flex-wrap:wrap}.w-tools.show-type select{order:3}
.w-tools.show-type i{display:none}
.w-tools.show-type button:not(.w-type){display:none}
.w-page{padding:22px 16px}.w-page .ql-editor{min-height:315px}
}
`;
function contents(chapter: Chapter) {
  const text = chapter.body + '\n';
  let pos = 0;
  const ops = [];
  for (const mark of chapter.marks ?? []) {
    if (mark.start > pos) ops.push({ insert: text.slice(pos, mark.start) });
    ops.push({ insert: text.slice(mark.start, mark.end), attributes: mark.attributes });
    pos = mark.end;
  }
  if (pos < text.length) ops.push({ insert: text.slice(pos) });
  return ops;
}
export function Paper({ chapter, edit }: { chapter: Chapter; edit: (change: Partial<Chapter>) => void }) {
  const { colors: c } = useAppTheme();
  const host = useRef<HTMLDivElement>(null),
    editor = useRef<Quill | null>(null);
  const latest = useRef(edit);
  latest.current = edit;
  const [showType, setShowType] = useState(false);
  const [active, setActive] = useState<Record<string, unknown>>({});
  const font = chapter.font ?? 'Serif',
    size = chapter.size ?? 18,
    spacing = chapter.spacing ?? 1.7;
  useEffect(() => {
    const mount = document.createElement('div');
    host.current!.replaceChildren(mount);
    const q = new Quill(mount, {
      placeholder: 'Start with a moment you can’t forget…',
      formats: ['bold', 'italic', 'underline', 'strike', 'align', 'header', 'blockquote', 'background'],
      modules: { toolbar: false, history: { userOnly: true } },
    });
    editor.current = q;
    q.root.setAttribute('aria-label', 'Manuscript');
    q.root.setAttribute('role', 'textbox');
    q.root.setAttribute('aria-multiline', 'true');
    q.root.spellcheck = true;
    q.setContents(contents(chapter), 'silent');
    q.history.clear();
    function update() {
      let offset = 0;
      const marks: Mark[] = [];
      for (const op of q.getContents().ops) {
        if (typeof op.insert !== 'string') continue;
        const end = offset + op.insert.length;
        if (op.attributes) {
          const attrs = { ...op.attributes };
          if (attrs.background) attrs.background = '#ffe88f';
          marks.push({ start: offset, end, attributes: attrs });
        }
        offset = end;
      }
      latest.current({ body: q.getText().slice(0, -1), marks });
    }
    const sync = () => {
      const range = q.getSelection();
      if (range) setActive(q.getFormat(range));
    };
    q.on('text-change', update);
    q.on('editor-change', sync);
    return () => {
      q.off('text-change', update);
      q.off('editor-change', sync);
      editor.current = null;
      mount.remove();
    };
  }, []);
  useEffect(() => {
    const q = editor.current;
    if (q && q.getText().slice(0, -1) !== chapter.body) {
      q.setContents(contents(chapter), 'silent');
      q.history.clear();
    }
  }, [chapter.body]);
  const tool = (label: string, Icon: typeof Bold, format: string, value: unknown = true) => {
    const selected = format === 'align' ? (active.align || false) === value : !!active[format];
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={selected}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          const q = editor.current;
          if (!q) return;
          q.focus();
          q.format(format, selected ? false : value, 'user');
          setActive(q.getFormat());
        }}
      >
        <Icon size={17} />
      </button>
    );
  };
  return (
    <div
      className="w-paper"
      style={
        {
          '--ink': c.ink,
          '--tools': c.background,
          '--paper': c.surface,
          '--accent': c.accent,
          '--subtle': c.muted,
          '--rule': c.border,
          '--selected': c.accentSoft,
        } as React.CSSProperties
      }
    >
      <style>{css}</style>
      <div
        className={showType ? 'w-tools show-type' : 'w-tools'}
        role="toolbar"
        aria-label="Chapter formatting"
      >
        <button
          className="w-type"
          type="button"
          aria-label="Typography"
          aria-expanded={showType}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShowType(!showType)}
        >
          {showType ? '✓' : 'Aa'}
        </button>
        <button
          type="button"
          aria-label="Undo"
          title="Undo"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.current?.history.undo()}
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          aria-label="Redo"
          title="Redo"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.current?.history.redo()}
        >
          <Redo2 size={17} />
        </button>
        <i />
        <select
          aria-label="Chapter font"
          value={font}
          onChange={(e) => edit({ font: e.target.value as keyof typeof fonts })}
        >
          {Object.keys(fonts).map((k) => (
            <option key={k} value={k}>
              {k === 'Serif' ? 'Georgia' : k === 'Mono' ? 'Courier' : k}
            </option>
          ))}
        </select>
        <select aria-label="Font size" value={size} onChange={(e) => edit({ size: Number(e.target.value) })}>
          {[14, 16, 18, 20, 22, 24, 26, 28, 30].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select
          aria-label="Line spacing"
          value={spacing}
          onChange={(e) => edit({ spacing: Number(e.target.value) })}
        >
          {[1.2, 1.5, 1.7, 2].map((n) => (
            <option key={n} value={n}>
              ↕ {n}
            </option>
          ))}
        </select>
        <i />
        {tool('Bold', Bold, 'bold')}
        {tool('Italic', Italic, 'italic')}
        {tool('Underline', Underline, 'underline')}
        {tool('Strikethrough', Strikethrough, 'strike')}
        {tool('Highlight', Highlighter, 'background', '#ffe88f')}
        <i />
        {tool('Heading', Heading2, 'header', 2)}
        {tool('Quote', Quote, 'blockquote')}
        {tool('Align left', AlignLeft, 'align', false)}
        {tool('Center', AlignCenter, 'align', 'center')}
        {tool('Align right', AlignRight, 'align', 'right')}
        <button
          type="button"
          title="Clear formatting"
          aria-label="Clear formatting"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const q = editor.current;
            const r = q?.getSelection(true);
            if (r && q) q.removeFormat(r.index, r.length, 'user');
          }}
        >
          <RemoveFormatting size={17} />
        </button>
      </div>
      <div className="w-page" style={{ fontFamily: fonts[font], fontSize: size, lineHeight: spacing }}>
        <input
          aria-label="Chapter title"
          placeholder="Untitled chapter"
          value={chapter.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
        <div ref={host} />
      </div>
    </div>
  );
}
