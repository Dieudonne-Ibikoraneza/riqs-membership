"use client";
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosClient } from '@/lib/axiosClient';
import { certificateSignatoriesKey, getCertificateSignatories, type CertificateSignatory } from '@/services/certificateSignatory.services';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { UploadCloud } from 'lucide-react';
import ImageViewer from '@/components/ui/image-viewer';

function SignatoryEditor({ row }: { row: CertificateSignatory }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(row.name);
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  function selectFile(selected?: File) {
    if (!selected || saving) return;
    if (!['image/png', 'image/jpeg'].includes(selected.type) || selected.size > 2 * 1024 * 1024) {
      toast.error('Choose a PNG or JPEG image of at most 2MB.'); return;
    }
    setPreview(URL.createObjectURL(selected)); setFile(selected); setRemove(false);
  }
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const title = row.role === 'chairman' ? 'Chairman' : 'Registrar';
  async function save() {
    if (saving || !name.trim() || !hasChanges) return;
    setSaving(true);
    try {
      const form = new FormData(); form.append('name', name.trim());
      if (file) form.append('file', file);
      if (remove) form.append('removeSignature', 'true');
      await axiosClient.put(`/admin/system/certificate-signatories/${row.role}`, form, { headers: { "Content-Type": "multipart/form-data" } });
      await queryClient.invalidateQueries({ queryKey: certificateSignatoriesKey });
      toast.success(`${title} saved.`);
    } catch { toast.error(`Unable to save ${title}. Check the signature file and try again.`); }
    finally { setSaving(false); }
  }
  const image = remove ? null : file ? preview : row.signature;
  const hasChanges = name.trim() !== row.name || file !== null || (remove && row.signature !== null);
  return <Card>
    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <div className="space-y-2"><Label htmlFor={`${row.role}-name`}>Full name</Label><Input id={`${row.role}-name`} maxLength={150} value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor={`${row.role}-signature`}>Signature (PNG or JPEG, max 2MB)</Label>
        <input ref={inputRef} id={`${row.role}-signature`} type="file" className="sr-only" accept="image/png,image/jpeg" disabled={saving}
          onChange={e => { selectFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" disabled={saving} onClick={() => inputRef.current?.click()}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); selectFile(e.dataTransfer.files[0]); }}
          className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-zinc-300 bg-white/50 p-5 text-center transition-colors hover:border-gold hover:bg-gold/5 focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900/50">
          <UploadCloud className="h-8 w-8 text-gold" />
          <span className="text-sm font-semibold text-navy dark:text-gold">{image ? 'Replace signature' : 'Click to upload'}<span className="font-normal text-muted-foreground"> or drag and drop</span></span>
          <span className="text-xs text-muted-foreground">PNG or JPEG · Max 2MB</span>
          {file && <span className="max-w-full truncate text-xs text-muted-foreground">{file.name}</span>}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">A transparent PNG gives the best result. Saved names and signatures appear on certificates and licenses generated from the portal.</p>
      {image && <div className="relative h-64 overflow-hidden rounded-lg border bg-white"><ImageViewer key={image} src={image} alt={`${title} signature preview`} fileName={file?.name || `${row.role}-signature.${image.startsWith("data:image/jpeg") ? "jpg" : "png"}`} /></div>}
      <div className="flex gap-2">
        <Button disabled={saving || !name.trim() || !hasChanges} onClick={save}>{saving ? 'Saving…' : `Save ${title}`}</Button>
        {(row.signature || file) && !remove && <Button variant="outline" disabled={saving} onClick={() => { setRemove(true); setFile(null); setPreview(null); if (inputRef.current) inputRef.current.value = ''; }}>Remove signature</Button>}
      </div>
    </CardContent>
  </Card>;
}
export function CertificateSignatorySettings() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: certificateSignatoriesKey, queryFn: getCertificateSignatories, staleTime: 0 });
  if (isLoading) return <p role="status">Loading certificate signatories…</p>;
  if (isError) return <div role="alert">Unable to load certificate signatories. <Button variant="outline" onClick={() => void refetch()}>Retry</Button></div>;
  return <div className="grid gap-4 md:grid-cols-2">{data?.map(row => <SignatoryEditor key={`${row.role}:${row.updatedAt}`} row={row} />)}</div>;
}
