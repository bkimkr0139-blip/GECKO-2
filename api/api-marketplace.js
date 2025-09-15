// GECKO-Assist API 마켓플레이스 및 연결 관리 시스템

class APIMarketplace {
    constructor() {
        this.marketplaceAPIs = new Map(); // 마켓플레이스 API 목록
        this.userConnections = new Map(); // 사용자 API 연결들
        this.customAPIs = new Map(); // 사용자 정의 API들
        this.usage = new Map(); // API 사용 통계
        
        // 기본 마켓플레이스 API들 초기화
        this.initializeMarketplace();
    }

    // 마켓플레이스 기본 API 초기화
    initializeMarketplace() {
        const defaultAPIs = [
            {
                id: 'slack-api',
                name: 'Slack API',
                description: '팀 커뮤니케이션 자동화 및 메시지 전송',
                category: 'Communication',
                provider: 'Slack Technologies',
                version: '1.0.0',
                icon: 'fab fa-slack',
                authType: 'OAuth2',
                baseUrl: 'https://slack.com/api',
                endpoints: [
                    { name: 'Send Message', method: 'POST', path: '/chat.postMessage' },
                    { name: 'Get Channels', method: 'GET', path: '/conversations.list' },
                    { name: 'Get Users', method: 'GET', path: '/users.list' }
                ],
                pricing: 'Free',
                rating: 4.8,
                installs: 15420,
                documentation: 'https://api.slack.com/docs'
            },
            {
                id: 'google-calendar-api',
                name: 'Google Calendar API',
                description: '일정 관리 및 캘린더 통합',
                category: 'Productivity',
                provider: 'Google',
                version: '3.0',
                icon: 'fab fa-google',
                authType: 'OAuth2',
                baseUrl: 'https://www.googleapis.com/calendar/v3',
                endpoints: [
                    { name: 'List Events', method: 'GET', path: '/calendars/primary/events' },
                    { name: 'Create Event', method: 'POST', path: '/calendars/primary/events' },
                    { name: 'Update Event', method: 'PUT', path: '/calendars/primary/events/{eventId}' }
                ],
                pricing: 'Free',
                rating: 4.6,
                installs: 8932,
                documentation: 'https://developers.google.com/calendar/api'
            },
            {
                id: 'notion-api',
                name: 'Notion API',
                description: '노션 워크스페이스 데이터 동기화',
                category: 'Productivity',
                provider: 'Notion Labs',
                version: '1.0',
                icon: 'fas fa-file-alt',
                authType: 'Bearer',
                baseUrl: 'https://api.notion.com/v1',
                endpoints: [
                    { name: 'Get Database', method: 'GET', path: '/databases/{database_id}' },
                    { name: 'Query Database', method: 'POST', path: '/databases/{database_id}/query' },
                    { name: 'Create Page', method: 'POST', path: '/pages' }
                ],
                pricing: 'Free',
                rating: 4.7,
                installs: 5647,
                documentation: 'https://developers.notion.com/docs'
            },
            {
                id: 'github-api',
                name: 'GitHub API',
                description: '코드 저장소 관리 및 이슈 추적',
                category: 'Development',
                provider: 'GitHub',
                version: '4.0',
                icon: 'fab fa-github',
                authType: 'Token',
                baseUrl: 'https://api.github.com',
                endpoints: [
                    { name: 'Get Repository', method: 'GET', path: '/repos/{owner}/{repo}' },
                    { name: 'List Issues', method: 'GET', path: '/repos/{owner}/{repo}/issues' },
                    { name: 'Create Issue', method: 'POST', path: '/repos/{owner}/{repo}/issues' }
                ],
                pricing: 'Free',
                rating: 4.9,
                installs: 12893,
                documentation: 'https://docs.github.com/en/rest'
            },
            {
                id: 'jira-api',
                name: 'Jira API',
                description: '프로젝트 관리 및 이슈 트래킹',
                category: 'Project Management',
                provider: 'Atlassian',
                version: '3.0',
                icon: 'fab fa-atlassian',
                authType: 'OAuth2',
                baseUrl: 'https://your-domain.atlassian.net/rest/api/3',
                endpoints: [
                    { name: 'Get Issue', method: 'GET', path: '/issue/{issueIdOrKey}' },
                    { name: 'Create Issue', method: 'POST', path: '/issue' },
                    { name: 'Search Issues', method: 'POST', path: '/search' }
                ],
                pricing: 'Paid',
                rating: 4.3,
                installs: 7456,
                documentation: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/'
            }
        ];

        defaultAPIs.forEach(api => {
            this.marketplaceAPIs.set(api.id, api);
        });

        console.log(`마켓플레이스 초기화 완료: ${defaultAPIs.length}개 API`);
    }

    // 마켓플레이스 API 목록 조회
    getMarketplaceAPIs(filters = {}) {
        let apis = Array.from(this.marketplaceAPIs.values());

        // 카테고리 필터
        if (filters.category) {
            apis = apis.filter(api => api.category === filters.category);
        }

        // 인증 타입 필터
        if (filters.authType) {
            apis = apis.filter(api => api.authType === filters.authType);
        }

        // 검색어 필터
        if (filters.search) {
            const searchTerm = filters.search.toLowerCase();
            apis = apis.filter(api => 
                api.name.toLowerCase().includes(searchTerm) ||
                api.description.toLowerCase().includes(searchTerm) ||
                api.provider.toLowerCase().includes(searchTerm)
            );
        }

        // 정렬
        if (filters.sortBy) {
            switch (filters.sortBy) {
                case 'rating':
                    apis.sort((a, b) => b.rating - a.rating);
                    break;
                case 'installs':
                    apis.sort((a, b) => b.installs - a.installs);
                    break;
                case 'name':
                    apis.sort((a, b) => a.name.localeCompare(b.name));
                    break;
            }
        }

        return apis;
    }

    // API 상세 정보 조회
    getAPIDetails(apiId) {
        const api = this.marketplaceAPIs.get(apiId) || this.customAPIs.get(apiId);
        if (!api) {
            throw new Error('API를 찾을 수 없습니다.');
        }
        return api;
    }

    // 마켓플레이스 API 연결
    async connectMarketplaceAPI(userId, apiId, credentials) {
        try {
            const api = this.marketplaceAPIs.get(apiId);
            if (!api) {
                throw new Error('마켓플레이스에서 API를 찾을 수 없습니다.');
            }

            // 인증 정보 유효성 검사
            this.validateCredentials(api, credentials);

            // 연결 테스트
            await this.testAPIConnection(api, credentials);

            // 연결 생성
            const connection = this.createConnection(userId, api, credentials);
            
            // 사용자 연결 저장
            if (!this.userConnections.has(userId)) {
                this.userConnections.set(userId, new Map());
            }
            this.userConnections.get(userId).set(connection.id, connection);

            console.log(`마켓플레이스 API 연결 완료: ${api.name}`);
            return { 
                connectionId: connection.id, 
                status: 'connected',
                message: `${api.name} API가 성공적으로 연결되었습니다.`
            };

        } catch (error) {
            console.error('마켓플레이스 API 연결 실패:', error);
            throw error;
        }
    }

    // 커스텀 API 등록
    async registerCustomAPI(userId, apiData) {
        try {
            // API 데이터 유효성 검사
            this.validateCustomAPIData(apiData);

            // 커스텀 API ID 생성
            const apiId = this.generateCustomAPIId();

            const customAPI = {
                id: apiId,
                userId: userId,
                name: apiData.name,
                description: apiData.description,
                baseUrl: apiData.baseUrl,
                authType: apiData.authType,
                endpoints: apiData.endpoints || [],
                headers: apiData.headers || {},
                category: 'Custom',
                provider: 'User Defined',
                version: '1.0.0',
                icon: 'fas fa-cog',
                createdAt: new Date().toISOString(),
                status: 'active'
            };

            // 커스텀 API 저장
            this.customAPIs.set(apiId, customAPI);

            console.log(`커스텀 API 등록 완료: ${apiData.name}`);
            return {
                apiId,
                status: 'registered',
                message: '커스텀 API가 성공적으로 등록되었습니다.'
            };

        } catch (error) {
            console.error('커스텀 API 등록 실패:', error);
            throw error;
        }
    }

    // 커스텀 API 연결
    async connectCustomAPI(userId, apiId, credentials) {
        try {
            const api = this.customAPIs.get(apiId);
            if (!api) {
                throw new Error('커스텀 API를 찾을 수 없습니다.');
            }

            if (api.userId !== userId) {
                throw new Error('이 API에 접근할 권한이 없습니다.');
            }

            // 연결 테스트
            await this.testCustomAPIConnection(api, credentials);

            // 연결 생성
            const connection = this.createConnection(userId, api, credentials);
            
            // 사용자 연결 저장
            if (!this.userConnections.has(userId)) {
                this.userConnections.set(userId, new Map());
            }
            this.userConnections.get(userId).set(connection.id, connection);

            console.log(`커스텀 API 연결 완료: ${api.name}`);
            return { 
                connectionId: connection.id, 
                status: 'connected',
                message: `${api.name} API가 성공적으로 연결되었습니다.`
            };

        } catch (error) {
            console.error('커스텀 API 연결 실패:', error);
            throw error;
        }
    }

    // 인증 정보 유효성 검사
    validateCredentials(api, credentials) {
        switch (api.authType) {
            case 'OAuth2':
                if (!credentials.accessToken) {
                    throw new Error('OAuth2 액세스 토큰이 필요합니다.');
                }
                break;
            case 'Bearer':
            case 'Token':
                if (!credentials.token) {
                    throw new Error('API 토큰이 필요합니다.');
                }
                break;
            case 'ApiKey':
                if (!credentials.apiKey) {
                    throw new Error('API 키가 필요합니다.');
                }
                break;
            case 'Basic':
                if (!credentials.username || !credentials.password) {
                    throw new Error('사용자명과 비밀번호가 필요합니다.');
                }
                break;
        }
    }

    // API 연결 테스트
    async testAPIConnection(api, credentials) {
        // 실제 구현에서는 API 엔드포인트에 테스트 요청
        console.log(`API 연결 테스트: ${api.name}`);
        
        // 시뮬레이션: 90% 확률로 성공
        if (Math.random() < 0.9) {
            return { success: true, message: '연결 테스트 성공' };
        } else {
            throw new Error('API 연결 테스트 실패: 인증 정보를 확인해주세요.');
        }
    }

    // 커스텀 API 연결 테스트
    async testCustomAPIConnection(api, credentials) {
        console.log(`커스텀 API 연결 테스트: ${api.name}`);
        
        // 기본적인 URL 유효성 검사
        try {
            new URL(api.baseUrl);
        } catch {
            throw new Error('잘못된 API URL입니다.');
        }

        return { success: true, message: '커스텀 API 연결 테스트 성공' };
    }

    // 연결 생성
    createConnection(userId, api, credentials) {
        const connectionId = this.generateConnectionId();

        return {
            id: connectionId,
            userId: userId,
            apiId: api.id,
            apiName: api.name,
            apiType: api.category === 'Custom' ? 'custom' : 'marketplace',
            status: 'active',
            credentials: this.encryptCredentials(credentials), // 실제로는 암호화
            baseUrl: api.baseUrl,
            authType: api.authType,
            endpoints: api.endpoints,
            createdAt: new Date().toISOString(),
            lastUsedAt: null,
            callCount: 0,
            dailyLimit: 1000,
            metadata: {
                provider: api.provider,
                version: api.version
            }
        };
    }

    // 연결 ID 생성
    generateConnectionId() {
        return `conn_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 커스텀 API ID 생성
    generateCustomAPIId() {
        return `custom_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 인증 정보 암호화 (시뮬레이션)
    encryptCredentials(credentials) {
        // 실제로는 암호화 라이브러리 사용
        return btoa(JSON.stringify(credentials));
    }

    // 인증 정보 복호화 (시뮬레이션)
    decryptCredentials(encryptedCredentials) {
        try {
            return JSON.parse(atob(encryptedCredentials));
        } catch {
            throw new Error('인증 정보 복호화 실패');
        }
    }

    // 커스텀 API 데이터 유효성 검사
    validateCustomAPIData(apiData) {
        const required = ['name', 'baseUrl', 'authType'];
        
        for (const field of required) {
            if (!apiData[field]) {
                throw new Error(`필수 필드가 누락되었습니다: ${field}`);
            }
        }

        // URL 유효성 검사
        try {
            new URL(apiData.baseUrl);
        } catch {
            throw new Error('올바른 URL 형식이 아닙니다.');
        }

        // 인증 타입 검사
        const validAuthTypes = ['OAuth2', 'Bearer', 'Token', 'ApiKey', 'Basic', 'None'];
        if (!validAuthTypes.includes(apiData.authType)) {
            throw new Error('지원되지 않는 인증 타입입니다.');
        }
    }

    // API 호출 실행
    async executeAPICall(userId, connectionId, endpoint, params = {}) {
        try {
            const connection = this.getConnection(userId, connectionId);
            
            // 사용량 확인
            this.checkUsageLimit(connection);

            // API 호출 실행
            const result = await this.makeAPICall(connection, endpoint, params);

            // 사용 통계 업데이트
            this.updateUsageStats(connection);

            return result;

        } catch (error) {
            console.error('API 호출 실패:', error);
            throw error;
        }
    }

    // 연결 조회
    getConnection(userId, connectionId) {
        const userConnections = this.userConnections.get(userId);
        if (!userConnections) {
            throw new Error('사용자의 연결을 찾을 수 없습니다.');
        }

        const connection = userConnections.get(connectionId);
        if (!connection) {
            throw new Error('연결을 찾을 수 없습니다.');
        }

        if (connection.status !== 'active') {
            throw new Error('비활성 상태의 연결입니다.');
        }

        return connection;
    }

    // 사용량 제한 확인
    checkUsageLimit(connection) {
        if (connection.callCount >= connection.dailyLimit) {
            throw new Error('일일 API 호출 제한을 초과했습니다.');
        }
    }

    // 실제 API 호출 (시뮬레이션)
    async makeAPICall(connection, endpoint, params) {
        console.log(`API 호출: ${connection.apiName} - ${endpoint}`);
        
        // 시뮬레이션 응답
        return {
            success: true,
            data: {
                message: 'API 호출 성공',
                endpoint: endpoint,
                params: params,
                timestamp: new Date().toISOString()
            },
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json'
            }
        };
    }

    // 사용 통계 업데이트
    updateUsageStats(connection) {
        connection.callCount++;
        connection.lastUsedAt = new Date().toISOString();
        
        // 전체 사용량 통계 업데이트
        const today = new Date().toISOString().split('T')[0];
        if (!this.usage.has(today)) {
            this.usage.set(today, {});
        }
        
        const dailyUsage = this.usage.get(today);
        if (!dailyUsage[connection.apiId]) {
            dailyUsage[connection.apiId] = 0;
        }
        dailyUsage[connection.apiId]++;
    }

    // 사용자의 연결 목록 조회
    getUserConnections(userId) {
        const userConnections = this.userConnections.get(userId);
        if (!userConnections) {
            return [];
        }

        return Array.from(userConnections.values()).map(conn => ({
            id: conn.id,
            apiName: conn.apiName,
            apiType: conn.apiType,
            status: conn.status,
            createdAt: conn.createdAt,
            lastUsedAt: conn.lastUsedAt,
            callCount: conn.callCount,
            dailyLimit: conn.dailyLimit,
            provider: conn.metadata.provider
        }));
    }

    // 사용자의 커스텀 API 목록 조회
    getUserCustomAPIs(userId) {
        return Array.from(this.customAPIs.values())
            .filter(api => api.userId === userId)
            .map(api => ({
                id: api.id,
                name: api.name,
                description: api.description,
                baseUrl: api.baseUrl,
                authType: api.authType,
                endpoints: api.endpoints,
                createdAt: api.createdAt,
                status: api.status
            }));
    }

    // 연결 비활성화
    disconnectAPI(userId, connectionId) {
        const userConnections = this.userConnections.get(userId);
        if (!userConnections) {
            throw new Error('사용자의 연결을 찾을 수 없습니다.');
        }

        const connection = userConnections.get(connectionId);
        if (!connection) {
            throw new Error('연결을 찾을 수 없습니다.');
        }

        connection.status = 'disconnected';
        connection.disconnectedAt = new Date().toISOString();

        console.log(`API 연결 해제: ${connection.apiName}`);
        return { success: true, message: 'API 연결이 해제되었습니다.' };
    }

    // 커스텀 API 삭제
    deleteCustomAPI(userId, apiId) {
        const api = this.customAPIs.get(apiId);
        if (!api) {
            throw new Error('커스텀 API를 찾을 수 없습니다.');
        }

        if (api.userId !== userId) {
            throw new Error('이 API를 삭제할 권한이 없습니다.');
        }

        // 관련 연결들도 비활성화
        const userConnections = this.userConnections.get(userId);
        if (userConnections) {
            for (const [connId, connection] of userConnections) {
                if (connection.apiId === apiId) {
                    connection.status = 'deleted';
                }
            }
        }

        this.customAPIs.delete(apiId);

        console.log(`커스텀 API 삭제: ${api.name}`);
        return { success: true, message: '커스텀 API가 삭제되었습니다.' };
    }

    // 마켓플레이스 통계
    getMarketplaceStats() {
        const totalMarketplaceAPIs = this.marketplaceAPIs.size;
        const totalCustomAPIs = this.customAPIs.size;
        const totalConnections = Array.from(this.userConnections.values())
            .reduce((total, userConns) => total + userConns.size, 0);

        // 카테고리별 API 수
        const categories = {};
        for (const api of this.marketplaceAPIs.values()) {
            categories[api.category] = (categories[api.category] || 0) + 1;
        }

        return {
            totalMarketplaceAPIs,
            totalCustomAPIs,
            totalConnections,
            categories,
            dailyUsage: this.usage.get(new Date().toISOString().split('T')[0]) || {}
        };
    }
}

// Express API 라우터
class APIMarketplaceRouter {
    constructor() {
        this.marketplace = new APIMarketplace();
    }

    // 마켓플레이스 API 목록 조회
    async getMarketplaceAPIs(req, res) {
        try {
            const filters = req.query;
            const apis = this.marketplace.getMarketplaceAPIs(filters);
            
            res.json({
                success: true,
                data: apis
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // API 상세 정보 조회
    async getAPIDetails(req, res) {
        try {
            const { apiId } = req.params;
            const api = this.marketplace.getAPIDetails(apiId);
            
            res.json({
                success: true,
                data: api
            });
        } catch (error) {
            res.status(404).json({
                success: false,
                error: error.message
            });
        }
    }

    // 마켓플레이스 API 연결
    async connectMarketplaceAPI(req, res) {
        try {
            const { apiId, credentials } = req.body;
            const userId = req.user?.id || 'anonymous';
            
            const result = await this.marketplace.connectMarketplaceAPI(userId, apiId, credentials);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // 커스텀 API 등록
    async registerCustomAPI(req, res) {
        try {
            const userId = req.user?.id || 'anonymous';
            const result = await this.marketplace.registerCustomAPI(userId, req.body);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // 커스텀 API 연결
    async connectCustomAPI(req, res) {
        try {
            const { apiId, credentials } = req.body;
            const userId = req.user?.id || 'anonymous';
            
            const result = await this.marketplace.connectCustomAPI(userId, apiId, credentials);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // API 호출 실행
    async executeAPICall(req, res) {
        try {
            const { connectionId, endpoint, params } = req.body;
            const userId = req.user?.id || 'anonymous';
            
            const result = await this.marketplace.executeAPICall(userId, connectionId, endpoint, params);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // 사용자 연결 목록
    async getUserConnections(req, res) {
        try {
            const userId = req.user?.id || 'anonymous';
            const connections = this.marketplace.getUserConnections(userId);
            
            res.json({
                success: true,
                data: connections
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 사용자 커스텀 API 목록
    async getUserCustomAPIs(req, res) {
        try {
            const userId = req.user?.id || 'anonymous';
            const customAPIs = this.marketplace.getUserCustomAPIs(userId);
            
            res.json({
                success: true,
                data: customAPIs
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // API 연결 해제
    async disconnectAPI(req, res) {
        try {
            const { connectionId } = req.params;
            const userId = req.user?.id || 'anonymous';
            
            const result = this.marketplace.disconnectAPI(userId, connectionId);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // 커스텀 API 삭제
    async deleteCustomAPI(req, res) {
        try {
            const { apiId } = req.params;
            const userId = req.user?.id || 'anonymous';
            
            const result = this.marketplace.deleteCustomAPI(userId, apiId);
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // 마켓플레이스 통계
    async getMarketplaceStats(req, res) {
        try {
            const stats = this.marketplace.getMarketplaceStats();
            
            res.json({
                success: true,
                data: stats
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = { APIMarketplace, APIMarketplaceRouter };