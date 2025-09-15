// GECKO-Assist 데이터베이스 쿼리 시스템
// 자연어 질문을 SQL 쿼리로 변환하여 답변을 생성하는 시스템

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const natural = require('natural');
const compromise = require('compromise');

class DatabaseQuerySystem {
    constructor() {
        this.dbPath = path.join(__dirname, '../data/company.db');
        this.db = null;
        this.schema = null;
        this.queryTemplates = this.initializeQueryTemplates();
        this.entityMapping = this.initializeEntityMapping();
    }

    // 데이터베이스 연결
    async connect() {
        return new Promise((resolve, reject) => {
            this.db = new sqlite3.Database(this.dbPath, (err) => {
                if (err) {
                    reject(err);
                } else {
                    console.log('DB 쿼리 시스템 연결 성공');
                    resolve();
                }
            });
        });
    }

    // 스키마 정보 로드
    async loadSchema() {
        this.schema = {
            tables: {
                departments: {
                    columns: ['id', 'name', 'description', 'manager_id', 'budget', 'location'],
                    aliases: ['부서', '팀', '부문', '조직']
                },
                employees: {
                    columns: ['id', 'employee_id', 'name', 'email', 'phone', 'position', 'department_id', 'salary', 'hire_date', 'status'],
                    aliases: ['직원', '사원', '직원', '임직원', '근무자']
                },
                projects: {
                    columns: ['id', 'name', 'description', 'start_date', 'end_date', 'status', 'budget', 'manager_id', 'department_id', 'priority'],
                    aliases: ['프로젝트', '과제', '업무', '작업']
                },
                project_assignments: {
                    columns: ['id', 'project_id', 'employee_id', 'role', 'assigned_date'],
                    aliases: ['프로젝트참여', '할당', '배정']
                },
                leave_requests: {
                    columns: ['id', 'employee_id', 'leave_type', 'start_date', 'end_date', 'reason', 'status', 'approved_by'],
                    aliases: ['휴가', '휴가신청', '연차']
                },
                payroll: {
                    columns: ['id', 'employee_id', 'year', 'month', 'base_salary', 'bonus', 'deductions', 'net_salary', 'pay_date'],
                    aliases: ['급여', '월급', '연봉', '임금']
                }
            }
        };
    }

    // 쿼리 템플릿 초기화
    initializeQueryTemplates() {
        return {
            // 직원 관련 쿼리
            employee_list: {
                patterns: ['직원.*목록', '사원.*리스트', '누가.*있', '직원.*조회'],
                sql: `SELECT e.name, e.position, d.name as department, e.email, e.phone 
                      FROM employees e 
                      LEFT JOIN departments d ON e.department_id = d.id 
                      WHERE e.status = 'active'`,
                description: '전체 직원 목록'
            },
            employee_by_department: {
                patterns: ['(.+)팀.*직원', '(.+)부서.*사람', '(.+)에서.*근무'],
                sql: `SELECT e.name, e.position, e.email 
                      FROM employees e 
                      JOIN departments d ON e.department_id = d.id 
                      WHERE d.name LIKE '%{department}%' AND e.status = 'active'`,
                description: '부서별 직원 조회'
            },
            employee_salary: {
                patterns: ['(.+).*급여', '(.+).*연봉', '(.+).*월급'],
                sql: `SELECT name, position, salary 
                      FROM employees 
                      WHERE name LIKE '%{name}%'`,
                description: '직원 급여 정보'
            },

            // 부서 관련 쿼리
            department_list: {
                patterns: ['부서.*목록', '팀.*리스트', '어떤.*부서'],
                sql: `SELECT d.name, d.description, e.name as manager, d.budget, d.location 
                      FROM departments d 
                      LEFT JOIN employees e ON d.manager_id = e.id`,
                description: '부서 목록'
            },
            department_budget: {
                patterns: ['(.+).*예산', '(.+).*비용', '(.+).*돈'],
                sql: `SELECT name, budget, location 
                      FROM departments 
                      WHERE name LIKE '%{department}%'`,
                description: '부서 예산 정보'
            },

            // 프로젝트 관련 쿼리
            project_list: {
                patterns: ['프로젝트.*목록', '과제.*리스트', '어떤.*프로젝트'],
                sql: `SELECT p.name, p.description, p.status, p.start_date, p.end_date, e.name as manager 
                      FROM projects p 
                      LEFT JOIN employees e ON p.manager_id = e.id`,
                description: '프로젝트 목록'
            },
            project_status: {
                patterns: ['(.+).*상태', '(.+).*진행', '(.+).*완료'],
                sql: `SELECT name, status, start_date, end_date, budget 
                      FROM projects 
                      WHERE name LIKE '%{project}%'`,
                description: '프로젝트 상태'
            },
            project_by_employee: {
                patterns: ['(.+).*참여.*프로젝트', '(.+).*맡은.*프로젝트'],
                sql: `SELECT p.name, p.description, pa.role, p.status 
                      FROM projects p 
                      JOIN project_assignments pa ON p.id = pa.project_id 
                      JOIN employees e ON pa.employee_id = e.id 
                      WHERE e.name LIKE '%{name}%'`,
                description: '직원별 참여 프로젝트'
            },

            // 휴가 관련 쿼리
            leave_requests: {
                patterns: ['휴가.*신청', '연차.*현황', '휴가.*목록'],
                sql: `SELECT e.name, lr.leave_type, lr.start_date, lr.end_date, lr.status, lr.reason 
                      FROM leave_requests lr 
                      JOIN employees e ON lr.employee_id = e.id 
                      ORDER BY lr.start_date DESC`,
                description: '휴가 신청 현황'
            },
            leave_by_employee: {
                patterns: ['(.+).*휴가', '(.+).*연차'],
                sql: `SELECT lr.leave_type, lr.start_date, lr.end_date, lr.status, lr.reason 
                      FROM leave_requests lr 
                      JOIN employees e ON lr.employee_id = e.id 
                      WHERE e.name LIKE '%{name}%' 
                      ORDER BY lr.start_date DESC`,
                description: '직원별 휴가 현황'
            },

            // 복지IoT 판매 관련 쿼리
            iot_sales_total: {
                patterns: ['복지.*iot.*판매', 'iot.*판매.*현황', '복지.*판매량', 'iot.*판매량'],
                sql: `SELECT product_name, month, SUM(quantity_sold) as total_quantity, SUM(revenue) as total_revenue, 
                             COUNT(*) as sales_count
                      FROM welfare_iot_sales 
                      GROUP BY product_name, month 
                      ORDER BY month DESC, total_revenue DESC`,
                description: '복지IoT 판매 현황'
            },
            iot_sales_by_month: {
                patterns: ['(.+)월.*복지.*iot', '(.+)월.*iot.*판매', '(.+)월.*판매량'],
                sql: `SELECT product_name, quantity_sold, revenue, region, customer_type 
                      FROM welfare_iot_sales 
                      WHERE month LIKE '%{month}%' 
                      ORDER BY revenue DESC`,
                description: '월별 복지IoT 판매 현황'
            },
            iot_sales_by_region: {
                patterns: ['(.+)지역.*복지.*iot', '(.+)지역.*판매', '(.+).*복지.*iot.*판매'],
                sql: `SELECT region, SUM(quantity_sold) as total_quantity, SUM(revenue) as total_revenue, 
                             AVG(revenue) as avg_revenue
                      FROM welfare_iot_sales 
                      WHERE region LIKE '%{region}%' 
                      GROUP BY region 
                      ORDER BY total_revenue DESC`,
                description: '지역별 복지IoT 판매 현황'
            },
            iot_products: {
                patterns: ['복지.*iot.*제품', 'iot.*제품.*목록', '복지.*제품'],
                sql: `SELECT DISTINCT product_name, COUNT(*) as sales_count, 
                             SUM(quantity_sold) as total_quantity, SUM(revenue) as total_revenue
                      FROM welfare_iot_sales 
                      GROUP BY product_name 
                      ORDER BY total_revenue DESC`,
                description: '복지IoT 제품 목록'
            }
        };
    }

    // 엔티티 매핑 초기화 (한글명 -> 영문 테이블/컬럼명)
    initializeEntityMapping() {
        return {
            departments: {
                'IT개발팀': 'IT개발팀', 'IT팀': 'IT개발팀', '개발팀': 'IT개발팀',
                '인사팀': '인사팀', '인사부': '인사팀',
                '회계팀': '회계팀', '회계부': '회계팀', '재무팀': '회계팀',
                '영업팀': '영업팀', '영업부': '영업팀',
                '마케팅팀': '마케팅팀', '마케팅부': '마케팅팀'
            },
            employees: {
                '김철수': '김철수', '철수': '김철수',
                '이영희': '이영희', '영희': '이영희',
                '박민수': '박민수', '민수': '박민수',
                '정수현': '정수현', '수현': '정수현',
                '한지민': '한지민', '지민': '한지민',
                '최대호': '최대호', '대호': '최대호',
                '윤서영': '윤서영', '서영': '윤서영',
                '장호성': '장호성', '호성': '장호성',
                '권민정': '권민정', '민정': '권민정',
                '임태준': '임태준', '태준': '임태준'
            },
            projects: {
                'CRM': '고객관리시스템 구축',
                '고객관리': '고객관리시스템 구축',
                '홈페이지': '홈페이지 리뉴얼',
                'ERP': 'ERP 시스템 도입',
                '마케팅': '신제품 마케팅',
                '복지IoT': '복지IoT 시스템 개발',
                '복지iot': '복지IoT 시스템 개발',
                'IoT': '복지IoT 시스템 개발',
                'iot': '복지IoT 시스템 개발'
            },
            months: {
                '1월': '2023-01', '2월': '2023-02', '3월': '2023-03',
                '4월': '2023-04', '5월': '2023-05', '6월': '2023-06',
                '7월': '2023-07', '8월': '2023-08', '9월': '2023-09',
                '10월': '2023-10', '11월': '2023-11', '12월': '2023-12'
            },
            regions: {
                '서울': '서울', '경기': '경기', '부산': '부산',
                '대구': '대구', '광주': '광주', '대전': '대전',
                '인천': '인천', '울산': '울산'
            }
        };
    }

    // 자연어 질문을 SQL 쿼리로 변환
    async convertToSQL(question) {
        try {
            // 1. 질문 전처리
            const normalizedQuestion = this.normalizeQuestion(question);
            
            // 2. 엔티티 추출
            const entities = this.extractEntities(normalizedQuestion);
            
            // 3. 쿼리 템플릿 매칭
            const matchedTemplate = this.matchQueryTemplate(normalizedQuestion, entities);
            
            if (!matchedTemplate) {
                throw new Error('질문을 이해할 수 없습니다. 다른 방식으로 질문해 주세요.');
            }

            // 4. SQL 쿼리 생성
            const sql = this.buildSQL(matchedTemplate, entities);
            
            return {
                sql,
                template: matchedTemplate.key,
                description: matchedTemplate.description,
                entities
            };

        } catch (error) {
            console.error('SQL 변환 실패:', error);
            throw error;
        }
    }

    // 질문 정규화
    normalizeQuestion(question) {
        return question
            .toLowerCase()
            .replace(/[?！？。]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // 엔티티 추출 (사람 이름, 부서명, 프로젝트명 등)
    extractEntities(question) {
        const entities = {
            name: null,
            department: null,
            project: null,
            date: null,
            month: null,
            region: null
        };

        // 부서명 추출
        for (const [key, value] of Object.entries(this.entityMapping.departments)) {
            if (question.includes(key.toLowerCase())) {
                entities.department = value;
                break;
            }
        }

        // 직원명 추출
        for (const [key, value] of Object.entries(this.entityMapping.employees)) {
            if (question.includes(key)) {
                entities.name = value;
                break;
            }
        }

        // 프로젝트명 추출
        for (const [key, value] of Object.entries(this.entityMapping.projects)) {
            if (question.includes(key.toLowerCase())) {
                entities.project = value;
                break;
            }
        }

        // 월 추출
        for (const [key, value] of Object.entries(this.entityMapping.months)) {
            if (question.includes(key)) {
                entities.month = value;
                break;
            }
        }

        // 지역 추출
        for (const [key, value] of Object.entries(this.entityMapping.regions)) {
            if (question.includes(key)) {
                entities.region = value;
                break;
            }
        }

        // 날짜 추출 (간단한 패턴)
        const datePattern = /(\d{4})[년\-\/](\d{1,2})[월\-\/]?(\d{1,2})?일?/;
        const dateMatch = question.match(datePattern);
        if (dateMatch) {
            entities.date = dateMatch[0];
        }

        return entities;
    }

    // 쿼리 템플릿 매칭 (더 유연한 매칭)
    matchQueryTemplate(question, entities) {
        // 먼저 정확한 패턴 매칭 시도
        for (const [key, template] of Object.entries(this.queryTemplates)) {
            for (const pattern of template.patterns) {
                const regex = new RegExp(pattern, 'i');
                if (regex.test(question)) {
                    return { key, ...template };
                }
            }
        }
        
        // 패턴 매칭에 실패한 경우, 키워드 기반 매칭 시도
        return this.matchByKeywords(question, entities);
    }
    
    // 키워드 기반 매칭
    matchByKeywords(question, entities) {
        const lowerQuestion = question.toLowerCase();
        
        // 복지IoT 관련 키워드
        if (lowerQuestion.includes('복지') || lowerQuestion.includes('iot') || lowerQuestion.includes('판매')) {
            if (lowerQuestion.includes('판매량') || lowerQuestion.includes('현황') || lowerQuestion.includes('얼마')) {
                return { key: 'iot_sales_total', ...this.queryTemplates.iot_sales_total };
            }
        }
        
        // 직원 관련 키워드
        if (lowerQuestion.includes('직원') || lowerQuestion.includes('사원') || lowerQuestion.includes('누가')) {
            return { key: 'employee_list', ...this.queryTemplates.employee_list };
        }
        
        // 부서 관련 키워드
        if (lowerQuestion.includes('부서') || lowerQuestion.includes('팀')) {
            return { key: 'department_list', ...this.queryTemplates.department_list };
        }
        
        // 기본 응답을 위한 폴백
        return {
            key: 'general_help',
            sql: `SELECT '\uc548녕하세요! 다음과 같은 질문을 해보세요:\n
- \ubcf5지IoT 판매량은?
- 직원 목록을 보여주세요
- 부서 목록은?
- 9월 매출은?' as response`,
            description: '도움말 메시지'
        };
    }

    // SQL 쿼리 빌드
    buildSQL(template, entities) {
        let sql = template.sql;

        // 엔티티를 SQL 쿼리에 바인딩
        if (entities.name) {
            sql = sql.replace('{name}', entities.name);
        }
        if (entities.department) {
            sql = sql.replace('{department}', entities.department);
        }
        if (entities.project) {
            sql = sql.replace('{project}', entities.project);
        }
        if (entities.date) {
            sql = sql.replace('{date}', entities.date);
        }
        if (entities.month) {
            sql = sql.replace('{month}', entities.month);
        }
        if (entities.region) {
            sql = sql.replace('{region}', entities.region);
        }

        return sql;
    }

    // 쿼리 실행
    async executeQuery(sql) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    console.error('쿼리 실행 실패:', err.message);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // 결과를 자연어 답변으로 변환
    generateNaturalLanguageResponse(queryInfo, results) {
        if (!results || results.length === 0) {
            return "죄송합니다. 해당 조건에 맞는 데이터를 찾을 수 없습니다.";
        }

        const { template, description, entities } = queryInfo;
        let response = `${description} 결과입니다:\n\n`;

        // 템플릿별 응답 생성
        switch (template) {
            case 'employee_list':
                response += this.formatEmployeeList(results);
                break;
            case 'employee_by_department':
                response += `${entities.department}에 근무하는 직원들:\n`;
                response += this.formatEmployeeList(results);
                break;
            case 'department_list':
                response += this.formatDepartmentList(results);
                break;
            case 'project_list':
                response += this.formatProjectList(results);
                break;
            case 'leave_requests':
                response += this.formatLeaveList(results);
                break;
            default:
                response += this.formatGenericResults(results);
        }

        return response;
    }

    // 직원 목록 포맷팅
    formatEmployeeList(results) {
        return results.map((row, index) => {
            let info = `${index + 1}. ${row.name}`;
            if (row.position) info += ` (${row.position})`;
            if (row.department) info += ` - ${row.department}`;
            if (row.email) info += `\n   📧 ${row.email}`;
            if (row.phone) info += `\n   📱 ${row.phone}`;
            if (row.salary) info += `\n   💰 ${row.salary.toLocaleString()}원`;
            return info;
        }).join('\n\n');
    }

    // 부서 목록 포맷팅
    formatDepartmentList(results) {
        return results.map((row, index) => {
            let info = `${index + 1}. ${row.name}`;
            if (row.description) info += `\n   📋 ${row.description}`;
            if (row.manager) info += `\n   👤 팀장: ${row.manager}`;
            if (row.budget) info += `\n   💰 예산: ${row.budget.toLocaleString()}원`;
            if (row.location) info += `\n   📍 위치: ${row.location}`;
            return info;
        }).join('\n\n');
    }

    // 프로젝트 목록 포맷팅
    formatProjectList(results) {
        return results.map((row, index) => {
            let info = `${index + 1}. ${row.name}`;
            if (row.description) info += `\n   📋 ${row.description}`;
            if (row.status) info += `\n   📊 상태: ${this.getStatusKorean(row.status)}`;
            if (row.start_date) info += `\n   📅 시작일: ${row.start_date}`;
            if (row.end_date) info += `\n   📅 종료일: ${row.end_date}`;
            if (row.manager) info += `\n   👤 PM: ${row.manager}`;
            if (row.budget) info += `\n   💰 예산: ${row.budget.toLocaleString()}원`;
            return info;
        }).join('\n\n');
    }

    // 휴가 목록 포맷팅
    formatLeaveList(results) {
        return results.map((row, index) => {
            let info = `${index + 1}. ${row.name} - ${row.leave_type}`;
            info += `\n   📅 기간: ${row.start_date} ~ ${row.end_date}`;
            info += `\n   📊 상태: ${this.getLeaveStatusKorean(row.status)}`;
            if (row.reason) info += `\n   📝 사유: ${row.reason}`;
            return info;
        }).join('\n\n');
    }

    // 일반 결과 포맷팅
    formatGenericResults(results) {
        if (results.length === 1) {
            const row = results[0];
            return Object.entries(row)
                .map(([key, value]) => `${key}: ${value}`)
                .join('\n');
        }

        return results.map((row, index) => {
            const mainField = Object.values(row)[1] || Object.values(row)[0];
            return `${index + 1}. ${mainField}`;
        }).join('\n');
    }

    // 상태 한글 변환
    getStatusKorean(status) {
        const statusMap = {
            'active': '활성',
            'inactive': '비활성',
            'planning': '기획중',
            'in_progress': '진행중',
            'completed': '완료',
            'on_hold': '보류',
            'cancelled': '취소'
        };
        return statusMap[status] || status;
    }

    // 휴가 상태 한글 변환
    getLeaveStatusKorean(status) {
        const statusMap = {
            'pending': '승인대기',
            'approved': '승인',
            'rejected': '반려'
        };
        return statusMap[status] || status;
    }

    // 자연어 질문 처리 (전체 플로우)
    async processNaturalLanguageQuery(question) {
        try {
            if (!this.db) {
                await this.connect();
                await this.loadSchema();
            }

            // 1. SQL 변환
            const queryInfo = await this.convertToSQL(question);
            console.log('생성된 SQL:', queryInfo.sql);

            // 2. 쿼리 실행
            const results = await this.executeQuery(queryInfo.sql);

            // 3. 자연어 응답 생성
            const response = this.generateNaturalLanguageResponse(queryInfo, results);

            return {
                question,
                sql: queryInfo.sql,
                results,
                response,
                template: queryInfo.template,
                entities: queryInfo.entities
            };

        } catch (error) {
            console.error('자연어 쿼리 처리 실패:', error);
            
            let errorMessage = error.message;
            let response = `죄송합니다. 질문을 처리하는 중 오류가 발생했습니다.`;
            
            // 테이블이 없는 경우 특별 처리
            if (error.message.includes('no such table')) {
                const tableName = error.message.match(/no such table: (\w+)/)?.[1];
                response = `데이터베이스에 '${tableName}' 테이블이 없습니다. \n\n해결 방법:\n1. 통합 테스트 페이지에서 '샘플 데이터 초기화' 버튼을 클릭하세요.\n2. 또는 DB 관리자 페이지에서 '샘플 데이터 추가하기' 버튼을 클릭하세요.`;
                errorMessage = `테이블 누락: ${tableName}`;
            }
            
            return {
                question,
                error: errorMessage,
                response: response
            };
        }
    }

    // 연결 종료
    close() {
        if (this.db) {
            this.db.close();
        }
    }
}

// Express API 라우터
class DatabaseQueryAPIRouter {
    constructor() {
        this.querySystem = new DatabaseQuerySystem();
    }

    // 자연어 쿼리 API
    async processQuery(req, res) {
        try {
            const { question } = req.body;

            if (!question) {
                return res.status(400).json({
                    success: false,
                    error: '질문이 필요합니다.'
                });
            }

            const result = await this.querySystem.processNaturalLanguageQuery(question);

            res.json({
                success: true,
                data: result
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // DB 스키마 정보 API
    async getSchema(req, res) {
        try {
            await this.querySystem.loadSchema();
            
            res.json({
                success: true,
                data: this.querySystem.schema
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = { DatabaseQuerySystem, DatabaseQueryAPIRouter };