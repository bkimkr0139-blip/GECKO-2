// GECKO-Assist API Marketplace and MCP Integration Module
// Handles API registration, marketplace, and Model Context Protocol integration

const axios = require('axios');
const WebSocket = require('ws');
const { EventEmitter } = require('events');

class APIManager extends EventEmitter {
    constructor(db, config = {}) {
        super();
        this.db = db;
        this.config = config;
        this.registeredAPIs = new Map();
        this.mcpConnections = new Map();
        this.initializeDatabase();
    }

    async initializeDatabase() {
        const queries = [
            `CREATE TABLE IF NOT EXISTS api_registry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT,
                endpoint_url TEXT NOT NULL,
                method TEXT DEFAULT 'GET',
                auth_type TEXT DEFAULT 'none',
                auth_config TEXT,
                headers TEXT,
                parameters TEXT,
                response_format TEXT DEFAULT 'json',
                category TEXT DEFAULT 'general',
                is_active BOOLEAN DEFAULT true,
                is_public BOOLEAN DEFAULT false,
                created_by TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS api_marketplace (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                api_id INTEGER,
                title TEXT NOT NULL,
                short_description TEXT,
                long_description TEXT,
                icon_url TEXT,
                tags TEXT,
                pricing TEXT DEFAULT 'free',
                rating REAL DEFAULT 0,
                downloads INTEGER DEFAULT 0,
                last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (api_id) REFERENCES api_registry (id)
            )`,
            `CREATE TABLE IF NOT EXISTS mcp_servers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                host TEXT NOT NULL,
                port INTEGER NOT NULL,
                protocol TEXT DEFAULT 'websocket',
                auth_token TEXT,
                capabilities TEXT,
                is_active BOOLEAN DEFAULT true,
                last_connected DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS api_usage_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                api_id INTEGER,
                request_method TEXT,
                request_url TEXT,
                request_data TEXT,
                response_status INTEGER,
                response_data TEXT,
                execution_time INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (api_id) REFERENCES api_registry (id)
            )`
        ];

        for (const query of queries) {
            await this.runQuery(query);
        }

        // 기본 API들 등록
        await this.initializeDefaultAPIs();
    }

    async initializeDefaultAPIs() {
        const defaultAPIs = [
            {
                name: 'weather-api',
                description: '현재 날씨 정보 조회',
                endpoint_url: 'http://api.openweathermap.org/data/2.5/weather',
                method: 'GET',
                auth_type: 'api_key',
                auth_config: JSON.stringify({ key_param: 'appid' }),
                parameters: JSON.stringify({
                    q: { type: 'string', required: true, description: '도시명' },
                    units: { type: 'string', default: 'metric', description: '단위 (metric/imperial)' },
                    lang: { type: 'string', default: 'kr', description: '언어' }
                }),
                category: 'weather',
                is_public: true
            },
            {
                name: 'translate-api',
                description: 'Google 번역 API',
                endpoint_url: 'https://translate.googleapis.com/translate_a/single',
                method: 'GET',
                parameters: JSON.stringify({
                    client: { type: 'string', default: 'gtx', description: '클라이언트 타입' },
                    sl: { type: 'string', required: true, description: '원본 언어' },
                    tl: { type: 'string', required: true, description: '대상 언어' },
                    dt: { type: 'string', default: 't', description: '응답 타입' },
                    q: { type: 'string', required: true, description: '번역할 텍스트' }
                }),
                category: 'language',
                is_public: true
            },
            {
                name: 'news-api',
                description: '뉴스 검색 API',
                endpoint_url: 'https://newsapi.org/v2/everything',
                method: 'GET',
                auth_type: 'header',
                auth_config: JSON.stringify({ header_name: 'X-API-Key' }),
                parameters: JSON.stringify({
                    q: { type: 'string', required: true, description: '검색 키워드' },
                    language: { type: 'string', default: 'ko', description: '언어' },
                    sortBy: { type: 'string', default: 'publishedAt', description: '정렬 기준' },
                    pageSize: { type: 'number', default: 10, description: '결과 수' }
                }),
                category: 'news',
                is_public: true
            }
        ];

        for (const api of defaultAPIs) {
            try {
                const exists = await this.query(
                    'SELECT id FROM api_registry WHERE name = ?', 
                    [api.name]
                );
                
                if (exists.length === 0) {
                    await this.registerAPI(api);
                    await this.addToMarketplace(api.name, {
                        title: api.description,
                        short_description: api.description,
                        long_description: `${api.description} - 자동 등록된 기본 API`,
                        tags: api.category,
                        pricing: 'free'
                    });
                }
            } catch (error) {
                console.error(`기본 API 등록 오류 (${api.name}):`, error);
            }
        }
    }

    // API 등록
    async registerAPI(apiData) {
        try {
            const {
                name, description, endpoint_url, method = 'GET',
                auth_type = 'none', auth_config, headers, parameters,
                response_format = 'json', category = 'general',
                is_public = false, created_by = 'system'
            } = apiData;

            // API 유효성 검증
            const validation = await this.validateAPI(apiData);
            if (!validation.valid) {
                return {
                    success: false,
                    error: `API 유효성 검증 실패: ${validation.errors.join(', ')}`
                };
            }

            const result = await this.runQuery(`
                INSERT INTO api_registry 
                (name, description, endpoint_url, method, auth_type, auth_config, 
                 headers, parameters, response_format, category, is_public, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                name, description, endpoint_url, method, auth_type,
                JSON.stringify(auth_config), JSON.stringify(headers),
                JSON.stringify(parameters), response_format, category,
                is_public, created_by
            ]);

            console.log(`✅ API 등록 완료: ${name}`);

            return {
                success: true,
                apiId: result.lastID,
                message: `API "${name}"이 성공적으로 등록되었습니다.`
            };

        } catch (error) {
            console.error('API 등록 오류:', error);
            return {
                success: false,
                error: `API 등록 실패: ${error.message}`
            };
        }
    }

    // API 마켓플레이스에 추가
    async addToMarketplace(apiName, marketplaceData) {
        try {
            const api = await this.query(
                'SELECT id FROM api_registry WHERE name = ?', 
                [apiName]
            );

            if (api.length === 0) {
                return {
                    success: false,
                    error: 'API를 찾을 수 없습니다.'
                };
            }

            const {
                title, short_description, long_description,
                icon_url, tags, pricing = 'free'
            } = marketplaceData;

            await this.runQuery(`
                INSERT INTO api_marketplace 
                (api_id, title, short_description, long_description, icon_url, tags, pricing)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [
                api[0].id, title, short_description, long_description,
                icon_url, tags, pricing
            ]);

            console.log(`🏪 마켓플레이스 등록: ${title}`);

            return {
                success: true,
                message: `"${title}"이 마켓플레이스에 등록되었습니다.`
            };

        } catch (error) {
            console.error('마켓플레이스 등록 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // API 호출 실행
    async executeAPI(apiName, parameters = {}, authData = {}) {
        const startTime = Date.now();
        
        try {
            const api = await this.query(
                'SELECT * FROM api_registry WHERE name = ? AND is_active = 1',
                [apiName]
            );

            if (api.length === 0) {
                return {
                    success: false,
                    error: 'API를 찾을 수 없거나 비활성화된 상태입니다.'
                };
            }

            const apiConfig = api[0];
            const requestConfig = await this.buildRequestConfig(apiConfig, parameters, authData);
            
            console.log(`🔄 API 호출: ${apiName} -> ${requestConfig.url}`);

            // 실제 API 요청
            const response = await axios(requestConfig);
            const executionTime = Date.now() - startTime;

            // 사용 로그 기록
            await this.logAPIUsage(
                apiConfig.id, requestConfig.method, requestConfig.url,
                JSON.stringify(requestConfig.data || requestConfig.params),
                response.status, JSON.stringify(response.data), executionTime
            );

            return {
                success: true,
                data: response.data,
                status: response.status,
                executionTime,
                api: {
                    name: apiConfig.name,
                    description: apiConfig.description
                }
            };

        } catch (error) {
            const executionTime = Date.now() - startTime;
            
            // 오류도 로그에 기록
            if (error.response) {
                await this.logAPIUsage(
                    null, 'ERROR', apiName,
                    JSON.stringify(parameters),
                    error.response.status, error.response.data, executionTime
                );
            }

            console.error(`❌ API 호출 실패 (${apiName}):`, error.message);
            
            return {
                success: false,
                error: error.response?.data?.message || error.message,
                status: error.response?.status,
                executionTime
            };
        }
    }

    // 요청 설정 구성
    async buildRequestConfig(apiConfig, parameters, authData) {
        let config = {
            method: apiConfig.method.toLowerCase(),
            url: apiConfig.endpoint_url,
            timeout: 30000
        };

        // 헤더 설정
        if (apiConfig.headers) {
            config.headers = JSON.parse(apiConfig.headers);
        }

        // 인증 설정
        if (apiConfig.auth_type !== 'none') {
            config = await this.applyAuthentication(config, apiConfig, authData);
        }

        // 파라미터 설정
        if (apiConfig.method.toUpperCase() === 'GET') {
            config.params = parameters;
        } else {
            config.data = parameters;
        }

        return config;
    }

    // 인증 적용
    async applyAuthentication(config, apiConfig, authData) {
        const authConfigData = apiConfig.auth_config ? 
            JSON.parse(apiConfig.auth_config) : {};

        switch (apiConfig.auth_type) {
            case 'api_key':
                if (authConfigData.key_param) {
                    config.params = config.params || {};
                    config.params[authConfigData.key_param] = authData.apiKey;
                }
                break;

            case 'header':
                if (authConfigData.header_name) {
                    config.headers = config.headers || {};
                    config.headers[authConfigData.header_name] = authData.token;
                }
                break;

            case 'bearer':
                config.headers = config.headers || {};
                config.headers['Authorization'] = `Bearer ${authData.token}`;
                break;

            case 'basic':
                config.auth = {
                    username: authData.username,
                    password: authData.password
                };
                break;
        }

        return config;
    }

    // MCP 서버 등록
    async registerMCPServer(serverData) {
        try {
            const { name, host, port, protocol = 'websocket', auth_token, capabilities } = serverData;

            // 연결 테스트
            const testResult = await this.testMCPConnection(serverData);
            if (!testResult.success) {
                return {
                    success: false,
                    error: `MCP 서버 연결 실패: ${testResult.error}`
                };
            }

            const result = await this.runQuery(`
                INSERT INTO mcp_servers (name, host, port, protocol, auth_token, capabilities)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [name, host, port, protocol, auth_token, JSON.stringify(capabilities)]);

            console.log(`🔗 MCP 서버 등록: ${name} (${host}:${port})`);

            return {
                success: true,
                serverId: result.lastID,
                message: `MCP 서버 "${name}"이 등록되었습니다.`
            };

        } catch (error) {
            console.error('MCP 서버 등록 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // MCP 서버 연결
    async connectToMCPServer(serverId) {
        try {
            const server = await this.query(
                'SELECT * FROM mcp_servers WHERE id = ? AND is_active = 1',
                [serverId]
            );

            if (server.length === 0) {
                return {
                    success: false,
                    error: 'MCP 서버를 찾을 수 없습니다.'
                };
            }

            const serverConfig = server[0];
            const wsUrl = `ws://${serverConfig.host}:${serverConfig.port}/mcp`;

            const ws = new WebSocket(wsUrl, {
                headers: serverConfig.auth_token ? {
                    'Authorization': `Bearer ${serverConfig.auth_token}`
                } : {}
            });

            return new Promise((resolve, reject) => {
                ws.on('open', () => {
                    console.log(`🔗 MCP 연결 성공: ${serverConfig.name}`);
                    
                    this.mcpConnections.set(serverId, {
                        ws,
                        server: serverConfig,
                        connected: true,
                        lastPing: Date.now()
                    });

                    // 연결 시간 업데이트
                    this.runQuery(
                        'UPDATE mcp_servers SET last_connected = CURRENT_TIMESTAMP WHERE id = ?',
                        [serverId]
                    );

                    resolve({
                        success: true,
                        message: `MCP 서버 "${serverConfig.name}"에 연결되었습니다.`
                    });
                });

                ws.on('error', (error) => {
                    console.error(`MCP 연결 오류 (${serverConfig.name}):`, error);
                    reject({
                        success: false,
                        error: error.message
                    });
                });

                ws.on('message', (data) => {
                    this.handleMCPMessage(serverId, JSON.parse(data.toString()));
                });

                ws.on('close', () => {
                    console.log(`🔌 MCP 연결 종료: ${serverConfig.name}`);
                    this.mcpConnections.delete(serverId);
                });

                // 연결 시간 초과
                setTimeout(() => {
                    if (ws.readyState === WebSocket.CONNECTING) {
                        ws.close();
                        reject({
                            success: false,
                            error: '연결 시간 초과'
                        });
                    }
                }, 10000);
            });

        } catch (error) {
            console.error('MCP 연결 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // MCP 메시지 처리
    handleMCPMessage(serverId, message) {
        console.log(`📨 MCP 메시지 (서버 ${serverId}):`, message);

        this.emit('mcpMessage', {
            serverId,
            message,
            timestamp: new Date()
        });

        // 메시지 타입에 따른 처리
        switch (message.type) {
            case 'ping':
                this.sendMCPMessage(serverId, { type: 'pong' });
                break;
            case 'api_response':
                this.emit('mcpApiResponse', message);
                break;
            case 'error':
                console.error(`MCP 오류 (서버 ${serverId}):`, message.error);
                break;
        }
    }

    // MCP 메시지 전송
    async sendMCPMessage(serverId, message) {
        const connection = this.mcpConnections.get(serverId);
        
        if (!connection || !connection.connected) {
            return {
                success: false,
                error: 'MCP 서버가 연결되지 않았습니다.'
            };
        }

        try {
            connection.ws.send(JSON.stringify(message));
            return { success: true };
        } catch (error) {
            console.error('MCP 메시지 전송 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // API 유효성 검증
    async validateAPI(apiData) {
        const errors = [];

        if (!apiData.name || apiData.name.trim().length === 0) {
            errors.push('API 이름은 필수입니다');
        }

        if (!apiData.endpoint_url || !this.isValidURL(apiData.endpoint_url)) {
            errors.push('유효한 엔드포인트 URL이 필요합니다');
        }

        if (apiData.method && !['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(apiData.method.toUpperCase())) {
            errors.push('지원하지 않는 HTTP 메서드입니다');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    // URL 유효성 검사
    isValidURL(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    // MCP 연결 테스트
    async testMCPConnection(serverData) {
        return new Promise((resolve) => {
            const ws = new WebSocket(`ws://${serverData.host}:${serverData.port}/health`);
            
            let resolved = false;

            ws.on('open', () => {
                if (!resolved) {
                    resolved = true;
                    ws.close();
                    resolve({ success: true });
                }
            });

            ws.on('error', (error) => {
                if (!resolved) {
                    resolved = true;
                    resolve({
                        success: false,
                        error: error.message || '연결 실패'
                    });
                }
            });

            setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    ws.close();
                    resolve({
                        success: false,
                        error: '연결 시간 초과'
                    });
                }
            }, 5000);
        });
    }

    // API 사용 로그
    async logAPIUsage(apiId, method, url, requestData, status, responseData, executionTime) {
        try {
            await this.runQuery(`
                INSERT INTO api_usage_logs 
                (api_id, request_method, request_url, request_data, response_status, response_data, execution_time)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [apiId, method, url, requestData, status, responseData, executionTime]);
        } catch (error) {
            console.error('API 사용 로그 기록 오류:', error);
        }
    }

    // 조회 메서드들
    async getRegisteredAPIs(category = null) {
        let query = 'SELECT * FROM api_registry WHERE is_active = 1';
        let params = [];

        if (category) {
            query += ' AND category = ?';
            params.push(category);
        }

        query += ' ORDER BY created_at DESC';
        return this.query(query, params);
    }

    async getMarketplaceAPIs() {
        return this.query(`
            SELECT m.*, r.name as api_name, r.category, r.is_public
            FROM api_marketplace m
            JOIN api_registry r ON m.api_id = r.id
            WHERE r.is_active = 1 AND r.is_public = 1
            ORDER BY m.downloads DESC, m.rating DESC
        `);
    }

    async getMCPServers() {
        return this.query('SELECT * FROM mcp_servers WHERE is_active = 1 ORDER BY name');
    }

    async getAPIUsageStats(apiId = null, days = 7) {
        let query = `
            SELECT 
                DATE(created_at) as date,
                COUNT(*) as requests,
                AVG(execution_time) as avg_execution_time,
                COUNT(CASE WHEN response_status >= 200 AND response_status < 300 THEN 1 END) as success_count,
                COUNT(CASE WHEN response_status >= 400 THEN 1 END) as error_count
            FROM api_usage_logs
            WHERE created_at >= datetime('now', '-${days} days')
        `;
        let params = [];

        if (apiId) {
            query += ' AND api_id = ?';
            params.push(apiId);
        }

        query += ' GROUP BY DATE(created_at) ORDER BY date DESC';
        return this.query(query, params);
    }

    // 데이터베이스 헬퍼 메서드
    runQuery(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ lastID: this.lastID, changes: this.changes });
            });
        });
    }

    query(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }
}

module.exports = APIManager;