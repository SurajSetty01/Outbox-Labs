'use client';

import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import {
  UndoIcon,
  RedoIcon,
  FontSizeIcon,
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  AlignIcon,
  LineHeightIcon,
  OrderedListIcon,
  BulletListIcon,
  IndentIcon,
  OutdentIcon,
  QuoteIcon,
  ImageAlignIcon,
  StrikethroughIcon,
} from '@/components/ui/Icons';

interface RichTextEditorProps {
  html: string;
  onChange: (html: string, text: string) => void;
  placeholder?: string;
}

export function RichTextEditor({
  html,
  onChange,
  placeholder = 'Type Your Reply...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  // Only write to the DOM when it differs, otherwise the caret jumps on every keystroke.
  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }, [html]);

  const emit = useCallback(() => {
    const el = editorRef.current;
    if (el) onChange(el.innerHTML, el.innerText);
  }, [onChange]);

  const exec = useCallback(
    (command: string, value?: string) => {
      editorRef.current?.focus();
      document.execCommand(command, false, value);
      emit();
    },
    [emit],
  );

  return (
    <div
      className="flex h-full min-h-[341px] flex-1 cursor-text flex-col rounded-lg bg-canvas px-[12px] pb-4 pt-[12px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          editorRef.current?.focus();
        }
      }}
    >
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Email body"
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, text);
          emit();
        }}
        className="email-body min-h-[22px] w-full shrink-0 text-15 leading-[22px] outline-none"
      />

      <div className="scroll-thin mt-[7px] flex h-[28px] shrink-0 items-center gap-0.5 overflow-x-auto rounded-pill bg-white px-2.5">
        <ToolbarButton label="Undo" onClick={() => exec('undo')}>
          <UndoIcon />
        </ToolbarButton>
        <ToolbarButton label="Redo" onClick={() => exec('redo')}>
          <RedoIcon />
        </ToolbarButton>

        <FontSizeSelect onSelect={(size) => exec('fontSize', size)} />

        <Divider />

        <ToolbarButton label="Bold" onClick={() => exec('bold')}>
          <BoldIcon />
        </ToolbarButton>
        <ToolbarButton label="Italic" onClick={() => exec('italic')}>
          <ItalicIcon />
        </ToolbarButton>
        <ToolbarButton label="Underline" onClick={() => exec('underline')}>
          <UnderlineIcon />
        </ToolbarButton>

        <Divider />

        <ToolbarButton label="Align left" onClick={() => exec('justifyLeft')}>
          <AlignIcon />
        </ToolbarButton>
        <ToolbarButton label="Align centre" onClick={() => exec('justifyCenter')}>
          <LineHeightIcon />
        </ToolbarButton>

        <Divider />

        <ToolbarButton label="Numbered list" onClick={() => exec('insertOrderedList')}>
          <OrderedListIcon />
        </ToolbarButton>
        <ToolbarButton label="Bulleted list" onClick={() => exec('insertUnorderedList')}>
          <BulletListIcon />
        </ToolbarButton>
        <ToolbarButton label="Indent" onClick={() => exec('indent')}>
          <IndentIcon />
        </ToolbarButton>
        <ToolbarButton label="Outdent" onClick={() => exec('outdent')}>
          <OutdentIcon />
        </ToolbarButton>
        <ToolbarButton label="Quote" onClick={() => exec('formatBlock', 'blockquote')}>
          <QuoteIcon />
        </ToolbarButton>
        <ToolbarButton label="Align justify" onClick={() => exec('justifyFull')}>
          <ImageAlignIcon />
        </ToolbarButton>

        <Divider />

        <ToolbarButton label="Strikethrough" onClick={() => exec('strikeThrough')}>
          <StrikethroughIcon />
        </ToolbarButton>
      </div>

      <div
        className="min-h-[24px] flex-1"
        onMouseDown={(e) => {
          e.preventDefault();
          editorRef.current?.focus();
        }}
      />
    </div>
  );
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate transition-colors hover:bg-surface"
    >
      {children}
    </button>
  );
}

function FontSizeSelect({ onSelect }: { onSelect: (size: string) => void }) {
  return (
    <label className="relative inline-flex h-7 shrink-0 items-center rounded-md px-1 text-slate transition-colors hover:bg-surface">
      <FontSizeIcon />
      <select
        aria-label="Font size"
        defaultValue="3"
        onMouseDown={(e) => e.stopPropagation()}
        onChange={(e) => onSelect(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="2">Small</option>
        <option value="3">Normal</option>
        <option value="5">Large</option>
        <option value="6">Huge</option>
      </select>
    </label>
  );
}

const Divider = () => <span className="mx-1 h-4 w-px shrink-0 bg-hairline" />;
