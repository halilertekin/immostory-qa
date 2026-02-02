import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Property Listings - ImmoStory',
  description: 'Browse real estate listings across Belgium',
};

export default function ListingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
