"use client";

import { useEffect, useState } from 'react';
import { sanitizeRichText, richTextClasses } from '@/lib/rich-text';
import { cn } from '@/lib/utils';

export function CategoryDescription({ html, className }: { html: string; className?: string }) {
  const [safeHtml, setSafeHtml] = useState('');
  useEffect(() => { setSafeHtml(sanitizeRichText(html)); }, [html]);
  return <div className={cn(richTextClasses, className)} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
