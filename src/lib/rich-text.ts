import DOMPurify from 'dompurify';

export function safeRichTextUrl(value: string): string | null {
  const url = value.trim();
  if (!url || /[\u0000-\u0020\u007f]/.test(url) || url.startsWith('//') || url.includes('\\')) return null;
  if (url.startsWith('/') || url.startsWith('#')) return url;
  const candidate = /^www\./i.test(url) ? `https://${url}` : url;
  try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(candidate).protocol) ? candidate : null; }
  catch { return null; }
}

const safeStyles: Record<string, RegExp> = {
  'text-align': /^(left|center|right|justify)$/,
  'font-weight': /^(bold|normal|[1-9]00)$/,
  'font-style': /^(italic|normal)$/,
  'text-decoration': /^(underline|line-through|underline line-through)$/
};

// Used before category HTML enters either the editable DOM or the public viewer.
export function sanitizeRichText(html: string): string {
  if (typeof document === 'undefined') return '';
  const template = document.createElement('template');
  template.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'div', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a', 'span'],
    ALLOWED_ATTR: ['href', 'title', 'style'], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false
  });
  for (const element of template.content.querySelectorAll<HTMLElement>('[style]')) {
    const styles = Object.entries(safeStyles).flatMap(([property, pattern]) => {
      const value = element.style.getPropertyValue(property).trim();
      return pattern.test(value) ? [`${property}: ${value}`] : [];
    });
    if (styles.length) element.setAttribute('style', styles.join('; '));
    else element.removeAttribute('style');
  }
  for (const link of template.content.querySelectorAll<HTMLAnchorElement>('a')) {
    const href = safeRichTextUrl(link.getAttribute('href') || '');
    if (href) { link.setAttribute('href', href); link.setAttribute('target', '_blank'); link.setAttribute('rel', 'noopener noreferrer'); }
    else link.removeAttribute('href');
  }
  return template.innerHTML;
}

export const richTextClasses = 'text-sm leading-relaxed break-words [&_p]:mb-3 [&_p:last-child]:mb-0 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_h1]:my-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:my-2 [&_h3]:font-semibold [&_a]:text-blue-700 [&_a]:underline dark:[&_a]:text-blue-300 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-current [&_blockquote]:pl-4 [&_blockquote]:italic';
