import { redirect } from 'next/navigation';

export default function ContactRedirectPage() {
  redirect('/register/institution?tab=schedule#register-section');
}
