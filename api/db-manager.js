// GECKO-Assist 통합 DB 관리 시스템
// 간단한 연결과 실시간 데이터 관리

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class IntegratedDBManager {
    constructor() {
        this.dbPath = path.join(__dirname, '../data/company.db');
        this.db = null;
        this.isConnected = false;
    }

    // 데이터베이스 연결 (자동 연결)
    async connect() {
        return new Promise((resolve, reject) => {
            if (this.isConnected && this.db) {
                resolve();
                return;
            }

            this.db = new sqlite3.Database(this.dbPath, (err) => {
                if (err) {
                    console.error('DB 연결 실패:', err.message);
                    this.isConnected = false;
                    reject(err);
                } else {
                    console.log('✅ DB 자동 연결 성공 - company.db');
                    this.isConnected = true;
                    resolve();
                }
            });
        });
    }

    // 연결 상태 확인
    async ensureConnection() {
        if (!this.isConnected || !this.db) {
            await this.connect();
        }
    }

    // 모든 테이블 목록 조회
    async getAllTables() {
        await this.ensureConnection();
        
        return new Promise((resolve, reject) => {
            const sql = `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`;
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows.map(row => row.name));
                }
            });
        });
    }

    // 테이블 스키마 조회
    async getTableSchema(tableName) {
        await this.ensureConnection();
        
        return new Promise((resolve, reject) => {
            const sql = `PRAGMA table_info(${tableName})`;
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // 테이블 데이터 조회 (페이징 지원)
    async getTableData(tableName, page = 1, limit = 20) {
        await this.ensureConnection();
        
        const offset = (page - 1) * limit;
        
        // 총 개수 조회
        const countResult = await new Promise((resolve, reject) => {
            this.db.get(`SELECT COUNT(*) as total FROM ${tableName}`, [], (err, row) => {
                if (err) reject(err);
                else resolve(row.total);
            });
        });

        // 데이터 조회
        const dataResult = await new Promise((resolve, reject) => {
            this.db.all(`SELECT * FROM ${tableName} LIMIT ${limit} OFFSET ${offset}`, [], (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });

        return {
            data: dataResult,
            total: countResult,
            page: page,
            limit: limit,
            totalPages: Math.ceil(countResult / limit)
        };
    }

    // 데이터 삽입
    async insertData(tableName, data) {
        await this.ensureConnection();
        
        const columns = Object.keys(data);
        const values = Object.values(data);
        const placeholders = columns.map(() => '?').join(', ');
        
        const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;
        
        return new Promise((resolve, reject) => {
            this.db.run(sql, values, function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ 
                        success: true, 
                        id: this.lastID, 
                        changes: this.changes,
                        message: `${tableName}에 데이터가 성공적으로 추가되었습니다.`
                    });
                }
            });
        });
    }

    // 데이터 업데이트
    async updateData(tableName, id, data) {
        await this.ensureConnection();
        
        const updates = Object.keys(data).map(key => `${key} = ?`).join(', ');
        const values = [...Object.values(data), id];
        
        const sql = `UPDATE ${tableName} SET ${updates} WHERE id = ?`;
        
        return new Promise((resolve, reject) => {
            this.db.run(sql, values, function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ 
                        success: true, 
                        changes: this.changes,
                        message: this.changes > 0 ? 
                            `${tableName}의 데이터가 성공적으로 수정되었습니다.` : 
                            '수정할 데이터가 없습니다.'
                    });
                }
            });
        });
    }

    // 데이터 삭제
    async deleteData(tableName, id) {
        await this.ensureConnection();
        
        const sql = `DELETE FROM ${tableName} WHERE id = ?`;
        
        return new Promise((resolve, reject) => {
            this.db.run(sql, [id], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ 
                        success: true, 
                        changes: this.changes,
                        message: this.changes > 0 ? 
                            `${tableName}의 데이터가 성공적으로 삭제되었습니다.` : 
                            '삭제할 데이터가 없습니다.'
                    });
                }
            });
        });
    }

    // 커스텀 쿼리 실행 (SELECT)
    async executeQuery(sql, params = []) {
        await this.ensureConnection();
        
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // 커스텀 쿼리 실행 (INSERT, UPDATE, DELETE)
    async executeUpdate(sql, params = []) {
        await this.ensureConnection();
        
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ 
                        success: true, 
                        id: this.lastID, 
                        changes: this.changes 
                    });
                }
            });
        });
    }

    // 데이터베이스 상태 조회
    async getDBStatus() {
        await this.ensureConnection();
        
        const tables = await this.getAllTables();
        const tableStats = {};
        
        for (const table of tables) {
            const count = await new Promise((resolve, reject) => {
                this.db.get(`SELECT COUNT(*) as count FROM ${table}`, [], (err, row) => {
                    if (err) resolve(0);
                    else resolve(row.count);
                });
            });
            tableStats[table] = count;
        }

        return {
            connected: this.isConnected,
            dbPath: this.dbPath,
            tables: tables,
            tableStats: tableStats,
            totalTables: tables.length
        };
    }

    // 샘플 데이터 추가 (테스트용)
    async addSampleData() {
        await this.ensureConnection();
        
        try {
            // 추가 직원 데이터
            const additionalEmployees = [
                {
                    employee_id: 'EMP011',
                    name: '복지IoT팀 김영수',
                    email: 'kim.ys@company.com',
                    phone: '010-1111-2222',
                    position: '복지IoT 전문가',
                    department_id: 1,
                    salary: 4800000,
                    hire_date: '2023-01-10'
                },
                {
                    employee_id: 'EMP012',
                    name: '복지IoT팀 박지은',
                    email: 'park.je@company.com',
                    phone: '010-3333-4444',
                    position: '복지IoT 개발자',
                    department_id: 1,
                    salary: 4600000,
                    hire_date: '2023-03-15'
                }
            ];

            // 추가 프로젝트 데이터
            const additionalProjects = [
                {
                    name: '복지IoT 시스템 개발',
                    description: '노인복지센터용 IoT 모니터링 시스템 개발',
                    start_date: '2023-06-01',
                    end_date: '2023-11-30',
                    status: 'in_progress',
                    budget: 80000000,
                    manager_id: 11,
                    department_id: 1,
                    priority: 'high'
                },
                {
                    name: '복지IoT 판매 시스템',
                    description: '복지IoT 제품 온라인 판매 시스템',
                    start_date: '2023-08-01',
                    end_date: '2023-12-31',
                    status: 'planning',
                    budget: 60000000,
                    manager_id: 12,
                    department_id: 1,
                    priority: 'medium'
                }
            ];

            // 복지IoT 판매량 테이블 생성 및 데이터 추가
            await this.executeUpdate(`
                CREATE TABLE IF NOT EXISTS welfare_iot_sales (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    product_name TEXT NOT NULL,
                    month TEXT NOT NULL,
                    quantity_sold INTEGER NOT NULL,
                    revenue REAL NOT NULL,
                    region TEXT,
                    customer_type TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            const salesData = [
                { product_name: '복지IoT 센서', month: '2023-09', quantity_sold: 150, revenue: 45000000, region: '서울', customer_type: '복지센터' },
                { product_name: '복지IoT 모니터', month: '2023-09', quantity_sold: 120, revenue: 72000000, region: '경기', customer_type: '요양원' },
                { product_name: '복지IoT 센서', month: '2023-10', quantity_sold: 180, revenue: 54000000, region: '부산', customer_type: '복지센터' },
                { product_name: '복지IoT 모니터', month: '2023-10', quantity_sold: 140, revenue: 84000000, region: '대구', customer_type: '병원' },
                { product_name: '복지IoT 센서', month: '2023-11', quantity_sold: 200, revenue: 60000000, region: '서울', customer_type: '복지센터' },
                { product_name: '복지IoT 모니터', month: '2023-11', quantity_sold: 160, revenue: 96000000, region: '광주', customer_type: '요양원' }
            ];

            // 데이터 삽입
            for (const emp of additionalEmployees) {
                await this.insertData('employees', emp);
            }

            for (const proj of additionalProjects) {
                await this.insertData('projects', proj);
            }

            for (const sale of salesData) {
                await this.insertData('welfare_iot_sales', sale);
            }

            return {
                success: true,
                message: '복지IoT 관련 샘플 데이터가 성공적으로 추가되었습니다.',
                added: {
                    employees: additionalEmployees.length,
                    projects: additionalProjects.length,
                    sales: salesData.length
                }
            };

        } catch (error) {
            console.error('샘플 데이터 추가 실패:', error);
            throw error;
        }
    }

    // 테이블 생성
    async createTable(tableName, columns) {
        try {
            if (!tableName || !columns || columns.length === 0) {
                throw new Error('테이블 이름과 컬럼 정보가 필요합니다.');
            }

            // SQL 생성
            const columnDefinitions = columns.map(col => {
                let def = `${col.name} ${col.type}`;
                if (col.notNull) {
                    def += ' NOT NULL';
                }
                return def;
            });
            
            // 기본 id 컬럼 추가 (첫 번째 컬럼이 id가 아닌 경우)
            const hasId = columns.some(col => col.name.toLowerCase() === 'id');
            if (!hasId) {
                columnDefinitions.unshift('id INTEGER PRIMARY KEY AUTOINCREMENT');
            }

            const sql = `CREATE TABLE ${tableName} (${columnDefinitions.join(', ')})`;
            
            await this.executeUpdate(sql);
            
            return {
                success: true,
                message: `테이블 '${tableName}'이 성공적으로 생성되었습니다.`,
                tableName,
                columns: columnDefinitions.length
            };
        } catch (error) {
            console.error('테이블 생성 실패:', error);
            throw error;
        }
    }

    // CSV 파일 임포트
    async importCSVFile(filePath, tableName) {
        try {
            const fs = require('fs');
            const csv = require('csv-parser');
            const csvData = [];
            
            // CSV 파일 읽기
            const csvContent = fs.readFileSync(filePath, 'utf8');
            const rows = csvContent.split('\n').filter(row => row.trim());
            
            if (rows.length < 2) {
                throw new Error('CSV 파일에 데이터가 없습니다.');
            }

            // 헤더 처리
            const headers = rows[0].split(',').map(h => h.trim().replace(/"/g, ''));
            
            // 데이터 파싱
            for (let i = 1; i < rows.length; i++) {
                const values = rows[i].split(',').map(v => v.trim().replace(/"/g, ''));
                if (values.length === headers.length) {
                    const rowData = {};
                    headers.forEach((header, index) => {
                        rowData[header] = values[index];
                    });
                    csvData.push(rowData);
                }
            }

            // 데이터 삽입
            let recordsImported = 0;
            for (const row of csvData) {
                try {
                    await this.insertData(tableName, row);
                    recordsImported++;
                } catch (error) {
                    console.warn(`레코드 삽입 실패:`, row, error.message);
                }
            }

            return {
                success: true,
                message: `CSV 데이터가 성공적으로 임포트되었습니다.`,
                recordsImported,
                totalRows: csvData.length
            };
        } catch (error) {
            console.error('CSV 임포트 실패:', error);
            throw error;
        }
    }

    // 테이블 CSV 익스포트
    async exportTableToCSV(tableName) {
        try {
            const data = await this.getTableData(tableName, 1, 10000); // 최대 10000개 레코드
            
            if (!data.data || data.data.length === 0) {
                throw new Error('익스포트할 데이터가 없습니다.');
            }

            // 헤더
            const headers = Object.keys(data.data[0]);
            let csvContent = headers.join(',') + '\n';

            // 데이터 행들
            data.data.forEach(row => {
                const values = headers.map(header => {
                    let value = row[header] || '';
                    // CSV에서 콤마나 따옴표가 포함된 경우 따옴표로 감싸기
                    if (value.toString().includes(',') || value.toString().includes('"')) {
                        value = `"${value.toString().replace(/"/g, '""')}"`;
                    }
                    return value;
                });
                csvContent += values.join(',') + '\n';
            });

            return csvContent;
        } catch (error) {
            console.error('CSV 익스포트 실패:', error);
            throw error;
        }
    }

    // 연결 종료
    close() {
        if (this.db && this.isConnected) {
            this.db.close((err) => {
                if (err) {
                    console.error('DB 종료 실패:', err.message);
                } else {
                    console.log('✅ DB 연결 종료');
                    this.isConnected = false;
                }
            });
        }
    }
}

// Express API Router
class DBManagerAPIRouter {
    constructor() {
        this.dbManager = new IntegratedDBManager();
        // 서버 시작 시 자동 연결
        this.dbManager.connect().catch(console.error);
    }

    // DB 상태 조회
    async getStatus(req, res) {
        try {
            const status = await this.dbManager.getDBStatus();
            res.json({ success: true, data: status });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }

    // 모든 테이블 목록
    async getTables(req, res) {
        try {
            const tables = await this.dbManager.getAllTables();
            const tablesWithSchema = [];

            for (const table of tables) {
                const schema = await this.dbManager.getTableSchema(table);
                tablesWithSchema.push({ name: table, schema });
            }

            res.json({ success: true, data: tablesWithSchema });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }

    // 테이블 데이터 조회
    async getTableData(req, res) {
        try {
            const { tableName } = req.params;
            const { page = 1, limit = 100 } = req.query; // 더 많은 데이터 조회
            
            const result = await this.dbManager.getTableData(tableName, parseInt(page), parseInt(limit));
            // DB 관리자에서는 데이터만 반환
            res.json({ success: true, data: result.data });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }

    // 데이터 삽입
    async insertData(req, res) {
        try {
            const { tableName } = req.params;
            const result = await this.dbManager.insertData(tableName, req.body);
            res.json(result);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // 데이터 수정
    async updateData(req, res) {
        try {
            const { tableName, id } = req.params;
            const result = await this.dbManager.updateData(tableName, id, req.body);
            res.json(result);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // 데이터 삭제
    async deleteData(req, res) {
        try {
            const { tableName, id } = req.params;
            const result = await this.dbManager.deleteData(tableName, id);
            res.json(result);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // 커스텀 쿼리 실행
    async executeQuery(req, res) {
        try {
            const { sql, params = [] } = req.body;
            const result = await this.dbManager.executeQuery(sql, params);
            res.json({ success: true, data: result });
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // 샘플 데이터 추가
    async addSampleData(req, res) {
        try {
            const result = await this.dbManager.addSampleData();
            res.json(result);
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }

    // 테이블 생성
    async createTable(req, res) {
        try {
            const { tableName, columns } = req.body;
            const result = await this.dbManager.createTable(tableName, columns);
            res.json(result);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // CSV 임포트
    async importCSV(req, res) {
        try {
            const { tableName } = req.body;
            if (!req.file) {
                return res.status(400).json({ success: false, error: 'CSV 파일이 없습니다.' });
            }
            
            const result = await this.dbManager.importCSVFile(req.file.path, tableName);
            
            // 임시 파일 삭제
            const fs = require('fs');
            fs.unlinkSync(req.file.path);
            
            res.json(result);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }

    // CSV 익스포트
    async exportCSV(req, res) {
        try {
            const { tableName } = req.params;
            const csvData = await this.dbManager.exportTableToCSV(tableName);
            
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${tableName}_export.csv"`);
            res.send(csvData);
        } catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
}

module.exports = { IntegratedDBManager, DBManagerAPIRouter };