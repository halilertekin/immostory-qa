import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Create Account - Immostory',
  description: 'Create a new Immostory account',
};

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
