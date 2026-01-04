import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Link from 'next/link';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'My Life ERP',
  description: '自分専用の統合管理システム',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body className={`${inter.className} bg-gray-50 text-gray-900 min-h-screen flex flex-col`}>
        {/* ヘッダーナビゲーション */}
        <header className="bg-slate-900 text-white shadow-md sticky top-0 z-50">
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link href="/" className="font-bold text-xl tracking-wider flex items-center gap-2">
              MY LIFE <span className="text-blue-400">ERP</span>
            </Link>
            
            <nav className="flex gap-1 text-sm font-medium">
              <NavLink href="/" label="🏠 ホーム" />
              <NavLink href="/tasks" label="📝 タスク" />
              <NavLink href="/money" label="💸 収支入力" />
              <NavLink href="/work" label="💼 労働管理" />
            </nav>
          </div>
        </header>

        {/* メインコンテンツ */}
        <main className="flex-1 w-full max-w-5xl mx-auto p-4 md:p-6">
          {children}
        </main>

        <footer className="bg-gray-200 text-center p-4 text-xs text-gray-500">
          © 2025 My Life ERP Project
        </footer>
      </body>
    </html>
  );
}

// ナビゲーションリンクのコンポーネント
function NavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link 
      href={href} 
      className="px-3 py-2 rounded hover:bg-slate-700 transition-colors"
    >
      {label}
    </Link>
  );
}