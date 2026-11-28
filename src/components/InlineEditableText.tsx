import React, { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';

interface InlineEditableTextProps {
  value: string;
  onSave: (nextValue: string) => void | Promise<void>;
  editMode: boolean;
  className?: string;
  inputClassName?: string;
  style?: React.CSSProperties;
  ariaLabel: string;
  placeholder?: string;
  showPencilInEditMode?: boolean;
  maxLength?: number;
  allowWrap?: boolean;
  onClickWhenViewing?: () => void;
}

export function InlineEditableText({
  value,
  onSave,
  editMode,
  className = '',
  inputClassName = '',
  style,
  ariaLabel,
  placeholder,
  showPencilInEditMode = true,
  maxLength = 160,
  allowWrap = false,
  onClickWhenViewing,
}: InlineEditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = () => {
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed !== value) {
      void onSave(trimmed);
    }
  };

  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={draft}
        maxLength={maxLength}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          }
        }}
        style={style}
        className={`neu-input px-2 py-0.5 rounded-[8px] text-[#22211E] dark:text-[#F3F0E9] min-w-[5ch] w-full max-w-full ${inputClassName}`}
      />
    );
  }

  return (
    <span
      role={editMode ? 'button' : undefined}
      tabIndex={editMode ? 0 : undefined}
      aria-label={editMode ? `Edit ${ariaLabel}` : undefined}
      title={editMode ? `Click to edit ${ariaLabel}` : `Double-click to edit ${ariaLabel}`}
      style={style}
      onClick={(e) => {
        if (editMode) {
          e.preventDefault();
          e.stopPropagation();
          setEditing(true);
        } else if (onClickWhenViewing) {
          e.stopPropagation();
          onClickWhenViewing();
        }
      }}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setEditing(true);
      }}
      onKeyDown={(e) => {
        if (editMode && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          e.stopPropagation();
          setEditing(true);
        }
      }}
      className={`inline-flex items-center gap-1.5 transition-all max-w-full ${
        editMode
          ? 'cursor-text rounded-[6px] px-1 -mx-1 outline outline-1 outline-dashed outline-[#F59E0B]/80 bg-[#FBD06A]/18 hover:bg-[#FBD06A]/30'
          : ''
      } ${className}`}
    >
      <span className={allowWrap ? 'min-w-0 break-words' : 'min-w-0 truncate'}>{value}</span>
      {editMode && showPencilInEditMode && (
        <Pencil className="w-[0.72em] h-[0.72em] opacity-70 shrink-0" aria-hidden="true" />
      )}
    </span>
  );
}
