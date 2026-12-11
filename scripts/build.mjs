// Static site generator for juanmazaragoza.com.
// Uses only Node built-ins. Run with: node scripts/build.mjs
// Reads src/*.html (page bodies) and data/*.json, writes HTML to the repo root,
// so GitHub Pages can keep serving `main` as-is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://juanmazaragoza.com';
const CALENDLY = 'https://calendly.com/juanmanuelzaragoza/30min';
const EMAIL = 'hola@juanmazaragoza.com';
const GA4_ID = 'G-7ZJFFTN5W2';
const OG_DEFAULT = '/images/og-preview.jpg';
const BUILD_DATE = new Date().toISOString().slice(0, 10);

// Sitemap lastmod: date of the last commit touching a source file; today if it
// has uncommitted changes (or git is unavailable).
const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
function lastmodOf(file) {
  try {
    if (git(['status', '--porcelain', '--', file])) return BUILD_DATE;
    return git(['log', '-1', '--format=%cs', '--', file]) || BUILD_DATE;
  } catch {
    return BUILD_DATE;
  }
}

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const projects = readJson('data/projects.json');
const projectsES = readJson('data/projects-es.json');
const pages = readJson('data/pages.json');
const imageSizes = fs.existsSync(path.join(ROOT, 'data/images.json')) ? readJson('data/images.json') : {};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Prefer the optimized .webp version of an image when it exists.
function img(src) {
  const webp = src.replace(/\.(png|jpe?g)$/i, '.webp');
  const chosen = fs.existsSync(path.join(ROOT, webp)) ? webp : src;
  return { src: '/' + chosen, size: imageSizes[chosen] };
}

function imgTag(src, alt, { lazy = true, cls = '', priority = false } = {}) {
  const { src: s, size } = img(src);
  const attrs = [
    cls && `class="${cls}"`,
    `src="${s}"`,
    `alt="${esc(alt)}"`,
    size && `width="${size[0]}" height="${size[1]}"`,
    lazy && !priority && 'loading="lazy"',
    'decoding="async"',
    priority && 'fetchpriority="high"',
  ].filter(Boolean);
  return `<img ${attrs.join(' ')}>`;
}

// Short label for a project (text before the em dash or colon).
const shortName = (p) => p.title.split(/ — |: /).pop();

// Builds a readable alt text from the project and the screenshot file name.
function galleryAlt(p, file, i) {
  let name = path.basename(file).replace(/\.[a-z]+$/i, '')
    .replace(/-[A-Za-z0-9]{16}$/, '')               // hosting hash suffix
    .replace(/\d{4}-\d{2}-\d{2}[-_ ]?\d{2}[-_]\d{2}[-_]\d{2}/g, '') // timestamps
    .replace(/\d{3,4}x\d{3,4}/g, '')
    .replace(/^(screencapture|screenshot-from|screenshot|whatsapp-image|image|img)[-_]?/i, '')
    .replace(/(staging|hml|qa|vercel-app|web-app|gob-ar|localhost-\d+)/g, ' ')
    .replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name || /^[\d\s]+$/.test(name) || name.length < 4) name = `screen ${i + 1}`;
  return `${p.title} — ${name}`;
}

function seoTitle(p) {
  if (p.seoTitle) return p.seoTitle;
  const t = `${p.title} — Case Study`;
  return t.length <= 60 ? t : p.title;
}

function truncate(s, n = 155) {
  return s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…';
}

function relatedProjects(p, n = 4) {
  return projects
    .filter((q) => q.slug !== p.slug)
    .map((q) => ({ q, score: q.tags.filter((t) => p.tags.includes(t)).length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.q);
}

function projectCard(p, isES = false) {
  const tags = p.tags.slice(0, 3).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  const status = p.status === 'running' ? '<span class="tag running">● Running</span>' : '';
  const cardImg = p.cardImage || p.hero;
  const projectData = isES ? projectsES.find(ps => ps.slug === p.slug) : p;
  const subtitle = projectData ? (projectData.subtitle || p.subtitle) : p.subtitle;
  const workPath = isES ? '/es/work/' : '/work/';
  return `<a class="project-card fade-in" href="${workPath}${p.slug}/" data-tags="${esc(p.tags.join('|').toLowerCase())}" data-status="${p.status}">
      ${imgTag(cardImg, p.title, { cls: 'project-card-img' })}
      <div class="project-card-tags">${status}${tags}</div>
      <h3 class="project-card-title">${esc(projectData ? projectData.title : p.title)}</h3>
      <p class="project-card-desc">${esc(subtitle)}</p>
      <div class="project-card-footer">
        <span class="project-card-date">${esc(p.date)}</span>
        <span class="project-card-arrow">↗</span>
      </div>
    </a>`;
}

function caseContext(p) {
  const parts = [p.client, p.sector, p.country, p.role, p.duration].filter(Boolean);
  if (parts.length === 0) return '';
  return `<div class="case-context"><p>${parts.map((part) => `<span>${esc(part)}</span>`).join(' · ')}</p></div>`;
}

function caseResults(p) {
  if (!p.results || p.results.length === 0) return '';
  return `<div class="case-results">
    <h3>Results</h3>
    <ul>${p.results.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
  </div>`;
}

function caseResultsES(p) {
  if (!p.results || p.results.length === 0) return '';
  return `<div class="case-results">
    <h3>Resultados</h3>
    <ul>${p.results.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
  </div>`;
}

function caseTestimonial(p) {
  if (!p.testimonial) return '';
  const video = p.testimonial.videoId
    ? `<div class="testimonial-video"><iframe width="100%" height="315" src="https://www.youtube.com/embed/${esc(p.testimonial.videoId)}" title="Testimonial" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`
    : '';
  return `<div class="testimonial-block">
    <blockquote>
      <p>"${esc(p.testimonial.quote)}"</p>
      <footer>— ${esc(p.testimonial.author)}, ${esc(p.testimonial.role)}</footer>
    </blockquote>
    ${video}
  </div>`;
}

const PERSON = {
  '@type': 'Person',
  '@id': `${SITE}/#person`,
  name: 'Juan Manuel Zaragoza',
  alternateName: ['Juanma Zaragoza', 'juanmazaragoza'],
  url: `${SITE}/`,
  image: `${SITE}/images/img_3062-Yan6xja2xjijrwNj.webp`,
  email: `mailto:${EMAIL}`,
  jobTitle: 'Full-Stack Engineer & QA Automation Engineer',
  description: 'Software engineer with 10+ years building, automating, testing and rescuing web platforms for companies in the US, Spain and Latin America. Playwright E2E, Pest/PHPUnit, CI/CD quality gates, architecture audits.',
  knowsAbout: [
    'Custom software development',
    'Business process automation',
    'Software architecture',
    'Technical debt audit',
    'Project rescue',
    'QA automation',
    'Playwright E2E testing',
    'Pest PHP testing',
    'CI/CD quality gates',
    'Laravel',
    'React',
    'Next.js',
    'NestJS',
    'Apache Superset',
    'Embedded analytics',
    'Google Cloud',
    'AWS',
  ],
  knowsLanguage: ['es', 'en', 'pt'],
  nationality: { '@type': 'Country', name: 'Argentina' },
  homeLocation: { '@type': 'Place', name: 'Cuenca, Ecuador' },
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'Universidad de Buenos Aires', url: 'https://www.uba.ar/' },
  hasCredential: { '@type': 'EducationalOccupationalCredential', credentialCategory: 'degree', name: 'Ingeniería en Informática' },
  sameAs: [
    'https://www.linkedin.com/in/juanmzaragoza/',
    'https://github.com/juanmzaragoza',
    'https://www.upwork.com/freelancers/~018d17cfb4fda29566',
    'https://www.workana.com/freelancer/aaa56389f5311fb379960f111fa97847',
  ],
};

const breadcrumb = (items) => {
  const isES = items.some(([, url]) => url.startsWith('/es/'));
  const translate = (label) => {
    if (!isES) return label;
    const map = { 'Home': 'Inicio', 'Work': 'Trabajos', 'Services': 'Servicios', 'About': 'Acerca de', 'Contact': 'Contacto' };
    return map[label] || label;
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name: translate(name), item: SITE + url })),
  };
};

const NAV = [
  ['/', 'Home', 'home'],
  ['/work/', 'Work', 'work'],
  ['/services/', 'Services', 'services'],
  ['/about/', 'About', 'about'],
];

const NAV_ES = [
  ['/es/', 'Inicio', 'home'],
  ['/es/work/', 'Trabajos', 'work'],
  ['/es/services/', 'Servicios', 'services'],
  ['/es/about/', 'Acerca de', 'about'],
];

function layout({ urlPath, title, description, body, active, jsonLd = [], ogType = 'website', ogImage = OG_DEFAULT, noindex = false, lang = 'en', hreflangs = [] }) {
  const canonical = SITE + urlPath;
  const isES = urlPath.startsWith('/es/');
  const actualLang = lang || (isES ? 'es' : 'en');

  // Generate language links for nav
  let langLink = '';
  if (isES) {
    const enUrl = urlPath.slice(3);
    langLink = `<a href="${enUrl}" class="nav-lang">EN</a>`;
  } else if (urlPath === '/404.html') {
    langLink = `<a href="/es/" class="nav-lang">ES</a>`;
  } else if (urlPath === '/services/ecuador/') {
    langLink = '';
  } else {
    const esUrl = '/es' + (urlPath === '/' ? '/' : urlPath);
    langLink = `<a href="${esUrl}" class="nav-lang">ES</a>`;
  }

  // Use Spanish nav for Spanish pages
  const navLinks = isES ? NAV_ES : NAV;
  const nav = navLinks.map(([href, label, key]) =>
    `<a href="${href}"${key === active ? ' class="active" aria-current="page"' : ''}>${label}</a>`).join('\n    ');
  const ld = jsonLd.map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n  ');
  const heroPreload = urlPath === '/' || urlPath === '/es/' ? '<link rel="preload" as="image" href="/images/img_3062-Yan6xja2xjijrwNj.webp" type="image/webp">' : '';
  const hreflangtags = hreflangs.map(([lang, url]) => `<link rel="alternate" hreflang="${lang}" href="${SITE}${url}">`).join('\n  ');
  return `<!DOCTYPE html>
<html lang="${actualLang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  ${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
  ${hreflangtags}
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="Juan Manuel Zaragoza">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}${ogImage}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/images/favicon.png" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  ${heroPreload}
  <link rel="preload" as="style"
    href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@400;500;600;700;800&display=swap"
    onload="this.onload=null;this.rel='stylesheet'">
  <noscript>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@400;500;600;700;800&display=swap">
  </noscript>
  <style>${fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8')}</style>
  <script>document.documentElement.classList.add('js')</script>
  ${ld}
  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA4_ID}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${GA4_ID}');
  </script>
</head>
<body>

<nav>
  <a class="nav-logo" href="/" aria-label="Juan Manuel Zaragoza — Home"><img src="/images/favicon.png" alt="JMZ" width="64" height="64"></a>
  <button class="nav-toggle" aria-label="Menu" aria-expanded="false">
    <span></span><span></span><span></span>
  </button>
  <div class="nav-links">
    ${nav}
    <a href="${isES ? '/es/contact/' : '/contact/'}" class="nav-cta${active === 'contact' ? ' active' : ''}">${isES ? 'Contacto' : 'Contact'}</a>
    ${langLink}
  </div>
</nav>

<main class="page active">
${body}
</main>

<footer>
  <div class="footer-logo">JMZ<span>.</span></div>
  <div class="footer-copy">© ${new Date().getFullYear()} Juan Manuel Zaragoza · Cuenca, Ecuador · Remote worldwide</div>
  <div class="footer-links">
    <a href="${isES ? '/es/work/' : '/work/'}">${isES ? 'Trabajos' : 'Work'}</a>
    <a href="${isES ? '/es/services/' : '/services/'}">${isES ? 'Servicios' : 'Services'}</a>
    <a href="${isES ? '/es/about/' : '/about/'}">${isES ? 'Acerca de' : 'About'}</a>
    <a href="${isES ? '/es/contact/' : '/contact/'}">${isES ? 'Contacto' : 'Contact'}</a>
  </div>
</footer>

<script src="/js/main.js" defer></script>
</body>
</html>
`;
}

// Replaces {{key}} placeholders in a source file.
function fill(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error(`Missing template variable: ${k}`);
    return vars[k];
  });
}

// Validate projects
const seoTitles = new Set();
const seoDescriptions = new Set();
for (const p of projects) {
  if (p.seoTitle && p.seoTitle.length > 60) throw new Error(`Project "${p.slug}": seoTitle exceeds 60 chars (${p.seoTitle.length})`);
  if (p.seoDescription && p.seoDescription.length > 160) throw new Error(`Project "${p.slug}": seoDescription exceeds 160 chars (${p.seoDescription.length})`);
  if (p.seoTitle && seoTitles.has(p.seoTitle)) throw new Error(`Duplicate seoTitle: "${p.seoTitle}"`);
  if (p.seoDescription && seoDescriptions.has(p.seoDescription)) throw new Error(`Duplicate seoDescription in project "${p.slug}"`);
  if (p.seoTitle) seoTitles.add(p.seoTitle);
  if (p.seoDescription) seoDescriptions.add(p.seoDescription);
  // Validate referenced images exist
  if (p.hero && !fs.existsSync(path.join(ROOT, p.hero))) throw new Error(`Project "${p.slug}": hero image missing: ${p.hero}`);
  for (const img of p.gallery || []) {
    if (!fs.existsSync(path.join(ROOT, img))) throw new Error(`Project "${p.slug}": gallery image missing: ${img}`);
  }
}

const carouselProjects = [
  { title: 'Atacana Group', subtitle: 'Pharma BI & Analytics', image: '/images/project-atacana.webp' },
  { title: 'Listing Los Cabos', subtitle: 'Real Estate Marketplace', image: '/images/project-listing-cabos.webp' },
  { title: 'Output Brand Analytics', subtitle: 'Brand Intelligence Dashboard', image: '/images/project-datakimia.png' },
  { title: 'RWA.io', subtitle: 'Tokenized Assets & DeFi', image: '/images/project-rwa.webp' },
  { title: 'Carvix', subtitle: 'Car Inventory Platform', image: '/images/project-carvix.jpg' },
  { title: 'BA Participa', subtitle: 'Civic Participation Platform', image: '/images/project-ba-participa.webp' }
];

function heroCarousel() {
  const html = `<div class="hero-carousel-container">
        <div class="hero-carousel-viewport"></div>
        <div class="hero-carousel-dots"></div>
        <div class="hero-carousel-controls">
          <div class="hero-carousel-info">
            <span id="carousel-counter">1</span> / <span id="carousel-total">6</span>
          </div>
          <div class="hero-carousel-buttons">
            <button class="hero-carousel-btn" id="carousel-prev" title="Previous">←</button>
            <button class="hero-carousel-btn" id="carousel-play" title="Play/Pause">⏸</button>
            <button class="hero-carousel-btn" id="carousel-next" title="Next">→</button>
          </div>
        </div>
      </div>
      <script>
      const carouselProjects = ${JSON.stringify(carouselProjects)};
      let carouselIndex = 0;
      let carouselPlaying = true;
      let carouselTimer = null;
      const viewport = document.querySelector('.hero-carousel-viewport');
      const dotsContainer = document.querySelector('.hero-carousel-dots');
      const counter = document.querySelector('#carousel-counter');
      const total = document.querySelector('#carousel-total');
      const btnPrev = document.querySelector('#carousel-prev');
      const btnNext = document.querySelector('#carousel-next');
      const btnPlay = document.querySelector('#carousel-play');
      function initCarousel() {
        total.textContent = carouselProjects.length;
        carouselProjects.forEach((proj, idx) => {
          const slide = document.createElement('div');
          slide.className = 'hero-carousel-slide' + (idx === 0 ? ' active' : '');
          if (idx === 0) {
            const img = document.createElement('img');
            img.src = proj.image;
            img.alt = proj.title || '';
            img.fetchPriority = 'high';
            img.loading = 'eager';
            img.decoding = 'sync';
            img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;';
            slide.appendChild(img);
          } else {
            slide.style.backgroundImage = 'url(' + proj.image + ')';
          }
          viewport.appendChild(slide);
          const dot = document.createElement('button');
          dot.className = 'hero-carousel-dot' + (idx === 0 ? ' active' : '');
          dot.setAttribute('aria-label', 'Slide ' + (idx + 1) + ' of ' + carouselProjects.length);
          dot.onclick = () => goToSlide(idx);
          dotsContainer.appendChild(dot);
        });
        startAutoplay();
      }
      function goToSlide(idx) {
        const slides = document.querySelectorAll('.hero-carousel-slide');
        const dots = document.querySelectorAll('.hero-carousel-dot');
        slides.forEach(s => s.classList.remove('active'));
        dots.forEach(d => d.classList.remove('active'));
        slides[idx].classList.add('active');
        dots[idx].classList.add('active');
        carouselIndex = idx;
        counter.textContent = idx + 1;
      }
      function nextSlide() { goToSlide((carouselIndex + 1) % carouselProjects.length); }
      function prevSlide() { goToSlide((carouselIndex - 1 + carouselProjects.length) % carouselProjects.length); }
      function startAutoplay() {
        if (carouselTimer) clearInterval(carouselTimer);
        carouselTimer = setInterval(nextSlide, 5000);
        btnPlay.textContent = '⏸';
      }
      function stopAutoplay() {
        if (carouselTimer) clearInterval(carouselTimer);
        btnPlay.textContent = '▶';
      }
      function toggleAutoplay() {
        if (carouselPlaying) stopAutoplay(); else startAutoplay();
        carouselPlaying = !carouselPlaying;
      }
      btnNext.addEventListener('click', nextSlide);
      btnPrev.addEventListener('click', prevSlide);
      btnPlay.addEventListener('click', toggleAutoplay);
      viewport.addEventListener('mouseenter', stopAutoplay);
      viewport.addEventListener('mouseleave', () => { if (carouselPlaying) startAutoplay(); });
      initCarousel();
    </script>`;
  return html;
}

const featuredProjects = projects.filter((p) => p.featured).sort((a, b) => (a.order || 999) - (b.order || 999)).slice(0, 6);
const fallback = featuredProjects.length > 0 ? featuredProjects : projects.slice(0, 6);

const commonVars = {
  calendly: CALENDLY,
  email: EMAIL,
  projectCount: String(projects.length),
  heroImg: heroCarousel(),
  aboutImg: imgTag('images/juan-manuel-portrait-new.webp', 'Portrait of Juan Manuel Zaragoza', { lazy: false }),
  featured: fallback.map(p => projectCard(p, false)).join('\n'),
  grid: projects.map(p => projectCard(p, false)).join('\n'),
};

const commonVarsES = {
  calendly: CALENDLY,
  email: EMAIL,
  projectCount: String(projects.length),
  heroImg: heroCarousel(),
  aboutImg: imgTag('images/juan-manuel-portrait-new.webp', 'Retrato de Juan Manuel Zaragoza', { lazy: false }),
  featured: fallback.map(p => projectCard(p, true)).join('\n'),
  grid: projects.map(p => projectCard(p, true)).join('\n'),
};

// Map pages to their Spanish equivalents for hreflang tags
const pageMap = {
  '/': '/es/',
  '/about/': '/es/about/',
  '/services/': '/es/services/',
  '/contact/': '/es/contact/',
  '/work/': '/es/work/',
  '/services/project-rescue/': '/es/services/project-rescue/',
  '/services/technical-audit/': '/es/services/technical-audit/',
  '/services/qa-automation/': '/es/services/qa-automation/',
};

const esMap = {
  '/es/': '/',
  '/es/about/': '/about/',
  '/es/services/': '/services/',
  '/es/contact/': '/contact/',
  '/es/work/': '/work/',
  '/es/services/project-rescue/': '/services/project-rescue/',
  '/es/services/technical-audit/': '/services/technical-audit/',
  '/es/services/qa-automation/': '/services/qa-automation/',
};

function getHreflangs(urlPath) {
  const hreflangs = [];

  if (urlPath in pageMap) {
    hreflangs.push(['es', pageMap[urlPath]]);
  } else if (urlPath in esMap) {
    hreflangs.push(['en', esMap[urlPath]]);
  }

  return hreflangs;
}

const outputs = [];
const lastmods = {};
function write(urlPath, html, { sitemap = true, source } = {}) {
  const file = urlPath.endsWith('/') ? path.join(urlPath, 'index.html') : urlPath;
  const abs = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, html);
  if (sitemap) {
    outputs.push(urlPath);
    lastmods[urlPath] = source ? lastmodOf(source) : BUILD_DATE;
  }
}

// Static pages
for (const [key, page] of Object.entries(pages)) {
  const jsonLd = [];
  const isES = page.path.startsWith('/es/');
  const pageLang = isES ? 'es' : 'en';

  if (key === 'home' || key === 'homeES') {
    const inLanguage = isES ? 'es' : 'en';
    const reviewBody = isES
      ? 'Juan Manuel nos ayudó a renovar completamente nuestra plataforma — desde el diseño hasta la seguridad y suscripciones. No solo resolvió los problemas existentes sino que posicionó la plataforma para crecer en el futuro. Ahora tenemos control completo de un sistema que realmente funciona.'
      : 'Juan Manuel helped us overhaul our entire platform — from design to security to subscriptions. He not only resolved the existing issues but positioned the platform for future growth. We now have full control of a system that genuinely works.';
    // Organization + Review (itemReviewed must be Organization, not Person — Google rich-result rule).
    jsonLd.push({ '@context': 'https://schema.org', '@graph': [
      PERSON,
      {
        '@type': 'Organization',
        '@id': `${SITE}/#org`,
        name: 'Juan Manuel Zaragoza',
        url: `${SITE}/`,
        email: `mailto:${EMAIL}`,
        description: 'Full-Stack Engineer & QA Automation. Playwright E2E, architecture audits, project rescue for US and LatAm teams.',
        founder: { '@id': `${SITE}/#person` },
        areaServed: ['US', 'Spain', 'Latin America'],
        knowsAbout: [
          'QA automation',
          'Playwright E2E testing',
          'Pest PHP testing',
          'CI/CD quality gates',
          'Software architecture audit',
          'Project rescue',
          'Custom software development',
        ],
        sameAs: [
          'https://www.linkedin.com/in/juanmzaragoza/',
          'https://github.com/juanmzaragoza',
          'https://www.upwork.com/freelancers/~018d17cfb4fda29566',
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#website`,
        url: `${SITE}${page.path}`,
        name: 'Juan Manuel Zaragoza',
        inLanguage,
        publisher: { '@id': `${SITE}/#person` },
      },
      {
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: 'Julio César Pérez',
        },
        reviewBody,
        itemReviewed: {
          '@type': 'Organization',
          '@id': `${SITE}/#org`,
          name: 'Juan Manuel Zaragoza',
        },
      },
    ] });
  } else if (key === 'about' || key === 'aboutES') {
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'ProfilePage', url: `${SITE}${page.path}`, mainEntity: PERSON });
  } else if (key === 'serviceRescue') {
    jsonLd.push(breadcrumb([['Home', '/'], ['Services', '/services/'], [page.crumb, page.path]]));
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'Service', name: 'Software Project Rescue',
      description: page.description, provider: { '@id': `${SITE}/#person` }, areaServed: ['US', 'ES', 'MX', 'CO', 'PE', 'CL', 'AR', 'EC'],
      url: SITE + page.path });
  } else if (key === 'serviceAudit') {
    jsonLd.push(breadcrumb([['Home', '/'], ['Services', '/services/'], [page.crumb, page.path]]));
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'Service', name: 'Technical Debt Audit',
      description: page.description, provider: { '@id': `${SITE}/#person` }, areaServed: ['US', 'ES', 'MX', 'CO', 'PE', 'CL', 'AR', 'EC'],
      url: SITE + page.path });
  } else if (key === 'serviceQA') {
    jsonLd.push(breadcrumb([['Home', '/'], ['Services', '/services/'], [page.crumb, page.path]]));
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'Service', name: 'QA Automation for Laravel',
      description: page.description, provider: { '@id': `${SITE}/#person` }, areaServed: ['US', 'ES', 'MX', 'CO', 'PE', 'CL', 'AR', 'EC'],
      url: SITE + page.path });
  } else if (key === 'serviceQAAutomationEN' || key === 'serviceAutomatizacionQAES') {
    const homeLabel = isES ? 'Inicio' : 'Home';
    const homePath = isES ? '/es/' : '/';
    const servicesLabel = isES ? 'Servicios' : 'Services';
    const servicesPath = isES ? '/es/services/' : '/services/';
    jsonLd.push(breadcrumb([[homeLabel, homePath], [servicesLabel, servicesPath], [page.crumb, page.path]]));
    jsonLd.push({ '@context': 'https://schema.org', '@type': 'Service', name: 'Test Automation Services',
      description: 'Freelance test automation services specializing in Playwright and Pest for Laravel applications. Automated software testing suites for engineering teams.',
      provider: { '@id': `${SITE}/#person` },
      areaServed: [{ '@type': 'Country', name: 'United States' }, { '@type': 'Country', name: 'Argentina' }, { '@type': 'Country', name: 'Ecuador' }],
      serviceType: ['Test Automation', 'Software Test Automation', 'QA Automation', 'Automated Software Testing', 'Regression Testing', 'End-to-End Testing'],
      url: SITE + page.path });
  } else if (key !== 'notFound') {
    const isES = page.path.startsWith('/es/');
    const homeLabel = isES ? 'Inicio' : 'Home';
    const homePath = isES ? '/es/' : '/';
    const servicesLabel = isES ? 'Servicios' : 'Services';
    const servicesPath = isES ? '/es/services/' : '/services/';

    if (page.path.includes('/services/')) {
      jsonLd.push(breadcrumb([[homeLabel, homePath], [servicesLabel, servicesPath], [page.crumb, page.path]]));
    } else {
      jsonLd.push(breadcrumb([[homeLabel, homePath], [page.crumb, page.path]]));
    }
  }
  const vars = isES ? commonVarsES : commonVars;
  let body = fill(read(`src/${page.src}`), vars);

  // Rewrite internal links in Spanish pages
  if (isES) {
    body = body
      .replace(/href="\/([^e\/])/g, 'href="/es/$1')
      .replace(/href="\/about\//g, 'href="/es/about/')
      .replace(/href="\/services\//g, 'href="/es/services/')
      .replace(/href="\/contact\//g, 'href="/es/contact/')
      .replace(/href="\/work\//g, 'href="/es/work/')
      .replace(/href="\/es\/images\//g, 'href="/images/');
  }

  const hreflangs = getHreflangs(page.path);
  const noindex = key === 'notFound' || page.noindex === true;
  write(page.path, layout({ urlPath: page.path, title: page.title, description: page.description, body, active: key, jsonLd, noindex, lang: pageLang, hreflangs }), { sitemap: !noindex, source: `src/${page.src}` });
}

// Service mappings for internal linking
const serviceLinks = {
  'real-estate-listing-platform-listing-los-cabos': { name: 'Software Project Rescue', path: '/services/project-rescue/' },
  'qa-automation-for-laravel': { name: 'QA Automation for Laravel', path: '/services/qa-automation/' },
  'performance-evaluation-platform-for-a-public-organization': { name: 'Technical Debt Audit', path: '/services/technical-audit/' },
};

// Case study pages
for (const p of projects) {
  const urlPath = `/work/${p.slug}/`;
  const statusLabel = p.status === 'running' ? '● Running' : '✓ Completed';
  const serviceLink = serviceLinks[p.slug] ? `<div class="section"><div class="section-label">Service</div><h2 class="section-title">Related Service</h2><p class="contact-intro">This case study demonstrates our expertise in <a href="${serviceLinks[p.slug].path}">${serviceLinks[p.slug].name}</a>.</p></div>` : '';
  const gallery = p.gallery.length
    ? `<div class="detail-gallery">${p.gallery.map((g, i) => imgTag(g, galleryAlt(p, g, i))).join('')}</div>` : '';
  const related = relatedProjects(p).map(q => projectCard(q, false)).join('\n');
  const contextBlock = caseContext(p);
  const resultsBlock = caseResults(p);
  const testimonialBlock = caseTestimonial(p);
  const pageDescription = p.seoDescription || truncate(p.subtitle);
  const body = `
  <article>
    <div class="detail-hero">
      <div class="breadcrumb" role="navigation" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/work/">Work</a> / <span>${esc(shortName(p))}</span></div>
      <div class="detail-header">
        <div class="section-label">${esc(p.date)} &nbsp;·&nbsp; <span class="${p.status === 'running' ? 'tag running' : ''}">${statusLabel}</span></div>
        <h1 class="detail-title">${esc(p.title)}</h1>
        <p class="detail-subtitle">${esc(p.subtitle)}</p>
        <div class="detail-meta">
          ${p.tags.map((t) => `<div class="detail-meta-item"><span class="label">Tech</span><span class="value">${esc(t)}</span></div>`).join('')}
        </div>
      </div>
    </div>
    <div class="detail-hero-img">${imgTag(p.hero, p.title, { priority: true, lazy: false })}</div>
    ${contextBlock}
    ${resultsBlock}
    <div class="detail-body">${p.body}</div>
    ${testimonialBlock}
    ${gallery}
  </article>
  <div class="section cta-block">
    <div class="section-label">Similar challenge?</div>
    <h2 class="section-title">Let's talk about your system.</h2>
    <p class="contact-intro">Book a free 30-minute call. I'll review your situation and tell you honestly what I'd do.</p>
    <div class="hero-actions">
      <a href="${CALENDLY}" class="btn-primary" target="_blank" rel="noopener">Book a 30-min call ↗</a>
      <a href="mailto:${EMAIL}" class="btn-ghost">${EMAIL}</a>
    </div>
  </div>
  <div class="section">
    <div class="section-header">
      <div>
        <div class="section-label">Related work</div>
        <h2 class="section-title">More case studies</h2>
      </div>
      <a href="/work/" class="section-link">View all ${projects.length} projects →</a>
    </div>
    <div class="projects-featured">${related}</div>
  </div>
  ${serviceLink}`;

  const jsonLd = [breadcrumb([['Home', '/'], ['Work', '/work/'], [p.title, urlPath]])];

  // Add CreativeWork JSON-LD
  const creativeWork = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: p.title,
    description: pageDescription,
    url: SITE + urlPath,
    dateCreated: p.date,
    keywords: p.tags.join(', '),
    creator: { '@id': SITE + '/#person' }
  };
  if (p.client) creativeWork.about = p.client;
  jsonLd.push(creativeWork);

  // Use OG image if it exists, otherwise fall back to hero
  const ogImagePath = `/images/og/${p.slug}.jpg`;
  const ogImageExists = fs.existsSync(path.join(ROOT, 'images/og', `${p.slug}.jpg`));
  const ogImage = ogImageExists ? ogImagePath : img(p.hero).src;

  write(urlPath, layout({ urlPath, title: seoTitle(p), description: pageDescription, body, active: 'work', jsonLd, ogType: 'article', ogImage }), { source: 'data/projects.json' });
}

// Spanish case study pages
for (const pES of Array.isArray(projectsES) ? projectsES : Object.keys(projectsES).map(slug => ({ slug, ...projectsES[slug] }))) {
  const p = projects.find(proj => proj.slug === pES.slug);
  if (!p) continue;

  const urlPath = `/es/work/${pES.slug}/`;
  const statusLabel = p.status === 'running' ? '● Running' : '✓ Completed';
  const gallery = p.gallery.length
    ? `<div class="detail-gallery">${p.gallery.map((g, i) => imgTag(g, galleryAlt(pES, g, i))).join('')}</div>` : '';
  const related = relatedProjects(p).map(q => projectCard(q, true)).join('\n');
  const contextBlock = caseContext(pES);
  const resultsBlock = caseResultsES(pES);
  const testimonialBlock = caseTestimonial(pES);
  const pageDescription = pES.seoDescription || truncate(pES.subtitle);
  const body = `
  <article>
    <div class="detail-hero">
      <div class="breadcrumb" role="navigation" aria-label="Breadcrumb"><a href="/es/">Inicio</a> / <a href="/es/work/">Trabajos</a> / <span>${esc(shortName(pES))}</span></div>
      <div class="detail-header">
        <div class="section-label">${esc(p.date)} &nbsp;·&nbsp; <span class="${p.status === 'running' ? 'tag running' : ''}">${statusLabel}</span></div>
        <h1 class="detail-title">${esc(pES.title)}</h1>
        <p class="detail-subtitle">${esc(pES.subtitle)}</p>
        <div class="detail-meta">
          ${p.tags.map((t) => `<div class="detail-meta-item"><span class="label">Tech</span><span class="value">${esc(t)}</span></div>`).join('')}
        </div>
      </div>
    </div>
    <div class="detail-hero-img">${imgTag(p.hero, pES.title, { priority: true, lazy: false })}</div>
    ${contextBlock}
    ${resultsBlock}
    <div class="detail-body">${pES.body}</div>
    ${testimonialBlock}
    ${gallery}
  </article>
  <div class="section cta-block">
    <div class="section-label">¿Desafío similar?</div>
    <h2 class="section-title">Hablemos sobre tu sistema.</h2>
    <p class="contact-intro">Agendar una llamada gratis de 30 minutos. Revisaré tu situación y te diré honestamente qué haría.</p>
    <div class="hero-actions">
      <a href="${CALENDLY}" class="btn-primary" target="_blank" rel="noopener">Agendar llamada 30 min ↗</a>
      <a href="mailto:${EMAIL}" class="btn-ghost">${EMAIL}</a>
    </div>
  </div>
  <div class="section">
    <div class="section-header">
      <div>
        <div class="section-label">Trabajos relacionados</div>
        <h2 class="section-title">Más casos de estudio</h2>
      </div>
      <a href="/es/work/" class="section-link">Ver todos ${projects.length} proyectos →</a>
    </div>
    <div class="projects-featured">${related}</div>
  </div>`;

  const jsonLd = [breadcrumb([['Inicio', '/es/'], ['Trabajos', '/es/work/'], [pES.title, urlPath]])];

  const creativeWork = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: pES.title,
    description: pageDescription,
    url: SITE + urlPath,
    dateCreated: p.date,
    keywords: p.tags.join(', '),
    creator: { '@id': SITE + '/#person' }
  };
  if (pES.client) creativeWork.about = pES.client;
  jsonLd.push(creativeWork);

  const ogImagePath = `/images/og/${pES.slug}.jpg`;
  const ogImageExists = fs.existsSync(path.join(ROOT, 'images/og', `${pES.slug}.jpg`));
  const ogImage = ogImageExists ? ogImagePath : img(p.hero).src;

  write(urlPath, layout({ urlPath, title: seoTitle(pES), description: pageDescription, body, active: 'work', jsonLd, lang: 'es', ogType: 'article', ogImage }), { source: 'data/projects-es.json' });
}

// Sitemap
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${outputs.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${lastmods[u]}</lastmod></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);

console.log(`Built ${outputs.length} indexable pages + 404.html`);
