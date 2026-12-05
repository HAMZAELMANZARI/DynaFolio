with seed_owner as (
  select user_id from public.user_roles where role = 'admin' order by created_at asc nulls last limit 1
)
insert into public.site_profile (
  id, owner_id, brand_initial, brand_name, availability_text, hero_headline, hero_bio,
  portrait_url, portrait_title, portrait_subtitle, experience_label,
  projects_heading, projects_subtitle, skills_heading, skills_subtitle,
  blog_heading, blog_subtitle, contact_heading, contact_subtitle,
  contact_email, github_handle, github_url, footer_text, updated_at
)
select
  'primary',
  (select user_id from seed_owner),
  'E',
  'Ehtshamul',
  'Available for full-stack roles',
  'Building resilient MERN applications from database schema to UI.',
  'I am Ehtshamul, a full-stack web developer specializing in MongoDB, Express.js, React, and Node.js. I ship fast, JWT-secured web products with clean APIs and thoughtful interfaces.',
  'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/developer_portrait_1796043857192.jpg',
  'Ehtshamul',
  'MERN Stack · REST APIs · JWT Auth',
  '3+ yrs',
  'Selected projects',
  'Production-ready applications managed dynamically through the portfolio CMS.',
  'Technical stack',
  'Tools and security practices used across client interfaces, APIs, and data layers.',
  'Recent writing',
  'Engineering notes on Express security, MongoDB modeling, and frontend architecture.',
  'Start a conversation',
  'Looking for a full-stack MERN developer for your team or product? Send a message directly to my admin inbox—I typically reply within one business day.',
  'hello@ehtshamul.dev',
  'github.com/ehtshamul',
  'https://github.com/ehtshamul',
  '© 2026 Ehtshamul. Built with MongoDB, Express, React & Node.js.',
  'Nov 30, 2026'
where not exists (
  select 1 from public.site_profile
  where id = 'primary' or owner_id = (select user_id from seed_owner)
);

insert into public.tech_stacks (id, title, icon, description, skills, status, display_order, updated_at)
values
  ('tech-frontend', 'Frontend', 'web', 'Responsive mobile-first layouts, accessible forms, and dynamic client-side state updates without page reloads.', '["React", "JavaScript ES6+", "Bootstrap 5", "CSS3"]'::jsonb, 'Published', 1, 'Nov 30, 2026'),
  ('tech-backend', 'Backend & Data', 'dns', 'Modular REST APIs, schema validation, CRUD controllers, and MongoDB aggregation queries.', '["Node.js", "Express.js", "MongoDB", "Mongoose"]'::jsonb, 'Published', 2, 'Nov 30, 2026'),
  ('tech-security', 'Auth & Security', 'shield', 'Hardened Express middleware stacks protecting admin routes and public contact endpoints.', '["JWT", "Helmet", "Rate Limiting", "CORS"]'::jsonb, 'Published', 3, 'Nov 30, 2026')
on conflict (id) do nothing;

insert into public.projects (id, title, stack, description, image_url, live_url, github_url, status, featured, updated_at)
values
  ('proj-taskflow', 'TaskFlow MERN Workspace', 'MongoDB · Express · React · JWT', 'Collaborative sprint board with role-based access control, optimistic updates, and rate-limited REST endpoints.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_taskflow_1796043858850.jpg', 'https://taskflow-demo.ehtshamul.dev', 'https://github.com/ehtshamul/taskflow-mern-workspace', 'Published', true, 'Nov 24, 2026'),
  ('proj-shoppulse', 'ShopPulse Inventory API', 'Node.js · MongoDB · Helmet · CORS', 'Multi-warehouse order and stock tracking service with aggregation pipelines, webhook alerts, and CSV exports.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_shoppulse_1796043859087.jpg', 'https://shoppulse-api.ehtshamul.dev', 'https://github.com/ehtshamul/shoppulse-inventory-api', 'Published', true, 'Nov 19, 2026'),
  ('proj-devnotes', 'DevNotes Markdown CMS', 'Express · Mongoose · Bootstrap', 'Lightweight publishing engine with draft/published workflows, image fallback handling, and instant search.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_devnotes_1796043859153.jpg', 'https://devnotes.ehtshamul.dev', 'https://github.com/ehtshamul/devnotes-markdown-cms', 'Published', true, 'Nov 11, 2026'),
  ('proj-authguard', 'AuthGuard JWT Starter', 'Node.js · JWT · Rate Limit', 'Hardened authentication microservice featuring HS256 token rotation, sliding-window rate limits, and Helmet headers.', '', 'https://authguard.ehtshamul.dev', 'https://github.com/ehtshamul/authguard-jwt-starter', 'Draft', false, 'Nov 28, 2026'),
  ('proj-pulsestream', 'PulseStream Webhook Relay', 'Express · Redis · MongoDB', 'Idempotent webhook delivery queue with exponential backoff retries, signature verification, and dead-letter inspection.', '', 'https://pulsestream.ehtshamul.dev', 'https://github.com/ehtshamul/pulsestream-webhook-relay', 'Published', false, 'Nov 02, 2026'),
  ('proj-ledgersync', 'LedgerSync Aggregation Engine', 'MongoDB · Node.js · React', 'Real-time expense reconciliation dashboard built on MongoDB time-series collections and streaming CSV imports.', '', 'https://ledgersync.ehtshamul.dev', 'https://github.com/ehtshamul/ledgersync-engine', 'Published', false, 'Oct 21, 2026')
on conflict (id) do nothing;

insert into public.blogs (id, title, summary, content, read_time, reads, status, featured, published_at)
values
  ('blog-helmet-cors', 'Hardening Express APIs with Helmet, CORS, and Rate Limiting', 'A practical checklist for securing public portfolio endpoints and admin mutations against abuse.', $blog$Securing a production Express API requires layered defenses before a request ever reaches your Mongoose controllers.

1. HTTP Security Headers
Configuring strict security headers blocks MIME-type sniffing, clickjacking frames, and unsafe referrer leakage. Every API and SSR response should emit X-Content-Type-Options: nosniff and X-Frame-Options: SAMEORIGIN.

2. Origin-Scoped CORS
Avoid wildcard Access-Control-Allow-Origin headers on credentialed routes. Whitelist explicit frontend origins and restrict allowed HTTP methods to GET, POST, PATCH, and DELETE.

3. Sliding-Window Rate Limiting
Protect authentication and contact endpoints with tight per-IP budgets—for instance, 5 failed login attempts per 15 minutes—returning clear HTTP 429 Retry-After metadata without leaking internal stack traces.$blog$, '6 min read', 640, 'Published', true, 'Nov 18, 2026'),
  ('blog-image-fallbacks', 'Designing Resilient Image Fallbacks for Dynamic CMS Cards', 'How to keep project and blog grids crisp when uploaded media fails or awaits optimization.', $blog$Dynamic CMS portfolios frequently mix high-resolution screenshots with draft entries that do not yet have final artwork.

1. Reserve Fixed Aspect Containers
Always lock media slots with aspect-video or aspect-square containers so slow-loading or failed images never trigger Cumulative Layout Shift across the grid.

2. Graceful Error Replacement
Attach an onError handler that swaps the broken image frame for a structured typographic surface showing the project title and stack metadata—never a browser broken-image icon.

3. Referrer Policy Hygiene
Set referrerPolicy="no-referrer" when rendering externally hosted CDN assets to prevent hotlink rejections across strict cross-origin environments.$blog$, '5 min read', 412, 'Published', true, 'Nov 04, 2026'),
  ('blog-mongo-indexes', 'Compound Indexing Strategies for Multi-Tenant MongoDB Queries', 'Follow the Equality-Sort-Range rule to eliminate collection scans under growing document workloads.', $blog$When querying filtered project lists sorted by update timestamp, unindexed collections degrade linearly as documents grow.

Applying the Equality-Sort-Range (ESR) pattern—indexing { status: 1, featured: -1, updatedAt: -1 }—lets MongoDB satisfy both the filter predicate and sort order directly from memory.$blog$, '7 min read', 148, 'Published', false, 'Oct 28, 2026'),
  ('blog-jwt-rotation', 'Stateless HS256 JWT Validation Without External Dependencies', 'Understanding header, payload, and constant-time HMAC signature verification in Node.js crypto.', $blog$Using Node's built-in crypto.timingSafeEqual prevents timing side-channel leaks when comparing base64url HMAC-SHA256 signatures. Always validate the algorithm header explicitly and enforce expiration claims on every protected admin route.$blog$, '4 min read', 95, 'Published', false, 'Oct 15, 2026'),
  ('blog-react-optimistic', 'Optimistic State Rollbacks in React CRUD Dashboards', 'Keeping admin table edits instantaneous while safely recovering from validation or network errors.', $blog$Snapshot the prior list state before issuing a PATCH or DELETE mutation. If the server rejects the payload with 400 or 401, restore the snapshot immediately and surface an inline error banner.$blog$, '5 min read', 62, 'Published', false, 'Oct 03, 2026'),
  ('blog-mongoose-lean', 'Speeding Up Read-Heavy Express Routes with Mongoose Lean Queries', 'Skip full document hydration on public portfolio feeds to cut response serialization overhead.', $blog$Public read endpoints rarely invoke Mongoose instance methods or setters. Appending .lean() returns plain JavaScript objects directly from the MongoDB driver, lowering memory allocation and p95 latency.$blog$, '4 min read', 38, 'Published', false, 'Sep 22, 2026'),
  ('blog-contact-validation', 'Sanitizing Public Contact Forms Against Payload Bloating', 'Enforcing strict field length caps, email normalization, and JSON body size limits in Express.', $blog$Set express.json({ limit: '64kb' }) globally and validate every incoming contact field for trimmed non-empty strings before persisting to disk or Supabase.$blog$, '3 min read', 25, 'Published', false, 'Sep 09, 2026'),
  ('blog-draft-workflows', 'Structuring Draft vs Published Content Pipelines in a Portfolio CMS', 'Designing clean public projections so unpublished case studies stay isolated behind JWT auth.', $blog$Never filter drafts solely on the client. Keep separate /api/public/* projections that return only Published records while reserving full draft visibility for authenticated /api/admin/* endpoints.$blog$, '5 min read', 0, 'Draft', false, 'Nov 26, 2026')
on conflict (id) do nothing;

insert into public.messages (id, name, email, message, read, created_at_label)
values
  ('msg-1', 'Sara Ahmed', 'sara@company.io', 'Interested in discussing a senior MERN full-stack contract for our Q1 analytics portal.', false, '2h ago'),
  ('msg-2', 'Tariq Mahmood', 'tariq@northstar.dev', 'Loved your write-up on Express rate limiting—would love to connect on GitHub.', false, 'Nov 27'),
  ('msg-3', 'Nadia Khan', 'nadia@finledger.co', 'We are migrating our inventory API to Node.js and MongoDB and would like to schedule an architecture review.', false, 'Nov 25'),
  ('msg-4', 'Daniel Brooks', 'dbrooks@cloudscale.io', 'Reaching out regarding a full-stack engineer opening on our developer platform team.', false, 'Nov 22'),
  ('msg-5', 'Amina Farooq', 'amina@studio9.pk', 'Thanks for sharing the DevNotes CMS repo—clean schema validation setup.', true, 'Nov 14'),
  ('msg-6', 'Omar Siddiqui', 'omar@metriclabs.dev', 'Would you be available for a technical consultation on JWT session rotation next month?', true, 'Nov 08')
on conflict (id) do nothing;
