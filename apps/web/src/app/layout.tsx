import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Where2Open: compare sites in Phnom Penh',
  description: 'Compare candidate sites for your business in Phnom Penh using open data.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
