// GitHub PR Approval Tracker - Simplified Version
class GitHubPRTracker {
    constructor() {
        this.apiToken = null;
        this.refreshInterval = 10; // minutes
        this.cache = {
            prs: [],
            lastUpdated: null,
            userInfo: null
        };
        
        this.init();
    }

    async init() {
        await this.loadSettings();
        await this.loadCachedData();
        this.setupEventListeners();
        this.updateUI();
        
        if (this.apiToken) {
            // Show cached data first, then refresh if needed
            if (this.cache.prs.length > 0) {
                this.renderPullRequests();
            }
            
            // Check if we need to refresh
            const shouldRefresh = this.shouldRefreshData();
            if (shouldRefresh || this.cache.prs.length === 0) {
                await this.loadPullRequests();
            }
        } else {
            this.showSettingsModal();
        }
    }

    setupEventListeners() {
        // Header buttons
        const refreshBtn = document.getElementById('refreshBtn');
        const settingsBtn = document.getElementById('settingsBtn');
        if (refreshBtn) refreshBtn.addEventListener('click', () => this.refreshPullRequests());
        if (settingsBtn) settingsBtn.addEventListener('click', () => this.showSettingsModal());
        
        // Settings modal
        const closeSettingsBtn = document.getElementById('closeSettingsBtn');
        const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
        const settingsForm = document.getElementById('settingsForm');
        if (closeSettingsBtn) closeSettingsBtn.addEventListener('click', () => this.hideSettingsModal());
        if (cancelSettingsBtn) cancelSettingsBtn.addEventListener('click', () => this.hideSettingsModal());
        if (settingsForm) settingsForm.addEventListener('submit', (e) => this.saveSettings(e));
        
        // Password toggle
        const togglePassword = document.getElementById('togglePassword');
        if (togglePassword) togglePassword.addEventListener('click', () => this.togglePasswordVisibility());
        
        // Retry button
        const retryBtn = document.getElementById('retryBtn');
        if (retryBtn) retryBtn.addEventListener('click', () => this.refreshPullRequests());
        
        // Modal overlay click
        const settingsModal = document.getElementById('settingsModal');
        if (settingsModal) {
            settingsModal.addEventListener('click', (e) => {
                if (e.target.id === 'settingsModal') {
                    this.hideSettingsModal();
                }
            });
        }
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.sync.get(['githubToken', 'refreshInterval']);
            this.apiToken = result.githubToken || null;
            this.refreshInterval = result.refreshInterval || 10;
        } catch (error) {
            console.error('Error loading settings:', error);
        }
    }

    async loadCachedData() {
        try {
            const result = await chrome.storage.local.get(['cachedPRs', 'lastUpdated', 'userInfo']);
            this.cache.prs = result.cachedPRs || [];
            this.cache.lastUpdated = result.lastUpdated ? new Date(result.lastUpdated) : null;
            this.cache.userInfo = result.userInfo || null;
        } catch (error) {
            console.error('Error loading cached data:', error);
        }
    }

    shouldRefreshData() {
        if (!this.cache.lastUpdated) return true;
        const now = new Date();
        const diffMinutes = (now - this.cache.lastUpdated) / (1000 * 60);
        return diffMinutes >= this.refreshInterval;
    }

    async refreshPullRequests() {
        await this.loadPullRequests();
    }

    async makeGitHubRequest(endpoint) {
        const response = await fetch(`https://api.github.com${endpoint}`, {
            headers: {
                'Authorization': `token ${this.apiToken}`,
                'Accept': 'application/vnd.github.v3+json'
            }
        });

        if (!response.ok) {
            throw new Error(`GitHub API error: ${response.status}`);
        }

        return await response.json();
    }

    async saveSettings(event) {
        event.preventDefault();
        
        const token = document.getElementById('githubToken').value.trim();
        const interval = parseInt(document.getElementById('refreshInterval').value);
        
        if (!token) {
            this.showError('Please enter a GitHub token');
            return;
        }
        
        try {
            // Validate token by making a test request
            const response = await fetch('https://api.github.com/user', {
                headers: {
                    'Authorization': `token ${token}`,
                    'Accept': 'application/vnd.github.v3+json'
                }
            });
            
            if (!response.ok) {
                throw new Error('Invalid GitHub token');
            }
            
            const userInfo = await response.json();
            
            // Save settings
            await chrome.storage.sync.set({
                githubToken: token,
                refreshInterval: interval
            });
            
            this.apiToken = token;
            this.refreshInterval = interval;
            this.cache.userInfo = userInfo;
            
            this.hideSettingsModal();
            this.updateStatus('Settings saved', 'success');
            
            // Load pull requests
            await this.loadPullRequests();
            
        } catch (error) {
            console.error('Error saving settings:', error);
            this.showError('Failed to validate GitHub token. Please check your token and try again.');
        }
    }

    async loadPullRequests() {
        if (!this.apiToken) {
            this.showError('GitHub token not configured');
            return;
        }
        
        try {
            this.showLoading();
            this.updateStatus('Loading pull requests...', 'loading');
            
            // Get user info if not cached
            if (!this.cache.userInfo) {
                const userResponse = await this.makeGitHubRequest('/user');
                this.cache.userInfo = userResponse;
            }
            
            // Search for PRs that need review
            const searchQuery = `type:pr state:open review-requested:${this.cache.userInfo.login}`;
            const searchResponse = await this.makeGitHubRequest(`/search/issues?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc`);
            
            // Get detailed PR information
            const prs = await Promise.all(
                searchResponse.items.map(async (item) => {
                    const repoPath = item.repository_url.split('/').slice(-2).join('/');
                    const prResponse = await this.makeGitHubRequest(`/repos/${repoPath}/pulls/${item.number}`);
                    
                    return {
                        ...prResponse,
                        repository: {
                            name: item.repository_url.split('/').slice(-1)[0],
                            full_name: repoPath
                        }
                    };
                })
            );
            
            this.cache.prs = prs;
            this.cache.lastUpdated = new Date();
            
            // Save to storage
            await chrome.storage.local.set({
                cachedPRs: this.cache.prs,
                lastUpdated: this.cache.lastUpdated.toISOString(),
                userInfo: this.cache.userInfo
            });
            
            this.renderPullRequests();
            this.updateStatus('Ready', 'success');
            
        } catch (error) {
            console.error('Error loading pull requests:', error);
            this.showError('Failed to load pull requests. Please check your connection and token.');
        }
    }

    renderPullRequests() {
        const prList = document.getElementById('prList');
        
        if (this.cache.prs.length === 0) {
            this.showEmptyState();
            return;
        }
        
        this.hideAllStates();
        prList.style.display = 'block';
        prList.innerHTML = this.cache.prs.map(pr => this.createPRElement(pr)).join('');
        
        // Add click handlers
        prList.querySelectorAll('.pr-item').forEach((item, index) => {
            item.addEventListener('click', () => {
                chrome.tabs.create({ url: this.cache.prs[index].html_url });
            });
        });
        
        // Update stats
        const totalPRs = document.getElementById('totalPRs');
        if (totalPRs) totalPRs.textContent = this.cache.prs.length;
        
        if (this.cache.lastUpdated) {
            const lastUpdated = document.getElementById('lastUpdated');
            if (lastUpdated) {
                lastUpdated.textContent = `Updated ${this.formatRelativeTime(this.cache.lastUpdated)}`;
            }
        }
    }

    createPRElement(pr) {
        const labels = pr.labels.map(label => 
            `<span class="pr-label" style="background-color: #${label.color}20; color: #${label.color}">${label.name}</span>`
        ).join('');
        
        return `
            <div class="pr-item">
                <div class="pr-header">
                    <div class="pr-title">${this.escapeHtml(pr.title)}</div>
                    <div class="pr-number">#${pr.number}</div>
                </div>
                <div class="pr-meta">
                    <span class="pr-repo">
                        <i class="fas fa-code-branch"></i>
                        ${pr.repository.name}
                    </span>
                    <span class="pr-author">
                        <i class="fas fa-user"></i>
                        ${pr.user.login}
                    </span>
                    <span class="pr-time">
                        <i class="fas fa-clock"></i>
                        ${this.formatRelativeTime(new Date(pr.updated_at))}
                    </span>
                </div>
                ${labels ? `<div class="pr-labels">${labels}</div>` : ''}
            </div>
        `;
    }

    showLoading() {
        this.hideAllStates();
        const loadingState = document.getElementById('loadingState');
        if (loadingState) loadingState.style.display = 'block';
    }

    showEmptyState() {
        this.hideAllStates();
        const emptyState = document.getElementById('emptyState');
        if (emptyState) emptyState.style.display = 'block';
    }

    showError(message) {
        this.hideAllStates();
        const errorState = document.getElementById('errorState');
        const errorMessage = document.getElementById('errorMessage');
        if (errorState) errorState.style.display = 'block';
        if (errorMessage) errorMessage.textContent = message;
    }

    hideAllStates() {
        const prList = document.getElementById('prList');
        const emptyState = document.getElementById('emptyState');
        const loadingState = document.getElementById('loadingState');
        const errorState = document.getElementById('errorState');
        
        if (prList) prList.style.display = 'none';
        if (emptyState) emptyState.style.display = 'none';
        if (loadingState) loadingState.style.display = 'none';
        if (errorState) errorState.style.display = 'none';
    }

    updateUI() {
        // Update settings form if elements exist
        const githubTokenInput = document.getElementById('githubToken');
        const refreshIntervalInput = document.getElementById('refreshInterval');
        
        if (githubTokenInput && this.apiToken) {
            githubTokenInput.value = this.apiToken;
        }
        if (refreshIntervalInput) {
            refreshIntervalInput.value = this.refreshInterval;
        }
    }

    updateStatus(text, type = 'ready') {
        const statusText = document.getElementById('statusText');
        const statusIndicator = document.getElementById('statusIndicator');
        
        if (statusText) statusText.textContent = text;
        if (statusIndicator) {
            statusIndicator.className = `fas fa-circle status-indicator ${type}`;
        }
    }

    showSettingsModal() {
        const modal = document.getElementById('settingsModal');
        if (modal) modal.style.display = 'flex';
    }

    hideSettingsModal() {
        const modal = document.getElementById('settingsModal');
        if (modal) modal.style.display = 'none';
    }

    togglePasswordVisibility() {
        const passwordInput = document.getElementById('githubToken');
        const toggleButton = document.getElementById('togglePassword');
        
        if (passwordInput && toggleButton) {
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                toggleButton.innerHTML = '<i class="fas fa-eye-slash"></i>';
            } else {
                passwordInput.type = 'password';
                toggleButton.innerHTML = '<i class="fas fa-eye"></i>';
            }
        }
    }

    formatRelativeTime(date) {
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffMins < 1) return 'just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        return `${diffDays}d ago`;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the tracker when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new GitHubPRTracker();
});

