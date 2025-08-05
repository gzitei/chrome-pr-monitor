// GitHub PR Approval Tracker - Background Script

class BackgroundService {
    constructor() {
        this.refreshTimer = null;
        this.init();
    }

    init() {
        // Set up event listeners
        chrome.runtime.onInstalled.addListener(() => this.onInstalled());
        chrome.runtime.onStartup.addListener(() => this.onStartup());
        chrome.storage.onChanged.addListener((changes, namespace) => this.onStorageChanged(changes, namespace));
        
        // Set up alarm for periodic refresh
        chrome.alarms.onAlarm.addListener((alarm) => this.onAlarm(alarm));
        
        // Initialize on startup
        this.onStartup();
    }

    async onInstalled() {
        console.log('GitHub PR Tracker installed');
        
        // Set default settings
        const defaultSettings = {
            refreshInterval: 10,
            lastUpdated: null
        };
        
        await chrome.storage.sync.set(defaultSettings);
        
        // Set initial badge
        this.updateBadge(0);
    }

    async onStartup() {
        console.log('GitHub PR Tracker started');
        
        // Load cached data and update badge
        await this.loadCachedData();
        
        // Set up refresh alarm
        await this.setupRefreshAlarm();
    }

    async onStorageChanged(changes, namespace) {
        if (namespace === 'sync' && changes.refreshInterval) {
            // Refresh interval changed, update alarm
            await this.setupRefreshAlarm();
        }
        
        if (namespace === 'local' && changes.cachedPRs) {
            // PR data changed, update badge
            const prs = changes.cachedPRs.newValue || [];
            this.updateBadge(prs.length);
        }
    }

    async onAlarm(alarm) {
        if (alarm.name === 'refreshPRs') {
            await this.refreshPullRequests();
        }
    }

    async setupRefreshAlarm() {
        // Clear existing alarm
        await chrome.alarms.clear('refreshPRs');
        
        // Get refresh interval from settings
        const result = await chrome.storage.sync.get(['refreshInterval']);
        const intervalMinutes = result.refreshInterval || 10;
        
        // Create new alarm
        await chrome.alarms.create('refreshPRs', {
            delayInMinutes: intervalMinutes,
            periodInMinutes: intervalMinutes
        });
        
        console.log(`Refresh alarm set for ${intervalMinutes} minutes`);
    }

    async loadCachedData() {
        try {
            const result = await chrome.storage.local.get(['cachedPRs']);
            const prs = result.cachedPRs || [];
            this.updateBadge(prs.length);
        } catch (error) {
            console.error('Error loading cached data:', error);
        }
    }

    async refreshPullRequests() {
        try {
            console.log('Background refresh started');
            
            // Get settings
            const settings = await chrome.storage.sync.get(['githubToken']);
            if (!settings.githubToken) {
                console.log('No GitHub token configured, skipping refresh');
                return;
            }
            
            // Get user info
            const userResponse = await this.makeGitHubRequest('/user', settings.githubToken);
            
            // Search for PRs that involve the user and are not approved by them
            const searchQuery = `type:pr state:open involves:${userResponse.login} -approved-by:${userResponse.login}`;
            const searchResponse = await this.makeGitHubRequest(
                `/search/issues?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc`,
                settings.githubToken
            );
            
            // Get detailed PR information
            const prs = await Promise.all(
                searchResponse.items.map(async (item) => {
                    const repoFullName = item.repository_url.split('/').slice(-2).join('/');
                    
                    // Get PR details
                    const prResponse = await this.makeGitHubRequest(
                        `/repos/${repoFullName}/pulls/${item.number}`,
                        settings.githubToken
                    );
                    
                    // Get reviews for this PR
                    const reviewsResponse = await this.makeGitHubRequest(
                        `/repos/${repoFullName}/pulls/${item.number}/reviews`,
                        settings.githubToken
                    );
                    
                    // Get check runs (pipeline status)
                    let checkRuns = [];
                    try {
                        const checksResponse = await this.makeGitHubRequest(
                            `/repos/${repoFullName}/commits/${prResponse.head.sha}/check-runs`,
                            settings.githubToken
                        );
                        checkRuns = checksResponse.check_runs || [];
                    } catch (error) {
                        console.error('Error fetching check runs:', error);
                    }
                    
                    return {
                        ...prResponse,
                        repository: {
                            name: repoFullName.split('/')[1],
                            full_name: repoFullName
                        },
                        reviews: reviewsResponse,
                        checkRuns
                    };
                })
            );
            
            // Save to cache with error handling
            try {
                await chrome.storage.local.set({
                    cachedPRs: prs,
                    lastUpdated: new Date().toISOString(),
                    userInfo: userResponse
                });
            } catch (storageError) {
                console.error('Error saving background cache to storage:', storageError);
                // Continue execution even if storage fails
            }
            
            // Update badge
            this.updateBadge(prs.length);
            
            console.log(`Background refresh completed: ${prs.length} PRs found`);
            
            // Show notification if there are new PRs
            await this.checkForNewPRs(prs);
            
        } catch (error) {
            console.error('Background refresh failed:', error);
        }
    }

    async makeGitHubRequest(endpoint, token, additionalHeaders = {}) {
        const headers = {
            'Authorization': `token ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            ...additionalHeaders
        };
        
        const response = await fetch(`https://api.github.com${endpoint}`, { headers });
        
        if (!response.ok) {
            throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
        }
        
        return await response.json();
    }

    async checkForNewPRs(currentPRs) {
        try {
            // Get previously cached PRs
            const result = await chrome.storage.local.get(['previousPRs']);
            const previousPRs = result.previousPRs || [];
            
            // Find new PRs (PRs that weren't in the previous list)
            const newPRs = currentPRs.filter(currentPR => 
                !previousPRs.some(prevPR => prevPR.id === currentPR.id)
            );
            
            if (newPRs.length > 0) {
                // Show notification for new PRs
                const title = newPRs.length === 1 
                    ? 'New PR requires your review'
                    : `${newPRs.length} new PRs require your review`;
                
                const message = newPRs.length === 1
                    ? `${newPRs[0].title} in ${newPRs[0].repository.name}`
                    : `Check the extension for details`;
                
                await chrome.notifications.create({
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: title,
                    message: message
                });
            }
            
            // Save current PRs as previous for next comparison
            try {
                await chrome.storage.local.set({ previousPRs: currentPRs });
            } catch (storageError) {
                console.error('Error saving previous PRs to storage:', storageError);
            }
            
        } catch (error) {
            console.error('Error checking for new PRs:', error);
        }
    }

    updateBadge(count) {
        const badgeText = count > 0 ? count.toString() : '';
        const badgeColor = count > 0 ? '#f56565' : '#48bb78';
        
        chrome.action.setBadgeText({ text: badgeText });
        chrome.action.setBadgeBackgroundColor({ color: badgeColor });
        
        // Update title
        const title = count > 0 
            ? `GitHub PR Tracker - ${count} pending approval${count > 1 ? 's' : ''}`
            : 'GitHub PR Tracker - No pending approvals';
        
        chrome.action.setTitle({ title: title });
    }

    // Utility method to clear all data (for debugging)
    async clearAllData() {
        await chrome.storage.local.clear();
        await chrome.storage.sync.clear();
        await chrome.alarms.clearAll();
        this.updateBadge(0);
        console.log('All data cleared');
    }
}

// Initialize the background service
new BackgroundService();