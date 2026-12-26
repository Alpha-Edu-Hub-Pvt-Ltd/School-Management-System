import { redirect } from 'next/navigation';

export default function SuperAdminLegacyRedirectPage() {
  redirect('/new-superadmin');
}
