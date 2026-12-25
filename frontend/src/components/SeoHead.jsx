import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getRouteSeoMeta } from '../seo/routeMeta';

function upsertMetaTag(attrName, attrValue, content) {
  const selector = `meta[${attrName}="${attrValue}"]`;
  const existing = document.head.querySelector(selector);

  if (!content) {
    if (existing) existing.remove();
    return;
  }

  const el = existing || document.createElement('meta');
  el.setAttribute(attrName, attrValue);
  el.setAttribute('content', content);
  if (!existing) {
    document.head.appendChild(el);
  }
}

function upsertCanonicalLink(href) {
  const existing = document.head.querySelector('link[rel="canonical"]');

  if (!href) {
    if (existing) existing.remove();
    return;
  }

  const el = existing || document.createElement('link');
  el.setAttribute('rel', 'canonical');
  el.setAttribute('href', href);
  if (!existing) {
    document.head.appendChild(el);
  }
}

function upsertJsonLd(jsonLd) {
  const existing = document.head.querySelector('script[type="application/ld+json"][data-seo-schema="true"]');

  if (!jsonLd) {
    if (existing) existing.remove();
    return;
  }

  const el = existing || document.createElement('script');
  el.setAttribute('type', 'application/ld+json');
  el.setAttribute('data-seo-schema', 'true');
  el.textContent = JSON.stringify(jsonLd);
  if (!existing) {
    document.head.appendChild(el);
  }
}

export default function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getRouteSeoMeta(pathname);
    document.title = meta.title;

    upsertMetaTag('name', 'robots', meta.robots);
    upsertMetaTag('name', 'description', meta.description);
    upsertCanonicalLink(meta.canonical);

    if (meta.canonical) {
      upsertMetaTag('property', 'og:site_name', 'SchoolChakra');
      upsertMetaTag('property', 'og:type', meta.ogType || 'website');
      upsertMetaTag('property', 'og:title', meta.title);
      upsertMetaTag('property', 'og:description', meta.description);
      upsertMetaTag('property', 'og:url', meta.canonical);
      upsertMetaTag('property', 'og:image', meta.ogImage);
      upsertMetaTag('property', 'og:image:alt', meta.ogImageAlt || 'SchoolChakra');
      upsertMetaTag('name', 'twitter:card', meta.ogImage ? 'summary' : null);
      upsertMetaTag('name', 'twitter:title', meta.title);
      upsertMetaTag('name', 'twitter:description', meta.description);
      upsertMetaTag('name', 'twitter:image', meta.ogImage);
    } else {
      upsertMetaTag('property', 'og:site_name', null);
      upsertMetaTag('property', 'og:type', null);
      upsertMetaTag('property', 'og:title', null);
      upsertMetaTag('property', 'og:description', null);
      upsertMetaTag('property', 'og:url', null);
      upsertMetaTag('property', 'og:image', null);
      upsertMetaTag('property', 'og:image:alt', null);
      upsertMetaTag('name', 'twitter:card', null);
      upsertMetaTag('name', 'twitter:title', null);
      upsertMetaTag('name', 'twitter:description', null);
      upsertMetaTag('name', 'twitter:image', null);
    }

    upsertJsonLd(meta.jsonLd);
  }, [pathname]);

  return null;
}
