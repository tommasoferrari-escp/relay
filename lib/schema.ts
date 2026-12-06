/** All times are milliseconds since the epoch, stored as double precision so both database drivers return numbers. */
export const SCHEMA: string[] = [
  `create table if not exists accounts (
     id text primary key, email text not null unique, pw_hash text not null, name text not null default '',
     created_at double precision not null)`,
  `create table if not exists apps (
     id text primary key, account_id text not null, name text not null, mode text not null,
     origins jsonb not null default '[]'::jsonb, key_hash text not null, key_prefix text not null,
     config jsonb not null default '{}'::jsonb, created_at double precision not null)`,
  `create index if not exists apps_key on apps (key_hash)`,
  `alter table apps add column if not exists branding jsonb not null default '{}'::jsonb`,
  // A company's own switch for field lookups. Off unless the company turns it on in the console.
  `alter table apps add column if not exists allow_fields boolean not null default false`,
  `create table if not exists subjects (
     id text primary key, app_id text not null, external_ref text not null, receipt_hash text not null,
     created_at double precision not null, unique (app_id, external_ref))`,
  `create index if not exists subjects_receipt on subjects (receipt_hash)`,
  `create table if not exists link_tokens (
     id text primary key, app_id text not null, subject_id text not null, operations jsonb not null,
     params jsonb not null default '{}'::jsonb, origin text not null, expires_at double precision not null,
     used_at double precision, grant_id text, created_at double precision not null)`,
  `create table if not exists connections (
     id text primary key, owner text not null, kind text not null, label text not null,
     enc jsonb not null, meta jsonb not null default '{}'::jsonb, created_at double precision not null)`,
  `create index if not exists connections_owner on connections (owner)`,
  `create table if not exists grants (
     id text primary key, app_id text not null, subject_id text, kind text not null, label text not null default '',
     operations jsonb not null, params jsonb not null default '{}'::jsonb,
     expires_at double precision not null, revoked_at double precision,
     agent_hash text, created_at double precision not null)`,
  `create index if not exists grants_app on grants (app_id)`,
  `create index if not exists grants_agent on grants (agent_hash)`,
  `create table if not exists ledger (
     grant_id text not null, operation text not null, period_start double precision not null,
     bits double precision not null default 0, calls int not null default 0,
     primary key (grant_id, operation, period_start))`,
  `create table if not exists answers (
     grant_id text not null, operation text not null, input_hash text not null, epoch double precision not null,
     output jsonb not null, receipt_id text not null, created_at double precision not null,
     primary key (grant_id, operation, input_hash, epoch))`,
  `create table if not exists events (
     chain text not null, seq int not null, id text not null unique, ts double precision not null,
     type text not null, app_id text, grant_id text, operation text, detail jsonb not null,
     prev_hash text not null, hash text not null, primary key (chain, seq))`,
  `create index if not exists events_app on events (app_id, ts)`,
  `create table if not exists chain_heads (chain text primary key, seq int not null, hash text not null, mac text not null)`,
  `create table if not exists receipt_links (
     token_hash text primary key, subject_id text not null, device text not null, created_at double precision not null)`,
  `create index if not exists receipt_links_subject on receipt_links (subject_id)`,
  `create table if not exists rate_counters (key text not null, win double precision not null, n int not null default 0, primary key (key, win))`,
  `create table if not exists oauth_states (
     id text primary key, link_token text not null, provider text not null, created_at double precision not null)`,
  `create table if not exists demo_orders (
     order_id text primary key, customer_name text not null, email text not null, address text not null,
     items text not null, total double precision not null, status text not null,
     delivered_at double precision, final_sale boolean not null default false, notes text not null default '')`,
  `create table if not exists demo_customers (
     customer_id text primary key, name text not null, email text not null, plan text not null,
     country text not null, monthly_spend double precision not null, churn_risk text not null, signup_at double precision not null)`,
  // People who asked to hear about Relay. Only the address, where they signed up and when.
  `create table if not exists waitlist (email text primary key, source text not null default '', created_at double precision not null)`,
];
