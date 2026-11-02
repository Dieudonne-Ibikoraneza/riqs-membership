"use client";

import { useEffect, useState } from "react";
import PDFViewer from "./pdf-viewer";
import ImageViewer from "./image-viewer";

// Protected download endpoints hide the original extension inside an encoded query.
export function documentKind(src: string, contentType = ""): "image" | "pdf" | null {
  const mime = contentType.split(";")[0].trim().toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime === "application/pdf") return "pdf";
  let path = src;
  try {
    const url = new URL(src, "http://localhost");
    path = url.searchParams.get("url") || url.pathname;
  } catch { /* Fall back to the supplied storage path. */ }
  path = path.split(/[?#]/)[0];
  if (/\.(png|jpe?g|gif|webp|avif|bmp|svg|ico|tiff?)$/i.test(path)) return "image";
  if (/\.pdf$/i.test(path)) return "pdf";
  return null;
}

export default function DocumentViewer({ src, name }: { src: string; name: string }) {
  const [resolved, setResolved] = useState<{ src: string; kind: "image" | "pdf" | null } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(src, { method: "HEAD", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Document unavailable");
        setResolved({ src, kind: documentKind(src, response.headers.get("content-type") || "") });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResolved({ src, kind: documentKind(src) });
      });
    return () => controller.abort();
  }, [src]);
  if (!resolved || resolved.src !== src) return <div role="status" className="p-6 text-center text-sm text-muted-foreground">Loading document…</div>;
  if (resolved.kind === "image") return <ImageViewer key={src} src={src} alt={name} fileName={name} />;
  if (resolved.kind === "pdf") return <PDFViewer key={src} src={src} fileName={`${name}.pdf`} />;
  return <div role="alert" className="p-6 text-center text-sm">This document cannot be previewed. <a href={src} target="_blank" rel="noopener noreferrer" className="underline">Open document</a></div>;
}
