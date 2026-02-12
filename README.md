# time-budget

Envelope budgeting for developer time. Track where your hours go across projects.

Inspired by financial envelope budgeting systems, time-budget helps you allocate and track time across projects with the same discipline you apply to money. Set budgets per project, log your hours, and get warnings when you're overspending.

## Features

- **Envelope budgeting for time** - Set weekly time budgets per project
- **Visual budget tracking** - Progress bars and color-coded status warnings
- **Git integration** - Auto-detects project from current repository
- **Quick logging** - Multiple time formats: `2h`, `30m`, `1h30m`, `90` (minutes)
- **Rich reports** - Weekly/monthly summaries with JSON export
- **Local storage** - SQLite database, your data stays on your machine

## Installation

```bash
npm install -g time-budget
```

Or run locally:

```bash
git clone https://github.com/dabit3/time-budget
cd time-budget
npm install
npm link
```

## Quick Start

```bash
# Create a project with a 10-hour weekly budget
time-budget init myproject --budget 10h

# Log time (auto-detects project from git)
time-budget log 2h -m "Feature implementation"

# Check your status
time-budget status

# See all projects
time-budget projects
```

## Commands

### Project Management

```bash
# Create a project (auto-detect from git if in a repo)
time-budget init [name] --budget <time>

# List all projects with budget status
time-budget projects

# Set or update a project's budget
time-budget budget <project> <time>

# Delete a project
time-budget rm <project>
```

### Time Logging

```bash
# Log time to a project
time-budget log <time> --project <name> --message "description"

# Quick interactive logging
time-budget quick
time-budget q

# Undo last entry or by ID
time-budget undo [id]
```

### Reporting

```bash
# Show status (current project or all)
time-budget status [project]
time-budget status --month
time-budget status --all

# View entry history
time-budget history --project <name> --limit 50

# Generate reports
time-budget report --week
time-budget report --month --json
```

## Time Formats

All commands accept flexible time formats:

- `2h` - 2 hours
- `30m` - 30 minutes
- `1h30m` - 1 hour 30 minutes
- `90` - 90 minutes
- `1.5` - 1.5 hours (90 minutes)

## Example Workflow

```bash
# Monday morning: set up your time budgets
time-budget init client-project --budget 20h
time-budget init side-project --budget 10h
time-budget init learning --budget 5h

# Throughout the week: log as you work
cd ~/code/client-project
time-budget log 3h -m "API refactoring"

# Quick check during standup
time-budget status

# End of week: review
time-budget report
```

## Budget Status Indicators

The CLI uses color-coded indicators:

- **Green** (0-74%): On track
- **Cyan** (75-89%): Getting close
- **Yellow** (90-99%): Almost at limit
- **Red** (100%+): Over budget

## Data Storage

All data is stored locally in `~/.time-budget/time-budget.db` (SQLite).

```bash
# Show info and storage location
time-budget info
```

## Tips

1. **Set realistic budgets** - Start with your actual available hours, not aspirational goals
2. **Log frequently** - Log after each work session while it's fresh
3. **Use git detection** - Let the CLI auto-detect projects from your repo
4. **Review weekly** - Use `time-budget report` to see where time actually went
5. **Adjust as needed** - Update budgets with `time-budget budget` when priorities shift

## Why Envelope Budgeting for Time?

The same principles that make envelope budgeting effective for money work for time:

- **Visibility** - See exactly where your time goes
- **Constraints** - Fixed budgets force prioritization
- **Awareness** - Warnings when approaching limits prevent overcommitment
- **Accountability** - Historical data shows patterns over time

Unlike financial budgets, you can't save unused time - but you can learn from how you spend it.

## License

MIT
