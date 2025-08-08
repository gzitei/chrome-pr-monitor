// GitHub PR Approval Tracker - Popup Script

class GitHubPRTracker {
    constructor() {
        this.apiToken = null;
        this.refreshInterval = 10; // minutes
        this.cache = {
            prs: [],
            myPrs: [],
            lastUpdated: null,
            userInfo: null
        };
        this.filters = {
            author: [],
            authorMode: 'authors', // 'authors' or 'teams'
            repository: [],
            ciStatus: [],
            approval: [],
            draft: [],
            approvalCount: { operator: 'none', value: 0 },
            maxAge: { unit: 'none', value: 1 } // unit: 'none', 'days', 'weeks', 'months'
        };
        this.tempFilters = { // Temporary filters for modal state
            author: [],
            authorMode: 'authors',
            repository: [],
            ciStatus: [],
            approval: [],
            draft: [],
            approvalCount: { operator: 'none', value: 0 },
            maxAge: { unit: 'none', value: 1 }
        };
        this.sort = {
            by: 'created_at',
            order: 'asc'
        };
        this.teamMembers = [];
        this.teamMembersLastUpdated = null;
        this.teams = []; // Store actual teams user is part of
        this.teamsLastUpdated = null;
        this.teamMembershipCache = {}; // Cache team membership data
        
        this.init();
    }

    async init() {
        this.showLoading(); // Show loading state immediately
        await this.loadSettings();
        await this.loadFilters();
        await this.loadSortSettings();
        await this.loadCachedData();
        await this.loadTeamMembers(); // Load team members on init
        await this.loadTeams(); // Load teams on init
        this.setupEventListeners();
        this.updateUI();
        
        if (this.apiToken) {
            // Always show cached data first if available
            if (this.cache.prs.length > 0) {
                this.renderPullRequests();
                this.hideLoading();
                this.updateStatus('Showing cached data', 'success');
            }
            
            // Check if we need to refresh in background
            const shouldRefresh = this.shouldRefreshData();
            if (shouldRefresh || this.cache.prs.length === 0) {
                // If no cached data, show loading; otherwise fetch in background
                if (this.cache.prs.length === 0) {
                    await this.loadPullRequests();
                } else {
                    this.refreshDataInBackground();
                }
            }
        } else {
            this.hideLoading(); // Hide loading if settings modal is shown
            this.showSettingsModal();
        }
    }

    setupEventListeners() {
        // Header buttons
        document.getElementById('myPrsBtn').addEventListener('click', () => this.loadMyPullRequests());
        document.getElementById('refreshBtn').addEventListener('click', () => this.refreshPullRequests());
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettingsModal());
        document.getElementById('filterBtn').addEventListener('click', () => this.showFilterModal());
        document.getElementById('sortBtn').addEventListener('click', () => this.showSortModal());
        
        // Settings modal
        document.getElementById('closeSettingsBtn').addEventListener('click', () => this.hideSettingsModal());
        document.getElementById('cancelSettingsBtn').addEventListener('click', () => this.hideSettingsModal());
        document.getElementById('settingsForm').addEventListener('submit', (e) => this.saveSettings(e));
        this.setupSortDropdown('refreshInterval');
        
        // Filter modal
        document.getElementById('closeFilterBtn').addEventListener('click', () => this.hideFilterModal());
        document.getElementById('clearFilterBtn').addEventListener('click', () => this.clearFilters());
        document.getElementById('applyFilterBtn').addEventListener('click', () => this.applyFilters());

        // Approval count filter event listeners
        this.setupApprovalCountTabEventListeners();
        document.getElementById('approvalCountValue').addEventListener('input', () => this.updateFilterPreview());
        
        // Sort modal
        document.getElementById('closeSortBtn').addEventListener('click', () => this.hideSortModal());
        document.getElementById('cancelSortBtn').addEventListener('click', () => this.hideSortModal());
        document.getElementById('applySortBtn').addEventListener('click', () => this.applySort());
        
        // Setup custom dropdown toggles
        this.setupCustomDropdowns();
        
        // Setup filter checkbox change events
        this.setupFilterCheckboxes();
        
        // Setup select/deselect all buttons
        this.setupBulkSelectionButtons();
        
        // Password toggle
        document.getElementById('togglePassword').addEventListener('click', () => this.togglePasswordVisibility());
        
        // Retry button
        document.getElementById('retryBtn').addEventListener('click', () => this.refreshPullRequests());
        
        // Modal overlay clicks
        document.getElementById('settingsModal').addEventListener('click', (e) => {
            if (e.target.id === 'settingsModal') {
                this.hideSettingsModal();
            }
        });
        
        document.getElementById('filterModal').addEventListener('click', (e) => {
            if (e.target.id === 'filterModal') {
                this.hideFilterModal();
            }
        });
        
        document.getElementById('sortModal').addEventListener('click', (e) => {
            if (e.target.id === 'sortModal') {
                this.hideSortModal();
            }
        });

        // My PRs modal
        document.getElementById('closeMyPrsBtn').addEventListener('click', () => this.hideMyPrsModal());
        document.getElementById('closeMyPrsFooterBtn').addEventListener('click', () => this.hideMyPrsModal());
        document.getElementById('myPrsModal').addEventListener('click', (e) => {
            if (e.target.id === 'myPrsModal') {
                this.hideMyPrsModal();
            }
        });
        
        // Setup search functionality for author and repository dropdowns
        this.setupDropdownSearch();

        // Setup mode tabs for author/team filtering
        this.setupModeTabEventListeners();

        // Setup sort dropdowns
        this.setupSortDropdowns();

        // Setup max age tabs
        this.setupMaxAgeTabEventListeners();
    }

    setMaxAgeTabValues(maxAge) {
        const { unit, value } = maxAge;
        
        // Set the tab selection
        this.setMaxAgeUnit(unit);
        
        // Set the input value
        document.getElementById('maxAgeValue').value = value || 1;
    }

    setupApprovalCountTabEventListeners() {
        const noneTab = document.getElementById('noneTab');
        const equalsTab = document.getElementById('equalsTab');
        const greaterThanTab = document.getElementById('greaterThanTab');
        const lessThanTab = document.getElementById('lessThanTab');
        
        noneTab.addEventListener('click', () => {
            this.setApprovalCountOperator('none');
        });
        
        equalsTab.addEventListener('click', () => {
            this.setApprovalCountOperator('equals');
        });
        
        greaterThanTab.addEventListener('click', () => {
            this.setApprovalCountOperator('greaterThan');
        });
        
        lessThanTab.addEventListener('click', () => {
            this.setApprovalCountOperator('lessThan');
        });
    }
    
    setApprovalCountOperator(mode) {
        this.tempFilters.approvalCount.operator = mode;
        
        // Update tab appearance
        const noneTab = document.getElementById('noneTab');
        const equalsTab = document.getElementById('equalsTab');
        const greaterThanTab = document.getElementById('greaterThanTab');
        const lessThanTab = document.getElementById('lessThanTab');
        const approvalCountValue = document.getElementById('approvalCountValue');
        
        // Remove active class from all tabs
        [noneTab, equalsTab, greaterThanTab, lessThanTab].forEach(tab => {
            tab.classList.remove('active');
        });
        
        // Add active class to selected tab
        switch(mode) {
            case 'none':
                noneTab.classList.add('active');
                approvalCountValue.style.display = 'none';
                break;
            case 'equals':
                equalsTab.classList.add('active');
                approvalCountValue.style.display = 'block';
                break;
            case 'greaterThan':
                greaterThanTab.classList.add('active');
                approvalCountValue.style.display = 'block';
                break;
            case 'lessThan':
                lessThanTab.classList.add('active');
                approvalCountValue.style.display = 'block';
                break;
        }
        
        this.updateFilterPreview();
    }
    
    setupCustomDropdowns() {
        const dropdowns = ['author', 'repo', 'ciStatus', 'approval', 'draft'];
        
        dropdowns.forEach(id => {
            const toggle = document.querySelector(`#${id}Dropdown .dropdown-toggle`);
            const menu = document.querySelector(`#${id}Dropdown .dropdown-menu`);
            
            toggle.addEventListener('click', () => {
                // Close all other dropdowns
                dropdowns.forEach(otherId => {
                    if (otherId !== id) {
                        document.querySelector(`#${otherId}Dropdown .dropdown-menu`).classList.remove('show');
                        document.querySelector(`#${otherId}Dropdown .dropdown-toggle`).classList.remove('active');
                    }
                });
                
                // Toggle this dropdown
                menu.classList.toggle('show');
                toggle.classList.toggle('active');
            });
            
            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                if (!document.querySelector(`#${id}Dropdown`).contains(e.target)) {
                    menu.classList.remove('show');
                    toggle.classList.remove('active');
                }
            });
        });
    }
    
    setupFilterCheckboxes() {
        const optionsContainers = ['authorOptions', 'repoOptions', 'ciStatusOptions', 'approvalOptions', 'draftOptions'];
        
        optionsContainers.forEach(containerId => {
            const container = document.getElementById(containerId);
            
            // Delegate event listener to the container
            container.addEventListener('change', (e) => {
                if (e.target.type === 'checkbox') {
                    this.updateFilterPreview();
                }
            });
        });
    }

    convertMaxAgeToDays(maxAge) {        if (maxAge.unit === 'none') return null;
        
        const { unit, value } = maxAge;
        switch (unit) {
            case 'days':
                return value;
            case 'weeks':
                return value * 7;
            case 'months':
                return value * 30; // Approximate
            default:
                return null;
        }
    }
    
    setupBulkSelectionButtons() {
        const dropdowns = ['author', 'repo', 'ciStatus', 'approval', 'draft'];
        
        dropdowns.forEach(id => {
            const dropdown = document.querySelector(`#${id}Dropdown`);
            const selectAll = dropdown.querySelector('.select-all');
            const deselectAll = dropdown.querySelector('.deselect-all');
            const optionsContainer = document.getElementById(`${id}Options`);
            
            selectAll.addEventListener('click', () => {
                const checkboxes = optionsContainer.querySelectorAll('input[type="checkbox"]');
                checkboxes.forEach(checkbox => {
                    checkbox.checked = true;
                });
                this.updateFilterPreview();
            });
            
            deselectAll.addEventListener('click', () => {
                const checkboxes = optionsContainer.querySelectorAll('input[type="checkbox"]');
                checkboxes.forEach(checkbox => {
                    checkbox.checked = false;
                });
                this.updateFilterPreview();
            });
        });
    }
    
    setupModeTabEventListeners() {
        const authorsTab = document.getElementById('authorsTab');
        const teamsTab = document.getElementById('teamsTab');
        
        authorsTab.addEventListener('click', () => {
            this.setAuthorMode('authors');
        });
        
        teamsTab.addEventListener('click', () => {
            this.setAuthorMode('teams');
        });
    }
    
    setAuthorMode(mode) {
        this.tempFilters.authorMode = mode;
        
        // Update tab appearance
        const authorsTab = document.getElementById('authorsTab');
        const teamsTab = document.getElementById('teamsTab');
        
        if (mode === 'authors') {
            authorsTab.classList.add('active');
            teamsTab.classList.remove('active');
        } else {
            authorsTab.classList.remove('active');
            teamsTab.classList.add('active');
        }
        
        // Only clear current temporary selections if we don't have existing selections for this mode
        // This preserves user's current filter selections during modal session
        if (!this.tempFilters.author || this.tempFilters.author.length === 0) {
            this.tempFilters.author = [];
        }
        this.populateAuthorOptions();
        this.updateFilterPreview();
    }
    
    populateAuthorOptions() {
        const authorOptions = document.getElementById('authorOptions');
        const label = document.querySelector('#authorDropdown .dropdown-label');
        const searchInput = document.querySelector('#authorDropdown .search-input');
        
        if (this.tempFilters.authorMode === 'authors') {
            // Show individual authors
            const authors = new Set(this.teamMembers);
            if (this.cache.prs) {
                this.cache.prs.forEach(pr => {
                    authors.add(pr.user.login);
                });
            }
            
            this.populateCheckboxOptions(authorOptions, authors, this.tempFilters.author);
            label.textContent = this.tempFilters.author.length === 0 ? 'Select Authors' : 
                               this.tempFilters.author.length === 1 ? this.tempFilters.author[0] : 
                               `${this.tempFilters.author.length} selected`;
            searchInput.placeholder = 'Search authors...';
        } else {
            // Show actual teams the user is part of
            const teamNames = new Set(this.teams.map(team => team.displayName));
            
            this.populateCheckboxOptions(authorOptions, teamNames, this.tempFilters.author);
            label.textContent = this.tempFilters.author.length === 0 ? 'Select Teams' : 
                               this.tempFilters.author.length === 1 ? this.tempFilters.author[0] : 
                               `${this.tempFilters.author.length} selected`;
            searchInput.placeholder = 'Search teams...';
        }
    }

    setupDropdownSearch() {
        const searchContainers = ['author', 'repo'];
        
        searchContainers.forEach(id => {
            const searchInput = document.querySelector(`#${id}Dropdown .search-input`);
            const options = document.querySelectorAll(`#${id}Options .dropdown-option`);
            
            searchInput.addEventListener('input', () => {
                const searchTerm = searchInput.value.toLowerCase();
                
                options.forEach(option => {
                    const text = option.textContent.toLowerCase();
                    if (text.includes(searchTerm)) {
                        option.style.display = '';
                    } else {
                        option.style.display = 'none';
                    }
                });
            });
        });
    }

    setupSortDropdowns() {
        this.setupSortDropdown('sortBy');
        this.setupSortDropdown('sortOrder');
    }

    setupSortDropdown(id) {
        const dropdown = document.getElementById(`${id}Dropdown`);
        const toggle = dropdown.querySelector('.dropdown-toggle');
        const menu = dropdown.querySelector('.dropdown-menu');
        const options = dropdown.querySelectorAll('.dropdown-option');
        const label = dropdown.querySelector('.dropdown-label');

        toggle.addEventListener('click', () => {
            // Close other sort dropdown
            const otherId = id === 'sortBy' ? 'sortOrder' : 'sortBy';
            if (document.getElementById(`${otherId}Dropdown`)) {
                document.getElementById(`${otherId}Dropdown`).querySelector('.dropdown-menu').classList.remove('show');
                document.getElementById(`${otherId}Dropdown`).querySelector('.dropdown-toggle').classList.remove('active');
            }

            menu.classList.toggle('show');
            toggle.classList.toggle('active');
        });

        options.forEach(option => {
            option.addEventListener('click', () => {
                const selectedValue = option.getAttribute('data-value');
                const selectedText = option.textContent;

                // Update the hidden input and the label
                label.textContent = selectedText;
                label.setAttribute('data-value', selectedValue);

                // Remove 'selected' class from all options and add to the clicked one
                options.forEach(opt => opt.classList.remove('selected'));
                option.classList.add('selected');

                // Close the dropdown
                menu.classList.remove('show');
                toggle.classList.remove('active');
            });
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target)) {
                menu.classList.remove('show');
                toggle.classList.remove('active');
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
            this.setSortDropdownValue('refreshInterval', this.refreshInterval);
        } catch (error) {
            console.error('Error loading settings:', error);
        }
    }

    async loadFilters() {
        try {
            const result = await chrome.storage.sync.get(['filters']);
            if (result.filters) {
                this.filters = { ...this.filters, ...result.filters };
            }
        } catch (error) {
            console.error('Error loading filters:', error);
        }
    }

    async loadSortSettings() {
        try {
            const result = await chrome.storage.sync.get(['sort']);
            if (result.sort) {
                this.sort = result.sort;
            }
        } catch (error) {
            console.error('Error loading sort settings:', error);
        }
    }

    async loadCachedData() {
        try {
            const result = await chrome.storage.local.get([
                'cachedPRs', 
                'lastUpdated', 
                'userInfo', 
                'cachedTeamMembers', 
                'teamMembersLastUpdated',
                'cachedTeams',
                'teamsLastUpdated',
                'teamMembershipCache'
            ]);
            
            // Validate and load cached data with proper error handling
            this.cache.prs = Array.isArray(result.cachedPRs) ? result.cachedPRs : [];
            this.cache.lastUpdated = result.lastUpdated ? new Date(result.lastUpdated) : null;
            this.cache.userInfo = result.userInfo || null;
            this.teamMembers = Array.isArray(result.cachedTeamMembers) ? result.cachedTeamMembers : [];
            this.teamMembersLastUpdated = result.teamMembersLastUpdated ? new Date(result.teamMembersLastUpdated) : null;
            this.teams = Array.isArray(result.cachedTeams) ? result.cachedTeams : [];
            this.teamsLastUpdated = result.teamsLastUpdated ? new Date(result.teamsLastUpdated) : null;
            this.teamMembershipCache = result.teamMembershipCache || {};
        } catch (error) {
            console.error('Error loading cached data:', error);
            // Reset to defaults on cache load failure
            this.cache.prs = [];
            this.cache.lastUpdated = null;
            this.cache.userInfo = null;
            this.teamMembers = [];
            this.teamMembersLastUpdated = null;
            this.teams = [];
            this.teamsLastUpdated = null;
            this.teamMembershipCache = {};
        }
    }

    shouldRefreshData() {
        if (!this.cache.lastUpdated) return true;
        
        const now = new Date();
        const diffMinutes = (now - this.cache.lastUpdated) / (1000 * 60);
        return diffMinutes >= this.refreshInterval;
    }

    shouldRefreshTeamMembers() {
        if (!this.teamMembersLastUpdated) return true;
        
        const now = new Date();
        const diffMinutes = (now - this.teamMembersLastUpdated) / (1000 * 60);
        // Refresh team members less frequently (every 6 intervals)
        return diffMinutes >= (this.refreshInterval * 6);
    }

    shouldRefreshTeams() {
        if (!this.teamsLastUpdated) return true;
        
        const now = new Date();
        const diffMinutes = (now - this.teamsLastUpdated) / (1000 * 60);
        // Refresh teams less frequently (every 6 intervals)
        return diffMinutes >= (this.refreshInterval * 6);
    }

    async saveSettings(event) {
        event.preventDefault();
        
        const token = document.getElementById('githubToken').value.trim();
        const interval = parseInt(document.querySelector('#refreshIntervalDropdown .dropdown-label').getAttribute('data-value'));
        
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
            
            // Load team members and pull requests
            await this.loadTeamMembers();
            await this.loadTeams();
            await this.loadPullRequests();
            
        } catch (error) {
            console.error('Error saving settings:', error);
            this.showError('Failed to validate GitHub token. Please check your token and try again.');
        }
    }

    async refreshDataInBackground() {
        try {
            // Show subtle loading indicator for background refresh
            this.showBackgroundRefreshIndicator();
            
            // Get user info if not cached
            if (!this.cache.userInfo) {
                const userResponse = await this.makeGitHubRequest('/user');
                this.cache.userInfo = userResponse;
            }

            // Fetch team members in background if needed
            if (this.shouldRefreshTeamMembers()) {
                await this.loadTeamMembers();
            }
            if (this.shouldRefreshTeams()) {
                await this.loadTeams();
            }

            // Fetch fresh PR data
            await this.fetchPullRequestsData();
            
            // Update UI with fresh data
            this.renderPullRequests();
            this.hideBackgroundRefreshIndicator();
            this.updateStatus('Data refreshed', 'success');
            
        } catch (error) {
            console.error('Background refresh failed:', error);
            this.hideBackgroundRefreshIndicator();
            this.updateStatus('Refresh failed', 'error');
        }
    }

    async expandTeamsToMembers(teams) {
        const allMembers = new Set();
        
        for (const teamName of teams) {
            try {
                // Get team members from cache
                const members = this.teamMembershipCache[teamName] || [];
                members.forEach(member => allMembers.add(member));
                
                // If no cached data, try to refresh team data
                if (members.length === 0) {
                    console.warn(`No cached members found for team ${teamName}, trying to refresh...`);
                    await this.loadTeams();
                    const refreshedMembers = this.teamMembershipCache[teamName] || [];
                    refreshedMembers.forEach(member => allMembers.add(member));
                }
            } catch (error) {
                console.error(`Error expanding team ${teamName}:`, error);
            }
        }
        
        return Array.from(allMembers);
    }

    async fetchPullRequestsData() {
        // Get user info if not cached
        if (!this.cache.userInfo) {
            const userResponse = await this.makeGitHubRequest('/user');
            this.cache.userInfo = userResponse;
        }

        // Search for PRs
        let searchPromises = [];
        const commonQueryPart = `type:pr state:open archived:false -reviewed-by:${this.cache.userInfo.login}`;

        if (this.filters.author && this.filters.author.length > 0) {
            if (this.filters.authorMode === 'teams') {
                // For team filtering, we need to expand teams to their members
                const teamMembers = await this.expandTeamsToMembers(this.filters.author);
                teamMembers.forEach(author => {
                    const searchQuery = `author:${author} ${commonQueryPart}`;
                    searchPromises.push(this.makeGitHubRequest(`/search/issues?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc`));
                });
            } else {
                // For author filtering, use authors directly
                this.filters.author.forEach(author => {
                    const searchQuery = `author:${author} ${commonQueryPart}`;
                    searchPromises.push(this.makeGitHubRequest(`/search/issues?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc`));
                });
            }
        } else {
            const searchQuery = `review-requested:${this.cache.userInfo.login} ${commonQueryPart}`;
            searchPromises.push(this.makeGitHubRequest(`/search/issues?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc`));
        }

        const searchResponses = await Promise.all(searchPromises);
        
        const allItems = searchResponses.flatMap(response => response.items);
        
        // Remove duplicates by ID
        const uniqueItems = Array.from(new Map(allItems.map(item => [item.id, item])).values());
        
        const searchResponse = { items: uniqueItems };
        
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
        
        // Save to storage with error handling
        try {
            await chrome.storage.local.set({
                cachedPRs: this.cache.prs,
                lastUpdated: this.cache.lastUpdated.toISOString(),
                userInfo: this.cache.userInfo
            });
        } catch (storageError) {
            console.error('Error saving PR cache to storage:', storageError);
        }
    }
    async loadPullRequests() {
        if (!this.apiToken) {
            this.showError('GitHub token not configured');
            return;
        }
        
        try {
            this.updateStatus('Loading pull requests...', 'loading');
            
            // Fetch team members if needed
            await this.loadTeamMembers();
            await this.loadTeams();

            // Fetch PR data
            await this.fetchPullRequestsData();
            
            this.renderPullRequests();
            this.updateStatus('Ready', 'success');
            
        } catch (error) {
            console.error('Error loading pull requests:', error);
            this.showError('Failed to load pull requests. Please check your connection and token.');
        } finally {
            this.hideLoading(); // Ensure loading is hidden after PRs are loaded or on error
        }
    }

    async loadMyPullRequests() {
        if (!this.apiToken) {
            this.showError('GitHub token not configured');
            return;
        }

        // Show modal first
        this.showMyPrsModal();
        
        // If we have cached My PRs data, show it first
        if (this.cache.myPrs && this.cache.myPrs.length > 0) {
            this.renderMyPullRequestsModal();
            this.hideMyPrsLoading();
        } else {
            // Show loading state if no cached data
            this.showMyPrsLoading();
        }
        
        try {
            this.updateStatus('Loading your pull requests...', 'loading');
            
            // Get user info if not cached
            if (!this.cache.userInfo) {
                const userResponse = await this.makeGitHubRequest('/user');
                this.cache.userInfo = userResponse;
            }

            const searchQuery = `type:pr state:open author:${this.cache.userInfo.login}`;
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
            
            this.cache.myPrs = prs;
            this.renderMyPullRequestsModal();
            this.hideMyPrsLoading();
            this.updateStatus('Ready', 'success');
            
        } catch (error) {
            console.error('Error loading your pull requests:', error);
            this.hideMyPrsLoading();
            this.showError('Failed to load your pull requests. Please check your connection and token.');
        }
    }

    showMyPrsModal() {
        document.getElementById('myPrsModal').style.display = 'flex';
    }

    hideMyPrsModal() {
        document.getElementById('myPrsModal').style.display = 'none';
    }

    showMyPrsLoading() {
        document.getElementById('myPrsLoadingState').style.display = 'block';
        document.getElementById('myPrsList').style.display = 'none';
    }

    hideMyPrsLoading() {
        document.getElementById('myPrsLoadingState').style.display = 'none';
        document.getElementById('myPrsList').style.display = 'block';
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
            if (typeof counts[review.state] !== 'undefined') {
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

    async makeGitHubRequestWithPagination(endpoint, additionalHeaders = {}) {
        let allResults = [];
        let url = `https://api.github.com${endpoint}`;

        while (url) {
            const headers = {
                'Authorization': `token ${this.apiToken}`,
                'Accept': 'application/vnd.github.v3+json',
                ...additionalHeaders
            };

            const response = await fetch(url, { headers });

            if (!response.ok) {
                throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
            }

            const results = await response.json();
            allResults = allResults.concat(results);

            const linkHeader = response.headers.get('Link');
            const nextLink = linkHeader ? linkHeader.split(',').find(s => s.includes('rel="next"')) : null;
            url = nextLink ? nextLink.match(/<(.*)>/)[1] : null;
        }

        return allResults;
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
            // Apply filters to get the filtered list of PRs
            const filteredPRs = this.getFilteredPRs();
            
            // Apply sorting to the filtered list of PRs
            const sortedPRs = this.getSortedPRs(filteredPRs);
            
            if (sortedPRs.length === 0) {
                // Show empty state for filtered results
                emptyState.style.display = 'block';
                prList.style.display = 'none';
                document.querySelector('#emptyState h3').textContent = 'No matching pull requests';
                document.querySelector('#emptyState p').textContent = 'No pull requests match your current filters.';
            } else {
                prList.style.display = 'block';
                prList.innerHTML = sortedPRs.map(pr => this.createPRElement(pr)).join('');
                
                // Add click handlers
                prList.querySelectorAll('.pr-item').forEach((item, index) => {
                    item.addEventListener('click', () => {
                        chrome.tabs.create({ url: sortedPRs[index].html_url });
                    });
                });
                
                // Update display if filters are active
                const hasActiveFilters = Object.values(this.filters).some(arr => arr.length > 0);
                const totalPRsSpan = document.getElementById('totalPRs');
                if (hasActiveFilters) {
                    totalPRsSpan.textContent = `${filteredPRs.length}/${this.cache.prs.length}`;
                } else {
                    totalPRsSpan.textContent = filteredPRs.length;
                }
            }
        }
        
        // Update last updated time
        if (this.cache.lastUpdated) {
            const lastUpdatedElement = document.getElementById('lastUpdated');
            const timeText = `Updated ${this.formatRelativeTime(this.cache.lastUpdated)}`;
            lastUpdatedElement.textContent = timeText;
            
            // Add age indicator if data is stale
            const now = new Date();
            const diffMinutes = (now - this.cache.lastUpdated) / (1000 * 60);
            if (diffMinutes >= this.refreshInterval) {
                lastUpdatedElement.style.color = '#f59e0b'; // amber color for stale data
                lastUpdatedElement.title = 'Data may be outdated';
            } else {
                lastUpdatedElement.style.color = ''; // reset color
                lastUpdatedElement.title = '';
            }
        }

        this.hideLoading(); // Hide loading after rendering
    }

    renderMyPullRequestsModal() {
        const prList = document.getElementById('myPrsList');
        
        if (this.cache.myPrs.length === 0) {
            prList.innerHTML = '<div class="empty-state"><h3>No open PRs</h3><p>You have no open pull requests.</p></div>';
            prList.style.display = 'block'; // Ensure the list container is visible for the empty state
        } else {
            prList.innerHTML = this.cache.myPrs.map(pr => this.createPRElement(pr)).join('');
            
            // Add click handlers
            prList.querySelectorAll('.pr-item').forEach((item, index) => {
                item.addEventListener('click', () => {
                    chrome.tabs.create({ url: this.cache.myPrs[index].html_url });
                });
            });
        }
    }

    setupMaxAgeTabEventListeners() {
        const noneTab = document.getElementById('maxAgeNoneTab');
        const daysTab = document.getElementById('maxAgeDaysTab');
        const weeksTab = document.getElementById('maxAgeWeeksTab');
        const monthsTab = document.getElementById('maxAgeMonthsTab');
        
        noneTab.addEventListener('click', () => {
            this.setMaxAgeUnit('none');
        });
        
        daysTab.addEventListener('click', () => {
            this.setMaxAgeUnit('days');
        });
        
        weeksTab.addEventListener('click', () => {
            this.setMaxAgeUnit('weeks');
        });
        
        monthsTab.addEventListener('click', () => {
            this.setMaxAgeUnit('months');
        });

        // Add input change listener
        document.getElementById('maxAgeValue').addEventListener('input', () => {
            this.tempFilters.maxAge.value = parseInt(document.getElementById('maxAgeValue').value) || 1;
            this.updateFilterPreview();
        });
    }

    setMaxAgeUnit(unit) {
        this.tempFilters.maxAge.unit = unit;
        
        // Update tab appearance
        const noneTab = document.getElementById('maxAgeNoneTab');
        const daysTab = document.getElementById('maxAgeDaysTab');
        const weeksTab = document.getElementById('maxAgeWeeksTab');
        const monthsTab = document.getElementById('maxAgeMonthsTab');
        const maxAgeValue = document.getElementById('maxAgeValue');
        
        // Remove active class from all tabs
        [noneTab, daysTab, weeksTab, monthsTab].forEach(tab => {
            tab.classList.remove('active');
        });
        
        // Add active class to selected tab
        switch(unit) {
            case 'none':
                noneTab.classList.add('active');
                maxAgeValue.style.display = 'none';
                break;
            case 'days':
                daysTab.classList.add('active');
                maxAgeValue.style.display = 'block';
                break;
            case 'weeks':
                weeksTab.classList.add('active');
                maxAgeValue.style.display = 'block';
                break;
            case 'months':
                monthsTab.classList.add('active');
                maxAgeValue.style.display = 'block';
                break;
        }
        
        this.updateFilterPreview();
    }

    createPRElement(pr) {
        const labels = pr.labels.map(label =>
            `<span class="pr-label" style="background-color: #${label.color}20; color: #${label.color}">${label.name}</span>`
        ).join('');

        // Generate approval status indicator
        const approvalStatus = this.getApprovalStatusHTML(pr.approvalStatus);

        // Generate pipeline status indicator
        const pipelineStatus = this.getPipelineStatusHTML(pr.pipelineStatus);

        // Generate approval counter
        const approvalCounter = this.getApprovalCounterHTML(pr.approvalStatus);

        // Generate draft badge
        const draftBadge = pr.draft ? `<span class="status-badge draft-badge"><i class="fas fa-file-alt"></i> Draft</span>` : '';

        return `
            <div class="pr-item${pr.draft ? ' draft' : ''}">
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
                    <span class="status-badge time-lapsed" title="Time since last commit">
                        <i class="fas fa-history"></i>last commit 
                        ${this.formatRelativeTime(new Date(pr.updated_at))}
                    </span>
                    <span class="pr-time">
                        <i class="fas fa-clock"></i>
                        ${this.formatRelativeTime(new Date(pr.created_at))}
                    </span>
                </div>
                <div class="pr-badges-row">
                    ${approvalStatus}
                    ${pipelineStatus}
                    ${draftBadge}
                </div>
                <div class="pr-stats-row">
                    <span class="stat-item" title="${pr.approvalStatus.approvals} approvals">
                        <i class="fas fa-thumbs-up"></i>
                        ${pr.approvalStatus.approvals}
                    </span>
                    <span class="stat-item" title="Lines changed">
                        <i class="fas fa-exchange-alt"></i>
                        ${pr.additions + pr.deletions}
                    </span>
                    <span class="stat-item" title="Commits">
                        <i class="fas fa-code-commit"></i>
                        ${pr.commits}
                    </span>
                    <span class="stat-item" title="Interactions (comments)">
                        <i class="fas fa-comments"></i>
                        ${pr.comments}
                    </span>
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

    getApprovalCounterHTML(approvalStatus) {
        if (!approvalStatus || approvalStatus.approvals === 0) {
            return '';
        }

        return `
            <span class="status-badge approval-counter" title="${approvalStatus.approvals} approvals">
                <i class="fas fa-thumbs-up"></i>
                ${approvalStatus.approvals}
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

    async loadTeamMembers() {
        if (!this.apiToken) return;

        if (!this.shouldRefreshTeamMembers() && this.teamMembers.length > 0) {
            return; // Use cached data if fresh
        }

        try {
            const teams = await this.makeGitHubRequestWithPagination('/user/teams');
            const teamMemberPromises = teams.map(team => 
                this.makeGitHubRequestWithPagination(`/orgs/${team.organization.login}/teams/${team.slug}/members`)
            );
            const teamMembers = await Promise.all(teamMemberPromises);
            
            const allMembers = new Set();
            teamMembers.forEach(members => {
                members.forEach(member => allMembers.add(member.login));
            });

            this.teamMembers = [...allMembers].sort();
            this.teamMembersLastUpdated = new Date();

            // Save to cache with error handling
            try {
                await chrome.storage.local.set({
                    cachedTeamMembers: this.teamMembers,
                    teamMembersLastUpdated: this.teamMembersLastUpdated.toISOString()
                });
            } catch (storageError) {
                console.error('Error saving team members to cache:', storageError);
            }

        } catch (error) {
            console.error('Error loading team members:', error);
            // Don't clear existing cache on error, just log it
            if (this.teamMembers.length === 0) {
                this.teamMembers = [];
            }
        }
    }

    async loadTeams() {
        if (!this.apiToken) return;

        if (!this.shouldRefreshTeams() && this.teams.length > 0) {
            return; // Use cached data if fresh
        }

        try {
            const teams = await this.makeGitHubRequestWithPagination('/user/teams');
            
            // Store team information with organization context
            this.teams = teams.map(team => ({
                id: team.id,
                name: team.name,
                slug: team.slug,
                organization: team.organization.login,
                displayName: `${team.organization.login}/${team.name}`,
                description: team.description || ''
            }));
            
            this.teamsLastUpdated = new Date();

            // Load team membership data for each team
            for (const team of this.teams) {
                try {
                    const members = await this.makeGitHubRequestWithPagination(
                        `/orgs/${team.organization}/teams/${team.slug}/members`
                    );
                    this.teamMembershipCache[team.displayName] = members.map(member => member.login);
                } catch (error) {
                    console.error(`Error loading members for team ${team.displayName}:`, error);
                    this.teamMembershipCache[team.displayName] = [];
                }
            }

            // Save to cache with error handling
            try {
                await chrome.storage.local.set({
                    cachedTeams: this.teams,
                    teamsLastUpdated: this.teamsLastUpdated.toISOString(),
                    teamMembershipCache: this.teamMembershipCache
                });
            } catch (storageError) {
                console.error('Error saving teams to cache:', storageError);
            }

        } catch (error) {
            console.error('Error loading teams:', error);
            // Don't clear existing cache on error, just log it
            if (this.teams.length === 0) {
                this.teams = [];
                this.teamMembershipCache = {};
            }
        }
    }

    showLoading() {
        document.getElementById('loadingState').style.display = 'block';
        document.getElementById('emptyState').style.display = 'none';
        document.getElementById('errorState').style.display = 'none';
        document.getElementById('prList').style.display = 'none';
    }

    hideLoading() {
        document.getElementById('loadingState').style.display = 'none';
    }

    showBackgroundRefreshIndicator() {
        // Add a subtle indicator that data is being refreshed in background
        const refreshBtn = document.getElementById('refreshBtn');
        const icon = refreshBtn.querySelector('i');
        
        // Add spinning animation to refresh button
        icon.style.animation = 'spin 2s linear infinite';
        
        // Update status to show background refresh
        this.updateStatus('Refreshing...', 'loading');
    }

    hideBackgroundRefreshIndicator() {
        const refreshBtn = document.getElementById('refreshBtn');
        const icon = refreshBtn.querySelector('i');
        
        // Remove spinning animation
        icon.style.animation = '';
        
        // Add brief completion animation
        icon.style.animation = 'spin 0.5s linear';
        setTimeout(() => {
            icon.style.animation = '';
        }, 500);
    }

    showError(message) {
        document.getElementById('errorState').style.display = 'block';
        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('emptyState').style.display = 'none';
        document.getElementById('prList').style.display = 'none';
        document.getElementById('errorMessage').textContent = message;
        this.updateStatus('Error', 'error');
        this.hideLoading(); // Hide loading on error
    }

    showSettingsModal() {
        document.getElementById('settingsModal').style.display = 'flex';
    }

    hideSettingsModal() {
        document.getElementById('settingsModal').style.display = 'none';
    }

    showSortModal() {
        // Set current sort values in the modal
        this.setSortDropdownValue('sortBy', this.sort.by);
        this.setSortDropdownValue('sortOrder', this.sort.order);
        document.getElementById('sortModal').style.display = 'flex';
    }

    setSortDropdownValue(id, value) {
        const dropdown = document.getElementById(`${id}Dropdown`);
        const label = dropdown.querySelector('.dropdown-label');
        const options = dropdown.querySelectorAll('.dropdown-option');

        const selectedOption = Array.from(options).find(opt => opt.getAttribute('data-value') === value);

        if (selectedOption) {
            label.textContent = selectedOption.textContent;
            label.setAttribute('data-value', value);
            options.forEach(opt => opt.classList.remove('selected'));
            selectedOption.classList.add('selected');
        } else {
            // Reset to default if value not found
            const defaultText = label.getAttribute('data-default');
            label.textContent = defaultText;
            label.removeAttribute('data-value');
            options.forEach(opt => opt.classList.remove('selected'));
        }
    }

    hideSortModal() {
        document.getElementById('sortModal').style.display = 'none';
    }

    applySort() {
        const sortBy = document.querySelector('#sortByDropdown .dropdown-label').getAttribute('data-value');
        const sortOrder = document.querySelector('#sortOrderDropdown .dropdown-label').getAttribute('data-value');

        if (!sortBy || !sortOrder) {
            // Handle case where a value might not be selected
            console.warn('Sort field or order not selected.');
            return;
        }

        this.sort = { by: sortBy, order: sortOrder };

        // Save sort settings to storage
        try {
            chrome.storage.sync.set({ sort: this.sort });
        } catch (error) {
            console.error('Error saving sort settings:', error);
        }

        this.hideSortModal();
        this.renderPullRequests();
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
        if (this.cache.prs.length > 0) {
            // If we have cached data, do background refresh
            this.refreshDataInBackground();
        } else {
            // If no cached data, do full refresh
            await this.loadPullRequests();
        }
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
    
    // Filter Modal Methods
    async showFilterModal() {
        // Ensure team members and teams are loaded before showing the filter modal
        if (this.teamMembers.length === 0) {
            await this.loadTeamMembers();
        }
        if (this.teams.length === 0) {
            await this.loadTeams();
        }

        // Initialize temporary filters with current applied filters for this modal session
        this.initializeTempFilters();

        // Populate filter dropdowns first
        this.populateFilterOptions();

        // Set initial values for approval count filter from temporary filters
        this.setApprovalCountOperator(this.tempFilters.approvalCount.operator);
        document.getElementById('approvalCountValue').value = this.tempFilters.approvalCount.value;

        // Set initial values for max age filter from temporary filters
        this.setMaxAgeUnit(this.tempFilters.maxAge.unit);
        document.getElementById('maxAgeValue').value = this.tempFilters.maxAge.value;

        document.getElementById('filterModal').style.display = 'flex';
        
        // Close any open dropdowns
        const dropdowns = ['author', 'repo', 'ciStatus', 'approval'];
        dropdowns.forEach(id => {
            document.querySelector(`#${id}Dropdown .dropdown-menu`).classList.remove('show');
            document.querySelector(`#${id}Dropdown .dropdown-toggle`).classList.remove('active');
        });
        
        // Update filter preview
        this.updateFilterPreview();
    }

    initializeTempFilters() {
        // Initialize temporary filters with current applied filters for this modal session
        this.tempFilters = {
            author: [...this.filters.author],
            authorMode: this.filters.authorMode,
            repository: [...this.filters.repository],
            ciStatus: [...this.filters.ciStatus],
            approval: [...this.filters.approval],
            draft: [...this.filters.draft],
            approvalCount: { ...this.filters.approvalCount },
            maxAge: { ...this.filters.maxAge }
        };
    }
    
    hideFilterModal() {
        document.getElementById('filterModal').style.display = 'none';
        // Reset temporary filters to match applied filters when modal is closed without applying
        this.resetTempFilters();
    }

    resetTempFilters() {
        // Reset temporary filters to match current applied filters
        this.tempFilters = {
            author: [...this.filters.author],
            authorMode: this.filters.authorMode,
            repository: [...this.filters.repository],
            ciStatus: [...this.filters.ciStatus],
            approval: [...this.filters.approval],
            draft: [...this.filters.draft],
            approvalCount: { ...this.filters.approvalCount },
            maxAge: { ...this.filters.maxAge }
        };
    }
    
    populateFilterOptions() {
        if (!this.cache.prs || this.cache.prs.length === 0) return;
        
        // Set the mode tab state based on temporary filters
        const authorsTab = document.getElementById('authorsTab');
        const teamsTab = document.getElementById('teamsTab');
        
        if (this.tempFilters.authorMode === 'teams') {
            authorsTab.classList.remove('active');
            teamsTab.classList.add('active');
        } else {
            authorsTab.classList.add('active');
            teamsTab.classList.remove('active');
        }
        
        // Populate authors/teams based on current mode
        this.populateAuthorOptions();
        
        // Get unique repositories
        const repositories = new Set();
        
        this.cache.prs.forEach(pr => {
            repositories.add(pr.repository.full_name);
        });

        // Populate repository dropdown
        const repoOptions = document.getElementById('repoOptions');
        this.populateCheckboxOptions(repoOptions, repositories, this.tempFilters.repository);
        
        // Set selected values for other dropdowns
        this.setCheckboxValues('ciStatusOptions', this.tempFilters.ciStatus);
        this.setCheckboxValues('approvalOptions', this.tempFilters.approval);
        this.setCheckboxValues('draftOptions', this.tempFilters.draft);

        // Populate draft dropdown
        const draftOptions = document.getElementById('draftOptions');
        this.populateCheckboxOptions(draftOptions, new Set(['true', 'false']), this.tempFilters.draft, {'true': 'Draft', 'false': 'Not Draft'});

        // Set max age tab values
        this.setMaxAgeTabValues(this.tempFilters.maxAge);

        // Update dropdown labels based on temporary filters, not applied filters
        this.updateDropdownLabelsFromTempFilters();

        // Re-attach search functionality
        this.setupDropdownSearch();
    }
    
    populateCheckboxOptions(container, optionsSet, selectedValues, displayMap = {}) {
        // Clear existing options
        container.innerHTML = '';
        
        // Add sorted options with checkboxes
        [...optionsSet].sort().forEach(value => {
            const isSelected = selectedValues.includes(value);
            
            const optionDiv = document.createElement('div');
            optionDiv.className = 'dropdown-option';
            
            const label = document.createElement('label');
            
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = value;
            checkbox.checked = isSelected;
            checkbox.id = `filter-${container.id}-${value.replace(/\s+/g, '-')}`;

            const textSpan = document.createElement('span');
            textSpan.textContent = displayMap[value] || value;

            label.htmlFor = checkbox.id;
            label.appendChild(checkbox);
            label.appendChild(textSpan);
            optionDiv.appendChild(label);
            container.appendChild(optionDiv);
        });
    }
    
    setCheckboxValues(containerId, selectedValues) {
        if (!selectedValues || selectedValues.length === 0) return;
        
        const container = document.getElementById(containerId);
        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        
        checkboxes.forEach(checkbox => {
            checkbox.checked = selectedValues.includes(checkbox.value);
        });
    }
    
    updateDropdownLabels() {
        const dropdownMap = [
            {id: 'author', filterKey: 'author'},
            {id: 'repo', filterKey: 'repository'},
            {id: 'ciStatus', filterKey: 'ciStatus'},
            {id: 'approval', filterKey: 'approval'},
            {id: 'draft', filterKey: 'draft'}
        ];
        
        dropdownMap.forEach(({id, filterKey}) => {
            // Use applied filters for display, not temporary filters
            const selected = this.filters[filterKey] || [];
            const label = document.querySelector(`#${id}Dropdown .dropdown-label`);
            
            if (!label) return; // Skip if element doesn't exist
            
            if (selected.length === 0) {
                label.textContent = `Select ${id === 'ciStatus' ? 'CI Statuses' : 
                                    id === 'repo' ? 'Repositories' : 
                                    id === 'author' ? (this.filters.authorMode === 'teams' ? 'Teams' : 'Authors') : 
                                    id === 'draft' ? 'Draft Status' :
                                    'Approval Statuses'}`;
            } else if (selected.length === 1) {
                if (id === 'draft') {
                    label.textContent = selected[0] === 'true' ? 'Draft' : 'Not Draft';
                } else {
                    label.textContent = selected[0];
                }
            } else {
                label.textContent = `${selected.length} selected`;
            }
        });
    }

    updateDropdownLabelsFromTempFilters() {
        const dropdownMap = [
            {id: 'author', filterKey: 'author'},
            {id: 'repo', filterKey: 'repository'},
            {id: 'ciStatus', filterKey: 'ciStatus'},
            {id: 'approval', filterKey: 'approval'},
            {id: 'draft', filterKey: 'draft'}
        ];
        
        dropdownMap.forEach(({id, filterKey}) => {
            // Use temporary filters for display during modal session
            const selected = this.tempFilters[filterKey] || [];
            const label = document.querySelector(`#${id}Dropdown .dropdown-label`);
            
            if (!label) return; // Skip if element doesn't exist
            
            if (selected.length === 0) {
                label.textContent = `Select ${id === 'ciStatus' ? 'CI Statuses' : 
                                    id === 'repo' ? 'Repositories' : 
                                    id === 'author' ? (this.tempFilters.authorMode === 'teams' ? 'Teams' : 'Authors') : 
                                    id === 'draft' ? 'Draft Status' :
                                    'Approval Statuses'}`;
            } else if (selected.length === 1) {
                if (id === 'draft') {
                    label.textContent = selected[0] === 'true' ? 'Draft' : 'Not Draft';
                } else {
                    label.textContent = selected[0];
                }
            } else {
                label.textContent = `${selected.length} selected`;
            }
        });
    }
    
    clearFilters() {
        this.filters = {
            author: [],
            authorMode: 'authors',
            repository: [],
            ciStatus: [],
            approval: [],
            draft: [],
            approvalCount: { operator: 'none', value: 0 },
            maxAge: { unit: 'none', value: 1 }
        };
        
        this.tempFilters = {
            author: [],
            authorMode: 'authors',
            repository: [],
            ciStatus: [],
            approval: [],
            draft: [],
            approvalCount: { operator: 'none', value: 0 },
            maxAge: { unit: 'none', value: 1 }
        };
        
        // Reset mode tabs
        const authorsTab = document.getElementById('authorsTab');
        const teamsTab = document.getElementById('teamsTab');
        authorsTab.classList.add('active');
        teamsTab.classList.remove('active');
        
        // Reset all checkboxes in dropdowns
        const optionContainers = ['authorOptions', 'repoOptions', 'ciStatusOptions', 'approvalOptions', 'draftOptions'];
        optionContainers.forEach(id => {
            const container = document.getElementById(id);
            if (container) {
                const checkboxes = container.querySelectorAll('input[type="checkbox"]');
                checkboxes.forEach(checkbox => {
                    checkbox.checked = false;
                });
            }
        });
        
        // Reset approval count filter UI
        this.setApprovalCountOperator('none');
        document.getElementById('approvalCountValue').value = 0;
        
        // Reset max age tabs
        this.setMaxAgeUnit('none');
        document.getElementById('maxAgeValue').value = 1;
        
        // Update dropdown labels
        this.updateDropdownLabelsFromTempFilters();
        
        // Update filter preview
        this.updateFilterPreview();
        
        // Update filter button state
        const filterBtn = document.getElementById('filterBtn');
        filterBtn.classList.remove('filter-active');
        
        // Re-render PRs
        this.renderPullRequests();
    }
    
    updateFilterPreview() {
        // Calculate a preview of how many PRs would match the current temporary filter selection
        const tempAuthorValues = this.getCheckedValues('authorOptions');
        const tempRepoValues = this.getCheckedValues('repoOptions');
        const tempCiValues = this.getCheckedValues('ciStatusOptions');
        const tempApprovalValues = this.getCheckedValues('approvalOptions');
        const tempApprovalCountOperator = this.tempFilters.approvalCount.operator;
        const tempApprovalCountValue = parseInt(document.getElementById('approvalCountValue').value);
        const tempDraftValues = this.getCheckedValues('draftOptions');
        const tempMaxAge = { ...this.tempFilters.maxAge };
        
        // Update temporary filters with current selections
        this.tempFilters.author = tempAuthorValues;
        this.tempFilters.repository = tempRepoValues;
        this.tempFilters.ciStatus = tempCiValues;
        this.tempFilters.approval = tempApprovalValues;
        this.tempFilters.approvalCount = { operator: tempApprovalCountOperator, value: tempApprovalCountValue };
        this.tempFilters.draft = tempDraftValues;
        this.tempFilters.maxAge = tempMaxAge;
        
        // Count how many PRs would match these filters
        let matchCount = 0;
        
        if (this.cache.prs) {
            matchCount = this.cache.prs.filter(pr => {
                // Filter by author (expand teams if in team mode)
                if (this.tempFilters.author.length > 0) {
                    if (this.tempFilters.authorMode === 'teams') {
                        // For team mode, check if the PR author is in any of the selected teams
                        const isInSelectedTeams = this.tempFilters.author.some(teamName => {
                            const teamMembers = this.teamMembershipCache[teamName] || [];
                            return teamMembers.includes(pr.user.login);
                        });
                        if (!isInSelectedTeams) {
                            return false;
                        }
                    } else {
                        // For author mode, direct comparison
                        if (!this.tempFilters.author.includes(pr.user.login)) {
                            return false;
                        }
                    }
                }
                // Filter by repository
                if (this.tempFilters.repository.length > 0 && !this.tempFilters.repository.includes(pr.repository.full_name)) {
                    return false;
                }
                
                // Filter by CI status
                if (this.tempFilters.ciStatus.length > 0 && !this.tempFilters.ciStatus.includes(pr.pipelineStatus?.status)) {
                    return false;
                }
                
                // Filter by approval status
                if (this.tempFilters.approval.length > 0 && !this.tempFilters.approval.includes(pr.approvalStatus?.status)) {
                    return false;
                }

                // Filter by approval count
                const approvalCount = pr.approvalStatus?.approvals || 0;
                const operator = this.tempFilters.approvalCount.operator;
                const value = this.tempFilters.approvalCount.value;

                if (operator === 'none') {
                    // No filter applied for approval count
                } else if (operator === 'equals' && approvalCount !== value) {
                    return false;
                } else if (operator === 'greaterThan' && approvalCount <= value) {
                    return false;
                } else if (operator === 'lessThan' && approvalCount >= value) {
                    return false;
                }

                // Filter by max age
                const maxAgeDays = this.convertMaxAgeToDays(this.tempFilters.maxAge);
                if (maxAgeDays !== null) {
                    const prDate = new Date(pr.updated_at);
                    const daysDiff = (new Date() - prDate) / (1000 * 60 * 60 * 24);
                    
                    if (daysDiff > maxAgeDays) {
                        return false;
                    }
                }
                
                return true;
            }).length;
        }
        
        // Update the apply button with match count
        const applyBtn = document.getElementById('applyFilterBtn');
        if (matchCount > 0) {
            applyBtn.innerHTML = `<i class="fas fa-filter"></i> Apply Filters (${matchCount} matches)`;
        } else {
            applyBtn.innerHTML = '<i class="fas fa-filter"></i> Apply Filters';
        }
        
        // Update dropdown labels based on selection
        const dropdownIds = [
            { filterId: 'author', optionsId: 'authorOptions' },
            { filterId: 'repo', optionsId: 'repoOptions' },
            { filterId: 'ciStatus', optionsId: 'ciStatusOptions' },
            { filterId: 'approval', optionsId: 'approvalOptions' },
            { filterId: 'draft', optionsId: 'draftOptions' }
        ];
        
        dropdownIds.forEach(({ filterId, optionsId }) => {
            const selected = this.getCheckedValues(optionsId);
            const label = document.querySelector(`#${filterId}Dropdown .dropdown-label`);
            
            if (selected.length === 0) {
                label.textContent = `Select ${filterId === 'ciStatus' ? 'CI Statuses' :
                                    filterId === 'repo' ? 'Repositories' :
                                    filterId === 'author' ? (this.tempFilters.authorMode === 'teams' ? 'Teams' : 'Authors') :
                                    filterId === 'draft' ? 'Draft Status' :
                                    'Approval Statuses'}`;
            } else if (selected.length === 1) {
                if (filterId === 'draft') {
                    label.textContent = selected[0] === 'true' ? 'Draft' : 'Not Draft';
                } else {
                    label.textContent = selected[0];
                }
            } else {
                label.textContent = `${selected.length} selected`;
            }
        });
    }
    
    getCheckedValues(containerId) {
        const container = document.getElementById(containerId);
        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        const result = [];
        
        checkboxes.forEach(checkbox => {
            if (checkbox.checked) {
                result.push(checkbox.value);
            }
        });
        
        return result;
    }
    
    applyFilters() {
        // Copy temporary filters to actual filters
        this.filters = {
            author: [...this.tempFilters.author],
            authorMode: this.tempFilters.authorMode,
            repository: [...this.tempFilters.repository],
            ciStatus: [...this.tempFilters.ciStatus],
            approval: [...this.tempFilters.approval],
            approvalCount: { ...this.tempFilters.approvalCount },
            draft: [...this.tempFilters.draft],
            maxAge: { ...this.tempFilters.maxAge }
        };
        
        // Save filters to storage
        try {
            chrome.storage.sync.set({ filters: this.filters });
        } catch (error) {
            console.error('Error saving filters:', error);
        }
        
        // Update filter button state (add indicator if filters are active)
        const filterBtn = document.getElementById('filterBtn');
        const hasActiveFilters = Object.entries(this.filters).some(([key, value]) => {
            if (key === 'authorMode') return false; // Don't count mode as active filter
            if (key === 'approvalCount') return value.operator !== 'none';
            if (key === 'maxAge') return value.unit !== 'none';
            return Array.isArray(value) ? value.length > 0 : false;
        });
        
        if (hasActiveFilters) {
            filterBtn.classList.add('filter-active');
        } else {
            filterBtn.classList.remove('filter-active');
        }
        
        // Close modal and re-render PRs
        this.hideFilterModal();
        this.renderPullRequests();
    }
    
    getFilteredPRs() {
        if (!this.cache.prs) return [];
        
        return this.cache.prs.filter(pr => {
            // Filter by author - if any authors are selected, PR author must be in the list
            if (this.filters.author.length > 0) {
                if (this.filters.authorMode === 'teams') {
                    // For team mode, check if author is member of any selected teams
                    const isInSelectedTeams = this.filters.author.some(teamName => {
                        const teamMembers = this.teamMembershipCache[teamName] || [];
                        return teamMembers.includes(pr.user.login);
                    });
                    if (!isInSelectedTeams) {
                        return false;
                    }
                } else {
                    // For author mode, direct comparison
                    if (!this.filters.author.includes(pr.user.login)) {
                        return false;
                    }
                }
            }

            // Filter by repository - if any repos are selected, PR repo must be in the list
            if (this.filters.repository.length > 0 && !this.filters.repository.includes(pr.repository.full_name)) {
                return false;
            }
            
            // Filter by CI status - if any statuses are selected, PR CI status must be in the list
            if (this.filters.ciStatus.length > 0 && !this.filters.ciStatus.includes(pr.pipelineStatus?.status)) {
                return false;
            }
            
            // Filter by approval status - if any approval statuses are selected, PR approval must be in the list
            if (this.filters.approval.length > 0 && !this.filters.approval.includes(pr.approvalStatus?.status)) {
                return false;
            }

            // Filter by draft status
            if (this.filters.draft.length > 0) {
                const isDraft = pr.draft ? 'true' : 'false';
                if (!this.filters.draft.includes(isDraft)) {
                    return false;
                }
            }

            // Filter by approval count
            const approvalCount = pr.approvalStatus?.approvals || 0;
            const operator = this.filters.approvalCount.operator;
            const value = this.filters.approvalCount.value;

            if (operator === 'none') {
                // No filter applied for approval count
            } else if (operator === 'equals' && approvalCount !== value) {
                return false;
            } else if (operator === 'greaterThan' && approvalCount <= value) {
                return false;
            } else if (operator === 'lessThan' && approvalCount >= value) {
                return false;
            }

            // Filter by max age
            const maxAgeDays = this.convertMaxAgeToDays(this.filters.maxAge);
            if (maxAgeDays !== null) {
                const prDate = new Date(pr.updated_at);
                const daysDiff = (new Date() - prDate) / (1000 * 60 * 60 * 24);
                
                if (daysDiff > maxAgeDays) {
                    return false;
                }
            }
            
            return true;
        });
    }

    getSortedPRs(prs) {
        const { by, order } = this.sort;

        return [...prs].sort((a, b) => {
            let valA, valB;

            switch (by) {
                case 'updated_at':
                case 'created_at':
                    valA = new Date(a[by]).getTime();
                    valB = new Date(b[by]).getTime();
                    break;
                case 'title':
                    valA = a.title.toLowerCase();
                    valB = b.title.toLowerCase();
                    break;
                case 'repository':
                    valA = a.repository.name.toLowerCase();
                    valB = b.repository.name.toLowerCase();
                    break;
                case 'author':
                    valA = a.user.login.toLowerCase();
                    valB = b.user.login.toLowerCase();
                    break;
                case 'approval_status':
                    valA = a.approvalStatus?.status || '';
                    valB = b.approvalStatus?.status || '';
                    break;
                case 'ci_status':
                    valA = a.pipelineStatus?.status || '';
                    valB = b.pipelineStatus?.status || '';
                    break;
                default:
                    valA = new Date(a.updated_at).getTime();
                    valB = new Date(b.updated_at).getTime();
            }

            if (valA < valB) {
                return order === 'asc' ? -1 : 1;
            }
            if (valA > valB) {
                return order === 'asc' ? 1 : -1;
            }
            return 0;
        });
    }

    // Cache management utilities
    async clearCache() {
        try {
            await chrome.storage.local.remove([
                'cachedPRs',
                'lastUpdated',
                'userInfo',
                'cachedTeamMembers',
                'teamMembersLastUpdated',
                'cachedTeams',
                'teamsLastUpdated',
                'teamMembershipCache',
                'previousPRs'
            ]);            
            // Reset local cache
            this.cache.prs = [];
            this.cache.lastUpdated = null;
            this.cache.userInfo = null;
            this.teamMembers = [];
            this.teamMembersLastUpdated = null;
            this.teams = [];
            this.teamsLastUpdated = null;
            this.teamMembershipCache = {};
            
            console.log('Cache cleared successfully');
        } catch (error) {
            console.error('Error clearing cache:', error);
        }
    }

    // Utility method to clear all data (for debugging)
    async clearAllData() {
        await this.clearCache();
        await chrome.storage.sync.clear();
        this.updateStatus('All data cleared', 'success');
        console.log('All data cleared');
    }
}

// Initialize the tracker when the popup loads
document.addEventListener('DOMContentLoaded', () => {
    new GitHubPRTracker();
});
