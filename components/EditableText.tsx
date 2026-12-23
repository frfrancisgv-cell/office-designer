import React, { useEffect, useRef } from 'react';
import { fromEditBox, toEditHtml } from '@/lib/edit-layout';

export function EditableText({
  value,
  onChange,
  className,
  style,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  /** Whether the box was filled in the page's paragraphs and lines (lib/edit-layout.ts). */
  const laidOut = useRef(false);
  /** What the box says before anything is typed: leaving it untouched changes nothing. */
  const untouched = useRef('');

  const read = (box: HTMLDivElement) => (laidOut.current ? fromEditBox(box) : box.innerHTML);

  useEffect(() => {
    const box = ref.current;
    if (!box || document.activeElement === box) return;
    if (box.innerHTML && read(box) === value) return;
    const html = toEditHtml(value);
    laidOut.current = html !== null;
    box.innerHTML = html ?? value;
    untouched.current = read(box);
  }, [value]);

  const handle = (event: React.SyntheticEvent<HTMLDivElement>) => {
    const text = read(event.currentTarget);
    if (text === value || text === untouched.current) return;
    untouched.current = '';
    onChange(text);
  };

  return (
    <div
      ref={ref}
      contentEditable
      className={
        (className ?? '') +
        ' whitespace-pre-wrap outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-[#bbb] empty:before:italic empty:before:pointer-events-none'
      }
      style={style}
      onBlur={handle}
      onInput={handle}
      data-placeholder={placeholder}
    />
  );
}
