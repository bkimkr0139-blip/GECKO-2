// GECKO-Assist 데이터베이스 연결 및 DBA 승인 시스템

class DatabaseConnectionManager {
    constructor() {
        this.connections = new Map(); // 활성 연결들
        this.requests = new Map(); // 승인 요청들
        this.approvals = new Map(); // 승인 기록들
        this.dbaUsers = new Set(['dba@company.com', 'admin@company.com']); // DBA 사용자 목록
        this.supportedDatabases = ['mysql', 'postgresql', 'oracle', 'mssql', 'mongodb'];
    }

    // 데이터베이스 연결 요청
    async requestConnection(requestData) {
        try {
            // 1. 요청 유효성 검사
            this.validateConnectionRequest(requestData);
            
            // 2. 요청 ID 생성
            const requestId = this.generateRequestId();
            
            // 3. 요청 정보 저장
            const request = {
                id: requestId,
                userId: requestData.userId,
                userEmail: requestData.userEmail,
                userName: requestData.userName,
                dbType: requestData.dbType,
                host: requestData.host,
                port: requestData.port,
                database: requestData.database,
                purpose: requestData.purpose,
                status: 'pending',
                requestedAt: new Date().toISOString(),
                approvedBy: null,
                approvedAt: null,
                rejectedReason: null
            };
            
            this.requests.set(requestId, request);
            
            // 4. DBA에게 승인 요청 알림 전송
            await this.notifyDBA(request);
            
            console.log(`데이터베이스 연결 요청 생성: ${requestId}`);
            return { requestId, status: 'pending', message: 'DBA 승인 요청이 전송되었습니다.' };
            
        } catch (error) {
            console.error('데이터베이스 연결 요청 실패:', error);
            throw error;
        }
    }

    // 요청 유효성 검사
    validateConnectionRequest(requestData) {
        const required = ['userId', 'userEmail', 'userName', 'dbType', 'host', 'port', 'database', 'purpose'];
        
        for (const field of required) {
            if (!requestData[field]) {
                throw new Error(`필수 필드가 누락되었습니다: ${field}`);
            }
        }
        
        if (!this.supportedDatabases.includes(requestData.dbType)) {
            throw new Error(`지원되지 않는 데이터베이스 타입: ${requestData.dbType}`);
        }
        
        if (requestData.purpose.length < 10) {
            throw new Error('사용 목적을 상세히 작성해주세요 (최소 10자).');
        }
    }

    // 요청 ID 생성
    generateRequestId() {
        return `req_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // DBA에게 승인 요청 알림
    async notifyDBA(request) {
        // 실제 구현에서는 이메일, 슬랙, MS Teams 등으로 알림 전송
        const notification = {
            to: Array.from(this.dbaUsers),
            subject: `[GECKO-Assist] 데이터베이스 연결 승인 요청`,
            body: `
                새로운 데이터베이스 연결 승인 요청이 있습니다.
                
                요청 ID: ${request.id}
                요청자: ${request.userName} (${request.userEmail})
                데이터베이스: ${request.dbType}
                서버: ${request.host}:${request.port}
                데이터베이스명: ${request.database}
                사용 목적: ${request.purpose}
                
                승인 링크: https://gecko-assist.company.com/admin/approve/${request.id}
                거부 링크: https://gecko-assist.company.com/admin/reject/${request.id}
            `
        };
        
        console.log('DBA 알림 전송:', notification);
        // await this.sendNotification(notification);
    }

    // DBA가 요청을 승인하는 함수
    async approveRequest(requestId, dbaEmail, approvalNote = '') {
        try {
            // 1. DBA 권한 확인
            if (!this.dbaUsers.has(dbaEmail)) {
                throw new Error('DBA 권한이 없습니다.');
            }
            
            // 2. 요청 존재 확인
            const request = this.requests.get(requestId);
            if (!request) {
                throw new Error('요청을 찾을 수 없습니다.');
            }
            
            if (request.status !== 'pending') {
                throw new Error('이미 처리된 요청입니다.');
            }
            
            // 3. 요청 승인 처리
            request.status = 'approved';
            request.approvedBy = dbaEmail;
            request.approvedAt = new Date().toISOString();
            request.approvalNote = approvalNote;
            
            this.requests.set(requestId, request);
            
            // 4. 데이터베이스 연결 생성
            const connection = await this.createDatabaseConnection(request);
            
            // 5. 승인 기록 저장
            this.approvals.set(requestId, {
                requestId,
                approvedBy: dbaEmail,
                approvedAt: request.approvedAt,
                connectionId: connection.id,
                note: approvalNote
            });
            
            // 6. 요청자에게 승인 알림
            await this.notifyApprovalToUser(request, 'approved');
            
            console.log(`데이터베이스 연결 승인: ${requestId}`);
            return { 
                status: 'approved', 
                connectionId: connection.id, 
                message: '데이터베이스 연결이 승인되었습니다.' 
            };
            
        } catch (error) {
            console.error('승인 처리 실패:', error);
            throw error;
        }
    }

    // DBA가 요청을 거부하는 함수
    async rejectRequest(requestId, dbaEmail, rejectionReason) {
        try {
            // 1. DBA 권한 확인
            if (!this.dbaUsers.has(dbaEmail)) {
                throw new Error('DBA 권한이 없습니다.');
            }
            
            // 2. 요청 존재 확인
            const request = this.requests.get(requestId);
            if (!request) {
                throw new Error('요청을 찾을 수 없습니다.');
            }
            
            if (request.status !== 'pending') {
                throw new Error('이미 처리된 요청입니다.');
            }
            
            // 3. 요청 거부 처리
            request.status = 'rejected';
            request.rejectedBy = dbaEmail;
            request.rejectedAt = new Date().toISOString();
            request.rejectedReason = rejectionReason;
            
            this.requests.set(requestId, request);
            
            // 4. 요청자에게 거부 알림
            await this.notifyApprovalToUser(request, 'rejected');
            
            console.log(`데이터베이스 연결 거부: ${requestId}`);
            return { 
                status: 'rejected', 
                reason: rejectionReason, 
                message: '데이터베이스 연결이 거부되었습니다.' 
            };
            
        } catch (error) {
            console.error('거부 처리 실패:', error);
            throw error;
        }
    }

    // 데이터베이스 연결 생성
    async createDatabaseConnection(request) {
        const connectionId = this.generateConnectionId();
        
        const connection = {
            id: connectionId,
            requestId: request.id,
            userId: request.userId,
            dbType: request.dbType,
            host: request.host,
            port: request.port,
            database: request.database,
            status: 'active',
            createdAt: new Date().toISOString(),
            lastUsedAt: null,
            queryCount: 0,
            maxQueries: 1000, // 일일 쿼리 제한
            expiresAt: this.calculateExpirationDate(), // 연결 만료일 (6개월 후)
            metadata: {
                purpose: request.purpose,
                approvedBy: request.approvedBy
            }
        };
        
        this.connections.set(connectionId, connection);
        
        console.log(`데이터베이스 연결 생성: ${connectionId}`);
        return connection;
    }

    // 연결 ID 생성
    generateConnectionId() {
        return `conn_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 연결 만료일 계산 (6개월 후)
    calculateExpirationDate() {
        const expirationDate = new Date();
        expirationDate.setMonth(expirationDate.getMonth() + 6);
        return expirationDate.toISOString();
    }

    // 사용자에게 승인/거부 알림
    async notifyApprovalToUser(request, status) {
        const statusText = status === 'approved' ? '승인' : '거부';
        const notification = {
            to: [request.userEmail],
            subject: `[GECKO-Assist] 데이터베이스 연결 요청 ${statusText}`,
            body: status === 'approved' 
                ? `데이터베이스 연결 요청이 승인되었습니다.\n\n연결 정보:\n- 데이터베이스: ${request.dbType}\n- 서버: ${request.host}:${request.port}\n- 데이터베이스명: ${request.database}\n\n이제 GECKO-Assist에서 해당 데이터베이스를 사용할 수 있습니다.`
                : `데이터베이스 연결 요청이 거부되었습니다.\n\n거부 사유: ${request.rejectedReason}\n\n추가 문의사항이 있으시면 DBA팀에 연락해주세요.`
        };
        
        console.log('사용자 알림 전송:', notification);
        // await this.sendNotification(notification);
    }

    // 데이터베이스 쿼리 실행
    async executeQuery(connectionId, query, userId) {
        try {
            // 1. 연결 유효성 확인
            const connection = this.validateConnection(connectionId, userId);
            
            // 2. 쿼리 안전성 검사
            this.validateQuery(query);
            
            // 3. 사용량 확인
            this.checkUsageLimit(connection);
            
            // 4. 실제 쿼리 실행 (시뮬레이션)
            const result = await this.runQuery(connection, query);
            
            // 5. 사용 통계 업데이트
            this.updateConnectionStats(connection);
            
            return result;
            
        } catch (error) {
            console.error('쿼리 실행 실패:', error);
            throw error;
        }
    }

    // 연결 유효성 확인
    validateConnection(connectionId, userId) {
        const connection = this.connections.get(connectionId);
        
        if (!connection) {
            throw new Error('연결을 찾을 수 없습니다.');
        }
        
        if (connection.userId !== userId) {
            throw new Error('연결에 대한 권한이 없습니다.');
        }
        
        if (connection.status !== 'active') {
            throw new Error('비활성 상태의 연결입니다.');
        }
        
        if (new Date() > new Date(connection.expiresAt)) {
            connection.status = 'expired';
            this.connections.set(connectionId, connection);
            throw new Error('만료된 연결입니다.');
        }
        
        return connection;
    }

    // 쿼리 안전성 검사
    validateQuery(query) {
        const normalizedQuery = query.toLowerCase().trim();
        
        // 위험한 쿼리 패턴 검사
        const dangerousPatterns = [
            /drop\s+table/,
            /drop\s+database/,
            /truncate\s+table/,
            /delete\s+from\s+\w+(?!\s+where)/,
            /update\s+\w+\s+set(?!\s+.*\s+where)/,
            /create\s+user/,
            /grant\s+/,
            /revoke\s+/,
            /alter\s+user/
        ];
        
        for (const pattern of dangerousPatterns) {
            if (pattern.test(normalizedQuery)) {
                throw new Error('위험한 쿼리 패턴이 감지되었습니다. DBA에게 문의하세요.');
            }
        }
        
        // SELECT 문만 허용 (기본 정책)
        if (!normalizedQuery.startsWith('select')) {
            throw new Error('현재는 SELECT 쿼리만 허용됩니다.');
        }
    }

    // 사용량 제한 확인
    checkUsageLimit(connection) {
        if (connection.queryCount >= connection.maxQueries) {
            throw new Error('일일 쿼리 제한을 초과했습니다.');
        }
    }

    // 실제 쿼리 실행 (시뮬레이션)
    async runQuery(connection, query) {
        // 실제 구현에서는 해당 데이터베이스에 연결하여 쿼리 실행
        console.log(`쿼리 실행 - 연결: ${connection.id}, 쿼리: ${query}`);
        
        // 시뮬레이션 결과
        return {
            success: true,
            rows: [
                { id: 1, name: 'Sample Data 1', created_at: '2024-01-01' },
                { id: 2, name: 'Sample Data 2', created_at: '2024-01-02' }
            ],
            rowCount: 2,
            executionTime: '0.045s',
            query: query
        };
    }

    // 연결 사용 통계 업데이트
    updateConnectionStats(connection) {
        connection.queryCount++;
        connection.lastUsedAt = new Date().toISOString();
        this.connections.set(connection.id, connection);
    }

    // 사용자의 연결 목록 조회
    getUserConnections(userId) {
        const userConnections = Array.from(this.connections.values())
            .filter(conn => conn.userId === userId)
            .map(conn => ({
                id: conn.id,
                dbType: conn.dbType,
                host: conn.host,
                port: conn.port,
                database: conn.database,
                status: conn.status,
                createdAt: conn.createdAt,
                lastUsedAt: conn.lastUsedAt,
                queryCount: conn.queryCount,
                maxQueries: conn.maxQueries,
                expiresAt: conn.expiresAt
            }));
        
        return userConnections;
    }

    // 사용자의 요청 목록 조회
    getUserRequests(userId) {
        const userRequests = Array.from(this.requests.values())
            .filter(req => req.userId === userId)
            .map(req => ({
                id: req.id,
                dbType: req.dbType,
                host: req.host,
                port: req.port,
                database: req.database,
                purpose: req.purpose,
                status: req.status,
                requestedAt: req.requestedAt,
                approvedAt: req.approvedAt,
                rejectedReason: req.rejectedReason
            }));
        
        return userRequests;
    }

    // DBA가 모든 요청 조회
    getAllRequests(dbaEmail) {
        if (!this.dbaUsers.has(dbaEmail)) {
            throw new Error('DBA 권한이 없습니다.');
        }
        
        return Array.from(this.requests.values());
    }

    // 연결 비활성화
    async deactivateConnection(connectionId, userId, reason = '') {
        const connection = this.validateConnection(connectionId, userId);
        
        connection.status = 'deactivated';
        connection.deactivatedAt = new Date().toISOString();
        connection.deactivationReason = reason;
        
        this.connections.set(connectionId, connection);
        
        console.log(`연결 비활성화: ${connectionId}`);
        return { success: true, message: '연결이 비활성화되었습니다.' };
    }

    // 시스템 통계 조회 (관리자용)
    getSystemStats() {
        const totalConnections = this.connections.size;
        const activeConnections = Array.from(this.connections.values())
            .filter(conn => conn.status === 'active').length;
        const pendingRequests = Array.from(this.requests.values())
            .filter(req => req.status === 'pending').length;
        
        return {
            totalConnections,
            activeConnections,
            pendingRequests,
            totalRequests: this.requests.size,
            supportedDatabases: this.supportedDatabases
        };
    }
}

// Express API 라우터
class DatabaseAPIRouter {
    constructor() {
        this.dbManager = new DatabaseConnectionManager();
    }

    // 데이터베이스 연결 요청 API
    async requestConnection(req, res) {
        try {
            const requestData = {
                userId: req.user?.id || 'anonymous',
                userEmail: req.user?.email || req.body.userEmail,
                userName: req.user?.name || req.body.userName,
                ...req.body
            };
            
            const result = await this.dbManager.requestConnection(requestData);
            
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

    // DBA 승인 API
    async approveRequest(req, res) {
        try {
            const { requestId } = req.params;
            const { approvalNote } = req.body;
            const dbaEmail = req.user?.email;
            
            const result = await this.dbManager.approveRequest(requestId, dbaEmail, approvalNote);
            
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

    // DBA 거부 API
    async rejectRequest(req, res) {
        try {
            const { requestId } = req.params;
            const { rejectionReason } = req.body;
            const dbaEmail = req.user?.email;
            
            const result = await this.dbManager.rejectRequest(requestId, dbaEmail, rejectionReason);
            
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

    // 쿼리 실행 API
    async executeQuery(req, res) {
        try {
            const { connectionId, query } = req.body;
            const userId = req.user?.id;
            
            const result = await this.dbManager.executeQuery(connectionId, query, userId);
            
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

    // 사용자 연결 목록 API
    async getUserConnections(req, res) {
        try {
            const userId = req.user?.id;
            const connections = this.dbManager.getUserConnections(userId);
            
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

    // 사용자 요청 목록 API
    async getUserRequests(req, res) {
        try {
            const userId = req.user?.id;
            const requests = this.dbManager.getUserRequests(userId);
            
            res.json({
                success: true,
                data: requests
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // DBA 전체 요청 조회 API
    async getAllRequests(req, res) {
        try {
            const dbaEmail = req.user?.email;
            const requests = this.dbManager.getAllRequests(dbaEmail);
            
            res.json({
                success: true,
                data: requests
            });
            
        } catch (error) {
            res.status(403).json({
                success: false,
                error: error.message
            });
        }
    }

    // 시스템 통계 API
    async getSystemStats(req, res) {
        try {
            const stats = this.dbManager.getSystemStats();
            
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

module.exports = { DatabaseConnectionManager, DatabaseAPIRouter };