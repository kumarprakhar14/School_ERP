export const SITE_URL = 'https://app.schoolchakra.com';
export const MARKETING_SITE_URL = 'https://schoolchakra.com';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/web-app-manifest-512x512.png`;
export const GUIDE_LAST_MODIFIED = '2026-12-25';

export const PUBLIC_GUIDE_MODULES = [
  { id: 'home', path: '/user-guide/', title: 'Introduction' },
  { id: 'admin', path: '/user-guide/admin', title: 'Admin Guide' },
  { id: 'teacher', path: '/user-guide/teacher', title: 'Teacher Guide' },
  { id: 'student', path: '/user-guide/student', title: 'Student Guide' },
  { id: 'accounts', path: '/user-guide/accounts', title: 'Accounts Guide' },
];

const ORGANIZATION_NODE = {
  '@type': 'Organization',
  '@id': `${MARKETING_SITE_URL}/#organization`,
  name: 'SchoolChakra',
  url: MARKETING_SITE_URL,
  logo: {
    '@type': 'ImageObject',
    url: DEFAULT_OG_IMAGE,
  },
};

const WEBSITE_NODE = {
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'SchoolChakra',
  url: `${SITE_URL}/login`,
  publisher: { '@id': `${MARKETING_SITE_URL}/#organization` },
};

function buildGuideSchema({ path, headline, description, breadcrumbTitle }) {
  const canonicalUrl = `${SITE_URL}${path}`;
  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'SchoolChakra',
      item: `${SITE_URL}/login`,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'User Guide',
      item: `${SITE_URL}/user-guide/`,
    },
  ];

  if (breadcrumbTitle) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: breadcrumbTitle,
      item: canonicalUrl,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_NODE,
      WEBSITE_NODE,
      {
        '@type': 'TechArticle',
        '@id': `${canonicalUrl}#article`,
        headline,
        description,
        url: canonicalUrl,
        dateModified: GUIDE_LAST_MODIFIED,
        inLanguage: 'en',
        isPartOf: { '@id': `${SITE_URL}/#website` },
        author: { '@id': `${MARKETING_SITE_URL}/#organization` },
        publisher: { '@id': `${MARKETING_SITE_URL}/#organization` },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl,
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  };
}

export const PUBLIC_ROUTE_META = {
  '/login': {
    path: '/login',
    robots: 'index, follow',
    title: 'SchoolChakra Login — School Management & ERP Portal',
    description:
      'Sign in to SchoolChakra with your ERP ID and password to access school admin, teacher, student, and accounts portals, or view the user guide.',
    canonical: `${SITE_URL}/login`,
    ogType: 'website',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra Logo',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ORGANIZATION_NODE,
        WEBSITE_NODE,
        {
          '@type': 'WebPage',
          '@id': `${SITE_URL}/login#webpage`,
          url: `${SITE_URL}/login`,
          name: 'SchoolChakra Login — School Management & ERP Portal',
          description:
            'Sign in to SchoolChakra with your ERP ID and password to access school admin, teacher, student, and accounts portals, or view the user guide.',
          inLanguage: 'en',
          isPartOf: { '@id': `${SITE_URL}/#website` },
          mainEntity: { '@id': `${SITE_URL}/#webapp` },
        },
        {
          '@type': 'WebApplication',
          '@id': `${SITE_URL}/#webapp`,
          name: 'SchoolChakra',
          url: `${SITE_URL}/login`,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web, Android',
          description:
            'Role-based school management and ERP portal for school administrators, teachers, students, and accounts teams.',
          publisher: { '@id': `${MARKETING_SITE_URL}/#organization` },
        },
      ],
    },
  },
  '/user-guide': {
    path: '/user-guide',
    robots: 'index, follow',
    title: 'SchoolChakra User Guide — Getting Started & Role Guides',
    description:
      'Official SchoolChakra user guide covering sign-in, navigation, and step-by-step documentation for Admin, Teacher, Student, and Accounts roles.',
    canonical: `${SITE_URL}/user-guide/`,
    ogType: 'article',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra User Guide',
    jsonLd: buildGuideSchema({
      path: '/user-guide/',
      headline: 'Welcome to the SchoolChakra User Guide',
      description:
        'Official SchoolChakra user guide covering sign-in, navigation, and step-by-step documentation for Admin, Teacher, Student, and Accounts roles.',
    }),
  },
  '/user-guide/admin': {
    path: '/user-guide/admin',
    robots: 'index, follow',
    title: 'Admin Guide — SchoolChakra School ERP Documentation',
    description:
      'Complete SchoolChakra Admin Guide for school setup, user management, bulk CSV imports, timetables, attendance, fees, UPI verification, and reports.',
    canonical: `${SITE_URL}/user-guide/admin`,
    ogType: 'article',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra Admin Guide',
    jsonLd: buildGuideSchema({
      path: '/user-guide/admin',
      headline: 'SchoolChakra Admin Guide',
      description:
        'Complete SchoolChakra Admin Guide for school setup, user management, bulk CSV imports, timetables, attendance, fees, UPI verification, and reports.',
      breadcrumbTitle: 'Admin Guide',
    }),
  },
  '/user-guide/teacher': {
    path: '/user-guide/teacher',
    robots: 'index, follow',
    title: 'Teacher Guide — Attendance & Assignments | SchoolChakra',
    description:
      'SchoolChakra Teacher Guide for marking daily attendance, viewing personal timetables, managing class assignments, and posting school announcements.',
    canonical: `${SITE_URL}/user-guide/teacher`,
    ogType: 'article',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra Teacher Guide',
    jsonLd: buildGuideSchema({
      path: '/user-guide/teacher',
      headline: 'SchoolChakra Teacher Guide',
      description:
        'SchoolChakra Teacher Guide for marking daily attendance, viewing personal timetables, managing class assignments, and posting school announcements.',
      breadcrumbTitle: 'Teacher Guide',
    }),
  },
  '/user-guide/student': {
    path: '/user-guide/student',
    robots: 'index, follow',
    title: 'Student Guide — Timetable, Homework & Fees | SchoolChakra',
    description:
      "SchoolChakra Student Guide for checking today's attendance, subjects, weekly timetable, submitting assignments, downloading invoices, and paying via UPI.",
    canonical: `${SITE_URL}/user-guide/student`,
    ogType: 'article',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra Student Guide',
    jsonLd: buildGuideSchema({
      path: '/user-guide/student',
      headline: 'SchoolChakra Student Guide',
      description:
        "SchoolChakra Student Guide for checking today's attendance, subjects, weekly timetable, submitting assignments, downloading invoices, and paying via UPI.",
      breadcrumbTitle: 'Student Guide',
    }),
  },
  '/user-guide/accounts': {
    path: '/user-guide/accounts',
    robots: 'index, follow',
    title: 'Accounts Guide — Invoices & Fee Reports | SchoolChakra',
    description:
      'SchoolChakra Accounts Guide for creating monthly fee invoices, recording payments, verifying student UPI proofs, PDF receipts, and fee reports.',
    canonical: `${SITE_URL}/user-guide/accounts`,
    ogType: 'article',
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: 'SchoolChakra Accounts Guide',
    jsonLd: buildGuideSchema({
      path: '/user-guide/accounts',
      headline: 'SchoolChakra Accounts Guide',
      description:
        'SchoolChakra Accounts Guide for creating monthly fee invoices, recording payments, verifying student UPI proofs, PDF receipts, and fee reports.',
      breadcrumbTitle: 'Accounts Guide',
    }),
  },
};

export const PRERENDER_ROUTES = Object.values(PUBLIC_ROUTE_META);

const PROTECTED_TITLES = [
  { prefix: '/super-admin', title: 'Super Admin — SchoolChakra' },
  { prefix: '/admin', title: 'Administration — SchoolChakra' },
  { prefix: '/academics', title: 'Academics — SchoolChakra' },
  { prefix: '/attendance', title: 'Attendance — SchoolChakra' },
  { prefix: '/assignments', title: 'Assignments — SchoolChakra' },
  { prefix: '/timetable', title: 'Time Table — SchoolChakra' },
  { prefix: '/fees', title: 'Fees — SchoolChakra' },
  { prefix: '/invoices', title: 'Invoice — SchoolChakra' },
  { prefix: '/payments', title: 'Payment Receipt — SchoolChakra' },
  { prefix: '/reports', title: 'Reports — SchoolChakra' },
  { prefix: '/profile', title: 'Profile — SchoolChakra' },
  { prefix: '/notifications', title: 'Notifications — SchoolChakra' },
  { prefix: '/students', title: 'Students — SchoolChakra' },
  { prefix: '/reset-password', title: 'Reset Password — SchoolChakra' },
  { prefix: '/verify-email', title: 'Verify Email — SchoolChakra' },
  { prefix: '/revoke-email-change', title: 'Revoke Email Change — SchoolChakra' },
];

export function normalizePathname(pathname = '/') {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

export function getRouteSeoMeta(pathname) {
  const normalized = normalizePathname(pathname);

  if (PUBLIC_ROUTE_META[normalized]) {
    return PUBLIC_ROUTE_META[normalized];
  }

  if (normalized === '/user-guide/home') {
    return PUBLIC_ROUTE_META['/user-guide'];
  }

  if (normalized === '/') {
    return {
      path: '/',
      robots: 'noindex, nofollow, noarchive',
      title: 'Dashboard — SchoolChakra',
      description: 'SchoolChakra school management platform portal.',
      canonical: null,
      ogType: null,
      ogImage: null,
      ogImageAlt: null,
      jsonLd: null,
    };
  }

  const protectedMatch = PROTECTED_TITLES.find(
    (entry) => normalized === entry.prefix || normalized.startsWith(`${entry.prefix}/`)
  );

  if (protectedMatch) {
    return {
      path: normalized,
      robots: 'noindex, nofollow, noarchive',
      title: protectedMatch.title,
      description: 'SchoolChakra school management platform portal.',
      canonical: null,
      ogType: null,
      ogImage: null,
      ogImageAlt: null,
      jsonLd: null,
    };
  }

  return {
    path: normalized,
    robots: 'noindex, nofollow, noarchive',
    title: 'Page Not Found — SchoolChakra',
    description: 'The requested page could not be found on SchoolChakra.',
    canonical: null,
    ogType: null,
    ogImage: null,
    ogImageAlt: null,
    jsonLd: null,
  };
}

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildHeadTagsHtml(meta) {
  const lines = [
    `<title>${escapeHtmlText(meta.title)}</title>`,
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
  ];

  if (meta.canonical) {
    lines.push(`<link rel="canonical" href="${escapeHtmlAttr(meta.canonical)}" />`);
    lines.push(`<meta property="og:site_name" content="SchoolChakra" />`);
    lines.push(`<meta property="og:type" content="${escapeHtmlAttr(meta.ogType || 'website')}" />`);
    lines.push(`<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`);
    lines.push(`<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`);
    lines.push(`<meta property="og:url" content="${escapeHtmlAttr(meta.canonical)}" />`);

    if (meta.ogImage) {
      lines.push(`<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`);
      lines.push(`<meta property="og:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt || 'SchoolChakra')}" />`);
      lines.push(`<meta name="twitter:card" content="summary" />`);
      lines.push(`<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`);
      lines.push(`<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`);
      lines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImage)}" />`);
    }
  }

  if (meta.jsonLd) {
    const json = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    lines.push(`<script type="application/ld+json" data-seo-schema="true">${json}</script>`);
  }

  return lines.join('\n    ');
}
