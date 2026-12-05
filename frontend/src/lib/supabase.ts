import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BlogPost, ContactMessage, Project, PublishStatus } from '../../../shared/types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey)
    : null;

export interface SupabaseProjectRow {
  id: string;
  title: string;
  stack: string;
  description: string;
  image_url: string;
  live_url: string;
  github_url: string;
  status: string;
  featured: boolean;
  updated_at: string;
}

export interface SupabaseBlogRow {
  id: string;
  title: string;
  summary: string;
  content: string;
  read_time: string;
  reads: number;
  status: string;
  featured: boolean;
  published_at: string;
}

export interface SupabaseMessageRow {
  id: string;
  name: string;
  email: string;
  message: string;
  read: boolean;
  created_at_label: string;
}

function normalizeStatus(status: string): PublishStatus {
  return status === 'Draft' ? 'Draft' : 'Published';
}

export function mapProjectRow(row: SupabaseProjectRow): Project {
  return {
    id: row.id,
    title: row.title,
    stack: row.stack,
    description: row.description,
    imageUrl: row.image_url || '',
    liveUrl: row.live_url || '',
    githubUrl: row.github_url || '',
    status: normalizeStatus(row.status),
    featured: Boolean(row.featured),
    updatedAt: row.updated_at,
  };
}

export function mapBlogRow(row: SupabaseBlogRow): BlogPost {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    content: row.content,
    readTime: row.read_time,
    reads: Number(row.reads || 0),
    status: normalizeStatus(row.status),
    featured: Boolean(row.featured),
    publishedAt: row.published_at,
  };
}

export function mapMessageRow(row: SupabaseMessageRow): ContactMessage {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    message: row.message,
    read: Boolean(row.read),
    createdAt: row.created_at_label,
  };
}
