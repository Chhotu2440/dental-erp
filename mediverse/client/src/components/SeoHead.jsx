import { useEffect } from 'react';
import { useStore } from '../context/StoreContext';

export default function SeoHead({ title, description, keywords, jsonLd = null, canonicalPath = '/' }) {
  const { homeData } = useStore();
  const seo = homeData?.settings?.seo_geo || {};
  const site = homeData?.settings?.site_config || {};
  const marketing = homeData?.settings?.marketing || {};

  const finalTitle = title || seo.default_title || 'Mediverse Dental Supplies';
  const finalDesc = description || seo.default_description || '';
  const finalKw = keywords || seo.default_keywords || '';
  const base = (seo.canonical_base || window.location.origin).replace(/\/+$/, '');
  const canonicalUrl = `${base}${canonicalPath}`;

  useEffect(() => {
    document.title = finalTitle;
    const setMeta = (attr, key, val) => {
      if (!val) return;
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', val);
    };
    setMeta('name', 'description', finalDesc);
    setMeta('name', 'keywords', finalKw);
    setMeta('name', 'geo.region', seo.geo_region || 'IN-DL');
    setMeta('name', 'geo.placename', seo.geo_placename || 'New Delhi, India');
    setMeta('name', 'geo.position', seo.geo_position || '28.5355;77.2732');
    setMeta('property', 'og:title', finalTitle);
    setMeta('property', 'og:description', finalDesc);
    setMeta('property', 'og:url', canonicalUrl);

    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;

    if (marketing.gsc_verification_token) {
      setMeta('name', 'google-site-verification', marketing.gsc_verification_token);
    }

    if (marketing.ga4_measurement_id && !document.getElementById('mv-ga4-script')) {
      const s1 = document.createElement('script');
      s1.id = 'mv-ga4-script';
      s1.async = true;
      s1.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(marketing.ga4_measurement_id)}`;
      document.head.appendChild(s1);
      const s2 = document.createElement('script');
      s2.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${marketing.ga4_measurement_id.replace(/[^a-zA-Z0-9_-]/g, '')}');`;
      document.head.appendChild(s2);
    }

    if (marketing.meta_pixel_id && !document.getElementById('mv-pixel-script')) {
      const px = document.createElement('script');
      px.id = 'mv-pixel-script';
      const pid = marketing.meta_pixel_id.replace(/[^0-9]/g, '');
      if (pid) {
        px.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pid}');fbq('track','PageView');`;
        document.head.appendChild(px);
      }
    }
  }, [finalTitle, finalDesc, finalKw, canonicalUrl, seo.geo_region, seo.geo_placename, seo.geo_position, marketing.gsc_verification_token, marketing.ga4_measurement_id, marketing.meta_pixel_id]);

  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'MedicalBusiness',
    name: site.company_name || 'Mediverse',
    legalName: site.legal_name || 'Mediverse Dental & Healthcare Supplies Pvt. Ltd.',
    url: base,
    telephone: site.support_phone || '+91-9871231810',
    email: site.support_email || 'orders@mediverse.in',
    address: {
      '@type': 'PostalAddress',
      streetAddress: site.warehouse_address || 'Okhla Industrial Area Phase-II',
      addressLocality: site.home_city || 'New Delhi',
      addressRegion: site.home_state || 'Delhi',
      postalCode: '110020',
      addressCountry: 'IN',
    },
    areaServed: 'IN',
  };

  const schemas = jsonLd ? (Array.isArray(jsonLd) ? [orgSchema, ...jsonLd] : [orgSchema, jsonLd]) : [orgSchema];

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schemas) }}
    />
  );
}
