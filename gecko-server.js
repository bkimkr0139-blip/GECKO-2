// GECKO-Assist Enhanced Server
// 종합 업무 자동화 플랫폼 - 이메일, API, DBA 승인, RPA 통합

require('dotenv').config();
const express = require('express');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const pdf = require('pdf-parse');

// 새로운 모듈들 import
const EmailManager = require('./modules/email-manager');
const APIManager = require('./modules/api-manager');
const DBAApprovalManager = require('./modules/dba-approval');
const RPAManager = require('./modules/rpa-manager');

const app = express();
const PORT = process.env.PORT || 3000;

// 미들웨어 설정
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname)));

// 데이터베이스 초기화
const db = new sqlite3.Database('gecko.db');

// 파일 업로드 설정
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = 'uploads';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir);
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        // 한글 파일명 올바른 처리
        const originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const timestamp = Date.now();
        // 파일명에서 특수문자 제거 및 안전한 파일명 생성
        const safeFilename = originalname
            .replace(/[<>:"/\\|?*]/g, '_')
            .replace(/\s+/g, '_');
        cb(null, `${timestamp}-${safeFilename}`);
    }
});

// 파일 필터 추가 (허용된 파일 타입만)
const fileFilter = (req, file, cb) => {
    const originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const allowedTypes = ['.txt', '.pdf', '.doc', '.docx'];
    const fileExt = path.extname(originalname.toLowerCase());
    
    if (allowedTypes.includes(fileExt)) {
        cb(null, true);
    } else {
        cb(new Error(`지원하지 않는 파일 형식입니다. 허용된 형식: ${allowedTypes.join(', ')}`), false);
    }
};

const upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB 제한
    }
});

// ====================================
// 1. 데이터베이스 시스템
// ====================================

class DatabaseManager {
    constructor(db) {
        this.db = db;
        this.initialized = false;
    }

    async initialize() {
        if (!this.initialized) {
            await this.initializeDatabase();
            this.initialized = true;
        }
    }

    async initializeDatabase() {
        console.log('🔄 데이터베이스 초기화 중...');
        
        try {
            // 테이블 생성을 순차적으로 실행
            await this.runQuery(`
                CREATE TABLE IF NOT EXISTS employees (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    position TEXT,
                    department TEXT,
                    email TEXT,
                    phone TEXT,
                    salary INTEGER,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            await this.runQuery(`
                CREATE TABLE IF NOT EXISTS sales (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    customer TEXT NOT NULL,
                    product TEXT NOT NULL,
                    amount REAL NOT NULL,
                    quantity INTEGER NOT NULL,
                    sale_date DATE NOT NULL,
                    sales_rep TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            await this.runQuery(`
                CREATE TABLE IF NOT EXISTS documents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    filename TEXT NOT NULL,
                    content TEXT NOT NULL,
                    file_path TEXT,
                    upload_date DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // 샘플 데이터 삽입
            await this.insertSampleData();
            
            console.log('✅ 데이터베이스 초기화 완료');
        } catch (error) {
            console.error('❌ 데이터베이스 초기화 실패:', error);
            throw error;
        }
    }

    async insertSampleData() {
        // 직원 샘플 데이터
        const employees = [
            ['EMP001', '김철수', 'IT팀장', 'IT개발팀', 'kim.cs@company.com', '010-1234-5678', 8000000],
            ['EMP002', '이영희', '인사팀장', '인사팀', 'lee.yh@company.com', '010-2345-6789', 7500000],
            ['EMP003', '박민수', '영업대표', '영업팀', 'park.ms@company.com', '010-3456-7890', 6500000],
            ['EMP004', '정수현', '마케팅매니저', '마케팅팀', 'jung.sh@company.com', '010-4567-8901', 6000000],
            ['EMP005', '한지민', '회계담당', '재무팀', 'han.jm@company.com', '010-5678-9012', 5500000]
        ];

        for (const emp of employees) {
            await this.runQuery(`
                INSERT OR IGNORE INTO employees 
                (id, name, position, department, email, phone, salary) 
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, emp);
        }

        // 판매 샘플 데이터
        const sales = [
            ['삼성전자', 'GECKO AI 솔루션', 50000000, 1, '2024-09-01', 'EMP003'],
            ['LG전자', 'GECKO 데이터 분석', 30000000, 1, '2024-09-05', 'EMP003'],
            ['현대자동차', 'GECKO 업무 자동화', 75000000, 1, '2024-09-10', 'EMP003'],
            ['네이버', 'GECKO 챗봇 시스템', 40000000, 1, '2024-09-12', 'EMP003'],
            ['카카오', 'GECKO 문서 관리', 25000000, 1, '2024-09-14', 'EMP003']
        ];

        for (const sale of sales) {
            await this.runQuery(`
                INSERT OR IGNORE INTO sales 
                (customer, product, amount, quantity, sale_date, sales_rep) 
                VALUES (?, ?, ?, ?, ?, ?)
            `, sale);
        }
    }

    // Promise 기반 실행 헬퍼
    runQuery(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    }

    // 자연어 쿼리 처리
    async processNaturalQuery(question) {
        const lowerQuestion = question.toLowerCase();
        
        try {
            // 직원 관련 쿼리
            if (lowerQuestion.includes('직원') || lowerQuestion.includes('사원') || lowerQuestion.includes('몇명')) {
                const results = await this.query(`
                    SELECT name, position, department, email, phone 
                    FROM employees 
                    ORDER BY name
                `);
                
                if (results.length > 0) {
                    let response = `👥 **직원 정보** (총 ${results.length}명)\n\n`;
                    results.forEach((emp, idx) => {
                        response += `${idx + 1}. **${emp.name}** (${emp.position})\n`;
                        response += `   📍 ${emp.department}\n`;
                        response += `   📧 ${emp.email}\n`;
                        response += `   📱 ${emp.phone}\n\n`;
                    });
                    return { success: true, response, data: results };
                }
            }

            // 판매/매출 관련 쿼리
            if (lowerQuestion.includes('판매') || lowerQuestion.includes('매출') || lowerQuestion.includes('판매량')) {
                const results = await this.query(`
                    SELECT customer, product, amount, sale_date, sales_rep 
                    FROM sales 
                    ORDER BY sale_date DESC
                `);
                
                if (results.length > 0) {
                    let response = `💰 **판매 실적** (총 ${results.length}건)\n\n`;
                    let totalAmount = 0;
                    
                    results.forEach((sale, idx) => {
                        response += `${idx + 1}. **${sale.customer}**\n`;
                        response += `   📦 ${sale.product}\n`;
                        response += `   💵 ${sale.amount.toLocaleString()}원\n`;
                        response += `   📅 ${sale.sale_date}\n`;
                        response += `   👤 담당: ${sale.sales_rep}\n\n`;
                        totalAmount += sale.amount;
                    });
                    
                    response += `📊 **총 매출액: ${totalAmount.toLocaleString()}원**`;
                    return { success: true, response, data: results };
                }
            }

            // 일반적인 회사 정보
            if (lowerQuestion.includes('회사') || lowerQuestion.includes('소개')) {
                const response = `🏢 **회사 정보**\n\nGECKO-Assist는 AI 기반 업무 자동화 솔루션을 제공하는 혁신적인 기업입니다.\n\n주요 제품:\n• AI 챗봇 시스템\n• 문서 관리 솔루션\n• 데이터 분석 도구\n• 업무 자동화 플랫폼`;
                return { success: true, response };
            }

            return { 
                success: false, 
                response: '죄송합니다. 해당 질문에 대한 데이터를 찾을 수 없습니다. "직원", "판매", "회사" 관련 질문을 해보세요.' 
            };

        } catch (error) {
            console.error('데이터베이스 쿼리 오류:', error);
            return { 
                success: false, 
                response: '데이터베이스 조회 중 오류가 발생했습니다.' 
            };
        }
    }

    // Promise 기반 쿼리 헬퍼
    query(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }
}

// ====================================
// 2. 문서 관리 시스템
// ====================================

class DocumentManager {
    constructor(db) {
        this.db = db;
        this.documents = new Map();
    }

    // 문서 업로드 및 처리
    async processDocument(file) {
        try {
            // 한글 파일명 올바르게 처리
            const originalFilename = Buffer.from(file.originalname, 'latin1').toString('utf8');
            const fileExtension = path.extname(originalFilename.toLowerCase());
            
            let content = '';
            
            // 파일 타입에 따른 내용 추출
            if (fileExtension === '.pdf') {
                // PDF 파일 처리
                const dataBuffer = fs.readFileSync(file.path);
                const pdfData = await pdf(dataBuffer);
                content = pdfData.text;
                console.log(`📄 PDF 파일 처리: ${originalFilename}, 페이지 수: ${pdfData.numpages}`);
            } else if (fileExtension === '.txt') {
                // 텍스트 파일 처리 (UTF-8 인코딩)
                content = fs.readFileSync(file.path, 'utf8');
            } else if (fileExtension === '.doc' || fileExtension === '.docx') {
                // Word 문서는 일단 텍스트로 처리 (나중에 전용 라이브러리 추가 가능)
                try {
                    content = fs.readFileSync(file.path, 'utf8');
                } catch {
                    content = `${fileExtension.toUpperCase()} 문서가 업로드되었지만, 내용을 추출할 수 없습니다. 파일명: ${originalFilename}`;
                }
            } else {
                throw new Error('지원하지 않는 파일 형식입니다.');
            }
            
            // 내용이 비어있거나 너무 짧으면 경고
            if (!content || content.trim().length < 10) {
                console.warn(`⚠️ 문서 내용이 비어있거나 너무 짧습니다: ${originalFilename}`);
                content = `파일이 업로드되었지만 내용을 추출할 수 없습니다. 파일명: ${originalFilename}`;
            }
            
            // 데이터베이스에 저장
            const result = await this.insertDocument(originalFilename, content, file.path);
            
            // 메모리에도 저장 (빠른 검색을 위해)
            this.documents.set(result.id.toString(), {
                id: result.id,
                filename: originalFilename,
                content,
                upload_date: new Date()
            });

            console.log(`✅ 문서 처리 완료: ${originalFilename} (내용 길이: ${content.length}자)`);
            
            return {
                success: true,
                id: result.id,
                filename: originalFilename,
                message: `문서 "${originalFilename}"이 성공적으로 업로드되었습니다. (내용 길이: ${content.length}자)`
            };

        } catch (error) {
            console.error('문서 처리 오류:', error);
            throw new Error(`문서 처리 실패: ${error.message}`);
        }
    }

    // 문서 검색
    async searchDocuments(query) {
        try {
            // 검색 키워드 추출 (문서에서, 파일에서 같은 전치사 제거)
            const cleanQuery = query
                .replace(/문서에서|파일에서|자료에서|내용에서/g, '')
                .replace(/에 대해|에 관해|에 대한|에 관한/g, '')
                .replace(/알려줘|말해줘|설명해줘|가르쳐줘/g, '')
                .trim();

            console.log(`🔍 문서 검색 키워드: "${cleanQuery}"`);

            if (!cleanQuery) {
                return {
                    success: false,
                    response: '구체적인 검색어를 입력해주세요. 예: "문서에서 계약 절차 알려줘"'
                };
            }

            const results = await this.queryDocuments(`
                SELECT id, filename, content 
                FROM documents 
                WHERE content LIKE ? OR filename LIKE ?
                ORDER BY upload_date DESC
            `, [`%${cleanQuery}%`, `%${cleanQuery}%`]);

            if (results.length === 0) {
                return {
                    success: false,
                    response: `"${cleanQuery}"에 대한 내용을 찾을 수 없습니다. 문서를 먼저 업로드하거나 다른 키워드로 검색해보세요.`
                };
            }

            // 스마트 답변 생성
            let response = `📚 **"${cleanQuery}"에 대한 정보**\n\n`;
            let foundRelevantInfo = false;
            
            results.forEach((doc, idx) => {
                // 관련 문단 찾기 (더 정교한 검색)
                const paragraphs = doc.content.split(/\n\s*\n/).filter(p => p.trim().length > 20);
                const relevantParagraphs = paragraphs.filter(paragraph => {
                    const lowerParagraph = paragraph.toLowerCase();
                    const lowerQuery = cleanQuery.toLowerCase();
                    return lowerParagraph.includes(lowerQuery);
                });

                if (relevantParagraphs.length > 0) {
                    foundRelevantInfo = true;
                    response += `**${doc.filename}**에서 찾은 내용:\n\n`;
                    
                    // 가장 관련성 높은 문단들을 선택 (최대 2개)
                    relevantParagraphs.slice(0, 2).forEach(paragraph => {
                        // 너무 긴 문단은 줄이기
                        const trimmedParagraph = paragraph.length > 300 
                            ? paragraph.substring(0, 300) + '...' 
                            : paragraph;
                        response += `${trimmedParagraph.trim()}\n\n`;
                    });
                    
                    if (relevantParagraphs.length > 2) {
                        response += `💡 이 문서에 관련 내용이 ${relevantParagraphs.length - 2}개 더 있습니다.\n\n`;
                    }
                } else {
                    // 키워드가 있지만 문맥상 관련성이 낮은 경우
                    const sentences = doc.content.split(/[.!?]/).filter(s => s.trim().length > 15);
                    const keywordSentences = sentences.filter(sentence => 
                        sentence.toLowerCase().includes(cleanQuery.toLowerCase())
                    );
                    
                    if (keywordSentences.length > 0) {
                        response += `**${doc.filename}**에서 "${cleanQuery}" 언급:\n`;
                        response += `${keywordSentences[0].trim()}\n\n`;
                        foundRelevantInfo = true;
                    }
                }
            });

            if (!foundRelevantInfo) {
                response = `❌ "${cleanQuery}"와 정확히 일치하는 내용을 찾지 못했습니다.\n\n`;
                response += `업로드된 문서 목록:\n`;
                results.forEach((doc, idx) => {
                    response += `• ${doc.filename}\n`;
                });
                response += `\n💡 더 구체적인 키워드나 다른 표현으로 다시 검색해보세요.`;
                
                return { success: false, response };
            }

            response += `📄 총 ${results.length}개 문서에서 검색 완료`;

            return { success: true, response, data: results };

        } catch (error) {
            console.error('문서 검색 오류:', error);
            return { 
                success: false, 
                response: '문서 검색 중 오류가 발생했습니다.' 
            };
        }
    }

    // 문서 데이터베이스 삽입
    insertDocument(filename, content, filepath) {
        return new Promise((resolve, reject) => {
            this.db.run(`
                INSERT INTO documents (filename, content, file_path) 
                VALUES (?, ?, ?)
            `, [filename, content, filepath], function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID });
            });
        });
    }

    // 문서 쿼리 헬퍼
    queryDocuments(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }

    // 업로드된 문서 목록
    async getDocumentList() {
        try {
            const results = await this.queryDocuments(`
                SELECT id, filename, upload_date 
                FROM documents 
                ORDER BY upload_date DESC
            `);
            return results;
        } catch (error) {
            console.error('문서 목록 조회 오류:', error);
            return [];
        }
    }
}

// ====================================
// 3. 통합 챗봇 시스템
// ====================================

class GeckoChatbot {
    constructor(dbManager, docManager, emailManager, apiManager, dbaManager, rpaManager) {
        this.dbManager = dbManager;
        this.docManager = docManager;
        this.emailManager = emailManager;
        this.apiManager = apiManager;
        this.dbaManager = dbaManager;
        this.rpaManager = rpaManager;
        
        // 이벤트 리스너 설정
        this.setupEventListeners();
    }

    setupEventListeners() {
        // 이메일 알림 이벤트
        if (this.emailManager) {
            this.emailManager.on('emailAlert', async (alertData) => {
                await this.processEmailAlert(alertData);
            });
        }

        // DBA 승인 이벤트
        if (this.dbaManager) {
            this.dbaManager.on('approvalProcessed', (data) => {
                console.log(`DBA 승인 처리: ${data.requestId} -> ${data.status}`);
            });
        }
    }

    async processMessage(message) {
        const lowerMessage = message.toLowerCase();
        
        try {
            console.log(`🤖 질문 처리: "${message}"`);

            // 1. 인사말 처리
            if (this.isGreeting(lowerMessage)) {
                return {
                    success: true,
                    source: 'greeting',
                    response: '안녕하세요! GECKO-Assist입니다. 🦎\n\n다음과 같은 질문을 도와드릴 수 있습니다:\n• 직원 정보 조회 (예: "직원이 몇 명이야?")\n• 판매 실적 확인 (예: "이번 달 매출은?")\n• 문서 내용 검색 (문서 업로드 후)\n• 회사 정보 문의\n\n무엇을 도와드릴까요?'
                };
            }

            // 2. 문서 관련 질문 먼저 확인 (명시적 키워드 우선)
            if (this.isDocumentQuestion(lowerMessage)) {
                console.log('📄 문서 검색 시도');
                const docResult = await this.docManager.searchDocuments(message);
                if (docResult.success) {
                    return {
                        success: true,
                        source: 'document',
                        response: docResult.response,
                        data: docResult.data
                    };
                } else {
                    // 문서 검색 실패 시 더 나은 안내
                    return {
                        success: true,
                        source: 'document',
                        response: docResult.response
                    };
                }
            }

            // 3. 데이터베이스 질문 처리
            if (this.isDatabaseQuestion(lowerMessage)) {
                console.log('🗄️ 데이터베이스 검색 시도');
                const dbResult = await this.dbManager.processNaturalQuery(message);
                if (dbResult.success) {
                    return {
                        success: true,
                        source: 'database',
                        response: dbResult.response,
                        data: dbResult.data
                    };
                }
                // 데이터베이스 검색 실패 시 오류 메시지
                return {
                    success: true,
                    source: 'database',
                    response: '데이터베이스에서 해당 정보를 찾을 수 없습니다. 다음과 같이 질문해보세요:\n• "직원이 몇 명이야?"\n• "판매 실적은?"\n• "회사 소개해주세요"'
                };
            }

            // 4. 기본 응답
            return {
                success: true,
                source: 'general',
                response: '죄송합니다. 질문을 이해하지 못했습니다.\n\n다음과 같이 질문해보세요:\n• "직원이 몇 명이야?"\n• "이번 달 판매량은?"\n• "문서에서 ○○에 대해 알려줘" (문서 업로드 후)\n• "회사 소개해줘"'
            };

        } catch (error) {
            console.error('챗봇 처리 오류:', error);
            return {
                success: false,
                source: 'error',
                response: '처리 중 오류가 발생했습니다. 다시 시도해주세요.'
            };
        }
    }

    isGreeting(message) {
        const greetings = ['안녕', '안녕하세요', '반가워', '안녕히계세요', '처음', '시작'];
        return greetings.some(greeting => message.includes(greeting));
    }

    isDocumentQuestion(message) {
        // 문서 관련 키워드가 명시적으로 포함된 경우에만 문서 검색
        const strongDocKeywords = ['문서에서', '파일에서', '자료에서', '내용에서'];
        const hasStrongDocKeyword = strongDocKeywords.some(keyword => message.includes(keyword));
        
        // 매우 명시적인 문서 키워드가 있으면 무조건 문서 검색
        if (hasStrongDocKeyword) {
            return true;
        }
        
        // 약한 문서 키워드는 데이터베이스 키워드와 충돌시 데이터베이스 우선
        const weakDocKeywords = ['문서', '어떻게', '방법', '절차'];
        const hasWeakDocKeyword = weakDocKeywords.some(keyword => message.includes(keyword));
        
        const dbKeywords = ['직원', '사원', '판매', '매출', '판매량', '현황', '목록', '명단', '몇명', '몇 명', '얼마', '회사'];
        const hasDbKeyword = dbKeywords.some(keyword => message.includes(keyword));
        
        // 약한 문서 키워드는 DB 키워드가 없을 때만 문서 검색
        return hasWeakDocKeyword && !hasDbKeyword;
    }

    isDatabaseQuestion(message) {
        const dbKeywords = ['직원', '사원', '판매', '매출', '판매량', '현황', '목록', '명단', '몇명', '몇 명', '얼마', '회사'];
        return dbKeywords.some(keyword => message.includes(keyword));
    }

    // 이메일 알림 처리
    async processEmailAlert(alertData) {
        try {
            console.log(`📧 이메일 알림 처리: ${alertData.keyword} - ${alertData.email.subject}`);
            
            let response = `이메일 알림이 감지되었습니다:\n\n`;
            response += `🔔 키워드: ${alertData.keyword}\n`;
            response += `📨 발신자: ${alertData.email.from}\n`;
            response += `📋 제목: ${alertData.email.subject}\n`;
            response += `⚡ 우선순위: ${alertData.email.priority}\n\n`;
            
            // 액션에 따른 자동 처리
            switch (alertData.action) {
                case 'high_priority_alert':
                    response += `🚨 긴급 이메일로 분류되었습니다. 즉시 확인이 필요합니다.`;
                    // 여기에 추가 자동화 로직 구현 가능
                    break;
                    
                case 'approval_request':
                    response += `✋ 승인 요청으로 분류되었습니다. 관련 워크플로우를 시작합니다.`;
                    // RPA 워크플로우 자동 실행 가능
                    break;
                    
                case 'issue_tracking':
                    response += `🔧 문제 추적으로 분류되었습니다. 이슈 관리 시스템에 등록합니다.`;
                    break;
                    
                default:
                    response += `일반 알림으로 처리되었습니다.`;
            }
            
            // AI 응답 저장
            await this.emailManager.processAIResponse(alertData.alertId, response);
            
        } catch (error) {
            console.error('이메일 알림 처리 오류:', error);
        }
    }
}

// ====================================
// 4. 시스템 초기화
// ====================================

const dbManager = new DatabaseManager(db);
const docManager = new DocumentManager(db);

// 새로운 매니저들 초기화
const config = {
    PORT: process.env.PORT || 3000,
    SECRET_KEY: process.env.SECRET_KEY || 'gecko-assist-secret',
    DBA_EMAIL: process.env.DBA_EMAIL || 'dba@company.com',
    DBA_APPROVAL_TIMEOUT: process.env.DBA_APPROVAL_TIMEOUT || 3600,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT || 587,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    EMAIL_HOST: process.env.EMAIL_HOST,
    EMAIL_PORT: process.env.EMAIL_PORT || 993,
    EMAIL_USER: process.env.EMAIL_USER,
    EMAIL_PASS: process.env.EMAIL_PASS,
    RPA_ENABLED: process.env.RPA_ENABLED !== 'false',
    PUPPETEER_HEADLESS: process.env.PUPPETEER_HEADLESS !== 'false',
    BASE_URL: process.env.BASE_URL || 'http://localhost:3000'
};

const emailManager = new EmailManager(config, db);
const apiManager = new APIManager(db, config);
const dbaManager = new DBAApprovalManager(db, config);
const rpaManager = new RPAManager(db, config);
const chatbot = new GeckoChatbot(dbManager, docManager, emailManager, apiManager, dbaManager, rpaManager);

// 비동기 초기화
async function initializeSystem() {
    await dbManager.initialize();
    console.log('🎉 전체 시스템 초기화 완료');
}

// ====================================
// 5. API 라우트
// ====================================

// 메인 페이지
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'gecko-main.html'));
});

// 채팅 API
app.post('/api/chat', async (req, res) => {
    try {
        const { message } = req.body;
        
        // 메시지 유효성 검사
        if (!message || typeof message !== 'string') {
            return res.json({ 
                success: true,
                data: {
                    message: '메시지를 입력해주세요.',
                    source: 'general',
                    timestamp: new Date().toISOString(),
                    originalQuestion: message || ''
                }
            });
        }
        
        // 빈 메시지 처리
        const trimmedMessage = message.trim();
        if (!trimmedMessage) {
            return res.json({ 
                success: true,
                data: {
                    message: '질문을 입력해주세요. 예시: "직원이 몇 명이야?", "회사 소개해주세요"',
                    source: 'general',
                    timestamp: new Date().toISOString(),
                    originalQuestion: message
                }
            });
        }
        
        // 메시지 길이 제한
        if (trimmedMessage.length > 500) {
            return res.json({ 
                success: true,
                data: {
                    message: '메시지가 너무 깁니다. 500자 이내로 입력해주세요.',
                    source: 'general',
                    timestamp: new Date().toISOString(),
                    originalQuestion: message
                }
            });
        }
        
        // 기본 보안 처리 (XSS, SQL 인젭션 방지)
        const sanitizedMessage = trimmedMessage
            .replace(/<script[^>]*>.*?<\/script>/gi, '')
            .replace(/<[^>]+>/g, '')
            .replace(/javascript:/gi, '')
            .replace(/on\w+=/gi, '');

        const result = await chatbot.processMessage(sanitizedMessage);
        
        res.json({
            success: result.success,
            data: {
                message: result.response,
                source: result.source,
                timestamp: new Date().toISOString(),
                originalQuestion: sanitizedMessage
            }
        });

    } catch (error) {
        console.error('채팅 API 오류:', error);
        res.status(500).json({ 
            success: false, 
            error: '서버 오류가 발생했습니다.' 
        });
    }
});

// 문서 업로드 API
app.post('/api/documents/upload', (req, res) => {
    upload.single('document')(req, res, async (err) => {
        try {
            // Multer 오류 처리
            if (err) {
                console.error('Multer 오류:', err);
                return res.json({ 
                    success: false, 
                    error: err.message 
                });
            }

            if (!req.file) {
                return res.json({ 
                    success: false, 
                    error: '파일을 선택해주세요.' 
                });
            }

            console.log('파일 업로드 시도:', {
                originalname: req.file.originalname,
                filename: req.file.filename,
                size: req.file.size,
                mimetype: req.file.mimetype
            });

            const result = await docManager.processDocument(req.file);
            res.json({ success: true, data: result });

        } catch (error) {
            console.error('문서 업로드 오류:', error);
            res.json({ 
                success: false, 
                error: `문서 처리 실패: ${error.message}` 
            });
        }
    });
});

// 문서 목록 API
app.get('/api/documents', async (req, res) => {
    try {
        const documents = await docManager.getDocumentList();
        res.json({ success: true, data: documents });
    } catch (error) {
        console.error('문서 목록 조회 오류:', error);
        res.status(500).json({ 
            success: false, 
            error: '문서 목록 조회 실패' 
        });
    }
});

// 시스템 상태 API
app.get('/api/status', async (req, res) => {
    try {
        const employeeCount = await dbManager.query('SELECT COUNT(*) as count FROM employees');
        const salesCount = await dbManager.query('SELECT COUNT(*) as count FROM sales');
        const documentCount = await docManager.queryDocuments('SELECT COUNT(*) as count FROM documents');

        res.json({
            success: true,
            data: {
                server: 'running',
                database: 'connected',
                employees: employeeCount[0].count,
                sales: salesCount[0].count,
                documents: documentCount[0].count,
                email_monitoring: emailManager.isMonitoring,
                rpa_enabled: config.RPA_ENABLED,
                timestamp: new Date().toISOString()
            }
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            error: '시스템 상태 조회 실패' 
        });
    }
});

// ====================================
// 이메일 관리 API
// ====================================

// 이메일 계정 등록
app.post('/api/email/accounts', async (req, res) => {
    try {
        const result = await emailManager.registerEmailAccount(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 키워드 알림 설정
app.post('/api/email/keywords', async (req, res) => {
    try {
        const { accountId, keyword, action, priority } = req.body;
        const result = await emailManager.addKeywordAlert(accountId, keyword, action, priority);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 이메일 모니터링 시작/중지
app.post('/api/email/monitoring/:action', async (req, res) => {
    try {
        const { action } = req.params;
        let result;
        
        if (action === 'start') {
            result = await emailManager.startEmailMonitoring();
        } else if (action === 'stop') {
            result = await emailManager.stopEmailMonitoring();
        } else {
            return res.status(400).json({ success: false, error: '유효하지 않은 액션입니다.' });
        }
        
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 이메일 알림 목록 조회
app.get('/api/email/alerts', async (req, res) => {
    try {
        const alerts = await emailManager.getEmailAlerts();
        res.json({ success: true, data: alerts });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 이메일 작업 목록 조회
app.get('/api/email/tasks', async (req, res) => {
    try {
        const { status } = req.query;
        const tasks = await emailManager.getEmailTasks(status);
        res.json({ success: true, data: tasks });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ====================================
// API 마켓플레이스 관리
// ====================================

// API 등록
app.post('/api/apis/register', async (req, res) => {
    try {
        const result = await apiManager.registerAPI(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// API 실행
app.post('/api/apis/execute/:apiName', async (req, res) => {
    try {
        const { apiName } = req.params;
        const { parameters, authData } = req.body;
        const result = await apiManager.executeAPI(apiName, parameters, authData);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 등록된 API 목록 조회
app.get('/api/apis', async (req, res) => {
    try {
        const { category } = req.query;
        const apis = await apiManager.getRegisteredAPIs(category);
        res.json({ success: true, data: apis });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 마켓플레이스 API 목록
app.get('/api/marketplace/apis', async (req, res) => {
    try {
        const apis = await apiManager.getMarketplaceAPIs();
        res.json({ success: true, data: apis });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// MCP 서버 등록
app.post('/api/mcp/servers', async (req, res) => {
    try {
        const result = await apiManager.registerMCPServer(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ====================================
// DBA 승인 워크플로우
// ====================================

// 데이터베이스 접근 승인 요청
app.post('/api/dba/request', async (req, res) => {
    try {
        const result = await dbaManager.requestDatabaseAccess(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 승인/거부 처리 (이메일 링크에서 호출)
app.get('/api/dba/approve', async (req, res) => {
    try {
        const { token, action, comment } = req.query;
        const result = await dbaManager.processApprovalResponse(token, action, 'web', comment);
        
        const html = `
            <html>
                <head><title>GECKO-Assist DBA 승인</title></head>
                <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                    <h2>${result.success ? '✅' : '❌'} ${action === 'approve' ? '승인' : '거부'} 처리</h2>
                    <p>${result.message || result.error}</p>
                    <p><small>요청 ID: ${result.requestId || 'Unknown'}</small></p>
                </body>
            </html>
        `;
        
        res.send(html);
    } catch (error) {
        res.status(500).send(`<h2>오류 발생</h2><p>${error.message}</p>`);
    }
});

// 승인된 쿼리 실행
app.post('/api/dba/execute/:requestId', async (req, res) => {
    try {
        const { requestId } = req.params;
        const { parameters } = req.body;
        const result = await dbaManager.executeApprovedQuery(requestId, parameters);
        res.json({ success: result.success, data: result.data, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 승인 요청 목록 조회
app.get('/api/dba/requests', async (req, res) => {
    try {
        const { status } = req.query;
        const requests = await dbaManager.getApprovalRequests(status);
        res.json({ success: true, data: requests });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// DBA 연락처 등록
app.post('/api/dba/contacts', async (req, res) => {
    try {
        const result = await dbaManager.registerDBA(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ====================================
// RPA 워크플로우 관리
// ====================================

// 워크플로우 생성
app.post('/api/rpa/workflows', async (req, res) => {
    try {
        const result = await rpaManager.createWorkflow(req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 워크플로우 실행
app.post('/api/rpa/workflows/:id/execute', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await rpaManager.executeWorkflow(parseInt(id), req.body);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 템플릿에서 워크플로우 생성
app.post('/api/rpa/workflows/from-template', async (req, res) => {
    try {
        const { templateName, workflowName, parameters } = req.body;
        const result = await rpaManager.createWorkflowFromTemplate(templateName, workflowName, parameters);
        res.json({ success: result.success, data: result, error: result.error });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 워크플로우 목록 조회
app.get('/api/rpa/workflows', async (req, res) => {
    try {
        const { status } = req.query;
        const workflows = await rpaManager.getWorkflows(status);
        res.json({ success: true, data: workflows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// RPA 템플릿 목록 조회
app.get('/api/rpa/templates', async (req, res) => {
    try {
        const { category } = req.query;
        const templates = await rpaManager.getRPATemplates(category);
        res.json({ success: true, data: templates });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 실행 로그 조회
app.get('/api/rpa/executions/:executionId/logs', async (req, res) => {
    try {
        const { executionId } = req.params;
        const logs = await rpaManager.getExecutionLogs(executionId);
        res.json({ success: true, data: logs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ====================================
// 6. 서버 시작
// ====================================

async function startServer() {
    try {
        // 먼저 시스템 초기화
        await initializeSystem();
        
        // 그 다음 서버 시작
        app.listen(PORT, () => {
            console.log(`
🦎 ====================================
   GECKO-Assist 서버 시작됨!
====================================

📍 URL: http://localhost:${PORT}
🔧 환경: 개발 모드
📊 기능:
   • 💬 AI 챗봇 (질문-답변)
   • 🗄️ 데이터베이스 자연어 쿼리
   • 📄 문서 업로드 및 검색
   • 📈 실시간 시스템 상태

💡 브라우저에서 http://localhost:${PORT} 접속

====================================
            `);
        });
        
    } catch (error) {
        console.error('❌ 서버 시작 실패:', error);
        process.exit(1);
    }
}

// 서버 시작
startServer();

// 프로세스 종료 처리
process.on('SIGINT', () => {
    console.log('\n🔄 서버 종료 중...');
    db.close((err) => {
        if (err) {
            console.error('데이터베이스 종료 오류:', err.message);
        } else {
            console.log('✅ 데이터베이스 연결 종료');
        }
        process.exit(0);
    });
});