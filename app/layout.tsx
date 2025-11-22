import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Architect AI Assistant for Blender',
  description:
    'AI-assisted generator for realistic architectural building scripts tailored for Blender.'
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
