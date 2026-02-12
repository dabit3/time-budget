#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';
import inquirer from 'inquirer';
import ora from 'ora';
import {
  createProject,
  getProject,
  listProjects,
  updateProjectBudget,
  deleteProject,
  logTime,
  getTimeEntries,
  getTotalTime,
  getProjectStats,
  deleteTimeEntry,
  getDbPath
} from './db.js';
import {
  parseTime,
  formatTime,
  formatBudgetStatus,
  progressBar,
  getCurrentWeek,
  getCurrentMonth,
  formatDate,
  detectProjectFromGit,
  getCurrentBranch
} from './utils.js';

const program = new Command();

program
  .name('time-budget')
  .description('Envelope budgeting for developer time. Track where your hours go.')
  .version('1.0.0');

// === PROJECT COMMANDS ===

program
  .command('init [name]')
  .description('Create a new project (or use current git repo name)')
  .option('-b, --budget <time>', 'Weekly time budget (e.g., 10h, 600m)')
  .action(async (name, options) => {
    let projectName = name;
    
    if (!projectName) {
      projectName = await detectProjectFromGit();
      if (!projectName) {
        console.log(chalk.red('Could not detect project name. Please specify one.'));
        process.exit(1);
      }
      console.log(chalk.gray(`Detected project: ${projectName}`));
    }
    
    const existing = getProject(projectName);
    if (existing) {
      console.log(chalk.yellow(`Project "${projectName}" already exists.`));
      return;
    }
    
    const budgetMinutes = options.budget ? parseTime(options.budget) : 0;
    createProject(projectName, budgetMinutes);
    
    console.log(chalk.green(`Created project: ${chalk.bold(projectName)}`));
    if (budgetMinutes > 0) {
      console.log(chalk.gray(`Budget: ${formatTime(budgetMinutes)}/week`));
    }
  });

program
  .command('projects')
  .alias('list')
  .description('List all projects with budget status')
  .option('-a, --all', 'Show all time (not just current week)')
  .action((options) => {
    const projects = listProjects();
    
    if (projects.length === 0) {
      console.log(chalk.gray('No projects yet. Create one with: time-budget init <name>'));
      return;
    }
    
    const { start, end } = options.all ? { start: null, end: null } : getCurrentWeek();
    const stats = getProjectStats(start, end);
    
    const table = new Table({
      head: [
        chalk.white.bold('Project'),
        chalk.white.bold('Spent'),
        chalk.white.bold('Budget'),
        chalk.white.bold('Progress'),
        chalk.white.bold('Status')
      ],
      colWidths: [20, 12, 12, 25, 15]
    });
    
    for (const stat of stats) {
      const percentage = stat.budget_minutes > 0 
        ? (stat.spent_minutes / stat.budget_minutes) * 100 
        : 0;
      
      table.push([
        stat.name,
        formatTime(stat.spent_minutes),
        stat.budget_minutes > 0 ? formatTime(stat.budget_minutes) : chalk.gray('-'),
        stat.budget_minutes > 0 ? progressBar(percentage) : chalk.gray('no budget'),
        formatBudgetStatus(stat.spent_minutes, stat.budget_minutes)
      ]);
    }
    
    const period = options.all ? 'All time' : 'This week';
    console.log(chalk.bold(`\nTime Budget - ${period}\n`));
    console.log(table.toString());
    console.log();
  });

program
  .command('budget <project> <time>')
  .description('Set or update budget for a project')
  .action((project, time) => {
    const existing = getProject(project);
    if (!existing) {
      console.log(chalk.red(`Project "${project}" not found.`));
      console.log(chalk.gray(`Create it first: time-budget init ${project}`));
      return;
    }
    
    const budgetMinutes = parseTime(time);
    updateProjectBudget(project, budgetMinutes);
    
    console.log(chalk.green(`Budget set: ${chalk.bold(project)} = ${formatTime(budgetMinutes)}/week`));
  });

program
  .command('rm <project>')
  .description('Delete a project and all its time entries')
  .option('-f, --force', 'Skip confirmation')
  .action(async (project, options) => {
    const existing = getProject(project);
    if (!existing) {
      console.log(chalk.red(`Project "${project}" not found.`));
      return;
    }
    
    if (!options.force) {
      const { confirm } = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: `Delete project "${project}" and all its time entries?`,
        default: false
      }]);
      
      if (!confirm) {
        console.log(chalk.gray('Cancelled.'));
        return;
      }
    }
    
    deleteProject(project);
    console.log(chalk.yellow(`Deleted project: ${project}`));
  });

// === TIME LOGGING COMMANDS ===

program
  .command('log <time>')
  .description('Log time to a project')
  .option('-p, --project <name>', 'Project name (auto-detects from git)')
  .option('-m, --message <text>', 'Description of what you worked on')
  .option('-d, --date <YYYY-MM-DD>', 'Date (defaults to today)')
  .action(async (time, options) => {
    let projectName = options.project;
    
    if (!projectName) {
      projectName = await detectProjectFromGit();
      if (!projectName) {
        console.log(chalk.red('Could not detect project. Use --project to specify.'));
        process.exit(1);
      }
    }
    
    const project = getProject(projectName);
    if (!project) {
      console.log(chalk.red(`Project "${projectName}" not found.`));
      console.log(chalk.gray(`Create it first: time-budget init ${projectName}`));
      process.exit(1);
    }
    
    const minutes = parseTime(time);
    if (minutes <= 0) {
      console.log(chalk.red('Invalid time. Use formats like: 2h, 30m, 1h30m, 90'));
      process.exit(1);
    }
    
    logTime(projectName, minutes, options.message, options.date);
    
    // Get updated stats for this week
    const { start, end } = getCurrentWeek();
    const spent = getTotalTime(projectName, start, end);
    
    console.log(chalk.green(`Logged ${formatTime(minutes)} to ${chalk.bold(projectName)}`));
    if (options.message) {
      console.log(chalk.gray(`  "${options.message}"`));
    }
    
    // Show budget status
    if (project.budget_minutes > 0) {
      const percentage = (spent / project.budget_minutes) * 100;
      console.log();
      console.log(`This week: ${formatTime(spent)} / ${formatTime(project.budget_minutes)}`);
      console.log(progressBar(percentage, 30) + ' ' + formatBudgetStatus(spent, project.budget_minutes));
      
      if (percentage >= 100) {
        console.log(chalk.red.bold('\nBudget exceeded! Consider reallocating time.'));
      } else if (percentage >= 90) {
        console.log(chalk.yellow('\nApproaching budget limit.'));
      }
    }
  });

program
  .command('quick')
  .alias('q')
  .description('Quick log: interactive time entry')
  .action(async () => {
    const projects = listProjects();
    
    if (projects.length === 0) {
      console.log(chalk.red('No projects. Create one first: time-budget init <name>'));
      return;
    }
    
    const detectedProject = await detectProjectFromGit();
    
    const answers = await inquirer.prompt([
      {
        type: 'list',
        name: 'project',
        message: 'Project:',
        choices: projects.map(p => p.name),
        default: detectedProject || projects[0].name
      },
      {
        type: 'input',
        name: 'time',
        message: 'Time spent:',
        validate: (input) => parseTime(input) > 0 || 'Enter valid time (e.g., 2h, 30m)'
      },
      {
        type: 'input',
        name: 'message',
        message: 'What did you work on? (optional):'
      }
    ]);
    
    const minutes = parseTime(answers.time);
    logTime(answers.project, minutes, answers.message || null);
    
    console.log(chalk.green(`\nLogged ${formatTime(minutes)} to ${chalk.bold(answers.project)}`));
  });

// === REPORTING COMMANDS ===

program
  .command('status [project]')
  .alias('s')
  .description('Show detailed status for a project or all projects')
  .option('-w, --week', 'Show current week (default)')
  .option('-m, --month', 'Show current month')
  .option('-a, --all', 'Show all time')
  .action(async (projectName, options) => {
    let targetProject = projectName;
    
    if (!targetProject) {
      targetProject = await detectProjectFromGit();
    }
    
    // Determine date range
    let dateRange;
    let periodLabel;
    
    if (options.all) {
      dateRange = { start: null, end: null };
      periodLabel = 'All time';
    } else if (options.month) {
      dateRange = getCurrentMonth();
      periodLabel = 'This month';
    } else {
      dateRange = getCurrentWeek();
      periodLabel = 'This week';
    }
    
    if (targetProject) {
      // Single project status
      const project = getProject(targetProject);
      if (!project) {
        console.log(chalk.red(`Project "${targetProject}" not found.`));
        return;
      }
      
      const spent = getTotalTime(targetProject, dateRange.start, dateRange.end);
      const entries = getTimeEntries(targetProject, dateRange.start, dateRange.end);
      
      console.log(chalk.bold(`\n${project.name} - ${periodLabel}\n`));
      
      // Budget bar
      if (project.budget_minutes > 0) {
        const percentage = (spent / project.budget_minutes) * 100;
        console.log(`Budget: ${formatTime(spent)} / ${formatTime(project.budget_minutes)}`);
        console.log(progressBar(percentage, 40));
        console.log(formatBudgetStatus(spent, project.budget_minutes));
        
        const remaining = project.budget_minutes - spent;
        if (remaining > 0) {
          console.log(chalk.gray(`Remaining: ${formatTime(remaining)}`));
        } else {
          console.log(chalk.red(`Over by: ${formatTime(Math.abs(remaining))}`));
        }
      } else {
        console.log(`Total: ${formatTime(spent)}`);
        console.log(chalk.gray('No budget set'));
      }
      
      // Recent entries
      if (entries.length > 0) {
        console.log(chalk.bold('\nRecent entries:\n'));
        
        const table = new Table({
          head: [chalk.white('Date'), chalk.white('Time'), chalk.white('Description')],
          colWidths: [15, 10, 45]
        });
        
        for (const entry of entries.slice(0, 10)) {
          table.push([
            formatDate(entry.date),
            formatTime(entry.minutes),
            entry.description || chalk.gray('-')
          ]);
        }
        
        console.log(table.toString());
        
        if (entries.length > 10) {
          console.log(chalk.gray(`  ... and ${entries.length - 10} more entries`));
        }
      }
    } else {
      // All projects overview
      const stats = getProjectStats(dateRange.start, dateRange.end);
      
      if (stats.length === 0) {
        console.log(chalk.gray('No projects yet.'));
        return;
      }
      
      console.log(chalk.bold(`\nTime Budget - ${periodLabel}\n`));
      
      let totalSpent = 0;
      let totalBudget = 0;
      
      for (const stat of stats) {
        totalSpent += stat.spent_minutes;
        totalBudget += stat.budget_minutes;
        
        const percentage = stat.budget_minutes > 0 
          ? (stat.spent_minutes / stat.budget_minutes) * 100 
          : 0;
        
        console.log(chalk.bold(stat.name));
        console.log(`  ${formatTime(stat.spent_minutes)}` + 
          (stat.budget_minutes > 0 ? ` / ${formatTime(stat.budget_minutes)}` : ''));
        
        if (stat.budget_minutes > 0) {
          console.log('  ' + progressBar(percentage, 30) + ' ' + formatBudgetStatus(stat.spent_minutes, stat.budget_minutes));
        }
        console.log();
      }
      
      console.log(chalk.bold('─'.repeat(50)));
      console.log(chalk.bold(`Total: ${formatTime(totalSpent)}`));
      if (totalBudget > 0) {
        console.log(`Budgeted: ${formatTime(totalBudget)}`);
      }
    }
    
    console.log();
  });

program
  .command('history')
  .description('Show time entry history')
  .option('-p, --project <name>', 'Filter by project')
  .option('-n, --limit <number>', 'Number of entries to show', '20')
  .action(async (options) => {
    let projectFilter = options.project;
    
    if (!projectFilter) {
      projectFilter = await detectProjectFromGit();
    }
    
    const entries = getTimeEntries(projectFilter);
    const limit = parseInt(options.limit);
    
    if (entries.length === 0) {
      console.log(chalk.gray('No time entries found.'));
      return;
    }
    
    const table = new Table({
      head: [
        chalk.white('ID'),
        chalk.white('Date'),
        chalk.white('Project'),
        chalk.white('Time'),
        chalk.white('Description')
      ],
      colWidths: [6, 15, 18, 10, 35]
    });
    
    for (const entry of entries.slice(0, limit)) {
      table.push([
        entry.id,
        formatDate(entry.date),
        entry.project_name,
        formatTime(entry.minutes),
        entry.description || chalk.gray('-')
      ]);
    }
    
    console.log(chalk.bold('\nTime Entry History\n'));
    console.log(table.toString());
    
    if (entries.length > limit) {
      console.log(chalk.gray(`\nShowing ${limit} of ${entries.length} entries. Use --limit to see more.`));
    }
    console.log();
  });

program
  .command('undo [id]')
  .description('Delete the last time entry (or by ID)')
  .action(async (id) => {
    const entries = getTimeEntries();
    
    if (entries.length === 0) {
      console.log(chalk.gray('No time entries to undo.'));
      return;
    }
    
    const targetId = id ? parseInt(id) : entries[0].id;
    const entry = entries.find(e => e.id === targetId);
    
    if (!entry) {
      console.log(chalk.red(`Entry #${targetId} not found.`));
      return;
    }
    
    const { confirm } = await inquirer.prompt([{
      type: 'confirm',
      name: 'confirm',
      message: `Delete entry: ${formatTime(entry.minutes)} on ${entry.project_name} (${formatDate(entry.date)})?`,
      default: false
    }]);
    
    if (!confirm) {
      console.log(chalk.gray('Cancelled.'));
      return;
    }
    
    deleteTimeEntry(targetId);
    console.log(chalk.yellow(`Deleted entry #${targetId}`));
  });

// === UTILITY COMMANDS ===

program
  .command('info')
  .description('Show time-budget info and storage location')
  .action(() => {
    console.log(chalk.bold('\ntime-budget - Envelope budgeting for developer time\n'));
    console.log(`Database: ${chalk.cyan(getDbPath())}`);
    console.log();
    
    const projects = listProjects();
    const entries = getTimeEntries();
    
    console.log(`Projects: ${projects.length}`);
    console.log(`Total entries: ${entries.length}`);
    
    if (entries.length > 0) {
      const totalMinutes = entries.reduce((sum, e) => sum + e.minutes, 0);
      console.log(`Total time logged: ${formatTime(totalMinutes)}`);
    }
    console.log();
  });

program
  .command('report')
  .description('Generate a summary report')
  .option('-w, --week', 'Weekly report (default)')
  .option('-m, --month', 'Monthly report')
  .option('--json', 'Output as JSON')
  .action((options) => {
    const dateRange = options.month ? getCurrentMonth() : getCurrentWeek();
    const periodLabel = options.month ? 'Monthly' : 'Weekly';
    
    const stats = getProjectStats(dateRange.start, dateRange.end);
    const entries = getTimeEntries(null, dateRange.start, dateRange.end);
    
    if (options.json) {
      const report = {
        period: periodLabel,
        startDate: dateRange.start,
        endDate: dateRange.end,
        projects: stats.map(s => ({
          name: s.name,
          spentMinutes: s.spent_minutes,
          budgetMinutes: s.budget_minutes,
          percentageUsed: s.budget_minutes > 0 
            ? Math.round((s.spent_minutes / s.budget_minutes) * 100) 
            : null
        })),
        totalMinutes: stats.reduce((sum, s) => sum + s.spent_minutes, 0),
        entryCount: entries.length
      };
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    
    console.log(chalk.bold(`\n${periodLabel} Time Report`));
    console.log(chalk.gray(`${formatDate(dateRange.start)} - ${formatDate(dateRange.end)}\n`));
    
    let totalSpent = 0;
    let totalBudget = 0;
    let overBudgetCount = 0;
    
    for (const stat of stats) {
      totalSpent += stat.spent_minutes;
      totalBudget += stat.budget_minutes;
      
      const percentage = stat.budget_minutes > 0 
        ? (stat.spent_minutes / stat.budget_minutes) * 100 
        : 0;
      
      if (percentage >= 100) overBudgetCount++;
      
      const statusIcon = percentage >= 100 ? '!' : percentage >= 90 ? '~' : ' ';
      
      console.log(`${statusIcon} ${stat.name.padEnd(20)} ${formatTime(stat.spent_minutes).padStart(8)}` +
        (stat.budget_minutes > 0 
          ? ` / ${formatTime(stat.budget_minutes).padStart(8)}  ${formatBudgetStatus(stat.spent_minutes, stat.budget_minutes)}`
          : ''));
    }
    
    console.log(chalk.gray('\n' + '─'.repeat(55)));
    console.log(chalk.bold(`TOTAL`.padEnd(20)) + chalk.bold(` ${formatTime(totalSpent).padStart(8)}`));
    
    if (overBudgetCount > 0) {
      console.log(chalk.red(`\n${overBudgetCount} project(s) over budget`));
    }
    
    console.log(chalk.gray(`\n${entries.length} time entries logged`));
    console.log();
  });

program.parse();
