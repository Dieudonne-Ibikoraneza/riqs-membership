import { axiosClient } from '@/lib/axiosClient';
export type CertificateSignatory = { role: 'registrar' | 'chairman'; name: string; signature: string | null; updatedAt: string };
export const certificateSignatoriesKey = ['certificateSignatories'];
export async function getCertificateSignatories(): Promise<CertificateSignatory[]> {
  const { data } = await axiosClient.get('/admin/system/certificate-signatories');
  if (!['registrar', 'chairman'].every(role => data.signatories?.some((row: CertificateSignatory) => row.role === role && row.name))) throw new Error('Certificate signatories are not configured.');
  return data.signatories;
}
