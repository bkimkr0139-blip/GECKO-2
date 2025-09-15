// GECKO-Assist 이메일 연동 및 AI 에이전트 후속 처리 시스템

class EmailManager {
    constructor() {
        this.emailAccounts = new Map(); // 등록된 이메일 계정들
        this.keywordAlerts = new Map(); // 키워드 알람 설정들
        this.emailMessages = new Map(); // 수신된 이메일 메시지들
        this.alertHistory = new Map(); // 알람 히스토리
        this.aiAgentTasks = new Map(); // AI 에이전트 처리 작업들
        
        // 시뮬레이션용 이메일 데이터
        this.initializeSampleEmails();
    }

    // 샘플 이메일 데이터 초기화
    initializeSampleEmails() {
        const sampleEmails = [
            {
                id: 'email_001',
                from: 'client@company.com',
                to: 'user@mycompany.com',
                subject: '긴급: 프로젝트 일정 변경 요청',
                body: '안녕하세요. 다음 주 프로젝트 미팅 일정을 변경해야 할 것 같습니다. 가능한 시간대를 알려주시면 감사하겠습니다.',
                receivedAt: new Date(Date.now() - 3600000).toISOString(), // 1시간 전
                isRead: false,
                keywords: ['긴급', '프로젝트']
            },
            {
                id: 'email_002',
                from: 'manager@company.com',
                to: 'user@mycompany.com',
                subject: '월간 보고서 제출 요청',
                body: '이번 달 월간 보고서를 다음 주 금요일까지 제출해주세요. 양식은 첨부 파일을 참고하시기 바랍니다.',
                receivedAt: new Date(Date.now() - 7200000).toISOString(), // 2시간 전
                isRead: false,
                keywords: ['보고서']
            },
            {
                id: 'email_003',
                from: 'system@jira.com',
                to: 'user@mycompany.com',
                subject: 'JIRA 이슈 할당: PROJ-1234',
                body: '새로운 이슈가 할당되었습니다. 우선순위: 높음, 마감일: 2024-01-20',
                receivedAt: new Date(Date.now() - 1800000).toISOString(), // 30분 전
                isRead: false,
                keywords: ['이슈', '할당']
            }
        ];

        sampleEmails.forEach(email => {
            this.emailMessages.set(email.id, email);
        });

        console.log('샘플 이메일 데이터 초기화 완료');
    }

    // 이메일 계정 등록
    async registerEmailAccount(userId, emailConfig) {
        try {
            this.validateEmailConfig(emailConfig);

            const accountId = this.generateAccountId();
            const account = {
                id: accountId,
                userId: userId,
                email: emailConfig.email,
                imapServer: emailConfig.imapServer,
                port: emailConfig.port,
                username: emailConfig.username,
                password: this.encryptPassword(emailConfig.password), // 실제로는 암호화
                isActive: true,
                lastSync: null,
                createdAt: new Date().toISOString()
            };

            // 연결 테스트
            await this.testEmailConnection(account);

            this.emailAccounts.set(accountId, account);

            console.log(`이메일 계정 등록 완료: ${emailConfig.email}`);
            return {
                accountId,
                status: 'registered',
                message: '이메일 계정이 성공적으로 등록되었습니다.'
            };

        } catch (error) {
            console.error('이메일 계정 등록 실패:', error);
            throw error;
        }
    }

    // 이메일 설정 유효성 검사
    validateEmailConfig(config) {
        const required = ['email', 'imapServer', 'port', 'username', 'password'];
        
        for (const field of required) {
            if (!config[field]) {
                throw new Error(`필수 필드가 누락되었습니다: ${field}`);
            }
        }

        // 이메일 형식 검사
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(config.email)) {
            throw new Error('올바른 이메일 형식이 아닙니다.');
        }
    }

    // 계정 ID 생성
    generateAccountId() {
        return `acc_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 비밀번호 암호화 (시뮬레이션)
    encryptPassword(password) {
        // 실제로는 bcrypt 등의 암호화 라이브러리 사용
        return btoa(password);
    }

    // 이메일 연결 테스트
    async testEmailConnection(account) {
        console.log(`이메일 연결 테스트: ${account.email}`);
        
        // 시뮬레이션: 95% 확률로 성공
        if (Math.random() < 0.95) {
            return { success: true, message: '이메일 연결 테스트 성공' };
        } else {
            throw new Error('이메일 연결 실패: IMAP 설정을 확인해주세요.');
        }
    }

    // 키워드 알람 설정
    async setKeywordAlert(userId, alertConfig) {
        try {
            const alertId = this.generateAlertId();
            const alert = {
                id: alertId,
                userId: userId,
                keywords: alertConfig.keywords,
                emailPattern: alertConfig.emailPattern || '', // 특정 발신자 패턴
                isActive: true,
                actionType: alertConfig.actionType || 'notify', // notify, autoReply, createTask
                aiPrompt: alertConfig.aiPrompt || '', // AI 에이전트에게 전달할 프롬프트
                createdAt: new Date().toISOString(),
                triggerCount: 0
            };

            this.keywordAlerts.set(alertId, alert);

            console.log(`키워드 알람 설정 완료: ${alertConfig.keywords.join(', ')}`);
            return {
                alertId,
                status: 'created',
                message: '키워드 알람이 설정되었습니다.'
            };

        } catch (error) {
            console.error('키워드 알람 설정 실패:', error);
            throw error;
        }
    }

    // 알람 ID 생성
    generateAlertId() {
        return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 이메일 동기화 (실제로는 IMAP 라이브러리 사용)
    async syncEmails(userId) {
        try {
            const userAccounts = Array.from(this.emailAccounts.values())
                .filter(account => account.userId === userId && account.isActive);

            let totalSynced = 0;

            for (const account of userAccounts) {
                const syncedCount = await this.syncAccountEmails(account);
                totalSynced += syncedCount;
                
                // 마지막 동기화 시간 업데이트
                account.lastSync = new Date().toISOString();
                this.emailAccounts.set(account.id, account);
            }

            return {
                success: true,
                totalSynced,
                message: `${totalSynced}개의 새 이메일이 동기화되었습니다.`
            };

        } catch (error) {
            console.error('이메일 동기화 실패:', error);
            throw error;
        }
    }

    // 계정별 이메일 동기화
    async syncAccountEmails(account) {
        console.log(`이메일 동기화 시작: ${account.email}`);
        
        // 시뮬레이션: 0-5개의 새 이메일
        const newEmailCount = Math.floor(Math.random() * 6);
        
        for (let i = 0; i < newEmailCount; i++) {
            const email = this.generateSampleEmail(account);
            this.emailMessages.set(email.id, email);
            
            // 키워드 알람 확인
            await this.checkKeywordAlerts(email);
        }

        return newEmailCount;
    }

    // 샘플 이메일 생성
    generateSampleEmail(account) {
        const subjects = [
            '회의 일정 안내',
            '프로젝트 업데이트',
            '긴급 검토 요청',
            '월간 보고서',
            '시스템 점검 공지'
        ];

        const senders = [
            'team@company.com',
            'manager@company.com',
            'client@external.com',
            'system@notification.com'
        ];

        const emailId = `email_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;

        return {
            id: emailId,
            accountId: account.id,
            from: senders[Math.floor(Math.random() * senders.length)],
            to: account.email,
            subject: subjects[Math.floor(Math.random() * subjects.length)],
            body: '이메일 본문 내용입니다. 실제 구현에서는 IMAP으로 받은 실제 내용이 들어갑니다.',
            receivedAt: new Date().toISOString(),
            isRead: false,
            keywords: this.extractKeywords(subjects[Math.floor(Math.random() * subjects.length)])
        };
    }

    // 키워드 추출
    extractKeywords(text) {
        const keywords = [];
        const keywordPatterns = ['긴급', '프로젝트', '회의', '보고서', '점검', '검토'];
        
        keywordPatterns.forEach(keyword => {
            if (text.includes(keyword)) {
                keywords.push(keyword);
            }
        });

        return keywords;
    }

    // 키워드 알람 확인
    async checkKeywordAlerts(email) {
        const userAlerts = Array.from(this.keywordAlerts.values())
            .filter(alert => alert.isActive);

        for (const alert of userAlerts) {
            let isTriggered = false;

            // 키워드 매칭 확인
            for (const keyword of alert.keywords) {
                if (email.subject.includes(keyword) || email.body.includes(keyword)) {
                    isTriggered = true;
                    break;
                }
            }

            // 이메일 패턴 확인
            if (alert.emailPattern && email.from.includes(alert.emailPattern)) {
                isTriggered = true;
            }

            if (isTriggered) {
                await this.triggerAlert(alert, email);
            }
        }
    }

    // 알람 트리거
    async triggerAlert(alert, email) {
        try {
            alert.triggerCount++;
            this.keywordAlerts.set(alert.id, alert);

            const alertRecord = {
                id: this.generateAlertRecordId(),
                alertId: alert.id,
                emailId: email.id,
                triggeredAt: new Date().toISOString(),
                actionTaken: alert.actionType,
                status: 'processing'
            };

            this.alertHistory.set(alertRecord.id, alertRecord);

            // 액션 타입에 따른 처리
            switch (alert.actionType) {
                case 'notify':
                    await this.sendNotification(alert, email);
                    break;
                case 'autoReply':
                    await this.sendAutoReply(alert, email);
                    break;
                case 'createTask':
                    await this.createAITask(alert, email);
                    break;
            }

            alertRecord.status = 'completed';
            this.alertHistory.set(alertRecord.id, alertRecord);

            console.log(`알람 트리거됨: ${alert.keywords.join(', ')} - ${email.subject}`);

        } catch (error) {
            console.error('알람 트리거 처리 실패:', error);
        }
    }

    // 알람 기록 ID 생성
    generateAlertRecordId() {
        return `record_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // 알림 전송
    async sendNotification(alert, email) {
        console.log('알림 전송:', {
            keywords: alert.keywords,
            subject: email.subject,
            from: email.from
        });

        // 실제 구현에서는 웹 푸시, 데스크톱 알림, 슬랙 등으로 전송
        return { success: true, message: '알림이 전송되었습니다.' };
    }

    // 자동 답장
    async sendAutoReply(alert, email) {
        const replyContent = alert.aiPrompt || '자동 답장: 메시지를 확인했습니다. 곧 답변드리겠습니다.';
        
        console.log('자동 답장 전송:', {
            to: email.from,
            subject: `Re: ${email.subject}`,
            content: replyContent
        });

        // 실제 구현에서는 SMTP로 답장 전송
        return { success: true, message: '자동 답장이 전송되었습니다.' };
    }

    // AI 작업 생성
    async createAITask(alert, email) {
        const taskId = this.generateTaskId();
        const task = {
            id: taskId,
            type: 'email_followup',
            alertId: alert.id,
            emailId: email.id,
            status: 'pending',
            createdAt: new Date().toISOString(),
            prompt: alert.aiPrompt || `다음 이메일에 대한 후속 작업을 제안해주세요: ${email.subject}`,
            emailContext: {
                from: email.from,
                subject: email.subject,
                body: email.body
            }
        };

        this.aiAgentTasks.set(taskId, task);

        // AI 에이전트 처리 시작
        await this.processAITask(task);

        return { taskId, message: 'AI 작업이 생성되었습니다.' };
    }

    // 작업 ID 생성
    generateTaskId() {
        return `task_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    }

    // AI 작업 처리
    async processAITask(task) {
        try {
            task.status = 'processing';
            this.aiAgentTasks.set(task.id, task);

            // AI 에이전트 응답 생성 (시뮬레이션)
            const response = await this.generateAIResponse(task);

            task.status = 'completed';
            task.completedAt = new Date().toISOString();
            task.result = response;

            this.aiAgentTasks.set(task.id, task);

            console.log(`AI 작업 완료: ${task.id}`);

        } catch (error) {
            task.status = 'failed';
            task.error = error.message;
            this.aiAgentTasks.set(task.id, task);
            console.error('AI 작업 처리 실패:', error);
        }
    }

    // AI 응답 생성
    async generateAIResponse(task) {
        const { emailContext } = task;
        
        // 시뮬레이션 응답
        const responses = {
            '긴급': {
                priority: 'high',
                actions: [
                    '즉시 발신자에게 확인 연락',
                    '관련 팀원들에게 상황 공유',
                    '일정 조정 검토'
                ],
                suggestedReply: '긴급한 내용 확인했습니다. 곧 연락드리겠습니다.'
            },
            '프로젝트': {
                priority: 'medium',
                actions: [
                    '프로젝트 현황 검토',
                    '관련 문서 준비',
                    '팀 회의 일정 확인'
                ],
                suggestedReply: '프로젝트 관련 내용 검토 후 답변드리겠습니다.'
            },
            '회의': {
                priority: 'medium',
                actions: [
                    '캘린더 일정 확인',
                    '회의 자료 준비',
                    '참석자들에게 확인'
                ],
                suggestedReply: '회의 일정 확인 중입니다. 곧 답변드리겠습니다.'
            }
        };

        // 키워드 기반 응답 선택
        let selectedResponse = responses['프로젝트']; // 기본값

        for (const [keyword, response] of Object.entries(responses)) {
            if (emailContext.subject.includes(keyword) || emailContext.body.includes(keyword)) {
                selectedResponse = response;
                break;
            }
        }

        return {
            analysis: `이메일 내용 분석: ${emailContext.subject}`,
            priority: selectedResponse.priority,
            recommendedActions: selectedResponse.actions,
            suggestedReply: selectedResponse.suggestedReply,
            timestamp: new Date().toISOString()
        };
    }

    // 사용자의 이메일 계정 목록
    getUserEmailAccounts(userId) {
        return Array.from(this.emailAccounts.values())
            .filter(account => account.userId === userId)
            .map(account => ({
                id: account.id,
                email: account.email,
                imapServer: account.imapServer,
                port: account.port,
                isActive: account.isActive,
                lastSync: account.lastSync,
                createdAt: account.createdAt
            }));
    }

    // 사용자의 키워드 알람 목록
    getUserKeywordAlerts(userId) {
        return Array.from(this.keywordAlerts.values())
            .filter(alert => alert.userId === userId)
            .map(alert => ({
                id: alert.id,
                keywords: alert.keywords,
                emailPattern: alert.emailPattern,
                actionType: alert.actionType,
                isActive: alert.isActive,
                triggerCount: alert.triggerCount,
                createdAt: alert.createdAt
            }));
    }

    // 사용자의 이메일 메시지 목록
    getUserEmails(userId, filters = {}) {
        const userAccounts = this.getUserEmailAccounts(userId);
        const accountIds = userAccounts.map(acc => acc.id);

        let emails = Array.from(this.emailMessages.values())
            .filter(email => !email.accountId || accountIds.includes(email.accountId));

        // 필터 적용
        if (filters.isRead !== undefined) {
            emails = emails.filter(email => email.isRead === filters.isRead);
        }

        if (filters.keyword) {
            emails = emails.filter(email => 
                email.subject.includes(filters.keyword) ||
                email.body.includes(filters.keyword) ||
                email.keywords.includes(filters.keyword)
            );
        }

        // 시간순 정렬
        emails.sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt));

        return emails;
    }

    // AI 작업 목록 조회
    getUserAITasks(userId) {
        // 사용자의 알람들을 통해 AI 작업 필터링
        const userAlerts = this.getUserKeywordAlerts(userId);
        const alertIds = userAlerts.map(alert => alert.id);

        return Array.from(this.aiAgentTasks.values())
            .filter(task => alertIds.includes(task.alertId))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    // 알람 히스토리 조회
    getUserAlertHistory(userId) {
        const userAlerts = this.getUserKeywordAlerts(userId);
        const alertIds = userAlerts.map(alert => alert.id);

        return Array.from(this.alertHistory.values())
            .filter(record => alertIds.includes(record.alertId))
            .sort((a, b) => new Date(b.triggeredAt) - new Date(a.triggeredAt));
    }

    // 이메일 읽음 처리
    markEmailAsRead(emailId) {
        const email = this.emailMessages.get(emailId);
        if (email) {
            email.isRead = true;
            this.emailMessages.set(emailId, email);
            return { success: true, message: '이메일이 읽음 처리되었습니다.' };
        }
        throw new Error('이메일을 찾을 수 없습니다.');
    }

    // 키워드 알람 비활성화
    deactivateKeywordAlert(alertId, userId) {
        const alert = this.keywordAlerts.get(alertId);
        if (!alert) {
            throw new Error('알람을 찾을 수 없습니다.');
        }

        if (alert.userId !== userId) {
            throw new Error('이 알람에 접근할 권한이 없습니다.');
        }

        alert.isActive = false;
        this.keywordAlerts.set(alertId, alert);

        return { success: true, message: '키워드 알람이 비활성화되었습니다.' };
    }
}

module.exports = { EmailManager };