'use client';

import { usePathname } from 'next/navigation';
import AnnouncementBar from './AnnouncementBar';
import Header from './Header';
import CartSidebar from './CartSidebar';
import Snowfall from './Snowfall';

interface Props {
  children: React.ReactNode;
  announcement?: { text: string; enabled: boolean };
}

export default function StoreShell({ children, announcement }: Props) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');

  if (isAdmin) return <>{children}</>;

  return (
    <div className="store-bg flex flex-col flex-1">
      <AnnouncementBar text={announcement?.text} enabled={announcement?.enabled} />
      <Header />
      <CartSidebar />
      <Snowfall />
      {children}
    </div>
  );
}
