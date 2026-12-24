'use client';

import { Inter } from 'next/font/google';
import './globals.css';
import { usePathname } from 'next/navigation';
import { Providers } from './providers';
import Sidebar from './components/Sidebar';

const inter = Inter({ subsets: ['latin'] });

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} flex min-h-screen flex-col bg-gray-950 lg:h-dvh lg:flex-row lg:overflow-hidden`}>
        <Providers>
          {pathname !== '/login' && <Sidebar />}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-gray-950">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
