import { redirect } from 'next/navigation';
import TeacherPortalPage from '@/components/teacher/TeacherPortalPage';
import { getSessionFromCookies } from '@/lib/session';

export default async function TeacherPage() {
  const session = await getSessionFromCookies();
  if (!session) redirect('/login');
  if (!['TEACHER', 'ADMIN', 'SUPER_ADMIN'].includes(session.role)) redirect('/unauthorized');
  return <TeacherPortalPage />;
}
