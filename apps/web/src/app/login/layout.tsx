import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In - Immostory',
  description: 'Sign in to your Immostory account',
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
