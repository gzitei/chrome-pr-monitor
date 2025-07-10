# GitHub PR Approval Tracker

A Chrome extension that helps you track GitHub pull requests that require your or your team's approval. Features an authentic GitHub dark theme with the official Invertocat logo, real-time caching, and desktop notifications.

## Features

- **Real-time PR Tracking**: Automatically fetches pull requests that require your approval
- **GitHub Dark Theme**: Authentic GitHub dark theme with proper color scheme and contrast
- **Official GitHub Invertocat Logo**: Uses the official GitHub Invertocat logo from GitHub's brand toolkit
- **Smart Caching**: Caches results locally for faster loading and offline viewing
- **Auto-refresh**: Configurable background refresh intervals (5 minutes to 1 hour)
- **Desktop Notifications**: Get notified when new PRs require your attention
- **Badge Counter**: Shows pending PR count on the extension icon
- **Secure Settings**: Password-protected GitHub token storage
- **Font Awesome Icons**: Professional iconography throughout the interface

## Installation

### Method 1: Load Unpacked Extension (Developer Mode)

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" in the top right corner
3. Click "Load unpacked" button
4. Select the `github-pr-extension` folder
5. The extension will appear in your extensions list

### Method 2: Install from ZIP

1. Download the extension ZIP file
2. Extract it to a folder on your computer
3. Follow Method 1 steps with the extracted folder

## Setup

### 1. Generate GitHub Personal Access Token

1. Go to [GitHub Settings > Developer settings > Personal access tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Give it a descriptive name like "PR Approval Tracker"
4. Select the following scopes:
   - `repo` (Full control of private repositories)
   - `read:org` (Read org and team membership)
5. Click "Generate token"
6. **Important**: Copy the token immediately as you won't be able to see it again

### 2. Configure the Extension

1. Click the extension icon in your Chrome toolbar
2. Click the settings (gear) icon in the top right
3. Paste your GitHub token in the "GitHub Personal Access Token" field
4. Choose your preferred auto-refresh interval (default: 10 minutes)
5. Click "Save Settings"

## Usage

### Main Interface

- **PR List**: Shows all pull requests requiring your approval
- **Refresh Button**: Manually refresh the PR list
- **Settings Button**: Open configuration modal
- **Status Indicator**: Shows connection status (green = ready, orange = loading, red = error)
- **Badge Counter**: Extension icon shows number of pending PRs

### PR Information

Each PR card displays:
- **Title**: Pull request title
- **PR Number**: GitHub PR number
- **Repository**: Repository name
- **Author**: PR creator
- **Time**: Last updated time
- **Labels**: GitHub labels (if any)

### Interactions

- **Click PR**: Opens the PR in a new GitHub tab
- **Auto-refresh**: Background updates based on your interval setting
- **Notifications**: Desktop notifications for new PRs (if enabled)

## Permissions

The extension requires the following permissions:

- **Storage**: Save settings and cache PR data
- **Active Tab**: Open PR links in new tabs
- **Notifications**: Show desktop notifications for new PRs
- **Alarms**: Schedule background refresh
- **GitHub API Access**: Fetch PR data from GitHub

## Privacy & Security

- **Local Storage**: All data is stored locally on your device
- **Secure Token Storage**: GitHub tokens are stored securely using Chrome's sync storage
- **No Data Collection**: The extension doesn't collect or transmit any personal data
- **GitHub API Only**: Only communicates with GitHub's official API

## Troubleshooting

### Common Issues

**Extension not loading PRs:**
- Verify your GitHub token has the correct scopes (`repo`, `read:org`)
- Check if the token has expired
- Ensure you have internet connectivity

**No notifications:**
- Check Chrome notification permissions for the extension
- Verify notifications are enabled in your system settings

**Badge not updating:**
- Try refreshing manually using the refresh button
- Check the auto-refresh interval in settings

**Settings not saving:**
- Ensure the GitHub token is valid by testing it manually
- Try disabling and re-enabling the extension

### Debug Information

To view debug information:
1. Right-click the extension icon
2. Select "Inspect popup" (for popup issues)
3. Or go to `chrome://extensions/` and click "background page" (for background issues)
4. Check the Console tab for error messages

## Development

### Project Structure

```
github-pr-extension/
├── manifest.json          # Extension configuration
├── popup.html             # Main popup interface
├── css/
│   └── popup.css          # Minimalist urban styling
├── js/
│   ├── popup.js           # Popup functionality
│   └── background.js      # Background service worker
├── icons/                 # Extension icons
│   ├── icon16.png
│   ├── icon32.png
│   ├── icon48.png
│   └── icon128.png
├── test.html              # Development preview
└── README.md              # This file
```

### Technologies Used

- **Manifest V3**: Latest Chrome extension format
- **Vanilla JavaScript**: No external dependencies
- **CSS Grid/Flexbox**: Modern responsive layout
- **Font Awesome**: Professional iconography
- **GitHub REST API**: PR data fetching
- **Chrome Storage API**: Settings and cache management
- **Chrome Alarms API**: Background refresh scheduling

### Building from Source

1. Clone or download the source code
2. No build process required - it's vanilla JavaScript
3. Load the extension folder directly in Chrome developer mode

## Contributing

Feel free to submit issues, feature requests, or pull requests to improve the extension.

## License

This project is open source and available under the MIT License.

## Changelog

### Version 1.0.0
- Initial release
- GitHub PR tracking with approval filtering
- Minimalist urban design interface
- Smart caching and background refresh
- Desktop notifications
- Secure settings management
- Badge counter display

