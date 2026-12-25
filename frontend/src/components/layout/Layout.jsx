import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import ErrorBoundary from '../ui/ErrorBoundary';

export default function Layout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('sc_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('sc_sidebar_collapsed', String(next));
      } catch {
        /* ignore storage restrictions */
      }
      return next;
    });
  };

  return (
    <div className="flex h-screen print:h-auto bg-campus-paper text-ink font-sans selection:bg-blue-100 selection:text-blue-900 relative overflow-hidden print:overflow-visible print:block">
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-ink/40 z-40 md:hidden backdrop-blur-[2px] transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      <div className="print:hidden h-full">
        <Sidebar
          isOpen={isSidebarOpen}
          setIsOpen={setIsSidebarOpen}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
        />
      </div>
      <div className="flex-1 flex flex-col relative min-w-0 print:block">
        <div className="print:hidden">
          <Navbar toggleSidebar={() => setIsSidebarOpen(true)} />
        </div>
        <main
          id="app-scroll-container"
          className="flex-1 overflow-x-hidden overflow-y-auto custom-scrollbar print:overflow-visible bg-transparent px-4 py-5 sm:px-6 md:px-8 md:py-7 print:p-0 z-10"
        >
          <div className="max-w-7xl mx-auto animate-in fade-in duration-150 print:max-w-none">
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
