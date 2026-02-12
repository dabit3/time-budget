import Database from 'better-sqlite3';
import { homedir } from 'os';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';

const DATA_DIR = join(homedir(), '.time-budget');
const DB_PATH = join(DATA_DIR, 'time-budget.db');

// Ensure data directory exists
if (!existsSync(DATA_DIR)) {
  mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    budget_minutes INTEGER DEFAULT 0,
    color TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    minutes INTEGER NOT NULL,
    description TEXT,
    date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id)
  );

  CREATE TABLE IF NOT EXISTS periods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS period_budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_id INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    budget_minutes INTEGER NOT NULL,
    FOREIGN KEY (period_id) REFERENCES periods(id),
    FOREIGN KEY (project_id) REFERENCES projects(id),
    UNIQUE(period_id, project_id)
  );
`);

// Project operations
export function createProject(name, budgetMinutes = 0, color = null) {
  const stmt = db.prepare(`
    INSERT INTO projects (name, budget_minutes, color)
    VALUES (?, ?, ?)
  `);
  return stmt.run(name, budgetMinutes, color);
}

export function getProject(name) {
  return db.prepare('SELECT * FROM projects WHERE name = ?').get(name);
}

export function getProjectById(id) {
  return db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
}

export function listProjects() {
  return db.prepare('SELECT * FROM projects ORDER BY name').all();
}

export function updateProjectBudget(name, budgetMinutes) {
  const stmt = db.prepare('UPDATE projects SET budget_minutes = ? WHERE name = ?');
  return stmt.run(budgetMinutes, name);
}

export function deleteProject(name) {
  const project = getProject(name);
  if (!project) return null;
  
  db.prepare('DELETE FROM time_entries WHERE project_id = ?').run(project.id);
  db.prepare('DELETE FROM period_budgets WHERE project_id = ?').run(project.id);
  return db.prepare('DELETE FROM projects WHERE name = ?').run(name);
}

// Time entry operations
export function logTime(projectName, minutes, description = null, date = null) {
  const project = getProject(projectName);
  if (!project) {
    throw new Error(`Project "${projectName}" not found`);
  }
  
  const entryDate = date || new Date().toISOString().split('T')[0];
  
  const stmt = db.prepare(`
    INSERT INTO time_entries (project_id, minutes, description, date)
    VALUES (?, ?, ?, ?)
  `);
  return stmt.run(project.id, minutes, description, entryDate);
}

export function getTimeEntries(projectName = null, startDate = null, endDate = null) {
  let query = `
    SELECT te.*, p.name as project_name
    FROM time_entries te
    JOIN projects p ON te.project_id = p.id
    WHERE 1=1
  `;
  const params = [];

  if (projectName) {
    query += ' AND p.name = ?';
    params.push(projectName);
  }
  if (startDate) {
    query += ' AND te.date >= ?';
    params.push(startDate);
  }
  if (endDate) {
    query += ' AND te.date <= ?';
    params.push(endDate);
  }

  query += ' ORDER BY te.date DESC, te.created_at DESC';
  
  return db.prepare(query).all(...params);
}

export function getTotalTime(projectName = null, startDate = null, endDate = null) {
  let query = `
    SELECT COALESCE(SUM(te.minutes), 0) as total
    FROM time_entries te
    JOIN projects p ON te.project_id = p.id
    WHERE 1=1
  `;
  const params = [];

  if (projectName) {
    query += ' AND p.name = ?';
    params.push(projectName);
  }
  if (startDate) {
    query += ' AND te.date >= ?';
    params.push(startDate);
  }
  if (endDate) {
    query += ' AND te.date <= ?';
    params.push(endDate);
  }

  return db.prepare(query).get(...params).total;
}

export function getProjectStats(startDate = null, endDate = null) {
  let query = `
    SELECT 
      p.id,
      p.name,
      p.budget_minutes,
      COALESCE(SUM(te.minutes), 0) as spent_minutes
    FROM projects p
    LEFT JOIN time_entries te ON p.id = te.project_id
  `;
  
  const params = [];
  
  if (startDate || endDate) {
    query += ' AND 1=1';
    if (startDate) {
      query += ' AND te.date >= ?';
      params.push(startDate);
    }
    if (endDate) {
      query += ' AND te.date <= ?';
      params.push(endDate);
    }
  }
  
  query += ' GROUP BY p.id ORDER BY p.name';
  
  return db.prepare(query).all(...params);
}

export function deleteTimeEntry(id) {
  return db.prepare('DELETE FROM time_entries WHERE id = ?').run(id);
}

// Period operations
export function createPeriod(name, startDate, endDate) {
  const stmt = db.prepare(`
    INSERT INTO periods (name, start_date, end_date)
    VALUES (?, ?, ?)
  `);
  return stmt.run(name, startDate, endDate);
}

export function getCurrentPeriod() {
  const today = new Date().toISOString().split('T')[0];
  return db.prepare(`
    SELECT * FROM periods 
    WHERE start_date <= ? AND end_date >= ?
    ORDER BY created_at DESC LIMIT 1
  `).get(today, today);
}

export function listPeriods() {
  return db.prepare('SELECT * FROM periods ORDER BY start_date DESC').all();
}

// Get database path for display
export function getDbPath() {
  return DB_PATH;
}

export default db;
