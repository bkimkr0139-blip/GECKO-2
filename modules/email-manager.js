// GECKO-Assist Email Integration Module
// Handles email reading, keyword detection, and automated responses

const nodemailer = require('nodemailer');
const Imap = require('imap');
const { simpleParser } = require('mailparser');
const cron = require('node-cron');
const EventEmitter = require('events');

class EmailManager extends EventEmitter {
    constructor(config, db) {
        super();
        this.config = config;
        this.db = db;
        this.keywordAlerts = new Map();
        this.emailAccounts = new Map();
        this.isMonitoring = false;
        this.initializeDatabase();
    }

    async initializeDatabase() {
        const queries = [
            `CREATE TABLE IF NOT EXISTS email_accounts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                host TEXT NOT NULL,
                port INTEGER NOT NULL,
                username TEXT NOT NULL,
                password TEXT NOT NULL,
                secure BOOLEAN DEFAULT true,
                is_active BOOLEAN DEFAULT true,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS email_keywords (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id INTEGER,
                keyword TEXT NOT NULL,
                action TEXT NOT NULL,
                priority INTEGER DEFAULT 1,
                is_active BOOLEAN DEFAULT true,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (account_id) REFERENCES email_accounts (id)
            )`,
            `CREATE TABLE IF NOT EXISTS email_alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id INTEGER,
                keyword_id INTEGER,
                subject TEXT,
                sender TEXT,
                content TEXT,
                matched_keyword TEXT,
                status TEXT DEFAULT 'pending',
                ai_response TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                processed_at DATETIME,
                FOREIGN KEY (account_id) REFERENCES email_accounts (id),
                FOREIGN KEY (keyword_id) REFERENCES email_keywords (id)
            )`,
            `CREATE TABLE IF NOT EXISTS email_tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                alert_id INTEGER,
                task_type TEXT NOT NULL,
                task_description TEXT,
                assigned_to TEXT,
                status TEXT DEFAULT 'todo',
                priority INTEGER DEFAULT 1,
                due_date DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                completed_at DATETIME,
                FOREIGN KEY (alert_id) REFERENCES email_alerts (id)
            )`
        ];

        for (const query of queries) {
            await this.runQuery(query);
        }
    }

    // 이메일 계정 등록
    async registerEmailAccount(accountData) {
        try {
            const { name, email, host, port, username, password, secure = true } = accountData;
            
            // 연결 테스트
            const testResult = await this.testEmailConnection({
                host, port, user: username, password, tls: secure
            });

            if (!testResult.success) {
                return {
                    success: false,
                    error: `이메일 연결 실패: ${testResult.error}`
                };
            }

            const result = await this.runQuery(`
                INSERT INTO email_accounts (name, email, host, port, username, password, secure)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [name, email, host, port, username, password, secure]);

            const accountId = result.lastID;
            
            // 기본 키워드 설정
            const defaultKeywords = [
                { keyword: '긴급', action: 'high_priority_alert', priority: 3 },
                { keyword: '문제', action: 'issue_tracking', priority: 2 },
                { keyword: '승인', action: 'approval_request', priority: 2 },
                { keyword: '회의', action: 'schedule_task', priority: 1 }
            ];

            for (const kw of defaultKeywords) {
                await this.runQuery(`
                    INSERT INTO email_keywords (account_id, keyword, action, priority)
                    VALUES (?, ?, ?, ?)
                `, [accountId, kw.keyword, kw.action, kw.priority]);
            }

            console.log(`✅ 이메일 계정 등록 완료: ${email}`);
            
            return {
                success: true,
                accountId,
                message: `이메일 계정 "${name}" (${email})이 성공적으로 등록되었습니다.`
            };

        } catch (error) {
            console.error('이메일 계정 등록 오류:', error);
            return {
                success: false,
                error: `계정 등록 실패: ${error.message}`
            };
        }
    }

    // 키워드 알림 설정
    async addKeywordAlert(accountId, keyword, action, priority = 1) {
        try {
            const result = await this.runQuery(`
                INSERT INTO email_keywords (account_id, keyword, action, priority)
                VALUES (?, ?, ?, ?)
            `, [accountId, keyword, action, priority]);

            console.log(`🔔 키워드 알림 추가: "${keyword}" -> ${action}`);
            
            return {
                success: true,
                keywordId: result.lastID,
                message: `키워드 "${keyword}"에 대한 알림이 설정되었습니다.`
            };

        } catch (error) {
            console.error('키워드 알림 설정 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 이메일 모니터링 시작
    async startEmailMonitoring() {
        if (this.isMonitoring) {
            return { success: false, error: '이미 모니터링 중입니다.' };
        }

        try {
            const accounts = await this.getActiveEmailAccounts();
            
            if (accounts.length === 0) {
                return {
                    success: false,
                    error: '등록된 활성 이메일 계정이 없습니다.'
                };
            }

            // 각 계정에 대해 IMAP 연결 설정
            for (const account of accounts) {
                await this.setupImapConnection(account);
            }

            // 정기 이메일 체크 (5분마다)
            this.emailCheckCron = cron.schedule('*/5 * * * *', () => {
                this.checkAllEmails();
            });

            this.isMonitoring = true;
            console.log('📧 이메일 모니터링 시작됨');

            return {
                success: true,
                message: `${accounts.length}개 이메일 계정에 대한 모니터링을 시작했습니다.`
            };

        } catch (error) {
            console.error('이메일 모니터링 시작 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // IMAP 연결 설정
    async setupImapConnection(account) {
        const imap = new Imap({
            user: account.username,
            password: account.password,
            host: account.host,
            port: account.port,
            tls: account.secure,
            tlsOptions: { rejectUnauthorized: false }
        });

        this.emailAccounts.set(account.id, { account, imap, lastCheck: new Date() });

        imap.once('ready', () => {
            console.log(`📧 IMAP 연결 성공: ${account.email}`);
        });

        imap.once('error', (err) => {
            console.error(`IMAP 연결 오류 (${account.email}):`, err);
        });

        return new Promise((resolve, reject) => {
            imap.once('ready', resolve);
            imap.once('error', reject);
            imap.connect();
        });
    }

    // 모든 이메일 계정 체크
    async checkAllEmails() {
        console.log('📬 이메일 체크 중...');
        
        for (const [accountId, { account, imap }] of this.emailAccounts) {
            try {
                await this.checkEmailAccount(accountId, account, imap);
            } catch (error) {
                console.error(`이메일 체크 오류 (${account.email}):`, error);
            }
        }
    }

    // 특정 계정 이메일 체크
    async checkEmailAccount(accountId, account, imap) {
        return new Promise((resolve, reject) => {
            imap.openBox('INBOX', true, (err, box) => {
                if (err) {
                    reject(err);
                    return;
                }

                // 최근 미읽은 메일 검색
                const searchCriteria = ['UNSEEN'];
                const fetchOptions = {
                    bodies: '',
                    struct: true,
                    envelope: true
                };

                imap.search(searchCriteria, (err, results) => {
                    if (err) {
                        reject(err);
                        return;
                    }

                    if (results.length === 0) {
                        resolve();
                        return;
                    }

                    console.log(`📧 ${account.email}: ${results.length}개의 새 메시지`);

                    const fetch = imap.fetch(results, fetchOptions);
                    
                    fetch.on('message', (msg, seqno) => {
                        let buffer = '';
                        let attributes;

                        msg.on('body', (stream) => {
                            stream.on('data', (chunk) => {
                                buffer += chunk.toString('utf8');
                            });
                        });

                        msg.once('attributes', (attrs) => {
                            attributes = attrs;
                        });

                        msg.once('end', async () => {
                            try {
                                const parsed = await simpleParser(buffer);
                                await this.processIncomingEmail(accountId, parsed, attributes);
                            } catch (error) {
                                console.error('이메일 파싱 오류:', error);
                            }
                        });
                    });

                    fetch.once('error', reject);
                    fetch.once('end', resolve);
                });
            });
        });
    }

    // 수신 이메일 처리
    async processIncomingEmail(accountId, email, attributes) {
        try {
            const keywords = await this.getKeywordsForAccount(accountId);
            const subject = email.subject || '';
            const text = email.text || '';
            const from = email.from?.text || '';

            console.log(`📧 이메일 처리: "${subject}" from ${from}`);

            // 키워드 매칭
            for (const keyword of keywords) {
                const keywordText = keyword.keyword.toLowerCase();
                const emailContent = (subject + ' ' + text).toLowerCase();

                if (emailContent.includes(keywordText)) {
                    // 알림 생성
                    const alertResult = await this.createEmailAlert({
                        accountId,
                        keywordId: keyword.id,
                        subject,
                        sender: from,
                        content: text.substring(0, 1000), // 내용 제한
                        matchedKeyword: keyword.keyword,
                        priority: keyword.priority
                    });

                    if (alertResult.success) {
                        // AI 에이전트에게 처리 요청
                        this.emit('emailAlert', {
                            alertId: alertResult.alertId,
                            keyword: keyword.keyword,
                            action: keyword.action,
                            email: {
                                subject,
                                from,
                                content: text,
                                priority: keyword.priority
                            }
                        });
                    }
                    break; // 첫 번째 매칭된 키워드만 처리
                }
            }

        } catch (error) {
            console.error('이메일 처리 오류:', error);
        }
    }

    // 이메일 알림 생성
    async createEmailAlert(alertData) {
        try {
            const result = await this.runQuery(`
                INSERT INTO email_alerts 
                (account_id, keyword_id, subject, sender, content, matched_keyword)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [
                alertData.accountId,
                alertData.keywordId,
                alertData.subject,
                alertData.sender,
                alertData.content,
                alertData.matchedKeyword
            ]);

            console.log(`🚨 이메일 알림 생성: ${alertData.subject} (키워드: ${alertData.matchedKeyword})`);

            return {
                success: true,
                alertId: result.lastID
            };

        } catch (error) {
            console.error('알림 생성 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // AI 에이전트 응답 처리
    async processAIResponse(alertId, aiResponse) {
        try {
            await this.runQuery(`
                UPDATE email_alerts 
                SET ai_response = ?, status = 'processed', processed_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `, [aiResponse, alertId]);

            // 필요시 할 일 생성
            if (aiResponse.tasks && aiResponse.tasks.length > 0) {
                for (const task of aiResponse.tasks) {
                    await this.createEmailTask(alertId, task);
                }
            }

            return { success: true };

        } catch (error) {
            console.error('AI 응답 처리 오류:', error);
            return { success: false, error: error.message };
        }
    }

    // 이메일 기반 할 일 생성
    async createEmailTask(alertId, taskData) {
        try {
            const result = await this.runQuery(`
                INSERT INTO email_tasks 
                (alert_id, task_type, task_description, assigned_to, priority, due_date)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [
                alertId,
                taskData.type,
                taskData.description,
                taskData.assignedTo || 'system',
                taskData.priority || 1,
                taskData.dueDate
            ]);

            console.log(`📋 이메일 작업 생성: ${taskData.description}`);

            return {
                success: true,
                taskId: result.lastID
            };

        } catch (error) {
            console.error('작업 생성 오류:', error);
            return { success: false, error: error.message };
        }
    }

    // 이메일 연결 테스트
    async testEmailConnection(config) {
        return new Promise((resolve) => {
            const testImap = new Imap({
                user: config.user,
                password: config.password,
                host: config.host,
                port: config.port,
                tls: config.tls,
                connTimeout: 10000,
                authTimeout: 5000,
                tlsOptions: { rejectUnauthorized: false }
            });

            let resolved = false;

            testImap.once('ready', () => {
                if (!resolved) {
                    resolved = true;
                    testImap.end();
                    resolve({ success: true });
                }
            });

            testImap.once('error', (err) => {
                if (!resolved) {
                    resolved = true;
                    resolve({ 
                        success: false, 
                        error: err.message || '연결 실패'
                    });
                }
            });

            // 타임아웃 설정
            setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    testImap.end();
                    resolve({ 
                        success: false, 
                        error: '연결 시간 초과'
                    });
                }
            }, 15000);

            testImap.connect();
        });
    }

    // 헬퍼 메서드들
    async getActiveEmailAccounts() {
        return this.query('SELECT * FROM email_accounts WHERE is_active = 1');
    }

    async getKeywordsForAccount(accountId) {
        return this.query(`
            SELECT * FROM email_keywords 
            WHERE account_id = ? AND is_active = 1
            ORDER BY priority DESC
        `, [accountId]);
    }

    async getEmailAlerts(limit = 50) {
        return this.query(`
            SELECT ea.*, ek.keyword, ek.action, acc.email as account_email
            FROM email_alerts ea
            LEFT JOIN email_keywords ek ON ea.keyword_id = ek.id
            LEFT JOIN email_accounts acc ON ea.account_id = acc.id
            ORDER BY ea.created_at DESC
            LIMIT ?
        `, [limit]);
    }

    async getEmailTasks(status = null) {
        let query = `
            SELECT et.*, ea.subject, ea.sender
            FROM email_tasks et
            LEFT JOIN email_alerts ea ON et.alert_id = ea.id
        `;
        let params = [];

        if (status) {
            query += ' WHERE et.status = ?';
            params.push(status);
        }

        query += ' ORDER BY et.created_at DESC';
        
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

    // 정리 메서드
    async stopEmailMonitoring() {
        this.isMonitoring = false;
        
        if (this.emailCheckCron) {
            this.emailCheckCron.stop();
        }

        for (const [, { imap }] of this.emailAccounts) {
            if (imap.state !== 'disconnected') {
                imap.end();
            }
        }

        this.emailAccounts.clear();
        console.log('📧 이메일 모니터링 중지됨');

        return { success: true, message: '이메일 모니터링이 중지되었습니다.' };
    }
}

module.exports = EmailManager;