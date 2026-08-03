import Database from "better-sqlite3";

export interface Source {
  id: string;
  name: string;
  url: string;
  sector: string;
  hqLat: number;
  hqLon: number;
  scheduleMinutes: number;
  enabled: boolean;
}
export interface Article {
  id: string;
  sourceId: string;
  url: string;
  title: string;
  normalizedTitle: string;
  summary: string;
  content: string;
  publishedAt: number;
  fetchedAt: number;
  sector?: string;
}
export interface Cluster {
  id: string;
  sector: string | null;
  title: string;
  rank: number;
  createdAt: number;
}
export interface Brief {
  id: string;
  sector: string;
  content: string;
  windowStart: number;
  windowEnd: number;
  createdAt: number;
}
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

export function openStore(dbPath: string) {
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, name TEXT, url TEXT, sector TEXT, hqLat REAL, hqLon REAL, scheduleMinutes INTEGER, enabled INTEGER);
    CREATE TABLE IF NOT EXISTS articles (id TEXT PRIMARY KEY, sourceId TEXT, url TEXT UNIQUE, title TEXT, normalizedTitle TEXT, summary TEXT, content TEXT, publishedAt INTEGER, fetchedAt INTEGER, sector TEXT);
    CREATE TABLE IF NOT EXISTS article_entities (articleId TEXT, entity TEXT, PRIMARY KEY (articleId, entity));
    CREATE TABLE IF NOT EXISTS clusters (id TEXT PRIMARY KEY, sector TEXT, title TEXT, rank INTEGER, createdAt INTEGER);
    CREATE TABLE IF NOT EXISTS cluster_articles (clusterId TEXT, articleId TEXT, PRIMARY KEY (clusterId, articleId));
    CREATE TABLE IF NOT EXISTS briefs (id TEXT PRIMARY KEY, sector TEXT, content TEXT, windowStart INTEGER, windowEnd INTEGER, createdAt INTEGER);
    CREATE TABLE IF NOT EXISTS chat_messages (id TEXT PRIMARY KEY, role TEXT, content TEXT, createdAt INTEGER);
    CREATE TABLE IF NOT EXISTS crawl_cache (url TEXT PRIMARY KEY, html TEXT, fetchedAt INTEGER);
    CREATE TABLE IF NOT EXISTS fetch_log (id INTEGER PRIMARY KEY AUTOINCREMENT, sourceId TEXT, ok INTEGER, at INTEGER);
  `);
  const q = (sql: string) => db.prepare(sql);
  return {
    close: () => db.close(),
    sources: {
      list: (): Source[] => q("SELECT * FROM sources").all() as Source[],
      upsert: (s: Source) =>
        q(
          "INSERT OR REPLACE INTO sources VALUES (@id,@name,@url,@sector,@hqLat,@hqLon,@scheduleMinutes,@enabled)"
        ).run({ ...s, enabled: s.enabled ? 1 : 0 }),
    },
    articles: {
      insert: (a: Article) =>
        q(
          "INSERT OR IGNORE INTO articles VALUES (@id,@sourceId,@url,@title,@normalizedTitle,@summary,@content,@publishedAt,@fetchedAt,@sector)"
        ).run({ ...a, sector: a.sector ?? null }),
      recentSince: (ts: number): Article[] =>
        q("SELECT * FROM articles WHERE fetchedAt >= ?").all(ts) as Article[],
      getById: (id: string): Article | undefined =>
        q("SELECT * FROM articles WHERE id = ?").get(id) as Article | undefined,
      getByUrl: (url: string): Article | undefined =>
        q("SELECT * FROM articles WHERE url = ?").get(url) as Article | undefined,
      bySourceId: (sourceId: string): Article[] =>
        q("SELECT * FROM articles WHERE sourceId = ?").all(sourceId) as Article[],
      updateContent: (id: string, content: string) =>
        q("UPDATE articles SET content = ? WHERE id = ?").run(content, id),
      setSector: (id: string, sector: string) =>
        q("UPDATE articles SET sector = ? WHERE id = ?").run(sector, id),
    },
    entities: {
      upsertForArticle: (articleId: string, entities: string[]) => {
        const del = q("DELETE FROM article_entities WHERE articleId = ?");
        const ins = q("INSERT OR IGNORE INTO article_entities VALUES (?,?)");
        const tx = db.transaction(() => {
          del.run(articleId);
          for (const e of entities) ins.run(articleId, e);
        });
        tx();
      },
      forArticle: (articleId: string): string[] =>
        q("SELECT entity FROM article_entities WHERE articleId = ?").all(articleId).map((r: any) => r.entity),
    },
    clusters: {
      insert: (c: Cluster) => {
        q("INSERT OR IGNORE INTO clusters VALUES (@id,@sector,@title,@rank,@createdAt)").run(c);
        return c;
      },
      linkArticle: (clusterId: string, articleId: string) =>
        q("INSERT OR IGNORE INTO cluster_articles VALUES (?,?)").run(clusterId, articleId),
      articlesOf: (clusterId: string): string[] =>
        q("SELECT articleId FROM cluster_articles WHERE clusterId = ?").all(clusterId).map((r: any) => r.articleId),
      listBySector: (sector?: string): Cluster[] => {
        const rows = sector
          ? q("SELECT * FROM clusters WHERE sector = ? ORDER BY rank DESC, createdAt DESC").all(sector)
          : q("SELECT * FROM clusters ORDER BY rank DESC, createdAt DESC").all();
        return rows as Cluster[];
      },
      pruneBefore: (ts: number) => {
        q("DELETE FROM cluster_articles WHERE clusterId IN (SELECT id FROM clusters WHERE createdAt < ?)").run(ts);
        q("DELETE FROM clusters WHERE createdAt < ?").run(ts);
      },
    },
    briefs: {
      upsert: (b: Brief) =>
        q("INSERT OR REPLACE INTO briefs VALUES (@id,@sector,@content,@windowStart,@windowEnd,@createdAt)").run(b),
      list: (sector?: string): Brief[] => {
        const rows = sector
          ? q("SELECT * FROM briefs WHERE sector = ? ORDER BY createdAt DESC").all(sector)
          : q("SELECT * FROM briefs ORDER BY createdAt DESC").all();
        return rows as Brief[];
      },
    },
    chat: {
      insertMessage: (m: ChatMessage) =>
        q("INSERT OR IGNORE INTO chat_messages VALUES (@id,@role,@content,@createdAt)").run(m),
      listMessages: (): ChatMessage[] =>
        q("SELECT * FROM chat_messages ORDER BY createdAt ASC").all() as ChatMessage[],
    },
    crawlCache: {
      get: (url: string): string | undefined => {
        const r = q("SELECT html FROM crawl_cache WHERE url = ?").get(url) as
          | { html: string }
          | undefined;
        return r?.html;
      },
      set: (url: string, html: string) =>
        q("INSERT OR REPLACE INTO crawl_cache VALUES (?,?,?)").run(url, html, Date.now()),
    },
    fetchLog: {
      record: (sourceId: string, ok: boolean) =>
        q("INSERT INTO fetch_log (sourceId, ok, at) VALUES (?,?,?)").run(sourceId, ok ? 1 : 0, Date.now()),
      list: (limit = 20): { sourceId: string; ok: boolean; at: number }[] =>
        q("SELECT * FROM fetch_log ORDER BY id DESC LIMIT ?")
          .all(limit)
          .map((r: any) => ({ sourceId: r.sourceId, ok: !!r.ok, at: r.at })),
    },
  };
}

export type Store = ReturnType<typeof openStore>;