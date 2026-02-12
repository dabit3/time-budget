import chalk from 'chalk';
import dayjs from 'dayjs';

// Parse time strings like "2h", "30m", "1h30m", "90" (minutes)
export function parseTime(timeStr) {
  if (typeof timeStr === 'number') return timeStr;
  
  const str = String(timeStr).toLowerCase().trim();
  
  // Pure number = minutes
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }
  
  let totalMinutes = 0;
  
  // Match hours
  const hoursMatch = str.match(/(\d+(?:\.\d+)?)\s*h/);
  if (hoursMatch) {
    totalMinutes += parseFloat(hoursMatch[1]) * 60;
  }
  
  // Match minutes
  const minutesMatch = str.match(/(\d+)\s*m(?:in)?/);
  if (minutesMatch) {
    totalMinutes += parseInt(minutesMatch[1], 10);
  }
  
  // Handle decimal hours without unit (e.g., "1.5" = 1.5 hours)
  if (/^\d+\.\d+$/.test(str)) {
    totalMinutes = parseFloat(str) * 60;
  }
  
  return Math.round(totalMinutes);
}

// Format minutes to human readable string
export function formatTime(minutes) {
  if (minutes === 0) return '0m';
  
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

// Format minutes to decimal hours
export function formatDecimalHours(minutes) {
  return (minutes / 60).toFixed(1) + 'h';
}

// Calculate percentage and return colored string
export function formatBudgetStatus(spent, budget) {
  if (budget === 0) {
    return chalk.gray('no budget');
  }
  
  const percentage = (spent / budget) * 100;
  const percentStr = percentage.toFixed(0) + '%';
  
  if (percentage >= 100) {
    return chalk.red.bold(percentStr + ' OVER');
  } else if (percentage >= 90) {
    return chalk.yellow(percentStr);
  } else if (percentage >= 75) {
    return chalk.cyan(percentStr);
  } else {
    return chalk.green(percentStr);
  }
}

// Create a progress bar
export function progressBar(percentage, width = 20) {
  const capped = Math.min(percentage, 100);
  const filled = Math.round((capped / 100) * width);
  const empty = width - filled;
  
  let color;
  if (percentage >= 100) {
    color = chalk.red;
  } else if (percentage >= 90) {
    color = chalk.yellow;
  } else if (percentage >= 75) {
    color = chalk.cyan;
  } else {
    color = chalk.green;
  }
  
  const bar = color('█'.repeat(filled)) + chalk.gray('░'.repeat(empty));
  
  if (percentage > 100) {
    return bar + chalk.red(` +${(percentage - 100).toFixed(0)}%`);
  }
  
  return bar;
}

// Get current week's date range
export function getCurrentWeek() {
  const now = dayjs();
  const startOfWeek = now.startOf('week');
  const endOfWeek = now.endOf('week');
  
  return {
    start: startOfWeek.format('YYYY-MM-DD'),
    end: endOfWeek.format('YYYY-MM-DD')
  };
}

// Get current month's date range
export function getCurrentMonth() {
  const now = dayjs();
  const startOfMonth = now.startOf('month');
  const endOfMonth = now.endOf('month');
  
  return {
    start: startOfMonth.format('YYYY-MM-DD'),
    end: endOfMonth.format('YYYY-MM-DD')
  };
}

// Format date for display
export function formatDate(dateStr) {
  return dayjs(dateStr).format('MMM D, YYYY');
}

// Auto-detect project from git
export async function detectProjectFromGit() {
  try {
    const { execSync } = await import('child_process');
    const result = execSync('git rev-parse --show-toplevel', { 
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const repoPath = result.trim();
    return repoPath.split('/').pop();
  } catch {
    return null;
  }
}

// Get current git branch
export async function getCurrentBranch() {
  try {
    const { execSync } = await import('child_process');
    const result = execSync('git branch --show-current', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return result.trim();
  } catch {
    return null;
  }
}
