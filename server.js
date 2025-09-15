// GECKO-Assist Express 서버
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const AdvancedRAGSystem = require('./api/advanced-rag-system');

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
        // 고급 RAG 시스템 초기화
        this.ragSystem = new AdvancedRAGSystem();
        this.dbQuerySystem = new DatabaseQuerySystem();
        console.log('🦎 고급 RAG 시스템 초기화 완료');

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
    
    // 컴텍스트 기반 답변 생성 (개선된 버전)
    generateContextualAnswer(question, context) {
        const lowerQuestion = question.toLowerCase();
        
        // 질문 의도 분석 및 맞춤형 답변 생성
        if (lowerQuestion.includes('어떻게') || lowerQuestion.includes('방법') || lowerQuestion.includes('절차')) {
            return this.formatProcedureAnswer(context);
        } else if (lowerQuestion.includes('뭘') || lowerQuestion.includes('무엇') || lowerQuestion.includes('어떤') || lowerQuestion.includes('종류')) {
            return this.formatDefinitionAnswer(context);
        } else if (lowerQuestion.includes('언제') || lowerQuestion.includes('기간') || lowerQuestion.includes('일정') || lowerQuestion.includes('주기')) {
            return this.formatTimeAnswer(context);
        } else if (lowerQuestion.includes('누가') || lowerQuestion.includes('담당') || lowerQuestion.includes('책임') || lowerQuestion.includes('문의')) {
            return this.formatContactAnswer(context);
        } else if (lowerQuestion.includes('위치') || lowerQuestion.includes('어디') || lowerQuestion.includes('찾기')) {
            return this.formatLocationAnswer(context);
        } else {
            // 일반 정보 요청
            return this.formatGeneralAnswer(question, context);
        }
    }
    
    extractProcedureFromContext(context) {
        const procedureKeywords = ['절차', '단계', '방법', '과정', '순서', '진행'];
        const sentences = context.split(/[.!?]\s+/);
        
        const procedureSentences = sentences.filter(sentence => 
            procedureKeywords.some(keyword => sentence.includes(keyword))
        );
        
        return procedureSentences.length > 0 
            ? procedureSentences.join('. ') + '.'
            : context.substring(0, 300) + '...';
    }
    
    extractKeyInfoFromContext(context) {
        // 주요 내용 추출 (중요한 문장들 선별)
        const sentences = context.split(/[.!?]\s+/);
        return sentences.slice(0, 3).join('. ') + '.';
    }
    
    extractTimeInfoFromContext(context) {
        const timeKeywords = ['일정', '기간', '시간', '날짜', '주기적', '매월', '매주'];
        const sentences = context.split(/[.!?]\s+/);
        
        const timeSentences = sentences.filter(sentence => 
            timeKeywords.some(keyword => sentence.includes(keyword))
        );
        
        return timeSentences.length > 0 
            ? timeSentences.join('. ') + '.'
            : '시간과 관련된 구체적인 정보를 찾을 수 없습니다.';
    }
    
    extractPersonInfoFromContext(context) {
        const personKeywords = ['담당', '책임', '매니저', '팀장', '부서장', '문의'];
        const sentences = context.split(/[.!?]\s+/);
        
        const personSentences = sentences.filter(sentence => 
            personKeywords.some(keyword => sentence.includes(keyword))
        );
        
        return personSentences.length > 0 
            ? personSentences.join('. ') + '.'
            : '담당자 정보를 찾을 수 없습니다. 관련 부서나 상급자에게 문의하세요.';
    }
    
    // 절차/방법 답변 포매팅
    formatProcedureAnswer(context) {
        const steps = this.extractStepsFromContext(context);
        if (steps.length > 0) {
            let answer = '';
            steps.forEach((step, index) => {
                answer += `${index + 1}. ${step}\n`;
            });
            return answer.trim();
        }
        
        const procedures = this.extractKeyPhrases(context, ['절차', '방법', '단계', '과정']);
        return procedures.length > 0 ? procedures.join('\n') : this.getCleanContent(context, 300);
    }
    
    // 정의/설명 답변 포매팅
    formatDefinitionAnswer(context) {
        const definitions = this.extractKeyPhrases(context, ['이다', '랑', '은', '는', '기능', '역할']);
        const cleanContent = this.getCleanContent(context, 400);
        
        // 주요 내용을 구조화해서 반환
        const sentences = cleanContent.split(/[.!]/).filter(s => s.trim().length > 10);
        return sentences.slice(0, 3).join('.\n') + '.';
    }
    
    // 시간/일정 답변 포매팅
    formatTimeAnswer(context) {
        const timeInfo = this.extractKeyPhrases(context, ['일정', '기간', '시간', '날짜', '주기', '매월', '매주', '분기']);
        return timeInfo.length > 0 ? timeInfo.join('\n') : '구체적인 일정 정보가 없습니다.';
    }
    
    // 담당자/연락처 답변 포매팅
    formatContactAnswer(context) {
        const contacts = this.extractKeyPhrases(context, ['담당', '책임', '문의', '연락', '팀', '부서']);
        return contacts.length > 0 ? contacts.join('\n') : '담당 부서나 상급자에게 문의하세요.';
    }
    
    // 위치/찾기 답변 포매팅
    formatLocationAnswer(context) {
        const locations = this.extractKeyPhrases(context, ['에서', '위치', '주소', '경로', '사이트', '시스템', '다운로드']);
        return locations.length > 0 ? locations.join('\n') : this.getCleanContent(context, 250);
    }
    
    // 일반 답변 포매팅
    formatGeneralAnswer(question, context) {
        const cleanContent = this.getCleanContent(context, 350);
        const keyPoints = cleanContent.split(/[.!]/).filter(s => s.trim().length > 15);
        
        if (keyPoints.length > 1) {
            return keyPoints.slice(0, 3).map((point, index) => 
                `• ${point.trim()}`
            ).join('\n');
        }
        
        return cleanContent;
    }
    
    // 단계별 절차 추출
    extractStepsFromContext(context) {
        const stepPatterns = [
            /\d+\.[\s]*(.+?)(?=\d+\.|$)/g,
            /단계[\s]*\d+[\s]*:?[\s]*(.+?)(?=단계|$)/g,
            /첫\s*번째[\s]*:?[\s]*(.+?)(?=두\s*번째|다음|$)/g
        ];
        
        const steps = [];
        stepPatterns.forEach(pattern => {
            let match;
            while ((match = pattern.exec(context)) !== null) {
                const step = match[1].trim();
                if (step.length > 5 && step.length < 200) {
                    steps.push(step);
                }
            }
        });
        
        return [...new Set(steps)].slice(0, 5); // 중복 제거 및 상위 5개
    }
    
    // 키워드 기반 구문 추출
    extractKeyPhrases(context, keywords) {
        const sentences = context.split(/[.!?]\s+/);
        const relevantSentences = [];
        
        sentences.forEach(sentence => {
            if (keywords.some(keyword => sentence.includes(keyword)) && 
                sentence.trim().length > 10 && sentence.trim().length < 200) {
                relevantSentences.push(sentence.trim());
            }
        });
        
        return relevantSentences.slice(0, 3);
    }
    
    // 깨끗한 컨텐츠 추출
    getCleanContent(context, maxLength) {
        let content = context.trim();
        
        // 불필요한 기호 제거
        content = content.replace(/[\*\#\-\+\=]+/g, '');
        content = content.replace(/\s+/g, ' ');
        
        // 지정된 길이로 자르기
        if (content.length > maxLength) {
            content = content.substring(0, maxLength);
            const lastSentence = content.lastIndexOf('.');
            if (lastSentence > maxLength * 0.7) {
                content = content.substring(0, lastSentence + 1);
            } else {
                content += '...';
            }
        }
        
        return content;
    }
    
    // 데이터베이스 쿼리 실행
    async queryDatabase(question) {
        const lowerQuestion = question.toLowerCase();
        
        // 명확한 DB 관련 키워드 체크
        const dbKeywords = ['매출', '판매량', '복지iot', '직원', '사원', '부서', '수익', '금액', '수업', '수', '몇명', '몇개', '목록', '리스트'];
        const hasDBKeyword = dbKeywords.some(keyword => lowerQuestion.includes(keyword));
        
        if (!hasDBKeyword) {
            return {
                success: false,
                message: '데이터베이스와 관련없는 질문입니다.'
            };
        }
        
        // 직원 관련 쿼리
        if (lowerQuestion.includes('직원') || lowerQuestion.includes('사원') || lowerQuestion.includes('몇명')) {
            try {
                const results = await new Promise((resolve, reject) => {
                    this.db.all(`
                        SELECT 
                            name,
                            position,
                            email,
                            phone
                        FROM employees 
                        WHERE status = 'active'
                        ORDER BY name
                    `, (err, rows) => {
                        if (err) reject(err);
                        else resolve(rows);
                    });
                });
                
                return {
                    success: true,
                    data: results,
                    formatted: this.formatDatabaseResults(results, 'employees'),
                    message: `직원 데이터 ${results.length}건을 찾았습니다.`
                };
            } catch (error) {
                return {
                    success: false,
                    message: `데이터베이스 쿼리 중 오류가 발생했습니다: ${error.message}`
                };
            }
        }
        
        // 판매 및 매출 관련 쿼리
        if (lowerQuestion.includes('매출') || lowerQuestion.includes('판매량') || lowerQuestion.includes('복지iot')) {
            try {
                const results = await new Promise((resolve, reject) => {
                    this.db.all(`
                        SELECT 
                            customer_company,
                            product_name,
                            quantity,
                            price,
                            sale_date
                        FROM welfare_iot_sales 
                        ORDER BY sale_date DESC 
                        LIMIT 10
                    `, (err, rows) => {
                        if (err) reject(err);
                        else resolve(rows);
                    });
                });
                
                return {
                    success: true,
                    data: results,
                    formatted: this.formatDatabaseResults(results, 'sales'),
                    message: `판매 데이터 ${results.length}건을 찾았습니다.`
                };
            } catch (error) {
                return {
                    success: false,
                    message: `데이터베이스 쿼리 중 오류가 발생했습니다: ${error.message}`
                };
            }
        }
        
        return {
            success: false,
            message: '해당 질문에 대한 데이터베이스 정보를 찾을 수 없습니다.'
        };
    }
    
    // 데이터베이스 결과 포맷팅 함수
    formatDatabaseResults(results, type) {
        if (!results || results.length === 0) {
            return '조회된 데이터가 없습니다.';
        }
        
        if (type === 'sales') {
            let formattedText = '📊 **판매 데이터 조회 결과**\n\n';
            
            results.forEach((row, index) => {
                formattedText += `**${index + 1}. ${row.customer_company}**\n`;
                formattedText += `   - 제품: ${row.product_name}\n`;
                formattedText += `   - 수량: ${row.quantity}개\n`;
                formattedText += `   - 단가: ${row.price.toLocaleString()}원\n`;
                formattedText += `   - 총액: ${(row.quantity * row.price).toLocaleString()}원\n`;
                formattedText += `   - 판매일: ${new Date(row.sale_date).toLocaleDateString('ko-KR')}\n\n`;
            });
            
            // 요약 정보 추가
            const totalRevenue = results.reduce((sum, row) => sum + (row.quantity * row.price), 0);
            const totalQuantity = results.reduce((sum, row) => sum + row.quantity, 0);
            
            formattedText += `📈 **요약 정보**\n`;
            formattedText += `- 총 매출액: ${totalRevenue.toLocaleString()}원\n`;
            formattedText += `- 총 판매량: ${totalQuantity}개\n`;
            formattedText += `- 평균 단가: ${Math.round(totalRevenue / totalQuantity).toLocaleString()}원\n`;
            
            return formattedText;
        }
        
        if (type === 'employees') {
            let formattedText = '👥 **직원 데이터 조회 결과**\n\n';
            
            results.forEach((row, index) => {
                formattedText += `**${index + 1}. ${row.name}**\n`;
                formattedText += `   - 직책: ${row.position || '미지정'}\n`;
                formattedText += `   - 이메일: ${row.email}\n`;
                formattedText += `   - 전화: ${row.phone || '미등록'}\n\n`;
            });
            
            formattedText += `📈 **집계 정보**\n`;
            formattedText += `- 총 직원 수: ${results.length}명\n`;
            
            return formattedText;
        }
        
        // 기본 테이블 포맷
        return JSON.stringify(results, null, 2);
    }
    
    // 질문 인텐트 분류 (문서 vs 데이터베이스 vs LLM)
    classifyQuestionIntent(question) {
        const lowerQuestion = question.toLowerCase();
        
        // 일반적인 인사말 및 LLM 질문 먼저 처리
        const llmKeywords = [
            '안녕', '반가워', '고마워', '감사', '잠시', '잘가', 
            '날씨', '시간', '날짜', '주간예보', '기온',
            '비밀번호', '기밀', '패스워드', '시크릿', '기밀정보',
            '추측', '가정', '상상', '면밉', '개인적', '내생각',
            '양상량자', '그릴 것 같아', '아마도', '한 쌍각', '제 생각'
        ];
        
        // LLM 키워드 확인
        for (const keyword of llmKeywords) {
            if (lowerQuestion.includes(keyword)) {
                return { type: 'llm', confidence: 0.9, dbScore: 0, docScore: 0, llmScore: 3 };
            }
        }
        
        // DB 쿼리 관련 키워드 (구체적인 데이터 요청)
        const dbKeywords = [
            // 데이터 지표 및 수치
            '판매량', '매출', '수익', '매출액', '금액', '수량', '건수', '현황',
            '실적', '성과', '수익률', '통계', '총계', '집계', '평균', '최대', '최소',
            
            // 직원 및 인사 데이터
            '직원', '사원', '직원수', '인원', '급여', '연봉', '월급',
            '후보자', '지원자', '명단', '목록', '리스트',
            
            // 상품 및 비즈니스 데이터
            '복지iot', '제품', '서비스', '고객', '주문', '거래',
            '지역별', '기업별', '부서별', '팀별',
            
            // 데이터 조회 동사
            '얼마', '몇개', '몇명', '몇', '찾아줘', '보여줘',
            '조회', '알려줘', '알아와', '조사', '확인'
        ];
        
        // 문서 및 정책 관련 키워드 (절차, 가이드, 매뉴얼)
        const documentKeywords = [
            // 절차 및 방법
            '절차', '방법', '방법은', '어떻게', '어떻게해', '어떻게하는지',
            '단계', '과정', '순서', '규칙', '방식', '수순',
            
            // 매뉴얼 및 가이드
            '가이드', '매뉴얼', '도움말', '설명서', '사용법', '활용법',
            '사용법은', '활용방법', '사용법을', '사용방법은',
            
            // 정책 및 규정
            '정책', '규정', '지침', '기준', '요건', '조건',
            '원칙', '수칙', '법칙', '내규', '규정은',
            
            // AI 및 기술 개념 (문서에서 설명되는 경우)
            'ai에 대한', '인공지능에 대한', 'rag란', '챗봇이란',
            'gecko에 대한', '게코 시스템',
            
            // 문서 및 컨텐츠
            '문서', '콘텐츠', '내용', '소개', '개요',
            '문서에', '내용에', '자료에', '문서 내용'
        ];
        
        // 점수 시스템으로 판단
        let dbScore = 0;
        let docScore = 0;
        let llmScore = 0;
        
        dbKeywords.forEach(keyword => {
            if (lowerQuestion.includes(keyword)) {
                dbScore += 1;
            }
        });
        
        documentKeywords.forEach(keyword => {
            if (lowerQuestion.includes(keyword)) {
                docScore += 1;
            }
        });
        
        // 어떻게 질문은 문서에서 찾는 경우가 많음
        if (lowerQuestion.includes('어떻게') && !lowerQuestion.includes('현황') && !lowerQuestion.includes('조회')) {
            docScore += 3;
        }
        
        // 분명한 LLM 질문 패턴
        if (lowerQuestion.includes('란 무엇인가') || lowerQuestion.includes('이란 무엇') ||
            lowerQuestion.includes('오늘') || lowerQuestion.includes('기온') ||
            lowerQuestion.endsWith('?') && lowerQuestion.length < 10 && !dbScore && !docScore) {
            llmScore += 3;
        }
        
        // 최종 결정
        if (llmScore > 0 && llmScore >= dbScore && llmScore >= docScore) {
            return { type: 'llm', confidence: 0.8, dbScore, docScore, llmScore };
        } else if (dbScore > docScore) {
            return { type: 'database', confidence: dbScore / (dbScore + docScore + llmScore), dbScore, docScore, llmScore };
        } else if (docScore > dbScore) {
            return { type: 'document', confidence: docScore / (dbScore + docScore + llmScore), dbScore, docScore, llmScore };
        } else {
            // 동점이거나 둘 다 0인 경우 LLM 우선 (일반 질문으로 간주)
            return { type: 'llm', confidence: 0.3, dbScore, docScore, llmScore };
        }
    }
}

// Express 앱 설정
const app = express();
const PORT = process.env.PORT || 3000;

// 시스템 매니저 초기화
const { DatabaseValidator } = require('./api/db-validator');
const { IntelligentResponseSystem } = require('./api/intelligent-response-system');

const systemManager = new SystemManager();
const ragAPIRouter = new RAGAPIRouter();
const dbQueryAPIRouter = new DatabaseQueryAPIRouter();
const dbManagerAPIRouter = new DBManagerAPIRouter();
const databaseValidator = new DatabaseValidator();
const intelligentResponse = new IntelligentResponseSystem(
    systemManager.ragSystem, 
    systemManager.dbQuerySystem, 
    systemManager
);

// 서버 시작 시 DB 초기화
async function initializeDatabase() {
    try {
        console.log('🔄 데이터베이스 초기화 시작...');
        
        // 스키마 생성
        const fs = require('fs');
        const path = require('path');
        
        const schemaSQL = fs.readFileSync(path.join(__dirname, 'db-schema.sql'), 'utf8');
        const sampleDataSQL = fs.readFileSync(path.join(__dirname, 'sample-data.sql'), 'utf8');
        
        // SQLite 데이터베이스 연결
        const sqlite3 = require('sqlite3').verbose();
        const db = new sqlite3.Database('company.db');
        
        // 스키마 실행
        await new Promise((resolve, reject) => {
            db.exec(schemaSQL, (err) => {
                if (err) {
                    console.error('스키마 생성 에러:', err);
                    reject(err);
                } else {
                    console.log('✅ 데이터베이스 스키마 생성 완료');
                    resolve();
                }
            });
        });
        
        // 샘플 데이터 삽입
        await new Promise((resolve, reject) => {
            db.exec(sampleDataSQL, (err) => {
                if (err) {
                    console.log('⚠️ 샘플 데이터 삽입 에러 (계속 진행):', err.message);
                    resolve(); // 에러가 나도 계속
                } else {
                    console.log('✅ 샘플 데이터 삽입 완료');
                    resolve();
                }
            });
        });
        
        db.close();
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
        // 한글 파일명 인코딩 처리 - 여러 방식 시도
        let originalname;
        try {
            // UTF-8 디코딩 시도
            originalname = decodeURIComponent(file.originalname);
        } catch (e1) {
            try {
                // latin1 -> utf8 변환 시도
                originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
            } catch (e2) {
                // 실패 시 원본 사용
                originalname = file.originalname;
            }
        }
        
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
        
        // 파일명 인코딩 정리
        const cleanFilename = result.filename.replace(/^\d+-/, ''); // 타임스탬프 제거
        
        res.json({
            success: true,
            message: `문서 "${cleanFilename}"이 성공적으로 RAG 시스템에 추가되었습니다. (${result.chunks}개 청크로 분할되었습니다)`,
            data: {
                ...result,
                displayFilename: cleanFilename
            }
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
        
        // 고급 의미 검색 사용
        const results = await systemManager.ragSystem.semanticSearch(query, 5);
        
        res.json({
            success: true,
            data: { 
                query, 
                results,
                totalFound: results.length,
                searchType: 'semantic'
            }
        });
    } catch (error) {
        console.error('RAG 검색 오류:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// RAG 시스템 상태 API
app.get('/api/rag/status', async (req, res) => {
    try {
        const status = systemManager.ragSystem.getSystemStatus();
        res.json({
            success: true,
            data: status
        });
    } catch (error) {
        console.error('RAG 상태 조회 오류:', error);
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

// DB 검증 및 상태 확인 API
app.get('/api/db/validate', async (req, res) => {
    try {
        const validation = await databaseValidator.validateAllTables();
        res.json({ success: true, data: validation });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/db/validate/:tableName', async (req, res) => {
    try {
        const { tableName } = req.params;
        const tableInfo = await databaseValidator.validateTable(tableName);
        res.json({ success: true, data: tableInfo });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/db/quality/:tableName', async (req, res) => {
    try {
        const { tableName } = req.params;
        const qualityReport = await databaseValidator.checkDataQuality(tableName);
        res.json({ success: true, data: qualityReport });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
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

// AI 채팅 (지능형 시스템)
app.post('/api/chat/message', async (req, res) => {
    try {
        const { message } = req.body;
        
        console.log(`지능형 질의응답 요청: "${message}"`);
        
        // 지능형 시스템에서 답변 생성
        const intelligentResult = await intelligentResponse.generateIntelligentResponse(message);
        
        console.log(`답변 소스: ${intelligentResult.dataSource}, 신뢰도: ${intelligentResult.confidence}`);
        console.log('처리 과정:', intelligentResult.metadata.reasoning);
        
        // 응답 품질 평가
        const qualityEvaluation = intelligentResponse.evaluateResponseQuality(intelligentResult);
        
        // 시스템 상태 포함
        const systemStatus = systemManager.ragSystem.getSystemStatus();
        
        setTimeout(() => {
            res.json({
                success: true,
                data: {
                    message: intelligentResult.response,
                    dataSource: intelligentResult.dataSource,
                    confidence: intelligentResult.confidence,
                    hasReliableData: intelligentResult.hasReliableData,
                    sources: intelligentResult.sources,
                    quality: {
                        score: qualityEvaluation.score,
                        factors: qualityEvaluation.factors,
                        recommendations: qualityEvaluation.recommendations
                    },
                    metadata: intelligentResult.metadata,
                    systemInfo: {
                        documentsCount: systemStatus.totalDocuments,
                        chunksCount: systemStatus.totalChunks,
                        keywordsCount: systemStatus.totalKeywords
                    },
                    timestamp: intelligentResult.timestamp
                }
            });
        }, 500); // 0.5초 지연 (지능형 시스템이 빠름)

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