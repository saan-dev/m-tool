import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Stems-First Mixer MVP',
  description: 'Upload exported stems, then mix with track and bus controls backed by Firebase.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
