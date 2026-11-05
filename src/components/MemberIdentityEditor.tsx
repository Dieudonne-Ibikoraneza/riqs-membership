"use client";

import { useState } from 'react';
import { Pencil, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MonthYearPicker } from '@/components/ui/month-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { updateMemberIdentity, type MemberIdentityPatch } from '@/lib/api/admin';

type Identity = { id: string; fullName: string; phoneNumber?: string | null; nationalIdOrPassport?: string | null; dateOfBirth?: string | null; gender?: string | null };
const values = (member: Identity) => ({
  phoneNumber: member.phoneNumber || '', nationalIdOrPassport: member.nationalIdOrPassport || '',
  dateOfBirth: member.dateOfBirth?.slice(0, 10) || '', gender: member.gender || '',
});

export function MemberIdentityEditor({ member, onSaved }: { member: Identity; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => values(member));
  const [saving, setSaving] = useState(false);
  const original = values(member);
  const changed = (Object.keys(original) as Array<keyof typeof original>).filter(key => form[key].trim() !== original[key]);
  const set = (field: keyof typeof form, value: string) => setForm(previous => ({ ...previous, [field]: value }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!changed.length || saving) return;
    const patch = Object.fromEntries(changed.map(field => [field, form[field].trim() || null])) as MemberIdentityPatch;
    setSaving(true);
    try {
      await updateMemberIdentity(member.id, patch);
      setOpen(false);
      toast.success('Member profile updated.');
      await onSaved();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Unable to update member profile.');
    } finally { setSaving(false); }
  };
  return <>
    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setForm(values(member)); setOpen(true); }}>
      <Pencil className="h-3.5 w-3.5" /> Edit profile
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit member profile</DialogTitle>
          <DialogDescription>Update identity and contact details for {member.fullName}. Changes take effect immediately.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="member-phone">Mobile phone</Label>
            <Input id="member-phone" type="tel" maxLength={50} value={form.phoneNumber} onChange={e => set('phoneNumber', e.target.value)} disabled={saving} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="member-national-id">National ID / Passport</Label>
            <Input id="member-national-id" maxLength={100} value={form.nationalIdOrPassport} onChange={e => set('nationalIdOrPassport', e.target.value)} disabled={saving} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="member-dob">Date of birth</Label>
              <MonthYearPicker id="member-dob" value={form.dateOfBirth} onChange={value => set('dateOfBirth', value)} disabled={saving} placeholder="Select date of birth" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="member-gender">Gender</Label>
              <Select value={form.gender || undefined} onValueChange={value => set('gender', value)} disabled={saving}>
                <SelectTrigger id="member-gender"><SelectValue placeholder="Select gender" /></SelectTrigger>
                <SelectContent><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={!changed.length || saving} className="bg-navy text-white hover:bg-blue-900">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
