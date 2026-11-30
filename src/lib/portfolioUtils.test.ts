import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorageAssetUrl,
  computeOverviewMetrics,
  DEFAULT_SITE_PROFILE,
  DEFAULT_TECH_STACKS,
  filterBlogs,
  filterMessages,
  filterProjects,
  filterTechStacks,
  parseSkillTags,
  resolveLocalFallbackImage,
  toggleStackToken,
  transformSchemaDataForStorage,
  validateContactForm,
} from './portfolioUtils';
import type { BlogPost, ContactMessage, Project } from '../types';

const sampleProjects: Project[] = [
  {
    id: '1',
    title: 'TaskFlow MERN Workspace',
    stack: 'MongoDB · Express · React',
    description: 'Sprint board',
    imageUrl: '/src/assets/images/project_taskflow_1796043858850.jpg',
    liveUrl: 'https://demo.example.com',
    githubUrl: 'https://github.com/example',
    status: 'Published',
    featured: true,
    updatedAt: 'Nov 24, 2026',
  },
  {
    id: '2',
    title: 'AuthGuard JWT Starter',
    stack: 'Node.js · JWT',
    description: 'Auth microservice',
    imageUrl: '',
    liveUrl: 'https://demo.example.com',
    githubUrl: 'https://github.com/example',
    status: 'Draft',
    featured: false,
    updatedAt: 'Nov 28, 2026',
  },
];

const sampleBlogs: BlogPost[] = [
  {
    id: 'b1',
    title: 'Hardening Express APIs',
    summary: 'Security headers and rate limits',
    content: 'Body text here',
    readTime: '6 min read',
    reads: 640,
    status: 'Published',
    featured: true,
    publishedAt: 'Nov 18, 2026',
  },
  {
    id: 'b2',
    title: 'Drafting CMS Pipelines',
    summary: 'Internal draft',
    content: 'Body text here',
    readTime: '4 min read',
    reads: 10,
    status: 'Draft',
    featured: false,
    publishedAt: 'Nov 26, 2026',
  },
];

const sampleMessages: ContactMessage[] = [
  {
    id: 'm1',
    name: 'Sara Ahmed',
    email: 'sara@company.io',
    message: 'Senior MERN contract inquiry',
    read: false,
    createdAt: '2h ago',
  },
  {
    id: 'm2',
    name: 'Omar Siddiqui',
    email: 'omar@metriclabs.dev',
    message: 'JWT consultation',
    read: true,
    createdAt: 'Nov 08',
  },
];

test('computeOverviewMetrics aggregates counts and reads accurately', () => {
  const metrics = computeOverviewMetrics(
    sampleProjects,
    sampleBlogs,
    sampleMessages,
    DEFAULT_TECH_STACKS,
  );
  assert.deepEqual(metrics, {
    totalProjects: 2,
    publishedProjects: 1,
    draftProjects: 1,
    totalTechStacks: 3,
    publishedTechStacks: 3,
    totalBlogs: 2,
    publishedBlogs: 1,
    totalReads: 650,
    unreadMessages: 1,
    totalMessages: 2,
  });
});

test('filterProjects and filterTechStacks match query case-insensitively', () => {
  assert.equal(filterProjects(sampleProjects, '').length, 2);
  assert.equal(filterProjects(sampleProjects, 'jwt').length, 1);
  assert.equal(filterProjects(sampleProjects, 'published').length, 1);
  assert.equal(filterProjects(sampleProjects, 'nonexistent').length, 0);

  assert.equal(filterTechStacks(DEFAULT_TECH_STACKS, '').length, 3);
  assert.equal(filterTechStacks(DEFAULT_TECH_STACKS, 'mongoose').length, 1);
  assert.equal(filterTechStacks(DEFAULT_TECH_STACKS, 'frontend').length, 1);
  assert.equal(filterTechStacks(DEFAULT_TECH_STACKS, 'helmet').length, 1);
});

test('parseSkillTags and toggleStackToken normalize and toggle stack tags cleanly', () => {
  assert.deepEqual(parseSkillTags('React, TypeScript · react , Node.js\nTailwind CSS'), [
    'React',
    'TypeScript',
    'Node.js',
    'Tailwind CSS',
  ]);
  assert.equal(toggleStackToken('MongoDB · Express', 'React'), 'MongoDB · Express · React');
  assert.equal(toggleStackToken('MongoDB · Express · React', 'express'), 'MongoDB · React');
});

test('filterBlogs and filterMessages filter across expected fields', () => {
  assert.equal(filterBlogs(sampleBlogs, 'express').length, 1);
  assert.equal(filterBlogs(sampleBlogs, 'draft').length, 1);
  assert.equal(filterMessages(sampleMessages, 'sara').length, 1);
  assert.equal(filterMessages(sampleMessages, 'metriclabs').length, 1);
});

test('validateContactForm enforces name, email, and message rules', () => {
  assert.equal(validateContactForm({ name: 'A', email: 'a@b.co', message: 'Hello world' }).valid, false);
  assert.equal(validateContactForm({ name: 'Sara', email: 'bad-email', message: 'Hello world' }).valid, false);
  assert.equal(validateContactForm({ name: 'Sara', email: 'sara@io.co', message: 'Hi' }).valid, false);
  assert.equal(validateContactForm({ name: 'Sara Ahmed', email: 'sara@company.io', message: 'Let us collaborate.' }).valid, true);
});

test('transformSchemaDataForStorage rewrites local assets and preserves dynamic profile and tech stacks', () => {
  const bundle = transformSchemaDataForStorage(
    {
      profile: DEFAULT_SITE_PROFILE,
      projects: sampleProjects,
      techStacks: DEFAULT_TECH_STACKS,
      blogs: sampleBlogs,
      messages: sampleMessages,
    },
    'https://demo.supabase.co/',
    '2026-11-30T00:00:00.000Z',
  );
  assert.equal(bundle.schemaVersion, 2);
  assert.equal(bundle.buckets.assets, 'portfolio-assets');
  assert.equal(bundle.buckets.data, 'portfolio-data');
  assert.equal(
    bundle.projects[0].imageUrl,
    'https://demo.supabase.co/storage/v1/object/public/portfolio-assets/images/project_taskflow_1796043858850.jpg',
  );
  assert.equal(bundle.projects[1].imageUrl, '');
  assert.equal(
    bundle.assets.portraitUrl,
    'https://demo.supabase.co/storage/v1/object/public/portfolio-assets/images/developer_portrait_1796043857192.jpg',
  );
  assert.equal(bundle.profile.portraitUrl, bundle.assets.portraitUrl);
  assert.equal(bundle.techStacks.length, 3);
  assert.equal(
    resolveLocalFallbackImage(bundle.projects[0].imageUrl),
    '/src/assets/images/project_taskflow_1796043858850.jpg',
  );
  assert.equal(
    buildStorageAssetUrl('https://demo.supabase.co/', 'portfolio-assets', '/images/test.jpg'),
    'https://demo.supabase.co/storage/v1/object/public/portfolio-assets/images/test.jpg',
  );
});
