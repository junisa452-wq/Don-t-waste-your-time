'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
require('dotenv').config({ quiet: true });

const STUDY_NOTES = require('./study-notes');
const { CATALOG, COURSE_NOTES } = require('./course-catalog');
const scrypt = promisify(crypto.scrypt);
const ROOT = __dirname;
const SESSION_COOKIE = 'learnbuild_session';
const CSRF_COOKIE = 'learnbuild_csrf';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BODY_LIMIT = 64 * 1024;
const DATABASE_CONNECTION_ERRORS = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'PROTOCOL_ENQUEUE_AFTER_QUIT',
  'PROTOCOL_SEQUENCE_TIMEOUT',
  'ER_CON_COUNT_ERROR',
  'ER_SERVER_GONE_ERROR',
  'ER_SERVER_SHUTDOWN',
  'POOL_CLOSED',
]);
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function now() {
  return new Date().toISOString();
}

function newId() {
  return crypto.randomUUID();
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(value));
}

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function cookieMap(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((part) => {
    const separator = part.indexOf('=');
    if (separator < 0) return ['', ''];
    return [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  }).filter(([key]) => key));
}

function appendCookie(res, name, value, options = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  const values = res.getHeader('Set-Cookie') || [];
  const headers = Array.isArray(values) ? values : [values];
  const pieces = [`${name}=${value}`, 'Path=/', 'SameSite=Strict'];
  if (options.maxAge !== undefined) pieces.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly) pieces.push('HttpOnly');
  if (isProduction) pieces.push('Secure');
  headers.push(pieces.join('; '));
  res.setHeader('Set-Cookie', headers);
}

function setCsrfCookie(res, token) {
  appendCookie(res, CSRF_COOKIE, token, { maxAge: Math.floor(SESSION_TTL_MS / 1000) });
}

function sessionCookie(res, token) {
  appendCookie(res, SESSION_COOKIE, token, {
    httpOnly: true,
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

function clearCookie(res, name, httpOnly = false) {
  appendCookie(res, name, '', { maxAge: 0, httpOnly });
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
}

function createDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      handle TEXT NOT NULL UNIQUE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      user_role TEXT NOT NULL DEFAULT 'student' CHECK (user_role IN ('student', 'author', 'reviewer', 'publisher')),
      created_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE TABLE IF NOT EXISTS learner_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      skill_level TEXT NOT NULL DEFAULT 'beginner',
      learning_goal TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS learning_paths (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      level TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      level TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      outcomes_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'review', 'published', 'archived')),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS path_courses (
      path_id TEXT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      PRIMARY KEY (path_id, course_id)
    );
    CREATE TABLE IF NOT EXISTS modules (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      position INTEGER NOT NULL,
      UNIQUE (course_id, position)
    );
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content_json TEXT NOT NULL,
      position INTEGER NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      UNIQUE (module_id, position)
    );
    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL UNIQUE REFERENCES lessons(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_option_index INTEGER NOT NULL,
      explanation TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      started_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'paused')),
      UNIQUE (user_id, course_id)
    );
    CREATE TABLE IF NOT EXISTS progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
      completed_at TEXT,
      last_position INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, lesson_id)
    );
    CREATE TABLE IF NOT EXISTS exercise_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      selected_option_index INTEGER NOT NULL,
      passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
      submitted_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, course_id)
    );
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      brief TEXT NOT NULL,
      milestones_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS project_submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      repository_url TEXT,
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
      milestones_completed INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_courses_category_level ON courses(category, level, status);
    CREATE INDEX IF NOT EXISTS idx_modules_course_position ON modules(course_id, position);
    CREATE INDEX IF NOT EXISTS idx_lessons_module_position ON lessons(module_id, position);
    CREATE INDEX IF NOT EXISTS idx_progress_user_updated ON progress(user_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_exercise_date ON exercise_attempts(user_id, exercise_id, submitted_at);
    CREATE INDEX IF NOT EXISTS idx_submissions_user_date ON project_submissions(user_id, submitted_at);
  `);

  const pathInsert = db.prepare('INSERT OR IGNORE INTO learning_paths (id, slug, title, description, level) VALUES (?, ?, ?, ?, ?)');
  pathInsert.run('path-build-web', 'build-for-the-web', 'Build for the web', 'Learn the foundations of the web and publish projects that are yours.', 'Beginner');
  pathInsert.run('path-code-thinking', 'code-and-data-thinking', 'Code and data thinking', 'Practice programming, data literacy, and thoughtful technology use.', 'Beginner');
  const courseInsert = db.prepare(`INSERT OR IGNORE INTO courses
    (id, slug, title, description, category, level, estimated_minutes, outcomes_json, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`);
  const moduleInsert = db.prepare('INSERT OR IGNORE INTO modules (id, course_id, title, position) VALUES (?, ?, ?, ?)');
  const lessonInsert = db.prepare(`INSERT OR IGNORE INTO lessons
    (id, module_id, title, summary, content_json, position, estimated_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const exerciseInsert = db.prepare(`INSERT OR IGNORE INTO exercises
    (id, lesson_id, prompt, options_json, correct_option_index, explanation)
    VALUES (?, ?, ?, ?, ?, ?)`);
  const projectInsert = db.prepare(`INSERT OR IGNORE INTO projects
    (id, course_id, title, brief, milestones_json) VALUES (?, ?, ?, ?, ?)`);
  const webPathInsert = db.prepare('INSERT OR IGNORE INTO path_courses (path_id, course_id, position) VALUES (?, ?, ?)');
  const codePathInsert = db.prepare('INSERT OR IGNORE INTO path_courses (path_id, course_id, position) VALUES (?, ?, ?)');

  CATALOG.forEach((course, courseIndex) => {
    const courseId = `course-${course.slug}`;
    courseInsert.run(courseId, course.slug, course.title, course.description, course.category, course.level, course.estimatedMinutes, JSON.stringify(course.outcomes), now());
    const moduleId = `${course.slug}-module-1`;
    moduleInsert.run(moduleId, courseId, 'Core concepts', 1);
    course.lessons.forEach((lesson, lessonIndex) => {
      const lessonId = `${course.slug}-lesson-${lessonIndex + 1}`;
      lessonInsert.run(lessonId, moduleId, lesson.title, lesson.summary, JSON.stringify(lesson.content), lessonIndex + 1, Math.max(10, Math.round(course.estimatedMinutes / course.lessons.length)));
      exerciseInsert.run(`${lessonId}-check`, lessonId, lesson.exercise.prompt, JSON.stringify(lesson.exercise.options), lesson.exercise.answer, lesson.exercise.explanation);
    });
    projectInsert.run(`project-${course.slug}`, courseId, course.project.title, course.project.brief, JSON.stringify(course.project.milestones));
    if (course.category === 'web') webPathInsert.run('path-build-web', courseId, courseIndex + 1);
    else codePathInsert.run('path-code-thinking', courseId, courseIndex + 1);
  });

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
  db.transaction = async (operation) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = await operation(db);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  return db;
}

async function createMysqlDatabase(config = {}) {
  const mysql = require('mysql2/promise');
  const host = config.host || process.env.LEARNBUILD_DB_HOST || process.env.MYSQLHOST || 'localhost';
  const port = Number(config.port || process.env.LEARNBUILD_DB_PORT || process.env.MYSQLPORT || 3306);
  const user = config.user || process.env.LEARNBUILD_DB_USER || process.env.MYSQLUSER || 'LearnBuild';
  const password = config.password || process.env.LEARNBUILD_DB_PASSWORD || process.env.MYSQLPASSWORD;
  const database = config.database || process.env.LEARNBUILD_DB_NAME || process.env.MYSQLDATABASE || 'learnbuild';
  if (!password) throw new Error('Set LEARNBUILD_DB_PASSWORD before starting LearnBuild.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('LEARNBUILD_DB_PORT must be a valid TCP port.');
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error('LEARNBUILD_DB_NAME may contain only letters, numbers, and underscores.');

  const connectTimeout = config.connectTimeout || 5000;
  const bootstrap = await mysql.createConnection({ host, port, user, password, connectTimeout });
  try {
    const [schemas] = await bootstrap.query(
      'SELECT SCHEMA_NAME FROM information_schema.schemata WHERE SCHEMA_NAME = ?',
      [database],
    );
    if (!schemas.length) {
      await bootstrap.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    }
  } finally {
    await bootstrap.end();
  }

  const pool = mysql.createPool({
    host, port, user, password, database,
    connectTimeout,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
  });
  const schema = [
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(191) PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE,
      handle VARCHAR(80) NOT NULL UNIQUE,
      password_salt CHAR(32) NOT NULL,
      password_hash CHAR(128) NOT NULL,
      display_name VARCHAR(60) NOT NULL,
      user_role VARCHAR(24) NOT NULL DEFAULT 'student',
      created_at VARCHAR(30) NOT NULL,
      deleted_at VARCHAR(30)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS learner_profiles (
      user_id VARCHAR(191) PRIMARY KEY,
      skill_level VARCHAR(24) NOT NULL DEFAULT 'beginner',
      learning_goal VARCHAR(160) NOT NULL DEFAULT '',
      timezone VARCHAR(80) NOT NULL DEFAULT 'UTC',
      visibility VARCHAR(16) NOT NULL DEFAULT 'private',
      CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      csrf_token CHAR(43) NOT NULL,
      created_at VARCHAR(30) NOT NULL,
      expires_at VARCHAR(30) NOT NULL,
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS learning_paths (
      id VARCHAR(191) PRIMARY KEY,
      slug VARCHAR(120) NOT NULL UNIQUE,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      level VARCHAR(24) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS courses (
      id VARCHAR(191) PRIMARY KEY,
      slug VARCHAR(120) NOT NULL UNIQUE,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      category VARCHAR(32) NOT NULL,
      level VARCHAR(24) NOT NULL,
      estimated_minutes INT NOT NULL,
      outcomes_json LONGTEXT NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'published',
      created_at VARCHAR(30) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS path_courses (
      path_id VARCHAR(191) NOT NULL,
      course_id VARCHAR(191) NOT NULL,
      position INT NOT NULL,
      PRIMARY KEY (path_id, course_id),
      CONSTRAINT fk_path_courses_path FOREIGN KEY (path_id) REFERENCES learning_paths(id) ON DELETE CASCADE,
      CONSTRAINT fk_path_courses_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS modules (
      id VARCHAR(191) PRIMARY KEY,
      course_id VARCHAR(191) NOT NULL,
      title VARCHAR(200) NOT NULL,
      position INT NOT NULL,
      UNIQUE KEY uq_modules_course_position (course_id, position),
      CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS lessons (
      id VARCHAR(191) PRIMARY KEY,
      module_id VARCHAR(191) NOT NULL,
      title VARCHAR(200) NOT NULL,
      summary TEXT NOT NULL,
      content_json LONGTEXT NOT NULL,
      position INT NOT NULL,
      estimated_minutes INT NOT NULL,
      UNIQUE KEY uq_lessons_module_position (module_id, position),
      CONSTRAINT fk_lessons_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS exercises (
      id VARCHAR(191) PRIMARY KEY,
      lesson_id VARCHAR(191) NOT NULL UNIQUE,
      prompt TEXT NOT NULL,
      options_json LONGTEXT NOT NULL,
      correct_option_index INT NOT NULL,
      explanation TEXT NOT NULL,
      CONSTRAINT fk_exercises_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS enrollments (
      id VARCHAR(191) PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      course_id VARCHAR(191) NOT NULL,
      started_at VARCHAR(30) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'in_progress',
      UNIQUE KEY uq_enrollments_user_course (user_id, course_id),
      CONSTRAINT fk_enrollments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS progress (
      user_id VARCHAR(191) NOT NULL,
      lesson_id VARCHAR(191) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'in_progress',
      completed_at VARCHAR(30),
      last_position INT NOT NULL DEFAULT 0,
      updated_at VARCHAR(30) NOT NULL,
      PRIMARY KEY (user_id, lesson_id),
      CONSTRAINT fk_progress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS exercise_attempts (
      id VARCHAR(191) PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      exercise_id VARCHAR(191) NOT NULL,
      selected_option_index INT NOT NULL,
      passed TINYINT NOT NULL,
      submitted_at VARCHAR(30) NOT NULL,
      CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_attempts_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS bookmarks (
      user_id VARCHAR(191) NOT NULL,
      course_id VARCHAR(191) NOT NULL,
      created_at VARCHAR(30) NOT NULL,
      PRIMARY KEY (user_id, course_id),
      CONSTRAINT fk_bookmarks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_bookmarks_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS projects (
      id VARCHAR(191) PRIMARY KEY,
      course_id VARCHAR(191) NOT NULL,
      title VARCHAR(200) NOT NULL,
      brief TEXT NOT NULL,
      milestones_json LONGTEXT NOT NULL,
      CONSTRAINT fk_projects_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS project_submissions (
      id VARCHAR(191) PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      project_id VARCHAR(191) NOT NULL,
      description TEXT NOT NULL,
      repository_url VARCHAR(500),
      visibility VARCHAR(16) NOT NULL DEFAULT 'private',
      milestones_completed INT NOT NULL DEFAULT 0,
      submitted_at VARCHAR(30) NOT NULL,
      CONSTRAINT fk_submissions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_submissions_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS audit_events (
      id VARCHAR(191) PRIMARY KEY,
      actor_user_id VARCHAR(191),
      action VARCHAR(120) NOT NULL,
      entity_type VARCHAR(80) NOT NULL,
      entity_id VARCHAR(191) NOT NULL,
      created_at VARCHAR(30) NOT NULL,
      CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ];

  async function execute(connection, sql, params = []) {
    const [result] = await connection.execute(sql, params);
    return result;
  }
  function adapter(connection) {
    return {
      prepare(sql) {
        let statement = sql.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i, 'INSERT IGNORE INTO');
        statement = statement.replace(
          /ON CONFLICT\(user_id, lesson_id\) DO UPDATE SET\s+status = CASE WHEN excluded\.status = 'completed' THEN 'completed' ELSE progress\.status END,\s+completed_at = CASE WHEN excluded\.status = 'completed' THEN COALESCE\(progress\.completed_at, excluded\.completed_at\) ELSE progress\.completed_at END,\s+last_position = excluded\.last_position,\s+updated_at = excluded\.updated_at/i,
          `ON DUPLICATE KEY UPDATE
            status = IF(VALUES(status) = 'completed', 'completed', status),
            completed_at = IF(VALUES(status) = 'completed', COALESCE(completed_at, VALUES(completed_at)), completed_at),
            last_position = VALUES(last_position),
            updated_at = VALUES(updated_at)`,
        );
        statement = statement.replace(
          /ON CONFLICT\(user_id, lesson_id\) DO UPDATE SET\s+status = 'completed', completed_at = COALESCE\(progress\.completed_at, excluded\.completed_at\),\s+updated_at = excluded\.updated_at/i,
          `ON DUPLICATE KEY UPDATE
            status = 'completed', completed_at = COALESCE(completed_at, VALUES(completed_at)),
            updated_at = VALUES(updated_at)`,
        );
        return {
          async get(...params) {
            const [rows] = await connection.execute(statement, params);
            return rows[0];
          },
          async all(...params) {
            const [rows] = await connection.execute(statement, params);
            return rows;
          },
          async run(...params) {
            return execute(connection, statement, params);
          },
        };
      },
    };
  }

  const db = adapter(pool);
  db.transaction = async (operation) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await operation(adapter(connection));
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  };
  db.close = () => pool.end();

  try {
    for (const statement of schema) await pool.query(statement);
    const indexes = [
      ['idx_courses_category_level', 'courses', 'category, level, status'],
      ['idx_modules_course_position', 'modules', 'course_id, position'],
      ['idx_lessons_module_position', 'lessons', 'module_id, position'],
      ['idx_progress_user_updated', 'progress', 'user_id, updated_at'],
      ['idx_attempts_user_exercise_date', 'exercise_attempts', 'user_id, exercise_id, submitted_at'],
      ['idx_submissions_user_date', 'project_submissions', 'user_id, submitted_at'],
    ];
    for (const [index, table, columns] of indexes) {
      const [existing] = await pool.execute(
        'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?',
        [table, index],
      );
      if (!existing.length) await pool.query(`CREATE INDEX \`${index}\` ON \`${table}\` (${columns})`);
    }

    const pathInsert = db.prepare('INSERT IGNORE INTO learning_paths (id, slug, title, description, level) VALUES (?, ?, ?, ?, ?)');
    await pathInsert.run('path-build-web', 'build-for-the-web', 'Build for the web', 'Learn the foundations of the web and publish projects that are yours.', 'Beginner');
    await pathInsert.run('path-code-thinking', 'code-and-data-thinking', 'Code and data thinking', 'Practice programming, data literacy, and thoughtful technology use.', 'Beginner');
    const courseInsert = db.prepare(`INSERT IGNORE INTO courses
      (id, slug, title, description, category, level, estimated_minutes, outcomes_json, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`);
    const moduleInsert = db.prepare('INSERT IGNORE INTO modules (id, course_id, title, position) VALUES (?, ?, ?, ?)');
    const lessonInsert = db.prepare(`INSERT IGNORE INTO lessons
      (id, module_id, title, summary, content_json, position, estimated_minutes)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const exerciseInsert = db.prepare(`INSERT IGNORE INTO exercises
      (id, lesson_id, prompt, options_json, correct_option_index, explanation)
      VALUES (?, ?, ?, ?, ?, ?)`);
    const projectInsert = db.prepare('INSERT IGNORE INTO projects (id, course_id, title, brief, milestones_json) VALUES (?, ?, ?, ?, ?)');
    const pathCourseInsert = db.prepare('INSERT IGNORE INTO path_courses (path_id, course_id, position) VALUES (?, ?, ?)');

    for (const [courseIndex, course] of CATALOG.entries()) {
      const courseId = `course-${course.slug}`;
      await courseInsert.run(courseId, course.slug, course.title, course.description, course.category, course.level, course.estimatedMinutes, JSON.stringify(course.outcomes), now());
      const moduleId = `${course.slug}-module-1`;
      await moduleInsert.run(moduleId, courseId, 'Core concepts', 1);
      for (const [lessonIndex, lesson] of course.lessons.entries()) {
        const lessonId = `${course.slug}-lesson-${lessonIndex + 1}`;
        await lessonInsert.run(lessonId, moduleId, lesson.title, lesson.summary, JSON.stringify(lesson.content), lessonIndex + 1, Math.max(10, Math.round(course.estimatedMinutes / course.lessons.length)));
        await exerciseInsert.run(`${lessonId}-check`, lessonId, lesson.exercise.prompt, JSON.stringify(lesson.exercise.options), lesson.exercise.answer, lesson.exercise.explanation);
      }
      await projectInsert.run(`project-${course.slug}`, courseId, course.project.title, course.project.brief, JSON.stringify(course.project.milestones));
      await pathCourseInsert.run(course.category === 'web' ? 'path-build-web' : 'path-code-thinking', courseId, courseIndex + 1);
    }
    await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
  } catch (error) {
    await pool.end();
    throw error;
  }
  return db;
}

function rateLimiter() {
  const buckets = new Map();
  return (req, key, limit, windowMs) => {
    const ip = req.socket.remoteAddress || 'unknown';
    const bucketKey = `${key}:${ip}`;
    const timestamp = Date.now();
    if (buckets.size > 20000) {
      for (const [name, bucket] of buckets) {
        if (bucket.expiresAt <= timestamp) buckets.delete(name);
      }
    }
    const current = buckets.get(bucketKey);
    if (!current || timestamp >= current.expiresAt) {
      buckets.set(bucketKey, { count: 1, expiresAt: timestamp + windowMs });
      return null;
    }
    current.count += 1;
    if (current.count <= limit) return null;
    return Math.max(1, Math.ceil((current.expiresAt - timestamp) / 1000));
  };
}

async function createApplication(options = {}) {
  let db;
  let databaseAvailable = true;
  if (options.dbPath) {
    db = createDatabase(options.dbPath);
  } else {
    try {
      db = await createMysqlDatabase(options.mysqlConfig);
    } catch (error) {
      if (!options.allowDatabaseUnavailable) throw error;
      databaseAvailable = false;
      db = {
        prepare() {
          const unavailable = async () => {
            throw fail(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.');
          };
          return { get: unavailable, all: unavailable, run: unavailable };
        },
        async transaction() {
          throw fail(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.');
        },
        async close() {},
      };
      console.error('MySQL is unavailable; starting in offline-compatible mode.', error.code || error.message);
    }
  }
  const limitRequest = rateLimiter();
  const userBySession = db.prepare(`SELECT u.id, u.email, u.handle, u.display_name, u.user_role AS role,
    p.skill_level, p.learning_goal, p.timezone, p.visibility
    FROM sessions s JOIN users u ON u.id = s.user_id
    LEFT JOIN learner_profiles p ON p.user_id = u.id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.deleted_at IS NULL`);
  const userById = db.prepare(`SELECT u.id, u.email, u.handle, u.display_name, u.user_role AS role,
    p.skill_level, p.learning_goal, p.timezone, p.visibility
    FROM users u LEFT JOIN learner_profiles p ON p.user_id = u.id
    WHERE u.id = ? AND u.deleted_at IS NULL`);

  async function getCurrentUser(req) {
    const token = cookieMap(req)[SESSION_COOKIE];
    if (!token || token.length > 200) return null;
    return await userBySession.get(tokenHash(token), now()) || null;
  }

  async function requireUser(req) {
    const user = await getCurrentUser(req);
    if (!user) throw fail(401, 'AUTH_REQUIRED', 'Sign in to continue.');
    return user;
  }

  async function checkCsrf(req) {
    const cookies = cookieMap(req);
    const csrf = cookies[CSRF_COOKIE];
    const header = req.headers['x-csrf-token'];
    if (!csrf || !/^[A-Za-z0-9_-]{43}$/.test(csrf) || typeof header !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(header) ||
      !crypto.timingSafeEqual(Buffer.from(csrf), Buffer.from(header))) {
      throw fail(403, 'CSRF_INVALID', 'Refresh the page and try again.');
    }
    const sessionToken = cookies[SESSION_COOKIE];
    if (sessionToken) {
      const session = await db.prepare('SELECT csrf_token FROM sessions WHERE token_hash = ? AND expires_at > ?')
        .get(tokenHash(sessionToken), now());
      if (session && session.csrf_token !== csrf) throw fail(403, 'CSRF_INVALID', 'Refresh the page and try again.');
    }
    const origin = req.headers.origin;
    if (origin) {
      let parsed;
      try {
        parsed = new URL(origin);
      } catch {
        throw fail(403, 'ORIGIN_INVALID', 'The request origin is not allowed.');
      }
      if (parsed.host !== req.headers.host || (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:')) {
        throw fail(403, 'ORIGIN_INVALID', 'The request origin is not allowed.');
      }
    }
  }

  async function readJson(req) {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().startsWith('application/json')) {
      throw fail(415, 'JSON_REQUIRED', 'Send the request as JSON.');
    }
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (Buffer.byteLength(body) > BODY_LIMIT) throw fail(413, 'BODY_TOO_LARGE', 'The request is too large.');
    }
    if (!body) return {};
    try {
      const parsed = JSON.parse(body);
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Expected object');
      return parsed;
    } catch {
      throw fail(400, 'INVALID_JSON', 'The request body is not valid JSON.');
    }
  }

  async function audit(actorId, action, entityType, entityId) {
    await db.prepare(`INSERT INTO audit_events (id, actor_user_id, action, entity_type, entity_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(newId(), actorId, action, entityType, entityId, now());
  }

  async function getCourse(slug, userId = null) {
    const course = await db.prepare(`SELECT id, slug, title, description, category, level, estimated_minutes AS estimatedMinutes,
      outcomes_json AS outcomesJson FROM courses WHERE slug = ? AND status = 'published'`).get(slug);
    if (!course) return null;
    const modules = await db.prepare(`SELECT m.id, m.title, m.position FROM modules m
      WHERE m.course_id = ? ORDER BY m.position`).all(course.id);
    const lessons = await db.prepare(`SELECT l.id, l.module_id AS moduleId, l.title, l.summary, l.position,
      l.estimated_minutes AS estimatedMinutes,
      CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END AS completed
      FROM lessons l JOIN modules m ON m.id = l.module_id
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
      WHERE m.course_id = ? ORDER BY m.position, l.position`).all(userId, course.id);
    const project = await db.prepare(`SELECT id, title, brief, milestones_json AS milestonesJson
      FROM projects WHERE course_id = ?`).get(course.id);
    const enrolled = userId ? !!await db.prepare('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, course.id) : false;
    const completedLessons = lessons.filter((lesson) => lesson.completed).length;
    return {
      ...course,
      note: COURSE_NOTES[slug],
      outcomes: JSON.parse(course.outcomesJson),
      modules: modules.map((module) => ({
        id: module.id,
        title: module.title,
        lessons: lessons.filter((lesson) => lesson.moduleId === module.id).map(({ moduleId, ...lesson }) => lesson),
      })),
      project: project ? {
        id: project.id,
        title: project.title,
        brief: project.brief,
        milestones: JSON.parse(project.milestonesJson),
      } : null,
      enrolled,
      lessonCount: lessons.length,
      completedLessons,
    };
  }

  async function listCourses(query, userId = null) {
    const clauses = ["c.status = 'published'"];
    const params = [];
    if (query.search) {
      clauses.push('(lower(c.title) LIKE ? OR lower(c.description) LIKE ? OR lower(c.category) LIKE ?)');
      const search = `%${query.search.slice(0, 80).toLowerCase()}%`;
      params.push(search, search, search);
    }
    if (['web', 'programming', 'data'].includes(query.category)) {
      clauses.push('c.category = ?');
      params.push(query.category);
    }
    if (['Beginner', 'Intermediate'].includes(query.level)) {
      clauses.push('c.level = ?');
      params.push(query.level);
    }
    const rows = await db.prepare(`SELECT c.id, c.slug, c.title, c.description, c.category, c.level,
        c.estimated_minutes AS estimatedMinutes, c.outcomes_json AS outcomesJson,
        (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = c.id) AS lessonCount,
        (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id JOIN progress p ON p.lesson_id = l.id
          WHERE m.course_id = c.id AND p.user_id = ? AND p.status = 'completed') AS completedLessons,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ?) AS enrolled,
        (SELECT COUNT(*) FROM bookmarks b WHERE b.course_id = c.id AND b.user_id = ?) AS bookmarked
      FROM courses c WHERE ${clauses.join(' AND ')} ORDER BY c.title`).all(userId, userId, userId, ...params);
    return rows.map(({ outcomesJson, enrolled, bookmarked, ...course }) => ({
      ...course,
      outcomes: JSON.parse(outcomesJson),
      enrolled: enrolled > 0,
      bookmarked: bookmarked > 0,
      progress: course.lessonCount ? Math.round((course.completedLessons / course.lessonCount) * 100) : 0,
    }));
  }

  async function getLearningPath(slug, userId = null) {
    const pathRecord = await db.prepare('SELECT id, slug, title, description, level FROM learning_paths WHERE slug = ?').get(slug);
    if (!pathRecord) return null;
    const courses = await db.prepare(`SELECT c.id, c.slug, c.title, c.description, c.category, c.level,
        c.estimated_minutes AS estimatedMinutes,
        COUNT(l.id) AS lessonCount,
        SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS completedLessons,
        EXISTS(SELECT 1 FROM enrollments e WHERE e.user_id = ? AND e.course_id = c.id) AS enrolled
      FROM path_courses pc JOIN courses c ON c.id = pc.course_id
      JOIN modules m ON m.course_id = c.id JOIN lessons l ON l.module_id = m.id
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
      WHERE pc.path_id = ? AND c.status = 'published'
      GROUP BY c.id ORDER BY MIN(pc.position), c.title`).all(userId, userId, pathRecord.id);
    return {
      ...pathRecord,
      courses: courses.map((course) => ({
        ...course,
        progress: course.lessonCount ? Math.round((course.completedLessons / course.lessonCount) * 100) : 0,
        enrolled: course.enrolled > 0,
      })),
      lessonCount: courses.reduce((total, course) => total + course.lessonCount, 0),
      estimatedMinutes: courses.reduce((total, course) => total + course.estimatedMinutes, 0),
    };
  }

  async function getDashboard(user) {
    const enrolledCourses = await db.prepare(`SELECT c.slug, c.title, c.description, c.category, c.level,
        c.estimated_minutes AS estimatedMinutes,
        COUNT(l.id) AS lesson_count,
        SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS completed_lessons,
        SUM(CASE WHEN p.status = 'completed' THEN l.estimated_minutes ELSE 0 END) AS minutes_completed,
        MAX(p.updated_at) AS last_activity
      FROM enrollments e JOIN courses c ON c.id = e.course_id
      JOIN modules m ON m.course_id = c.id JOIN lessons l ON l.module_id = m.id
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = e.user_id
      WHERE e.user_id = ? GROUP BY c.id ORDER BY COALESCE(last_activity, MAX(e.started_at)) DESC`).all(user.id);
    const savedCount = (await db.prepare('SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ?').get(user.id)).count;
    const projectCount = (await db.prepare('SELECT COUNT(*) AS count FROM project_submissions WHERE user_id = ?').get(user.id)).count;
    const completedCount = (await db.prepare("SELECT COUNT(*) AS count FROM progress WHERE user_id = ? AND status = 'completed'").get(user.id)).count;
    const recentLessons = await db.prepare(`SELECT l.id, l.title, l.summary, c.slug AS courseSlug, c.title AS courseTitle
      FROM progress p JOIN lessons l ON l.id = p.lesson_id
      JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
      WHERE p.user_id = ? AND p.status != 'completed'
      ORDER BY p.updated_at DESC LIMIT 1`).get(user.id);
    const activityByDate = new Map((await db.prepare(`SELECT substr(updated_at, 1, 10) AS day, COUNT(*) AS count
      FROM progress WHERE user_id = ? AND updated_at >= ? GROUP BY substr(updated_at, 1, 10)`).all(
      user.id, new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    )).map((row) => [row.day, row.count]));
    const activityDays = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCDate(date.getUTCDate() - (6 - index));
      const day = date.toISOString().slice(0, 10);
      return { day, count: activityByDate.get(day) || 0 };
    });
    return {
      user: {
        id: user.id,
        handle: user.handle,
        displayName: user.display_name,
        email: user.email,
        role: user.role,
        skillLevel: user.skill_level,
        learningGoal: user.learning_goal,
        visibility: user.visibility,
      },
      stats: {
        coursesInProgress: enrolledCourses.filter((course) => course.completed_lessons < course.lesson_count).length,
        lessonsCompleted: completedCount,
        savedCount,
        projectCount,
        minutesLearned: enrolledCourses.reduce((total, course) => total + (course.minutes_completed || 0), 0),
        activeDays: activityDays.filter((day) => day.count > 0).length,
      },
      courses: enrolledCourses.map((course) => ({
        ...course,
        progress: course.lesson_count ? Math.round((course.completed_lessons / course.lesson_count) * 100) : 0,
      })),
      activityDays,
      nextLesson: recentLessons || null,
    };
  }

  async function courseForLesson(lessonId) {
    return db.prepare(`SELECT c.id AS courseId, c.slug, l.id AS lessonId
      FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
      WHERE l.id = ? AND c.status = 'published'`).get(lessonId);
  }

  async function requireEnrollment(userId, courseId) {
    if (!await db.prepare('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId)) {
      throw fail(403, 'ENROLLMENT_REQUIRED', 'Enroll in this course to access its lessons.');
    }
  }

  async function getLesson(lessonId, user) {
    const lesson = await db.prepare(`SELECT l.id, l.title, l.summary, l.content_json AS contentJson,
        l.position, l.estimated_minutes AS estimatedMinutes,
        m.title AS moduleTitle, c.id AS courseId, c.slug AS courseSlug, c.title AS courseTitle,
        p.status AS progressStatus, p.last_position AS lastPosition
      FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
      WHERE l.id = ? AND c.status = 'published'`).get(user.id, lessonId);
    if (!lesson) throw fail(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
    await requireEnrollment(user.id, lesson.courseId);
    const exercise = await db.prepare(`SELECT id, prompt, options_json AS optionsJson
      FROM exercises WHERE lesson_id = ?`).get(lessonId);
    const navigation = await db.prepare(`SELECT l.id, l.title, l.position, p.status
      FROM lessons l JOIN modules m ON m.id = l.module_id
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
      WHERE m.course_id = ? ORDER BY m.position, l.position`).all(user.id, lesson.courseId);
    return {
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      content: JSON.parse(lesson.contentJson),
      notes: STUDY_NOTES[lesson.courseSlug]?.[lesson.position - 1] || [],
      position: lesson.position,
      estimatedMinutes: lesson.estimatedMinutes,
      moduleTitle: lesson.moduleTitle,
      courseSlug: lesson.courseSlug,
      courseTitle: lesson.courseTitle,
      progressStatus: lesson.progressStatus || 'in_progress',
      lastPosition: lesson.lastPosition || 0,
      exercise: exercise ? {
        id: exercise.id,
        prompt: exercise.prompt,
        options: JSON.parse(exercise.optionsJson),
      } : null,
      navigation: navigation.map((item) => ({
        id: item.id,
        title: item.title,
        position: item.position,
        completed: item.status === 'completed',
      })),
    };
  }

  async function createAccount(body) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw fail(400, 'EMAIL_INVALID', 'Enter a valid email address.');
    }
    if (displayName.length < 2 || displayName.length > 60 || /[\u0000-\u001f]/.test(displayName)) {
      throw fail(400, 'NAME_INVALID', 'Name must be between 2 and 60 characters.');
    }
    if (password.length < 6 || password.length > 128) {
      throw fail(400, 'PASSWORD_INVALID', 'Use a password between 6 and 128 characters.');
    }
    const salt = crypto.randomBytes(16);
    const passwordHash = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    const userId = newId();
    const handle = `learner-${crypto.randomBytes(6).toString('hex')}`;
    try {
      await db.transaction(async (transaction) => {
        await transaction.prepare('INSERT INTO users (id, email, handle, password_salt, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(userId, email, handle, salt.toString('hex'), Buffer.from(passwordHash).toString('hex'), displayName, now());
        await transaction.prepare('INSERT INTO learner_profiles (user_id) VALUES (?)').run(userId);
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY' && String(error.message).includes('email')) {
        throw fail(409, 'EMAIL_EXISTS', 'An account already uses this email.');
      }
      if (String(error.message).includes('users.email')) throw fail(409, 'EMAIL_EXISTS', 'An account already uses this email.');
      throw error;
    }
    await audit(userId, 'account.created', 'user', userId);
    return userById.get(userId);
  }

  async function authenticate(body) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const user = await db.prepare('SELECT id, password_salt, password_hash FROM users WHERE email = ? AND deleted_at IS NULL').get(email);
    if (password.length > 128) throw fail(401, 'CREDENTIALS_INVALID', 'Email or password is incorrect.');
    const salt = user ? Buffer.from(user.password_salt, 'hex') : Buffer.alloc(16, 0x5a);
    const calculated = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    if (!user) throw fail(401, 'CREDENTIALS_INVALID', 'Email or password is incorrect.');
    if (!crypto.timingSafeEqual(Buffer.from(user.password_hash, 'hex'), Buffer.from(calculated))) {
      throw fail(401, 'CREDENTIALS_INVALID', 'Email or password is incorrect.');
    }
    return userById.get(user.id);
  }

  async function createSession(user, res) {
    await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    const token = crypto.randomBytes(32).toString('base64url');
    const csrfToken = crypto.randomBytes(32).toString('base64url');
    const created = new Date();
    const expires = new Date(created.getTime() + SESSION_TTL_MS);
    await db.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(tokenHash(token), user.id, csrfToken, created.toISOString(), expires.toISOString());
    sessionCookie(res, token);
    setCsrfCookie(res, csrfToken);
    return csrfToken;
  }

  async function revokeCurrentSession(req) {
    const token = cookieMap(req)[SESSION_COOKIE];
    if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
  }

  async function handleApi(req, res, url) {
    const method = req.method;
    const pathname = url.pathname;
    const cookies = cookieMap(req);

    if (method === 'GET' && pathname === '/api/health') {
      return json(res, 200, {
        status: databaseAvailable ? 'ok' : 'degraded',
        database: databaseAvailable ? 'connected' : 'disconnected',
      });
    }
    if (method === 'GET' && pathname === '/api/offline-catalog') {
      return json(res, 200, {
        courses: CATALOG.map((course) => ({
          id: `course-${course.slug}`,
          slug: course.slug,
          title: course.title,
          description: course.description,
          note: COURSE_NOTES[course.slug],
          category: course.category,
          level: course.level,
          estimatedMinutes: course.estimatedMinutes,
          outcomes: course.outcomes,
          lessonCount: course.lessons.length,
          completedLessons: 0,
          enrolled: false,
          bookmarked: false,
          progress: 0,
          modules: [{
            id: `${course.slug}-module-1`,
            title: 'Core concepts',
            lessons: course.lessons.map((lesson, index) => ({
              id: `${course.slug}-lesson-${index + 1}`,
              moduleId: `${course.slug}-module-1`,
              title: lesson.title,
              summary: lesson.summary,
              content: lesson.content,
              notes: STUDY_NOTES[course.slug]?.[index] || [],
              position: index + 1,
              estimatedMinutes: Math.max(10, Math.round(course.estimatedMinutes / course.lessons.length)),
              completed: false,
              exercise: {
                prompt: lesson.exercise.prompt,
                options: lesson.exercise.options,
                explanation: lesson.exercise.explanation,
              },
            })),
          }],
          project: {
            id: `project-${course.slug}`,
            title: course.project.title,
            brief: course.project.brief,
            milestones: course.project.milestones,
          },
        })),
      });
    }
    const offlineExerciseMatch = pathname.match(/^\/api\/offline-exercises\/([^/]+)\/check$/);
    if (method === 'POST' && offlineExerciseMatch) {
      const retryAfter = limitRequest(req, 'offline-exercise-check', 30, 60 * 1000);
      if (retryAfter) {
        return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many exercise attempts. Try again shortly.' } }, { 'Retry-After': String(retryAfter) });
      }
      const lessonId = decodeURIComponent(offlineExerciseMatch[1]);
      const lesson = CATALOG.flatMap((course) => course.lessons.map((item, index) => ({
        id: `${course.slug}-lesson-${index + 1}`,
        exercise: item.exercise,
      }))).find((item) => item.id === lessonId);
      if (!lesson) throw fail(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
      const body = await readJson(req);
      if (!Number.isInteger(body.answerIndex) || body.answerIndex < 0 || body.answerIndex >= lesson.exercise.options.length) {
        throw fail(400, 'ANSWER_INVALID', 'Choose one of the available answers.');
      }
      return json(res, 200, {
        passed: body.answerIndex === lesson.exercise.answer,
        explanation: lesson.exercise.explanation,
      });
    }
    if (!databaseAvailable) throw fail(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.');

    if (method === 'GET' && pathname === '/api/session') {
      const sessionToken = cookies[SESSION_COOKIE];
      const session = sessionToken
        ? await db.prepare('SELECT csrf_token FROM sessions WHERE token_hash = ? AND expires_at > ?').get(tokenHash(sessionToken), now())
        : null;
      const csrfToken = session?.csrf_token || (cookies[CSRF_COOKIE] && /^[A-Za-z0-9_-]{43}$/.test(cookies[CSRF_COOKIE])
        ? cookies[CSRF_COOKIE]
        : crypto.randomBytes(32).toString('base64url'));
      setCsrfCookie(res, csrfToken);
      return json(res, 200, { user: await getCurrentUser(req), csrfToken });
    }

    if (method === 'POST' && pathname.startsWith('/api/auth/')) {
      await checkCsrf(req);
      const route = pathname.slice('/api/auth/'.length);
      const retryAfter = limitRequest(req, `auth:${route}`, route === 'login' ? 8 : 5, 15 * 60 * 1000);
      if (retryAfter) return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } }, { 'Retry-After': String(retryAfter) });
      const body = await readJson(req);
      if (route === 'signup') {
        const user = await createAccount(body);
        await revokeCurrentSession(req);
        const csrfToken = await createSession(user, res);
        return json(res, 201, { user, csrfToken });
      }
      if (route === 'login') {
        const user = await authenticate(body);
        await revokeCurrentSession(req);
        const csrfToken = await createSession(user, res);
        return json(res, 200, { user, csrfToken });
      }
      if (route === 'logout') {
        const token = cookies[SESSION_COOKIE];
        if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
        clearCookie(res, SESSION_COOKIE, true);
        const csrfToken = crypto.randomBytes(32).toString('base64url');
        setCsrfCookie(res, csrfToken);
        return json(res, 200, { ok: true, csrfToken });
      }
      throw fail(404, 'ROUTE_NOT_FOUND', 'API route not found.');
    }

    if (method === 'GET' && pathname === '/api/courses') {
      const retryAfter = limitRequest(req, 'course-search', 120, 60 * 1000);
      if (retryAfter) return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many course searches. Try again shortly.' } }, { 'Retry-After': String(retryAfter) });
      const user = await getCurrentUser(req);
      const search = url.searchParams.get('search') || '';
      return json(res, 200, { courses: await listCourses({
        search,
        category: url.searchParams.get('category'),
        level: url.searchParams.get('level'),
      }, user?.id || null) });
    }

    if (method === 'GET' && pathname === '/api/learning-paths') {
      const user = await getCurrentUser(req);
      const pathRecords = await db.prepare('SELECT slug FROM learning_paths ORDER BY title').all();
      const paths = await Promise.all(pathRecords.map((pathRecord) => getLearningPath(pathRecord.slug, user?.id || null)));
      return json(res, 200, { paths });
    }

    if (method === 'GET' && pathname.startsWith('/api/learning-paths/')) {
      const slug = decodeURIComponent(pathname.slice('/api/learning-paths/'.length));
      const user = await getCurrentUser(req);
      const learningPath = await getLearningPath(slug, user?.id || null);
      if (!learningPath) throw fail(404, 'PATH_NOT_FOUND', 'Learning path not found.');
      return json(res, 200, { path: learningPath });
    }

    if (method === 'GET' && pathname.startsWith('/api/courses/')) {
      const slug = decodeURIComponent(pathname.slice('/api/courses/'.length));
      const user = await getCurrentUser(req);
      const course = await getCourse(slug, user?.id || null);
      if (!course) throw fail(404, 'COURSE_NOT_FOUND', 'Course not found.');
      return json(res, 200, { course });
    }

    if (method === 'GET' && pathname.startsWith('/api/portfolio/')) {
      const handle = decodeURIComponent(pathname.slice('/api/portfolio/'.length));
      if (handle === 'me') {
        const user = await requireUser(req);
        const submissions = await db.prepare(`SELECT s.id, s.description, s.repository_url AS repositoryUrl, s.visibility,
          s.milestones_completed AS milestonesCompleted, s.submitted_at AS submittedAt,
          p.id AS projectId, p.title AS projectTitle, p.brief AS projectBrief,
          c.title AS courseTitle, c.slug AS courseSlug
          FROM project_submissions s JOIN projects p ON p.id = s.project_id
          JOIN courses c ON c.id = p.course_id
          WHERE s.user_id = ? ORDER BY s.submitted_at DESC`).all(user.id);
        return json(res, 200, { user: {
          handle: user.handle, displayName: user.display_name, skillLevel: user.skill_level,
          learningGoal: user.learning_goal, visibility: user.visibility,
        }, projects: submissions });
      }
      const user = await db.prepare(`SELECT u.id, u.handle, u.display_name AS displayName,
        p.skill_level AS skillLevel, p.learning_goal AS learningGoal, p.visibility
        FROM users u JOIN learner_profiles p ON p.user_id = u.id
        WHERE u.handle = ? AND u.deleted_at IS NULL AND p.visibility = 'public'`).get(handle);
      if (!user) throw fail(404, 'PORTFOLIO_NOT_FOUND', 'This portfolio is not public or does not exist.');
      const submissions = await db.prepare(`SELECT s.id, s.description, s.repository_url AS repositoryUrl,
        s.milestones_completed AS milestonesCompleted, s.submitted_at AS submittedAt,
        p.title AS projectTitle, p.brief AS projectBrief, c.title AS courseTitle, c.slug AS courseSlug
        FROM project_submissions s JOIN projects p ON p.id = s.project_id
        JOIN courses c ON c.id = p.course_id
        WHERE s.user_id = ? AND s.visibility = 'public' ORDER BY s.submitted_at DESC`).all(user.id);
      return json(res, 200, { user, projects: submissions });
    }

    const user = await requireUser(req);

    if (method === 'GET' && pathname === '/api/me/dashboard') {
      return json(res, 200, await getDashboard(user));
    }

    if (method === 'GET' && pathname === '/api/me/bookmarks') {
      const courses = await db.prepare(`SELECT c.slug, c.title, c.description, c.category, c.level
        FROM bookmarks b JOIN courses c ON c.id = b.course_id
        WHERE b.user_id = ? ORDER BY b.created_at DESC`).all(user.id);
      return json(res, 200, { courses });
    }

    if (method === 'GET' && pathname === '/api/me/progress') {
      const lessons = await db.prepare(`SELECT l.id, l.title, l.summary, p.status, p.completed_at AS completedAt,
        p.last_position AS lastPosition, p.updated_at AS updatedAt, c.slug AS courseSlug, c.title AS courseTitle
        FROM progress p JOIN lessons l ON l.id = p.lesson_id
        JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
        WHERE p.user_id = ? ORDER BY p.updated_at DESC`).all(user.id);
      return json(res, 200, { lessons });
    }

    if (method === 'GET' && pathname === '/api/me/projects') {
      const projects = await db.prepare(`SELECT p.id, p.title, p.brief, p.milestones_json AS milestonesJson,
        c.title AS courseTitle, c.slug AS courseSlug,
        EXISTS(SELECT 1 FROM enrollments e WHERE e.user_id = ? AND e.course_id = c.id) AS enrolled,
        s.id AS submissionId, s.description, s.repository_url AS repositoryUrl, s.visibility,
        s.milestones_completed AS milestonesCompleted, s.submitted_at AS submittedAt
        FROM projects p JOIN courses c ON c.id = p.course_id
        LEFT JOIN project_submissions s ON s.id = (
          SELECT s2.id FROM project_submissions s2
          WHERE s2.project_id = p.id AND s2.user_id = ? ORDER BY s2.submitted_at DESC LIMIT 1
        )
        ORDER BY c.title`).all(user.id, user.id);
      return json(res, 200, { projects: projects.map(({ milestonesJson, ...project }) => ({
        ...project,
        milestones: JSON.parse(milestonesJson),
      })) });
    }

    if (method === 'GET' && pathname === '/api/me/export') {
      const safeUser = await userById.get(user.id);
      const dashboard = await getDashboard(user);
      const progress = await db.prepare(`SELECT p.status, p.completed_at AS completedAt, p.last_position AS lastPosition,
        l.id AS lessonId, l.title AS lessonTitle, c.slug AS courseSlug
        FROM progress p JOIN lessons l ON l.id = p.lesson_id
        JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
        WHERE p.user_id = ?`).all(user.id);
      const bookmarks = await db.prepare(`SELECT c.slug, c.title FROM bookmarks b JOIN courses c ON c.id = b.course_id WHERE b.user_id = ?`).all(user.id);
      const submissions = await db.prepare(`SELECT p.title, s.description, s.repository_url AS repositoryUrl, s.visibility, s.submitted_at AS submittedAt
        FROM project_submissions s JOIN projects p ON p.id = s.project_id WHERE s.user_id = ?`).all(user.id);
      return json(res, 200, { exportedAt: now(), user: safeUser, progress, bookmarks, submissions, dashboard });
    }

    if (method === 'POST' && pathname === '/api/enrollments') {
      await checkCsrf(req);
      const body = await readJson(req);
      if (typeof body.courseId !== 'string' || body.courseId.length > 100) throw fail(400, 'COURSE_ID_INVALID', 'Choose a valid course.');
      const course = await db.prepare("SELECT id FROM courses WHERE id = ? AND status = 'published'").get(body.courseId);
      if (!course) throw fail(404, 'COURSE_NOT_FOUND', 'Course not found.');
      await db.prepare(`INSERT OR IGNORE INTO enrollments (id, user_id, course_id, started_at) VALUES (?, ?, ?, ?)`)
        .run(newId(), user.id, course.id, now());
      await audit(user.id, 'course.enrolled', 'course', course.id);
      return json(res, 201, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/me/bookmarks') {
      await checkCsrf(req);
      const body = await readJson(req);
      if (typeof body.courseId !== 'string') throw fail(400, 'COURSE_ID_INVALID', 'Choose a valid course.');
      if (!await db.prepare('SELECT 1 FROM courses WHERE id = ? AND status = ?').get(body.courseId, 'published')) {
        throw fail(404, 'COURSE_NOT_FOUND', 'Course not found.');
      }
      await db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, course_id, created_at) VALUES (?, ?, ?)').run(user.id, body.courseId, now());
      return json(res, 200, { ok: true, bookmarked: true });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/me/bookmarks/')) {
      await checkCsrf(req);
      const courseId = decodeURIComponent(pathname.slice('/api/me/bookmarks/'.length));
      await db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND course_id = ?').run(user.id, courseId);
      return json(res, 200, { ok: true, bookmarked: false });
    }

    if (method === 'PATCH' && pathname === '/api/me/profile') {
      await checkCsrf(req);
      const body = await readJson(req);
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
      const learningGoal = typeof body.learningGoal === 'string' ? body.learningGoal.trim() : '';
      const skillLevel = typeof body.skillLevel === 'string' ? body.skillLevel : '';
      const visibility = typeof body.visibility === 'string' ? body.visibility : '';
      if (displayName.length < 2 || displayName.length > 60) throw fail(400, 'NAME_INVALID', 'Name must be between 2 and 60 characters.');
      if (learningGoal.length > 160) throw fail(400, 'GOAL_INVALID', 'Learning goal must be 160 characters or fewer.');
      if (!['beginner', 'intermediate', 'advanced'].includes(skillLevel)) throw fail(400, 'SKILL_LEVEL_INVALID', 'Choose a valid skill level.');
      if (!['private', 'public'].includes(visibility)) throw fail(400, 'VISIBILITY_INVALID', 'Choose a valid profile visibility.');
      await db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, user.id);
      await db.prepare('UPDATE learner_profiles SET skill_level = ?, learning_goal = ?, visibility = ? WHERE user_id = ?')
        .run(skillLevel, learningGoal, visibility, user.id);
      await audit(user.id, 'profile.updated', 'user', user.id);
      return json(res, 200, { user: await userById.get(user.id) });
    }

    if (method === 'DELETE' && pathname === '/api/me') {
      await checkCsrf(req);
      const retryAfter = limitRequest(req, `account-delete:${user.id}`, 5, 60 * 60 * 1000);
      if (retryAfter) return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many account deletion attempts. Try again later.' } }, { 'Retry-After': String(retryAfter) });
      const body = await readJson(req);
      const current = await db.prepare('SELECT password_salt, password_hash FROM users WHERE id = ?').get(user.id);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!current || password.length > 128) throw fail(401, 'PASSWORD_CONFIRMATION_REQUIRED', 'Enter your current password to delete this account.');
      const calculated = await scrypt(password, Buffer.from(current.password_salt, 'hex'), 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
      if (!crypto.timingSafeEqual(Buffer.from(current.password_hash, 'hex'), Buffer.from(calculated))) {
        throw fail(401, 'PASSWORD_CONFIRMATION_REQUIRED', 'The password is incorrect.');
      }
      await audit(user.id, 'account.deleted', 'user', user.id);
      await db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
      clearCookie(res, SESSION_COOKIE, true);
      return json(res, 200, { ok: true });
    }

    const lessonMatch = pathname.match(/^\/api\/lessons\/([^/]+)(?:\/(progress|check))?$/);
    if (lessonMatch && method === 'GET' && !lessonMatch[2]) {
      return json(res, 200, { lesson: await getLesson(decodeURIComponent(lessonMatch[1]), user) });
    }
    if (lessonMatch && method === 'PUT' && lessonMatch[2] === 'progress') {
      await checkCsrf(req);
      const lessonId = decodeURIComponent(lessonMatch[1]);
      const body = await readJson(req);
      const lesson = await courseForLesson(lessonId);
      if (!lesson) throw fail(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
      await requireEnrollment(user.id, lesson.courseId);
      if (!['in_progress', 'completed'].includes(body.status)) {
        throw fail(400, 'PROGRESS_STATUS_INVALID', 'Choose a valid lesson status.');
      }
      if (!Number.isInteger(body.lastPosition) || body.lastPosition < 0 || body.lastPosition > 10000000) {
        throw fail(400, 'POSITION_INVALID', 'Lesson position is invalid.');
      }
      const completed = body.status === 'completed';
      await db.prepare(`INSERT INTO progress (user_id, lesson_id, status, completed_at, last_position, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, lesson_id) DO UPDATE SET
          status = CASE WHEN excluded.status = 'completed' THEN 'completed' ELSE progress.status END,
          completed_at = CASE WHEN excluded.status = 'completed' THEN COALESCE(progress.completed_at, excluded.completed_at) ELSE progress.completed_at END,
          last_position = excluded.last_position,
          updated_at = excluded.updated_at`).run(
        user.id, lessonId, completed ? 'completed' : 'in_progress', completed ? now() : null, body.lastPosition, now(),
      );
      const courseStatus = await db.prepare(`SELECT COUNT(*) AS total,
        SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS completed
        FROM lessons l JOIN modules m ON m.id = l.module_id
        LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
        WHERE m.course_id = ?`).get(user.id, lesson.courseId);
      if (courseStatus.total > 0 && courseStatus.completed === courseStatus.total) {
        await db.prepare("UPDATE enrollments SET status = 'completed' WHERE user_id = ? AND course_id = ?").run(user.id, lesson.courseId);
      }
      await audit(user.id, completed ? 'lesson.completed' : 'lesson.progressed', 'lesson', lessonId);
      return json(res, 200, { ok: true, status: completed ? 'completed' : 'in_progress' });
    }
    if (lessonMatch && method === 'POST' && lessonMatch[2] === 'check') {
      await checkCsrf(req);
      const lessonId = decodeURIComponent(lessonMatch[1]);
      const body = await readJson(req);
      const lesson = await courseForLesson(lessonId);
      if (!lesson) throw fail(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
      await requireEnrollment(user.id, lesson.courseId);
      const retryAfter = limitRequest(req, `exercise:${user.id}`, 60, 5 * 60 * 1000);
      if (retryAfter) return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many exercise attempts. Take a short break and retry later.' } }, { 'Retry-After': String(retryAfter) });
      const exercise = await db.prepare('SELECT id, correct_option_index, explanation FROM exercises WHERE lesson_id = ?').get(lessonId);
      if (!exercise) throw fail(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
      const optionCount = JSON.parse((await db.prepare('SELECT options_json AS optionsJson FROM exercises WHERE id = ?').get(exercise.id)).optionsJson).length;
      if (!Number.isInteger(body.answerIndex) || body.answerIndex < 0 || body.answerIndex >= optionCount) {
        throw fail(400, 'ANSWER_INVALID', 'Choose an answer before checking.');
      }
      const passed = body.answerIndex === exercise.correct_option_index;
      await db.prepare(`INSERT INTO exercise_attempts (id, user_id, exercise_id, selected_option_index, passed, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?)`).run(newId(), user.id, exercise.id, body.answerIndex, passed ? 1 : 0, now());
      if (passed) {
        await db.prepare(`INSERT INTO progress (user_id, lesson_id, status, completed_at, last_position, updated_at)
          VALUES (?, ?, 'completed', ?, 0, ?)
          ON CONFLICT(user_id, lesson_id) DO UPDATE SET
            status = 'completed', completed_at = COALESCE(progress.completed_at, excluded.completed_at),
            updated_at = excluded.updated_at`).run(user.id, lessonId, now(), now());
      }
      return json(res, 200, { passed, explanation: exercise.explanation });
    }

    const submissionMatch = pathname.match(/^\/api\/projects\/([^/]+)\/submissions$/);
    if (submissionMatch && method === 'POST') {
      await checkCsrf(req);
      const projectId = decodeURIComponent(submissionMatch[1]);
      const project = await db.prepare('SELECT id, course_id AS courseId FROM projects WHERE id = ?').get(projectId);
      if (!project) throw fail(404, 'PROJECT_NOT_FOUND', 'Project not found.');
      await requireEnrollment(user.id, project.courseId);
      const retryAfter = limitRequest(req, `project-submission:${user.id}`, 20, 60 * 60 * 1000);
      if (retryAfter) return json(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many project submissions. Try again later.' } }, { 'Retry-After': String(retryAfter) });
      const body = await readJson(req);
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const repositoryUrl = typeof body.repositoryUrl === 'string' && body.repositoryUrl.trim() ? body.repositoryUrl.trim() : null;
      const visibility = body.visibility === 'public' ? 'public' : body.visibility === 'private' ? 'private' : '';
      const milestonesCompleted = body.milestonesCompleted;
      if (description.length < 10 || description.length > 2000) throw fail(400, 'DESCRIPTION_INVALID', 'Describe your project in 10 to 2,000 characters.');
      if (!visibility) throw fail(400, 'VISIBILITY_INVALID', 'Choose private or public visibility.');
      if (!Number.isInteger(milestonesCompleted) || milestonesCompleted < 0 || milestonesCompleted > 20) {
        throw fail(400, 'MILESTONES_INVALID', 'Choose a valid milestone count.');
      }
      if (repositoryUrl) {
        let parsed;
        try {
          parsed = new URL(repositoryUrl);
        } catch {
          throw fail(400, 'URL_INVALID', 'Enter a valid project URL.');
        }
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || repositoryUrl.length > 500) {
          throw fail(400, 'URL_INVALID', 'Project URL must be a public HTTP or HTTPS link without embedded credentials.');
        }
      }
      const id = newId();
      await db.prepare(`INSERT INTO project_submissions
        (id, user_id, project_id, description, repository_url, visibility, milestones_completed, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, user.id, projectId, description, repositoryUrl, visibility, milestonesCompleted, now());
      await audit(user.id, 'project.submitted', 'project_submission', id);
      return json(res, 201, { id });
    }

    throw fail(404, 'ROUTE_NOT_FOUND', 'API route not found.');
  }

  function serveStatic(req, res, pathname) {
    const fileMap = {
      '/': 'index.html',
      '/index.html': 'index.html',
      '/styles.css': 'styles.css',
      '/offline-auth.js': 'offline-auth.js',
      '/study-notes.js': 'study-notes.js',
      '/course-catalog.js': 'course-catalog.js',
      '/service-worker.js': 'service-worker.js',
      '/app.js': 'app.js',
      '/images/html-css-foundations.svg': 'images/html-css-foundations.svg',
      '/images/javascript-for-beginners.svg': 'images/javascript-for-beginners.svg',
      '/images/python-problem-solving.svg': 'images/python-problem-solving.svg',
      '/images/data-thinking-python.svg': 'images/data-thinking-python.svg',
      '/images/designing-for-the-web.svg': 'images/designing-for-the-web.svg',
      '/images/ai-concepts-clearly.svg': 'images/ai-concepts-clearly.svg',
      '/images/git-github-collaboration.svg': 'images/git-github-collaboration.svg',
      '/images/sql-data-essentials.svg': 'images/sql-data-essentials.svg',
      '/images/typescript-for-web-apps.svg': 'images/typescript-for-web-apps.svg',
    };
    const file = fileMap[pathname];
    if (!file) return false;
    const filePath = path.join(ROOT, file);
    try {
      const contents = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[path.extname(filePath)],
        'Cache-Control': 'no-cache',
        'Content-Length': contents.length,
      });
      res.end(contents);
      return true;
    } catch {
      throw fail(500, 'ASSET_UNAVAILABLE', 'A required application file is unavailable.');
    }
  }

  async function handle(req, res) {
    setSecurityHeaders(res);
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url, `http://${host}`);
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH' && req.method !== 'DELETE') {
          throw fail(405, 'METHOD_NOT_ALLOWED', 'This request method is not allowed.');
        }
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && url.pathname !== '/api/health' &&
          !/^\/api\/offline-exercises\/[^/]+\/check$/.test(url.pathname)) {
          await checkCsrf(req);
        }
        await handleApi(req, res, url);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw fail(405, 'METHOD_NOT_ALLOWED', 'This request method is not allowed.');
      if (serveStatic(req, res, url.pathname)) return;
      throw fail(404, 'NOT_FOUND', 'Page not found.');
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const databaseUnavailable = error.code === 'DATABASE_UNAVAILABLE' || DATABASE_CONNECTION_ERRORS.has(error.code);
      const status = databaseUnavailable ? 503 : error.status || 500;
      if (status >= 500 && !databaseUnavailable) console.error(error);
      json(res, status, {
        error: {
          code: databaseUnavailable ? 'DATABASE_UNAVAILABLE' : error.code || 'INTERNAL_ERROR',
          message: status >= 500 ? 'Something went wrong. Please try again.' : error.message,
        },
      });
    }
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) json(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
      else res.destroy();
    });
  });

  return {
    server,
    databaseAvailable,
    async close() {
      await db.close();
    },
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  createApplication({ allowDatabaseUnavailable: true }).then((app) => {
    app.server.listen(port, host, () => {
      console.log(`LearnBuild running at http://${host}:${port}`);
      if (app.databaseAvailable) console.log(`MySQL database connected: ${process.env.LEARNBUILD_DB_NAME || 'learnbuild'}`);
      else console.log('Offline sign-in is available; database-backed features are unavailable.');
    });
    const shutdown = () => app.server.close(() => {
      app.close().then(() => process.exit(0));
    });
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }).catch((error) => {
    console.error('LearnBuild could not start because its database connection failed.', error);
    process.exitCode = 1;
  });
}

module.exports = { createApplication };
