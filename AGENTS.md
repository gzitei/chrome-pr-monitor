# GitHub PR Approval Tracker - Agent Guidelines

## Build/Test Commands
- **Load Extension**: Load unpacked extension in Chrome from project directory
- **Manual Testing**: Load the extension in Chrome and test functionality
- **Debug**: Use Chrome DevTools (Right-click extension -> Inspect popup)

## Code Style Guidelines

### General
- Vanilla JavaScript with class-based components
- No external dependencies (native browser APIs only)
- Use Chrome Extension Manifest V3 format

### Formatting
- 4-space indentation
- Semicolons required
- Use single quotes for strings
- Maintain clean code organization with clear class structure

### Naming Conventions
- Classes: PascalCase (e.g., `GitHubPRTracker`, `BackgroundService`)
- Variables/Functions: camelCase (e.g., `apiToken`, `loadSettings()`)
- Constants: camelCase (e.g., `refreshInterval`)

### Error Handling
- Use try/catch blocks for async operations
- Log errors to console with descriptive messages
- Display user-friendly error messages in UI
- Include error details when appropriate

### Browser APIs
- Chrome Storage: `chrome.storage.sync` for settings, `chrome.storage.local` for cache
- Chrome Alarms: For background refresh timing
- Chrome Notifications: For PR notifications

### Performance
- Use caching for GitHub API responses
- Implement background refresh with configurable intervals
- Optimize rendering for large PR lists