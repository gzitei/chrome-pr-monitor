# GitHub PR Approval Tracker

This Chrome extension helps you track GitHub Pull Requests that require your or your team's approval.

## Features

*   **Dashboard:** View a list of pull requests awaiting your review.
*   **My PRs:** Quickly see all open pull requests you've authored.
*   **Filtering:** Filter PRs by author, organization, repository, CI status, and approval status.
*   **Sorting:** Sort PRs by various criteria like creation date, last updated, title, etc.
*   **Detailed PR Info:** See lines changed, number of commits, and conversation interactions at a glance.
*   **Auto-refresh:** Configurable auto-refresh interval for keeping PRs up-to-date.

## How to Install (Unpacked Extension)

To use this extension, you need to load it as an unpacked extension in Google Chrome.

1.  **Download the repository:** If you haven't already, download or clone this GitHub repository to your local machine.
2.  **Open Chrome Extensions:**
    *   Open Google Chrome.
    *   Type `chrome://extensions` in the address bar and press Enter.
    *   Alternatively, click the three-dot menu (⋮) in the top-right corner, go to "More tools," and then select "Extensions."
3.  **Enable Developer Mode:** In the top-right corner of the Extensions page, toggle on "Developer mode."
4.  **Load Unpacked:** Click the "Load unpacked" button that appears.
5.  **Select the extension directory:** Navigate to the directory where you downloaded/cloned this repository (`github-pr-extension`) and select it.
6.  **Extension Loaded:** The "GitHub PR Approval Tracker" extension should now appear in your list of extensions.

## How to Use

1.  **Pin the Extension (Optional but Recommended):**
    *   Click the puzzle piece icon (Extensions) next to your profile avatar in the Chrome toolbar.
    *   Click the pin icon next to "GitHub PR Approval Tracker" to pin it to your toolbar for easy access.

2.  **Open the Extension:** Click the "GitHub PR Approval Tracker" icon in your Chrome toolbar.

3.  **Configure Settings (First Time Use):**
    *   The first time you open the extension, or if your GitHub token is not configured, a "Settings" modal will appear.
    *   **GitHub Personal Access Token:** Enter your GitHub Personal Access Token (PAT).
        *   **Important:** Your PAT needs `repo` and `read:org` scopes to function correctly.
        *   You can generate a new PAT at [GitHub Developer Settings](https://github.com/settings/tokens).
    *   **Auto-refresh interval:** Select how often you want the extension to automatically refresh the PR list.
    *   Click "Save Settings."

4.  **Viewing Pull Requests:**
    *   Once configured, the main view will display pull requests that require your review.
    *   Click on any PR item to open it directly in GitHub.

5.  **My Open PRs:**
    *   Click the <i class="fas fa-user"></i> icon in the header to view all open pull requests you have authored.

6.  **Refresh Data:**
    *   Click the <i class="fas fa-sync-alt"></i> icon in the header to manually refresh the pull request data.

7.  **Filtering Pull Requests:**
    *   Click the <i class="fas fa-filter"></i> icon in the header to open the "Filter Pull Requests" modal.
    *   You can filter by:
        *   **Author:** Select specific authors.
        *   **Organization:** Select specific organizations.
        *   **Repository:** Select specific repositories.
        *   **CI Status:** Filter by the status of CI checks (Passing, Failing, Running, No CI).
        *   **Approval Status:** Filter by the review approval status (Approved, Changes Requested, Commented, Pending Review).
    *   Use the "Select All" and "Deselect All" buttons for convenience.
    *   Click "Apply Filters" to apply your selections.
    *   Click "Clear Filters" to remove all active filters.

8.  **Sorting Pull Requests:**
    *   Click the <i class="fas fa-sort"></i> icon in the header to open the "Sort Pull Requests" modal.
    *   Choose a "Sort By" field (e.g., Last Updated, Created Date, Title, Repository, Author, Approval Status, CI Status).
    *   Choose an "Order" (Ascending or Descending).
    *   Click "Apply Sort."

## Development

### Project Structure

*   `manifest.json`: The extension's manifest file.
*   `popup.html`: The main HTML file for the extension's popup.
*   `css/popup.css`: Styles for the popup.
*   `js/popup.js`: The main JavaScript logic for the popup, handling API calls, UI rendering, and user interactions.
*   `js/background.js`: Background script for handling alarms and notifications (if implemented).
*   `icons/`: Directory containing extension icons.

### Running Locally

1.  Follow the "How to Install (Unpacked Extension)" steps above.
2.  Make changes to the source code.
3.  Go to `chrome://extensions`, find "GitHub PR Approval Tracker," and click the refresh icon (circular arrow) to reload the extension with your changes.

## Contributing

Feel free to open issues or submit pull requests if you have suggestions or find bugs!