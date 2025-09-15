// GECKO-Assist 샘플 데이터베이스 설정
// SQLite를 사용한 회사 관리 시스템 데이터베이스

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class DatabaseSetup {
    constructor() {
        this.dbPath = path.join(__dirname, '../data/company.db');
        this.db = null;
    }

    // 데이터베이스 연결
    connect() {
        return new Promise((resolve, reject) => {
            this.db = new sqlite3.Database(this.dbPath, (err) => {
                if (err) {
                    console.error('데이터베이스 연결 실패:', err.message);
                    reject(err);
                } else {
                    console.log('SQLite 데이터베이스 연결 성공');
                    resolve();
                }
            });
        });
    }

    // 테이블 생성
    async createTables() {
        const tables = [
            // 부서 테이블
            `CREATE TABLE IF NOT EXISTS departments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT,
                manager_id INTEGER,
                budget REAL,
                location TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,

            // 직원 테이블  
            `CREATE TABLE IF NOT EXISTS employees (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                employee_id TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT,
                position TEXT,
                department_id INTEGER,
                salary REAL,
                hire_date DATE,
                status TEXT DEFAULT 'active',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (department_id) REFERENCES departments(id)
            )`,

            // 프로젝트 테이블
            `CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT,
                start_date DATE,
                end_date DATE,
                status TEXT DEFAULT 'planning',
                budget REAL,
                manager_id INTEGER,
                department_id INTEGER,
                priority TEXT DEFAULT 'medium',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (manager_id) REFERENCES employees(id),
                FOREIGN KEY (department_id) REFERENCES departments(id)
            )`,

            // 프로젝트 참여자 테이블
            `CREATE TABLE IF NOT EXISTS project_assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER,
                employee_id INTEGER,
                role TEXT,
                assigned_date DATE,
                FOREIGN KEY (project_id) REFERENCES projects(id),
                FOREIGN KEY (employee_id) REFERENCES employees(id)
            )`,

            // 휴가 신청 테이블
            `CREATE TABLE IF NOT EXISTS leave_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                employee_id INTEGER,
                leave_type TEXT,
                start_date DATE,
                end_date DATE,
                reason TEXT,
                status TEXT DEFAULT 'pending',
                approved_by INTEGER,
                approved_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (employee_id) REFERENCES employees(id),
                FOREIGN KEY (approved_by) REFERENCES employees(id)
            )`,

            // 급여 정보 테이블
            `CREATE TABLE IF NOT EXISTS payroll (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                employee_id INTEGER,
                year INTEGER,
                month INTEGER,
                base_salary REAL,
                bonus REAL DEFAULT 0,
                deductions REAL DEFAULT 0,
                net_salary REAL,
                pay_date DATE,
                FOREIGN KEY (employee_id) REFERENCES employees(id)
            )`
        ];

        for (const table of tables) {
            await this.runQuery(table);
        }

        console.log('모든 테이블 생성 완료');
    }

    // 샘플 데이터 삽입
    async insertSampleData() {
        // 부서 데이터
        const departments = [
            ['IT개발팀', 'IT 시스템 개발 및 운영', null, 50000000, '3층'],
            ['인사팀', '인사 관리 및 채용', null, 20000000, '2층'],
            ['회계팀', '회계 및 재무 관리', null, 30000000, '2층'],
            ['영업팀', '고객 관리 및 영업', null, 40000000, '1층'],
            ['마케팅팀', '마케팅 및 브랜드 관리', null, 25000000, '1층']
        ];

        const deptQuery = `INSERT OR IGNORE INTO departments (name, description, manager_id, budget, location) VALUES (?, ?, ?, ?, ?)`;
        for (const dept of departments) {
            await this.runQuery(deptQuery, dept);
        }

        // 직원 데이터
        const employees = [
            ['EMP001', '김철수', 'kim.cs@company.com', '010-1111-1111', 'IT팀장', 1, 6000000, '2020-01-15'],
            ['EMP002', '이영희', 'lee.yh@company.com', '010-2222-2222', '인사팀장', 2, 5500000, '2019-03-20'],
            ['EMP003', '박민수', 'park.ms@company.com', '010-3333-3333', '회계팀장', 3, 5800000, '2018-07-10'],
            ['EMP004', '정수현', 'jung.sh@company.com', '010-4444-4444', '영업팀장', 4, 6200000, '2017-11-05'],
            ['EMP005', '한지민', 'han.jm@company.com', '010-5555-5555', '마케팅팀장', 5, 5700000, '2019-09-12'],
            ['EMP006', '최대호', 'choi.dh@company.com', '010-6666-6666', '개발자', 1, 4500000, '2021-02-28'],
            ['EMP007', '윤서영', 'yoon.sy@company.com', '010-7777-7777', '디자이너', 5, 4200000, '2020-06-15'],
            ['EMP008', '장호성', 'jang.hs@company.com', '010-8888-8888', '영업사원', 4, 4000000, '2021-08-20'],
            ['EMP009', '권민정', 'kwon.mj@company.com', '010-9999-9999', '인사담당', 2, 3800000, '2022-01-10'],
            ['EMP010', '임태준', 'lim.tj@company.com', '010-1010-1010', '회계사', 3, 4300000, '2020-12-01']
        ];

        const empQuery = `INSERT OR IGNORE INTO employees (employee_id, name, email, phone, position, department_id, salary, hire_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
        for (const emp of employees) {
            await this.runQuery(empQuery, emp);
        }

        // 부서별 매니저 업데이트
        await this.runQuery(`UPDATE departments SET manager_id = 1 WHERE id = 1`);
        await this.runQuery(`UPDATE departments SET manager_id = 2 WHERE id = 2`);
        await this.runQuery(`UPDATE departments SET manager_id = 3 WHERE id = 3`);
        await this.runQuery(`UPDATE departments SET manager_id = 4 WHERE id = 4`);
        await this.runQuery(`UPDATE departments SET manager_id = 5 WHERE id = 5`);

        // 프로젝트 데이터
        const projects = [
            ['고객관리시스템 구축', 'CRM 시스템 개발 프로젝트', '2023-01-01', '2023-06-30', 'in_progress', 100000000, 1, 1, 'high'],
            ['홈페이지 리뉴얼', '회사 홈페이지 리뉴얼 프로젝트', '2023-03-01', '2023-05-31', 'completed', 30000000, 7, 5, 'medium'],
            ['ERP 시스템 도입', '전사 ERP 시스템 도입', '2023-07-01', '2023-12-31', 'planning', 200000000, 1, 1, 'high'],
            ['신제품 마케팅', '신제품 출시 마케팅 캠페인', '2023-04-01', '2023-08-31', 'in_progress', 50000000, 5, 5, 'medium']
        ];

        const projQuery = `INSERT OR IGNORE INTO projects (name, description, start_date, end_date, status, budget, manager_id, department_id, priority) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        for (const proj of projects) {
            await this.runQuery(projQuery, proj);
        }

        // 프로젝트 참여자 데이터
        const assignments = [
            [1, 1, 'PM'],
            [1, 6, '개발자'],
            [2, 5, 'PM'],
            [2, 7, '디자이너'],
            [3, 1, 'PM'],
            [3, 3, '회계담당'],
            [4, 5, 'PM'],
            [4, 8, '영업담당']
        ];

        const assignQuery = `INSERT OR IGNORE INTO project_assignments (project_id, employee_id, role) VALUES (?, ?, ?)`;
        for (const assign of assignments) {
            await this.runQuery(assignQuery, assign);
        }

        // 휴가 신청 데이터
        const leaves = [
            [6, '연차', '2023-05-01', '2023-05-03', '가족 여행', 'approved', 1, '2023-04-25 10:30:00'],
            [7, '병가', '2023-04-10', '2023-04-12', '몸살감기', 'approved', 5, '2023-04-08 14:20:00'],
            [8, '연차', '2023-06-15', '2023-06-16', '개인용무', 'pending', null, null],
            [9, '출산휴가', '2023-07-01', '2023-09-30', '출산', 'approved', 2, '2023-06-20 09:15:00']
        ];

        const leaveQuery = `INSERT OR IGNORE INTO leave_requests (employee_id, leave_type, start_date, end_date, reason, status, approved_by, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
        for (const leave of leaves) {
            await this.runQuery(leaveQuery, leave);
        }

        console.log('샘플 데이터 삽입 완료');
    }

    // 쿼리 실행 헬퍼
    runQuery(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) {
                    console.error('쿼리 실행 실패:', err.message);
                    console.error('SQL:', sql);
                    reject(err);
                } else {
                    resolve({ id: this.lastID, changes: this.changes });
                }
            });
        });
    }

    // 쿼리 조회 헬퍼
    queryAll(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) {
                    console.error('쿼리 조회 실패:', err.message);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // 단일 행 조회 헬퍼
    queryOne(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) {
                    console.error('쿼리 조회 실패:', err.message);
                    reject(err);
                } else {
                    resolve(row);
                }
            });
        });
    }

    // 데이터베이스 닫기
    close() {
        if (this.db) {
            this.db.close((err) => {
                if (err) {
                    console.error('데이터베이스 종료 실패:', err.message);
                } else {
                    console.log('데이터베이스 연결 종료');
                }
            });
        }
    }

    // 초기 설정 실행
    async initialize() {
        try {
            await this.connect();
            await this.createTables();
            await this.insertSampleData();
            console.log('데이터베이스 초기화 완료');
        } catch (error) {
            console.error('데이터베이스 초기화 실패:', error);
            throw error;
        }
    }
}

// 사용 예시
if (require.main === module) {
    const setup = new DatabaseSetup();
    setup.initialize()
        .then(() => {
            console.log('데이터베이스 설정이 완료되었습니다.');
            setup.close();
        })
        .catch((error) => {
            console.error('설정 실패:', error);
            setup.close();
        });
}

module.exports = DatabaseSetup;