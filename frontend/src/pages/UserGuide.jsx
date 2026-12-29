import { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BookOpen, Users, UserCheck, GraduationCap, Calculator, Menu, X, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import guides from 'virtual:user-guides';
import useAuthStore from '../store/authStore';
import NotFound from './NotFound';

const MODULES = [
  { id: 'home', path: '/user-guide/', title: 'Introduction', icon: BookOpen },
  { id: 'admin', path: '/user-guide/admin', title: 'Admin Guide', icon: Users },
  { id: 'teacher', path: '/user-guide/teacher', title: 'Teacher Guide', icon: UserCheck },
  { id: 'student', path: '/user-guide/student', title: 'Student Guide', icon: GraduationCap },
  { id: 'accounts', path: '/user-guide/accounts', title: 'Accounts Guide', icon: Calculator },
];

const MODULE_MAP = Object.fromEntries(MODULES.map((mod) => [mod.id, mod]));

function extractText(children) {
  if (typeof children === 'string') return children;
  if (Array.isArray(children)) return children.map(extractText).join('');
  if (children && children.props && children.props.children) {
    return extractText(children.props.children);
  }
  return '';
}

function slugifyHeading(text) {
  return text.toLowerCase().replace(/[^\w]+/g, '-').replace(/(^-|-$)/g, '');
}

const MarkdownComponents = {
  h2: ({ node: _node, ...props }) => {
    const id = slugifyHeading(extractText(props.children));
    return <h2 id={id} className="scroll-mt-24" {...props} />;
  },
  h3: ({ node: _node, ...props }) => {
    const id = slugifyHeading(extractText(props.children));
    return <h3 id={id} className="scroll-mt-24" {...props} />;
  },
};

function parseToc(markdownText) {
  if (!markdownText) return [];
  const headings = [];
  const lines = markdownText.split('\n');
  lines.forEach((line) => {
    const match = line.match(/^(#{2,3})\s+(.*)/);
    if (match) {
      const level = match[1].length;
      const text = match[2];
      headings.push({ level, text, id: slugifyHeading(text) });
    }
  });
  return headings;
}

const UserGuide = ({ defaultModuleId = 'home' }) => {
  const { moduleId } = useParams();
  const resolvedId = moduleId || defaultModuleId;
  const activeModule = MODULE_MAP[resolvedId] ? resolvedId : null;

  const user = useAuthStore((state) => state.user);
  const backPath = user ? '/' : '/login';
  const backLabel = user ? 'Back to Dashboard' : 'Back to Login';

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const markdown = activeModule ? (guides[activeModule] || '') : '';
  const toc = useMemo(() => parseToc(markdown), [markdown]);

  if (!activeModule) {
    return <NotFound />;
  }

  return (
    <div className="font-sans text-ink">
      <div className="flex h-screen bg-campus-paper">
        {/* Mobile Sidebar Toggle & Header */}
        <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-surface border-b border-hairline z-50 flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link to={backPath} aria-label={backLabel} className="text-ink-muted hover:text-ink">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <span className="font-heading font-semibold text-ink">User Guide</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 text-ink-muted hover:text-ink"
              aria-label="Toggle Menu"
            >
              {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Left Sidebar (Modules) */}
        <div className={`
          fixed lg:static inset-y-0 left-0 z-40
          w-72 bg-surface-subtle border-r border-hairline
          transform transition-transform duration-200 ease-in-out
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          flex flex-col
        `}>
          <div className="h-16 hidden lg:flex items-center justify-between px-6 border-b border-hairline">
            <div className="flex items-center gap-3">
              <Link to={backPath} aria-label={backLabel} className="text-ink-muted hover:text-ink p-1 -ml-1 rounded-md hover:bg-surface-muted transition-colors">
                <ArrowLeft className="w-5 h-5" />
              </Link>
              <span className="font-heading text-xl font-bold text-ink tracking-tight">User Guide</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-6 px-4 lg:pt-6 pt-20 custom-scrollbar">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-ink-subtle uppercase tracking-wider mb-4 px-2">Modules</div>
              {MODULES.map((module) => (
                <Link
                  key={module.id}
                  to={module.path}
                  onClick={() => setIsSidebarOpen(false)}
                  className={`
                    w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                    ${activeModule === module.id
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'}
                  `}
                >
                  <module.icon className={`w-5 h-5 ${activeModule === module.id ? 'text-blue-700' : 'text-ink-muted'}`} />
                  {module.title}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto pt-16 lg:pt-0 scroll-smooth">
          <div className="max-w-3xl mx-auto px-6 lg:px-12 py-10 lg:py-16">
            <div className="prose prose-blue prose-lg max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={MarkdownComponents}
              >
                {markdown}
              </ReactMarkdown>
            </div>
          </div>
        </div>

        {/* Right Sidebar (Table of Contents) */}
        <div className="hidden xl:block w-72 bg-surface border-l border-hairline overflow-y-auto">
          <div className="p-6">
            <h4 className="font-heading text-sm font-semibold text-ink uppercase tracking-wider mb-4">On this page</h4>
            {toc.length > 0 ? (
              <nav className="space-y-1.5">
                {toc.map((heading, index) => (
                  <a
                    key={index}
                    href={`#${heading.id}`}
                    className={`
                      block text-sm transition-colors
                      ${heading.level === 2
                        ? 'text-ink-secondary hover:text-blue-600 font-medium mt-3'
                        : 'text-ink-muted hover:text-blue-600 pl-4'}
                    `}
                  >
                    {heading.text}
                  </a>
                ))}
              </nav>
            ) : (
              <p className="text-sm text-ink-muted">No sections available.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserGuide;
