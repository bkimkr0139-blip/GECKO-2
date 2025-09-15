// GECKO-Assist DBA Approval Workflow Module
// Handles database access approval workflow with DBA confirmation

const nodemailer = require('nodemailer');
const crypto = require('crypto');
const { EventEmitter } = require('events');

class DBAApprovalManager extends EventEmitter {
    constructor(db, config) {
        super();
        this.db = db;
        this.config = config;
        this.pendingApprovals = new Map();
        this.approvedQueries = new Map();
        this.dbaContacts = [];
        this.initializeDatabase();
        this.setupEmailTransporter();
    }

    async initializeDatabase() {
        const queries = [
            `CREATE TABLE IF NOT EXISTS dba_contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                role TEXT DEFAULT 'DBA',
                is_primary BOOLEAN DEFAULT false,
                is_active BOOLEAN DEFAULT true,
                notification_preferences TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS approval_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT UNIQUE NOT NULL,
                requester TEXT NOT NULL,
                query_type TEXT NOT NULL,
                sql_query TEXT NOT NULL,
                justification TEXT,
                risk_level TEXT DEFAULT 'medium',
                status TEXT DEFAULT 'pending',
                submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                reviewed_by TEXT,
                reviewed_at DATETIME,
                approval_token TEXT,
                expires_at DATETIME,
                auto_approved BOOLEAN DEFAULT false
            )`,
            `CREATE TABLE IF NOT EXISTS approval_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                action TEXT NOT NULL,
                actor TEXT NOT NULL,
                comment TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (request_id) REFERENCES approval_requests (request_id)
            )`,
            `CREATE TABLE IF NOT EXISTS query_templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT,
                sql_template TEXT NOT NULL,
                risk_level TEXT DEFAULT 'low',
                auto_approve BOOLEAN DEFAULT false,
                parameters TEXT,
                category TEXT DEFAULT 'general',
                created_by TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`
        ];

        for (const query of queries) {
            await this.runQuery(query);
        }

        await this.initializeDefaultData();
    }

    async initializeDefaultData() {
        // 기본 DBA 연락처 (환경변수에서 가져옴)
        if (this.config.DBA_EMAIL) {
            try {
                const exists = await this.query(
                    'SELECT id FROM dba_contacts WHERE email = ?',
                    [this.config.DBA_EMAIL]
                );

                if (exists.length === 0) {
                    await this.runQuery(`
                        INSERT INTO dba_contacts (name, email, role, is_primary)
                        VALUES (?, ?, ?, ?)
                    `, ['System DBA', this.config.DBA_EMAIL, 'Senior DBA', true]);
                }
            } catch (error) {
                console.error('기본 DBA 연락처 설정 오류:', error);
            }
        }

        // 기본 쿼리 템플릿
        const defaultTemplates = [
            {
                name: 'select-employees',
                description: '직원 정보 조회',
                sql_template: 'SELECT {columns} FROM employees WHERE {conditions}',
                risk_level: 'low',
                auto_approve: true,
                parameters: '{"columns": ["name", "position", "department"], "conditions": "department = ?"}',
                category: 'read-only'
            },
            {
                name: 'select-sales',
                description: '판매 데이터 조회',
                sql_template: 'SELECT {columns} FROM sales WHERE {conditions} ORDER BY sale_date DESC',
                risk_level: 'low',
                auto_approve: true,
                parameters: '{"columns": ["customer", "product", "amount", "sale_date"], "conditions": "sale_date >= ?"}',
                category: 'read-only'
            },
            {
                name: 'insert-employee',
                description: '신규 직원 등록',
                sql_template: 'INSERT INTO employees (id, name, position, department, email, phone, salary) VALUES (?, ?, ?, ?, ?, ?, ?)',
                risk_level: 'high',
                auto_approve: false,
                category: 'write'
            },
            {
                name: 'update-employee',
                description: '직원 정보 수정',
                sql_template: 'UPDATE employees SET {fields} WHERE id = ?',
                risk_level: 'medium',
                auto_approve: false,
                category: 'write'
            }
        ];

        for (const template of defaultTemplates) {
            try {
                const exists = await this.query(
                    'SELECT id FROM query_templates WHERE name = ?',
                    [template.name]
                );

                if (exists.length === 0) {
                    await this.runQuery(`
                        INSERT INTO query_templates 
                        (name, description, sql_template, risk_level, auto_approve, parameters, category, created_by)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `, [
                        template.name, template.description, template.sql_template,
                        template.risk_level, template.auto_approve, template.parameters,
                        template.category, 'system'
                    ]);
                }
            } catch (error) {
                console.error(`기본 템플릿 생성 오류 (${template.name}):`, error);
            }
        }
    }

    setupEmailTransporter() {
        if (this.config.SMTP_HOST) {
            this.emailTransporter = nodemailer.createTransporter({
                host: this.config.SMTP_HOST,
                port: this.config.SMTP_PORT || 587,
                secure: this.config.SMTP_SECURE || false,
                auth: {
                    user: this.config.SMTP_USER,
                    pass: this.config.SMTP_PASS
                }
            });
        }
    }

    // DBA 연락처 등록
    async registerDBA(dbaData) {
        try {
            const { name, email, role = 'DBA', is_primary = false, notification_preferences } = dbaData;

            const result = await this.runQuery(`
                INSERT INTO dba_contacts (name, email, role, is_primary, notification_preferences)
                VALUES (?, ?, ?, ?, ?)
            `, [name, email, role, is_primary, JSON.stringify(notification_preferences)]);

            console.log(`✅ DBA 연락처 등록: ${name} (${email})`);

            return {
                success: true,
                dbaId: result.lastID,
                message: `DBA "${name}"이 등록되었습니다.`
            };

        } catch (error) {
            console.error('DBA 연락처 등록 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 데이터베이스 접근 승인 요청
    async requestDatabaseAccess(requestData) {
        try {
            const {
                requester,
                query_type,
                sql_query,
                justification,
                risk_level = 'medium'
            } = requestData;

            // 요청 ID 생성
            const requestId = crypto.randomBytes(16).toString('hex');
            const approvalToken = crypto.randomBytes(32).toString('hex');
            
            // 만료 시간 설정 (1시간 후)
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + (this.config.DBA_APPROVAL_TIMEOUT || 3600) / 3600);

            // 자동 승인 가능한지 확인
            const autoApproval = await this.checkAutoApproval(sql_query, risk_level);

            const result = await this.runQuery(`
                INSERT INTO approval_requests 
                (request_id, requester, query_type, sql_query, justification, risk_level, 
                 approval_token, expires_at, auto_approved, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                requestId, requester, query_type, sql_query, justification,
                risk_level, approvalToken, expiresAt.toISOString(),
                autoApproval, autoApproval ? 'approved' : 'pending'
            ]);

            // 이력 기록
            await this.addApprovalHistory(requestId, 'submitted', requester, justification);

            if (autoApproval) {
                await this.addApprovalHistory(requestId, 'auto_approved', 'system', 'Low risk query automatically approved');
                
                console.log(`✅ 쿼리 자동 승인: ${requestId}`);
                
                return {
                    success: true,
                    requestId,
                    status: 'approved',
                    message: '낮은 위험도 쿼리로 자동 승인되었습니다.',
                    autoApproved: true
                };
            } else {
                // DBA에게 승인 요청 이메일 발송
                await this.sendApprovalRequestEmail(requestId, requestData, approvalToken);
                
                console.log(`📋 승인 요청 생성: ${requestId} (위험도: ${risk_level})`);
                
                return {
                    success: true,
                    requestId,
                    status: 'pending',
                    message: 'DBA 승인 요청이 전송되었습니다. 승인을 기다려주세요.',
                    expiresAt: expiresAt.toISOString()
                };
            }

        } catch (error) {
            console.error('승인 요청 생성 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 자동 승인 가능 여부 확인
    async checkAutoApproval(sqlQuery, riskLevel) {
        try {
            // 위험도가 'low'이고 SELECT 쿼리인 경우 자동 승인
            const queryLower = sqlQuery.toLowerCase().trim();
            
            if (riskLevel === 'low' && queryLower.startsWith('select')) {
                // 위험한 키워드 체크
                const dangerousKeywords = ['delete', 'drop', 'truncate', 'alter', 'create', 'insert', 'update'];
                const hasDangerousKeywords = dangerousKeywords.some(keyword => 
                    queryLower.includes(keyword)
                );

                if (!hasDangerousKeywords) {
                    return true;
                }
            }

            // 등록된 템플릿과 매칭 확인
            const autoApprovalTemplates = await this.query(`
                SELECT * FROM query_templates 
                WHERE auto_approve = 1 AND risk_level = 'low'
            `);

            for (const template of autoApprovalTemplates) {
                if (this.matchesTemplate(sqlQuery, template.sql_template)) {
                    return true;
                }
            }

            return false;

        } catch (error) {
            console.error('자동 승인 확인 오류:', error);
            return false;
        }
    }

    // 쿼리와 템플릿 매칭 확인
    matchesTemplate(query, template) {
        try {
            // 간단한 패턴 매칭 (실제 구현에서는 더 정교한 로직 필요)
            const queryNormalized = query.toLowerCase().replace(/\s+/g, ' ').trim();
            const templateNormalized = template.toLowerCase().replace(/\{.*?\}/g, '.*').replace(/\s+/g, ' ').trim();
            
            const regex = new RegExp(templateNormalized);
            return regex.test(queryNormalized);
        } catch (error) {
            console.error('템플릿 매칭 오류:', error);
            return false;
        }
    }

    // DBA 승인 요청 이메일 발송
    async sendApprovalRequestEmail(requestId, requestData, approvalToken) {
        if (!this.emailTransporter) {
            console.log('이메일 설정이 없어 알림을 보낼 수 없습니다.');
            return;
        }

        try {
            const dbas = await this.query('SELECT * FROM dba_contacts WHERE is_active = 1');
            
            const approveUrl = `${this.config.BASE_URL || 'http://localhost:3000'}/api/dba/approve?token=${approvalToken}&action=approve`;
            const rejectUrl = `${this.config.BASE_URL || 'http://localhost:3000'}/api/dba/approve?token=${approvalToken}&action=reject`;

            const emailContent = `
                <h2>🔐 GECKO-Assist 데이터베이스 접근 승인 요청</h2>
                
                <h3>요청 정보</h3>
                <ul>
                    <li><strong>요청 ID:</strong> ${requestId}</li>
                    <li><strong>요청자:</strong> ${requestData.requester}</li>
                    <li><strong>쿼리 유형:</strong> ${requestData.query_type}</li>
                    <li><strong>위험도:</strong> ${requestData.risk_level}</li>
                    <li><strong>요청 시간:</strong> ${new Date().toLocaleString('ko-KR')}</li>
                </ul>

                <h3>실행할 SQL 쿼리</h3>
                <pre style="background-color: #f5f5f5; padding: 10px; border-radius: 5px;">
${requestData.sql_query}
                </pre>

                <h3>사유</h3>
                <p>${requestData.justification || '사유가 제공되지 않았습니다.'}</p>

                <h3>승인/거부</h3>
                <p>
                    <a href="${approveUrl}" style="background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; margin-right: 10px;">✅ 승인</a>
                    <a href="${rejectUrl}" style="background-color: #f44336; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">❌ 거부</a>
                </p>

                <p><small>이 요청은 ${new Date(Date.now() + (this.config.DBA_APPROVAL_TIMEOUT || 3600) * 1000).toLocaleString('ko-KR')}에 만료됩니다.</small></p>
            `;

            for (const dba of dbas) {
                await this.emailTransporter.sendMail({
                    from: this.config.SMTP_USER,
                    to: dba.email,
                    subject: `[GECKO-Assist] 데이터베이스 접근 승인 요청 - ${requestId}`,
                    html: emailContent
                });

                console.log(`📧 승인 요청 이메일 발송: ${dba.email}`);
            }

        } catch (error) {
            console.error('승인 요청 이메일 발송 오류:', error);
        }
    }

    // 승인/거부 처리
    async processApprovalResponse(token, action, dbaId = null, comment = '') {
        try {
            const request = await this.query(`
                SELECT * FROM approval_requests 
                WHERE approval_token = ? AND status = 'pending' AND expires_at > datetime('now')
            `, [token]);

            if (request.length === 0) {
                return {
                    success: false,
                    error: '유효하지 않거나 만료된 승인 토큰입니다.'
                };
            }

            const requestData = request[0];
            const newStatus = action === 'approve' ? 'approved' : 'rejected';
            
            // 승인/거부 상태 업데이트
            await this.runQuery(`
                UPDATE approval_requests 
                SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
                WHERE approval_token = ?
            `, [newStatus, dbaId || 'unknown', token]);

            // 이력 기록
            await this.addApprovalHistory(
                requestData.request_id, 
                action === 'approve' ? 'approved' : 'rejected',
                dbaId || 'unknown',
                comment
            );

            console.log(`${action === 'approve' ? '✅' : '❌'} 승인 처리: ${requestData.request_id} -> ${newStatus}`);

            // 결과 알림 이벤트 발생
            this.emit('approvalProcessed', {
                requestId: requestData.request_id,
                status: newStatus,
                requester: requestData.requester,
                sqlQuery: requestData.sql_query,
                reviewedBy: dbaId
            });

            return {
                success: true,
                requestId: requestData.request_id,
                status: newStatus,
                message: `요청이 ${action === 'approve' ? '승인' : '거부'}되었습니다.`
            };

        } catch (error) {
            console.error('승인 처리 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 승인된 쿼리 실행
    async executeApprovedQuery(requestId, actualParameters = []) {
        try {
            const request = await this.query(`
                SELECT * FROM approval_requests 
                WHERE request_id = ? AND status = 'approved'
            `, [requestId]);

            if (request.length === 0) {
                return {
                    success: false,
                    error: '승인되지 않은 요청이거나 존재하지 않는 요청입니다.'
                };
            }

            const requestData = request[0];
            
            // 만료 시간 확인
            if (new Date() > new Date(requestData.expires_at)) {
                return {
                    success: false,
                    error: '승인된 요청이 만료되었습니다.'
                };
            }

            console.log(`🔄 승인된 쿼리 실행: ${requestId}`);
            
            // 실제 쿼리 실행 (읽기 전용)
            if (requestData.sql_query.toLowerCase().trim().startsWith('select')) {
                const results = await this.query(requestData.sql_query, actualParameters);
                
                // 실행 이력 기록
                await this.addApprovalHistory(
                    requestId, 
                    'executed', 
                    requestData.requester, 
                    `Query executed successfully, returned ${results.length} rows`
                );

                return {
                    success: true,
                    data: results,
                    message: '쿼리가 성공적으로 실행되었습니다.'
                };
            } else {
                // 쓰기 쿼리는 추가 보안 검사 후 실행
                return {
                    success: false,
                    error: '쓰기 쿼리 실행은 추가 구현이 필요합니다.'
                };
            }

        } catch (error) {
            console.error('승인된 쿼리 실행 오류:', error);
            
            // 오류 이력 기록
            await this.addApprovalHistory(
                requestId, 
                'execution_failed', 
                'system', 
                `Execution failed: ${error.message}`
            );

            return {
                success: false,
                error: `쿼리 실행 실패: ${error.message}`
            };
        }
    }

    // 승인 이력 기록
    async addApprovalHistory(requestId, action, actor, comment = '') {
        try {
            await this.runQuery(`
                INSERT INTO approval_history (request_id, action, actor, comment)
                VALUES (?, ?, ?, ?)
            `, [requestId, action, actor, comment]);
        } catch (error) {
            console.error('승인 이력 기록 오류:', error);
        }
    }

    // 조회 메서드들
    async getApprovalRequests(status = null, limit = 50) {
        let query = 'SELECT * FROM approval_requests';
        let params = [];

        if (status) {
            query += ' WHERE status = ?';
            params.push(status);
        }

        query += ' ORDER BY submitted_at DESC LIMIT ?';
        params.push(limit);

        return this.query(query, params);
    }

    async getApprovalHistory(requestId) {
        return this.query(`
            SELECT * FROM approval_history 
            WHERE request_id = ? 
            ORDER BY timestamp DESC
        `, [requestId]);
    }

    async getDBAContacts() {
        return this.query('SELECT * FROM dba_contacts WHERE is_active = 1 ORDER BY is_primary DESC, name');
    }

    async getQueryTemplates(category = null) {
        let query = 'SELECT * FROM query_templates';
        let params = [];

        if (category) {
            query += ' WHERE category = ?';
            params.push(category);
        }

        query += ' ORDER BY category, name';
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

module.exports = DBAApprovalManager;