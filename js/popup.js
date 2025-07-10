// GitHub PR Approval Tracker - Popup Script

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
        document.getElementById('refreshBtn').addEventListener('click', () => this.refreshPullRequests());
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettingsModal());
        
        // Settings modal
        document.getElementById('closeSettingsBtn').addEventListener('click', () => this.hideSettingsModal());
        document.getElementById('cancelSettingsBtn').addEventListener('click', () => this.hideSettingsModal());
        document.getElementById('settingsForm').addEventListener('submit', (e) => this.saveSettings(e));
        
        // Password toggle
        document.getElementById('togglePassword').addEventListener('click', () => this.togglePasswordVisibility());
        
        // Retry button
        document.getElementById('retryBtn').addEventListener('click', () => this.refreshPullRequests());
        
        // Modal overlay click
        document.getElementById('settingsModal').addEventListener('click', (e) => {
            if (e.target.id === 'settingsModal') {
                this.hideSettingsModal();
            }
        });
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.sync.get(['githubToken', 'refreshInterval']);
            this.apiToken = result.githubToken || null;
            this.refreshInterval = result.refreshInterval || 10;
            
            // Update form values
            if (this.apiToken) {
                document.getElementById('githubToken').value = this.apiToken;
            }
            document.getElementById('refreshInterval').value = this.refreshInterval;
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

    async saveSettings(event) {
        event.preventDefault();
        
        const token = document.getElementById('githubToken').value.trim();
        const interval = parseInt(document.getElementById('refreshInterval').value);
        
        if (!token) {
            this.showError('GitHub token is required');
            return;
        }
        
        try {
            // Validate token by making a test API call
            this.updateStatus('Validating token...', 'loading');
            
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
                    const repoFullName = item.repository_url.split('/').slice(-2).join('/');
                    
                    // Get PR details
                    const prResponse = await this.makeGitHubRequest(`/repos/${repoFullName}/pulls/${item.number}`);
                    
                    // Get reviews for this PR
                    const reviewsResponse = await this.makeGitHubRequest(`/repos/${repoFullName}/pulls/${item.number}/reviews`);
                    
                    // Get check runs (pipeline status)
                    let checkRuns = [];
                    try {
                        // We need to get the commit SHA to fetch check runs
                        const checksResponse = await this.makeGitHubRequest(
                            `/repos/${repoFullName}/commits/${prResponse.head.sha}/check-runs`,
                            { 'Accept': 'application/vnd.github.v3+json' }
                        );
                        checkRuns = checksResponse.check_runs || [];
                    } catch (error) {
                        console.error('Error fetching check runs:', error);
                        checkRuns = [];
                    }
                    
                    // Calculate approval status
                    const approvalStatus = this.calculateApprovalStatus(reviewsResponse);
                    
                    // Calculate pipeline status
                    const pipelineStatus = this.calculatePipelineStatus(checkRuns);
                    
                    return {
                        ...prResponse,
                        repository: {
                            name: repoFullName.split('/')[1],
                            full_name: repoFullName
                        },
                        reviews: reviewsResponse,
                        approvalStatus,
                        checkRuns,
                        pipelineStatus
                    };
                })
            );
            
            this.cache.prs = prs;
            this.cache.lastUpdated = new Date();
            
            // Save to storage
            await chrome.storage.local.set({
                cachedPRs: this.cache.prs,
                lastUpdated: this.cache.lastUpdated.toISOString()
            });
            
            this.renderPullRequests();
            this.updateStatus('Ready', 'success');
            
        } catch (error) {
            console.error('Error loading pull requests:', error);
            this.showError('Failed to load pull requests. Please check your connection and token.');
        }
    }
    
    calculateApprovalStatus(reviews) {
        if (!reviews || reviews.length === 0) {
            return {
                status: 'pending',
                approvals: 0,
                changes_requested: 0,
                commenters: 0
            };
        }
        
        // Group reviews by user, keeping only their latest review
        const latestReviewsByUser = {};
        reviews.forEach(review => {
            if (!latestReviewsByUser[review.user.login] || 
                new Date(review.submitted_at) > new Date(latestReviewsByUser[review.user.login].submitted_at)) {
                latestReviewsByUser[review.user.login] = review;
            }
        });
        
        const latestReviews = Object.values(latestReviewsByUser);
        
        // Count different types of reviews
        const counts = {
            APPROVED: 0,
            CHANGES_REQUESTED: 0,
            COMMENTED: 0
        };
        
        latestReviews.forEach(review => {
            if (counts[review.state]) {
                counts[review.state]++;
            }
        });
        
        // Determine overall status
        let status = 'pending';
        if (counts.CHANGES_REQUESTED > 0) {
            status = 'changes_requested';
        } else if (counts.APPROVED > 0) {
            status = 'approved';
        } else if (counts.COMMENTED > 0) {
            status = 'commented';
        }
        
        return {
            status,
            approvals: counts.APPROVED,
            changes_requested: counts.CHANGES_REQUESTED,
            commenters: counts.COMMENTED
        };
    }
    
    calculatePipelineStatus(checkRuns) {
        if (!checkRuns || checkRuns.length === 0) {
            return {
                status: 'none',
                total: 0,
                completed: 0,
                success: 0,
                failure: 0
            };
        }
        
        const counts = {
            total: checkRuns.length,
            completed: 0,
            success: 0,
            failure: 0,
            pending: 0
        };
        
        checkRuns.forEach(check => {
            if (check.status === 'completed') {
                counts.completed++;
                if (check.conclusion === 'success') {
                    counts.success++;
                } else if (['failure', 'timed_out', 'cancelled', 'action_required'].includes(check.conclusion)) {
                    counts.failure++;
                }
            } else {
                counts.pending++;
            }
        });
        
        // Determine overall status
        let status = 'none';
        if (counts.total > 0) {
            if (counts.failure > 0) {
                status = 'failure';
            } else if (counts.completed === counts.total && counts.success === counts.total) {
                status = 'success';
            } else if (counts.pending > 0) {
                status = 'pending';
            }
        }
        
        return {
            status,
            total: counts.total,
            completed: counts.completed,
            success: counts.success,
            failure: counts.failure
        };
    }

    async makeGitHubRequest(endpoint, additionalHeaders = {}) {
        const headers = {
            'Authorization': `token ${this.apiToken}`,
            'Accept': 'application/vnd.github.v3+json',
            ...additionalHeaders
        };
        
        const response = await fetch(`https://api.github.com${endpoint}`, { headers });
        
        if (!response.ok) {
            throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
        }
        
        return await response.json();
    }

    renderPullRequests() {
        const prList = document.getElementById('prList');
        const emptyState = document.getElementById('emptyState');
        const loadingState = document.getElementById('loadingState');
        const errorState = document.getElementById('errorState');
        
        // Hide all states
        emptyState.style.display = 'none';
        loadingState.style.display = 'none';
        errorState.style.display = 'none';
        
        if (this.cache.prs.length === 0) {
            emptyState.style.display = 'block';
            prList.style.display = 'none';
        } else {
            prList.style.display = 'block';
            prList.innerHTML = this.cache.prs.map(pr => this.createPRElement(pr)).join('');
            
            // Add click handlers
            prList.querySelectorAll('.pr-item').forEach((item, index) => {
                item.addEventListener('click', () => {
                    chrome.tabs.create({ url: this.cache.prs[index].html_url });
                });
            });
        }
        
        // Update stats
        document.getElementById('totalPRs').textContent = this.cache.prs.length;
        
        if (this.cache.lastUpdated) {
            document.getElementById('lastUpdated').textContent = 
                `Updated ${this.formatRelativeTime(this.cache.lastUpdated)}`;
        }
    }

    createPRElement(pr) {
        const labels = pr.labels.map(label => 
            `<span class="pr-label" style="background-color: #${label.color}20; color: #${label.color}">${label.name}</span>`
        ).join('');
        
        // Generate approval status indicator
        const approvalStatus = this.getApprovalStatusHTML(pr.approvalStatus);
        
        // Generate pipeline status indicator
        const pipelineStatus = this.getPipelineStatusHTML(pr.pipelineStatus);
        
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
                <div class="pr-status-row">
                    ${approvalStatus}
                    ${pipelineStatus}
                </div>
                ${labels ? `<div class="pr-labels">${labels}</div>` : ''}
            </div>
        `;
    }
    
    getApprovalStatusHTML(approvalStatus) {
        if (!approvalStatus) {
            return `
                <span class="status-badge approval-pending" title="No reviews yet">
                    <i class="fas fa-code-review"></i>
                    Pending review
                </span>
            `;
        }
        
        let icon, statusClass, text;
        
        switch (approvalStatus.status) {
            case 'approved':
                icon = 'fa-check-circle';
                statusClass = 'approval-approved';
                text = `Approved (${approvalStatus.approvals})`;
                break;
            case 'changes_requested':
                icon = 'fa-times-circle';
                statusClass = 'approval-changes';
                text = `Changes requested (${approvalStatus.changes_requested})`;
                break;
            case 'commented':
                icon = 'fa-comment';
                statusClass = 'approval-commented';
                text = `Commented (${approvalStatus.commenters})`;
                break;
            default:
                icon = 'fa-code-review';
                statusClass = 'approval-pending';
                text = 'Pending review';
        }
        
        return `
            <span class="status-badge ${statusClass}" title="${text}">
                <i class="fas ${icon}"></i>
                ${text}
            </span>
        `;
    }
    
    getPipelineStatusHTML(pipelineStatus) {
        if (!pipelineStatus || pipelineStatus.status === 'none') {
            return `
                <span class="status-badge pipeline-none" title="No CI checks">
                    <i class="fas fa-tasks"></i>
                    No CI
                </span>
            `;
        }
        
        let icon, statusClass, text;
        
        switch (pipelineStatus.status) {
            case 'success':
                icon = 'fa-check';
                statusClass = 'pipeline-success';
                text = `CI passing (${pipelineStatus.success}/${pipelineStatus.total})`;
                break;
            case 'failure':
                icon = 'fa-exclamation-triangle';
                statusClass = 'pipeline-failure';
                text = `CI failing (${pipelineStatus.failure} failed)`;
                break;
            case 'pending':
                icon = 'fa-sync-alt fa-spin';
                statusClass = 'pipeline-pending';
                text = `CI running (${pipelineStatus.completed}/${pipelineStatus.total})`;
                break;
            default:
                icon = 'fa-tasks';
                statusClass = 'pipeline-none';
                text = 'No CI';
        }
        
        return `
            <span class="status-badge ${statusClass}" title="${text}">
                <i class="fas ${icon}"></i>
                ${text}
            </span>
        `;
    }

    showLoading() {
        document.getElementById('loadingState').style.display = 'block';
        document.getElementById('emptyState').style.display = 'none';
        document.getElementById('errorState').style.display = 'none';
        document.getElementById('prList').style.display = 'none';
    }

    showError(message) {
        document.getElementById('errorState').style.display = 'block';
        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('emptyState').style.display = 'none';
        document.getElementById('prList').style.display = 'none';
        document.getElementById('errorMessage').textContent = message;
        this.updateStatus('Error', 'error');
    }

    showSettingsModal() {
        document.getElementById('settingsModal').style.display = 'flex';
    }

    hideSettingsModal() {
        document.getElementById('settingsModal').style.display = 'none';
    }

    togglePasswordVisibility() {
        const passwordInput = document.getElementById('githubToken');
        const toggleBtn = document.getElementById('togglePassword');
        const icon = toggleBtn.querySelector('i');
        
        if (passwordInput.type === 'password') {
            passwordInput.type = 'text';
            icon.className = 'fas fa-eye-slash';
        } else {
            passwordInput.type = 'password';
            icon.className = 'fas fa-eye';
        }
    }

    async refreshPullRequests() {
        await this.loadPullRequests();
    }

    updateStatus(text, type = 'success') {
        const statusText = document.getElementById('statusText');
        const statusIndicator = document.getElementById('statusIndicator');
        
        statusText.textContent = text;
        statusIndicator.className = `fas fa-circle status-indicator ${type}`;
    }

    updateUI() {
        // Update refresh button animation
        const refreshBtn = document.getElementById('refreshBtn');
        const icon = refreshBtn.querySelector('i');
        
        refreshBtn.addEventListener('click', () => {
            icon.style.animation = 'spin 1s linear';
            setTimeout(() => {
                icon.style.animation = '';
            }, 1000);
        });
    }

    formatRelativeTime(date) {
        const now = new Date();
        const diff = now - date;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);
        
        if (minutes < 1) return 'just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        return `${days}d ago`;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the tracker when the popup loads
document.addEventListener('DOMContentLoaded', () => {
    new GitHubPRTracker();
});

// Add CSS animation for refresh button
const style = document.createElement('style');
style.textContent = `
    @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }
`;
document.head.appendChild(style);

