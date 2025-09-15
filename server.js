// GECKO-Assist Express 서버
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 한글 인코딩 설정
process.stdout.setEncoding('utf8');
process.stderr.setEncoding('utf8');
if (process.platform === 'win32') {
    require('child_process').exec('chcp 65001');
}

// 실제 RAG 시스템 import
const SimpleRAGSystem = require('./simple-rag');
const { RAGDocumentManager, RAGAPIRouter } = require('./api/rag-system');
const { DatabaseQuerySystem, DatabaseQueryAPIRouter } = require('./api/database-query-system');
const { IntegratedDBManager, DBManagerAPIRouter } = require('./api/db-manager');

class SystemManager {
    constructor() {
        // 실제 RAG 시스템 초기화
        this.ragSystem = new SimpleRAGSystem();
        this.ragDocManager = new RAGDocumentManager();
        this.dbQuerySystem = new DatabaseQuerySystem();

        // 데이터베이스 관리
        this.dbManager = {
            requests: new Map(),
            requestConnection: async (requestData) => {
                const requestId = `req_${Date.now()}`;
                console.log(`DB 연결 요청: ${requestData.dbType}`);
                return { requestId, status: 'pending', message: 'DBA 승인 요청이 전송되었습니다.' };
            },
            approveRequest: async (requestId, dbaEmail) => {
                console.log(`DB 요청 승인: ${requestId}`);
                return { status: 'approved', connectionId: `conn_${Date.now()}` };
            }
        };

        // API 마켓플레이스
        this.apiMarketplace = {
            marketplaceAPIs: this.initializeMarketplaceAPIs(),
            connectAPI: async (userId, apiId, credentials) => {
                console.log(`API 연결: ${apiId}`);
                return { connectionId: `conn_${Date.now()}`, status: 'connected' };
            }
        };

        // 이메일 시스템
        this.emailSystem = {
            accounts: new Map(),
            alerts: new Map(),
            registerAccount: async (userId, config) => {
                console.log(`이메일 계정 등록: ${config.email}`);
                return { accountId: `acc_${Date.now()}`, status: 'registered' };
            },
            setKeywordAlert: async (userId, alertConfig) => {
                console.log(`키워드 알람 설정: ${alertConfig.keywords.join(', ')}`);
                return { alertId: `alert_${Date.now()}`, status: 'created' };
            }
        };
    }

    initializeMarketplaceAPIs() {
        return [
            {
                id: 'slack-api',
                name: 'Slack API',
                description: '팀 커뮤니케이션 자동화 및 메시지 전송',
                category: 'Communication',
                provider: 'Slack Technologies',
                icon: 'fab fa-slack',
                rating: 4.8,
                installs: 15420
            },
            {
                id: 'google-calendar-api',
                name: 'Google Calendar API',
                description: '일정 관리 및 캘린더 통합',
                category: 'Productivity',
                provider: 'Google',
                icon: 'fab fa-google',
                rating: 4.6,
                installs: 8932
            },
            {
                id: 'notion-api',
                name: 'Notion API',
                description: '노션 워크스페이스 데이터 동기화',
                category: 'Productivity',
                provider: 'Notion Labs',
                icon: 'fas fa-file-alt',
                rating: 4.7,
                installs: 5647
            }
        ];
    }
}

// Express 앱 설정
const app = express();
const PORT = process.env.PORT || 3000;

// 시스템 매니저 초기화
const systemManager = new SystemManager();
const ragAPIRouter = new RAGAPIRouter();
const dbQueryAPIRouter = new DatabaseQueryAPIRouter();
const dbManagerAPIRouter = new DBManagerAPIRouter();

// 서버 시작 시 DB 초기화
async function initializeDatabase() {
    try {
        console.log('🔄 데이터베이스 초기화 시작...');
        await dbManagerAPIRouter.dbManager.addSampleData();
        console.log('✅ 데이터베이스 초기화 완료');
    } catch (error) {
        console.log('⚠️ DB 초기화 에러 (계속 진행):', error.message);
    }
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 정적 파일 제공
app.use(express.static(path.join(__dirname)));

// 파일 업로드 설정
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        // 한글 파일명 인코딩 처리
        const originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const timestamp = Date.now();
        const filename = `${timestamp}-${originalname}`;
        cb(null, filename);
    }
});
const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB 제한
    }
});

// 메인 페이지
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// API 라우트들
// =================

// RAG 문서 관리
app.post('/api/documents/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: '파일이 필요합니다.' });
        }

        const result = await systemManager.ragSystem.processDocument(req.file);
        
        res.json({
            success: true,
            message: `문서 "${result.filename}"이 성공적으로 RAG 시스템에 추가되었습니다. (${result.chunks}개 청크로 분할되었습니다)`,
            data: result
        });
    } catch (error) {
        console.error('문서 업로드 오류:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/rag/search', async (req, res) => {
    try {
        const { query } = req.body;
        if (!query) {
            return res.status(400).json({ error: '검색어가 필요합니다.' });
        }
        
        const results = systemManager.ragSystem.search(query, 5);
        
        res.json({
            success: true,
            data: { 
                query, 
                results,
                totalFound: results.length
            }
        });
    } catch (error) {
        console.error('RAG 검색 오류:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// DB 자연어 쿼리 시스템
app.post('/api/db/query', (req, res) => dbQueryAPIRouter.processQuery(req, res));
app.get('/api/db/schema', (req, res) => dbQueryAPIRouter.getSchema(req, res));

// DB 매니저 API
app.get('/api/db/status', (req, res) => dbManagerAPIRouter.getStatus(req, res));
app.get('/api/db/tables', (req, res) => dbManagerAPIRouter.getTables(req, res));
app.get('/api/db/tables/:tableName', (req, res) => dbManagerAPIRouter.getTableData(req, res));
app.post('/api/db/tables/:tableName', (req, res) => dbManagerAPIRouter.insertData(req, res));
app.put('/api/db/tables/:tableName/:id', (req, res) => dbManagerAPIRouter.updateData(req, res));
app.delete('/api/db/tables/:tableName/:id', (req, res) => dbManagerAPIRouter.deleteData(req, res));
app.post('/api/db/execute', (req, res) => dbManagerAPIRouter.executeQuery(req, res));
app.post('/api/db/sample-data', (req, res) => dbManagerAPIRouter.addSampleData(req, res));
app.post('/api/db/create-table', (req, res) => dbManagerAPIRouter.createTable(req, res));
app.post('/api/db/import-csv', upload.single('csvFile'), (req, res) => dbManagerAPIRouter.importCSV(req, res));
app.get('/api/db/export-csv/:tableName', (req, res) => dbManagerAPIRouter.exportCSV(req, res));

// 데이터베이스 관리
app.post('/api/database/request', async (req, res) => {
    try {
        const requestData = {
            userId: 'demo_user',
            userEmail: 'demo@company.com',
            userName: 'Demo User',
            ...req.body
        };
        
        const result = await systemManager.dbManager.requestConnection(requestData);
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, error: error.message });
    }
});

app.post('/api/database/approve/:requestId', async (req, res) => {
    try {
        const { requestId } = req.params;
        const result = await systemManager.dbManager.approveRequest(requestId, 'dba@company.com');
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, error: error.message });
    }
});

// API 마켓플레이스
app.get('/api/marketplace', (req, res) => {
    res.json({
        success: true,
        data: systemManager.apiMarketplace.marketplaceAPIs
    });
});

app.post('/api/marketplace/connect', async (req, res) => {
    try {
        const { apiId, credentials } = req.body;
        const userId = 'demo_user';
        
        const result = await systemManager.apiMarketplace.connectAPI(userId, apiId, credentials);
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, error: error.message });
    }
});

// 이메일 시스템
app.post('/api/email/register', async (req, res) => {
    try {
        const userId = 'demo_user';
        const result = await systemManager.emailSystem.registerAccount(userId, req.body);
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, error: error.message });
    }
});

app.post('/api/email/alerts', async (req, res) => {
    try {
        const userId = 'demo_user';
        const result = await systemManager.emailSystem.setKeywordAlert(userId, req.body);
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, error: error.message });
    }
});

// AI 채팅
app.post('/api/chat/message', async (req, res) => {
    try {
        const { message } = req.body;
        
        let aiResponse;
        let hasDocumentContext = false;
        let hasDbContext = false;
        let dbQueryResult = null;
        let sources = [];
        
        // 1. RAG 문서 검색 시도
        const ragResponse = await systemManager.ragSystem.queryDocuments(message);
        
        // 2. 데이터베이스 자연어 쿼리 시도
        try {
            dbQueryResult = await systemManager.dbQuerySystem.processNaturalLanguageQuery(message);
            if (dbQueryResult && !dbQueryResult.error) {
                hasDbContext = true;
            }
        } catch (dbError) {
            console.log('데이터베이스 쿼리 실패 (continue with other sources):', dbError.message);
            // DB 에러를 별도 처리하지 않고 계속 진행
        }
        
        // 3. 응답 생성 로직
        if (ragResponse.hasContext && hasDbContext) {
            // 문서와 DB 둘 다 정보가 있는 경우
            aiResponse = `📊 **종합 정보 검색 결과**\n\n`;
            aiResponse += `**📄 문서에서 찾은 정보:**\n${ragResponse.answer}\n\n`;
            aiResponse += `**📊 데이터베이스에서 찾은 정보:**\n${dbQueryResult.response}`;
            hasDocumentContext = true;
            sources = ragResponse.sources || [];
        } else if (ragResponse.hasContext) {
            // RAG에서만 정보가 있는 경우
            aiResponse = `📄 **문서 검색 결과:**\n${ragResponse.answer}`;
            hasDocumentContext = true;
            sources = ragResponse.sources || [];
        } else if (hasDbContext) {
            // DB에서만 정보가 있는 경우
            aiResponse = `📊 **데이터베이스 조회 결과:**\n${dbQueryResult.response}`;
            hasDocumentContext = true; // DB 정보도 컴텍스트로 간주
        } else {
            // 기본 응답 시스템
            const responses = {
                '안녕': '안녕하세요! GECKO-Assist입니다. 무엇을 도와드릴까요?',
                '문서': '문서 업로드 기능을 사용하여 PDF, DOC, TXT 파일을 업로드할 수 있습니다. 업로드된 문서는 RAG 시스템에 자동으로 등록되어 질문에 답변할 수 있습니다.',
                '데이터베이스': '데이터베이스 연결은 DBA의 승인이 필요합니다. 연결 목적을 상세히 작성해주시면 승인 요청을 진행하겠습니다.',
                'API': 'API 마켓플레이스에서 다양한 서비스를 연결하거나 직접 커스텀 API를 등록할 수 있습니다.',
                '이메일': '이메일 연동을 통해 키워드 알림을 설정하고 AI 에이전트가 후속 업무를 도와드릴 수 있습니다.',
                '도움말': `GECKO-Assist의 주요 기능:\n• 📄 문서 관리: RAG 기반 지능형 문서 검색\n• 🗄️ 데이터베이스: DBA 승인을 통한 안전한 DB 연결\n• 🔌 API 연결: 마켓플레이스 API 또는 커스텀 API 연동\n• 📧 이메일: 키워드 알림 및 AI 에이전트 자동 처리\n• 💬 AI 채팅: 업로드된 문서를 기반으로 질의응답`
            };
    
            // 키워드 매칭
            aiResponse = '죄송합니다. 문서를 업로드하시거나 다른 키워드로 질문해주세요. 기본 기능에 대한 도움말은 "도움말"이라고 입력해주세요.';
            
            for (const [keyword, response] of Object.entries(responses)) {
                if (message.includes(keyword)) {
                    aiResponse = response;
                    break;
                }
            }
        }

        // 시스템 상태 포함
        const systemStatus = systemManager.ragSystem.getSystemStatus();
        
        setTimeout(() => {
            res.json({
                success: true,
                data: {
                    message: aiResponse,
                    hasDocumentContext,
                    hasDbContext,
                    sources: sources,
                    dbQuery: dbQueryResult ? {
                        sql: dbQueryResult.sql,
                        template: dbQueryResult.template,
                        entities: dbQueryResult.entities
                    } : null,
                    systemInfo: {
                        documentsCount: systemStatus.totalDocuments,
                        chunksCount: systemStatus.totalChunks,
                        keywordsCount: systemStatus.totalKeywords
                    },
                    timestamp: new Date().toISOString()
                }
            });
        }, 800); // 0.8초 지연

    } catch (error) {
        console.error('AI 채팅 오류:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 시스템 상태
app.get('/api/system/status', (req, res) => {
    res.json({
        success: true,
        data: {
            server: 'running',
            timestamp: new Date().toISOString(),
            version: '1.0.0',
            features: {
                rag: 'active',
                database: 'active',
                api_marketplace: 'active',
                email: 'active',
                ai_chat: 'active'
            }
        }
    });
});

// 데모 데이터 생성
app.get('/api/demo/init', (req, res) => {
    // 샘플 데이터 생성
    const sampleData = {
        documents: [
            { id: 'doc_001', name: '프로젝트 명세서.pdf', uploadDate: '2024-01-15', size: '2.3MB' },
            { id: 'doc_002', name: '회의록.docx', uploadDate: '2024-01-14', size: '1.1MB' },
            { id: 'doc_003', name: '기술문서.txt', uploadDate: '2024-01-13', size: '0.5MB' }
        ],
        connections: [
            { id: 'conn_001', type: 'MySQL', host: 'localhost:3306', status: 'approved' },
            { id: 'conn_002', type: 'Slack API', provider: 'Slack', status: 'connected' },
            { id: 'conn_003', type: 'Google Calendar', provider: 'Google', status: 'connected' }
        ],
        emails: [
            { id: 'email_001', from: 'client@company.com', subject: '긴급: 프로젝트 일정 변경', time: '1시간 전', unread: true },
            { id: 'email_002', from: 'manager@company.com', subject: '월간 보고서 제출 요청', time: '2시간 전', unread: true },
            { id: 'email_003', from: 'system@jira.com', subject: 'JIRA 이슈 할당: PROJ-1234', time: '30분 전', unread: true }
        ],
        alerts: [
            { id: 'alert_001', keyword: '긴급', triggers: 5, status: 'active' },
            { id: 'alert_002', keyword: '프로젝트', triggers: 12, status: 'active' },
            { id: 'alert_003', keyword: '보고서', triggers: 3, status: 'active' }
        ]
    };

    res.json({
        success: true,
        message: 'Demo data initialized',
        data: sampleData
    });
});

// 404 핸들러
app.use((req, res) => {
    res.status(404).json({ 
        success: false, 
        error: 'API endpoint not found' 
    });
});

// 에러 핸들러
app.use((error, req, res, next) => {
    console.error('Server Error:', error);
    res.status(500).json({ 
        success: false, 
        error: 'Internal server error' 
    });
});

// 서버 시작
app.listen(PORT, async () => {
    console.log(`
🚀 GECKO-Assist Server is running!
    
📍 URL: http://localhost:${PORT}
🔧 Environment: Development
📝 Features:
   • RAG Document Management
   • Database Connection with DBA Approval
   • API Marketplace
   • Email Integration & AI Alerts
   • AI Chat Assistant

💡 Open your browser and go to http://localhost:${PORT}
    `);
    
    // DB 초기화 실행
    await initializeDatabase();
});

module.exports = app;