// GECKO-Assist DB 검증 및 상태 확인 시스템
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class DatabaseValidator {
    constructor() {
        this.dbPath = path.join(__dirname, '../company.db');
        this.db = null;
    }

    // 데이터베이스 연결
    async connect() {
        return new Promise((resolve, reject) => {
            this.db = new sqlite3.Database(this.dbPath, (err) => {
                if (err) {
                    reject(err);
                } else {
                    resolve();
                }
            });
        });
    }

    // 모든 테이블 상태 검증
    async validateAllTables() {
        if (!this.db) await this.connect();
        
        const validation = {
            timestamp: new Date().toISOString(),
            tables: {},
            summary: {
                totalTables: 0,
                totalRecords: 0,
                validTables: 0,
                issues: []
            }
        };

        try {
            // 모든 테이블 목록 가져오기
            const tables = await this.getAllTables();
            validation.summary.totalTables = tables.length;

            for (const tableName of tables) {
                const tableInfo = await this.validateTable(tableName);
                validation.tables[tableName] = tableInfo;
                validation.summary.totalRecords += tableInfo.recordCount;
                
                if (tableInfo.isValid) {
                    validation.summary.validTables++;
                } else {
                    validation.summary.issues.push(`테이블 ${tableName}: ${tableInfo.issues.join(', ')}`);
                }
            }

            return validation;
        } catch (error) {
            validation.summary.issues.push(`검증 오류: ${error.message}`);
            return validation;
        }
    }

    // 특정 테이블 검증
    async validateTable(tableName) {
        const tableInfo = {
            name: tableName,
            exists: false,
            recordCount: 0,
            columns: [],
            sampleData: [],
            isValid: false,
            issues: [],
            lastUpdated: null
        };

        try {
            // 테이블 존재 확인
            const tableExists = await this.checkTableExists(tableName);
            if (!tableExists) {
                tableInfo.issues.push('테이블이 존재하지 않음');
                return tableInfo;
            }
            tableInfo.exists = true;

            // 컬럼 정보 가져오기
            tableInfo.columns = await this.getTableSchema(tableName);

            // 레코드 수 확인
            tableInfo.recordCount = await this.getRecordCount(tableName);

            // 샘플 데이터 가져오기 (최대 3개)
            tableInfo.sampleData = await this.getSampleData(tableName, 3);

            // 최종 수정 시간 (SQLite에서 지원하는 경우)
            tableInfo.lastUpdated = await this.getLastUpdated(tableName);

            // 유효성 검사
            tableInfo.isValid = tableInfo.exists && tableInfo.columns.length > 0;

            if (tableInfo.recordCount === 0) {
                tableInfo.issues.push('데이터가 없음');
            }

        } catch (error) {
            tableInfo.issues.push(`검증 오류: ${error.message}`);
        }

        return tableInfo;
    }

    // 테이블 존재 확인
    async checkTableExists(tableName) {
        return new Promise((resolve, reject) => {
            const sql = "SELECT name FROM sqlite_master WHERE type='table' AND name=?";
            this.db.get(sql, [tableName], (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(!!row);
                }
            });
        });
    }

    // 모든 테이블 목록
    async getAllTables() {
        return new Promise((resolve, reject) => {
            const sql = "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name";
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows.map(row => row.name));
                }
            });
        });
    }

    // 테이블 스키마 정보
    async getTableSchema(tableName) {
        return new Promise((resolve, reject) => {
            const sql = `PRAGMA table_info(${tableName})`;
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows.map(row => ({
                        name: row.name,
                        type: row.type,
                        notNull: row.notnull === 1,
                        primaryKey: row.pk === 1
                    })));
                }
            });
        });
    }

    // 레코드 수
    async getRecordCount(tableName) {
        return new Promise((resolve, reject) => {
            const sql = `SELECT COUNT(*) as count FROM ${tableName}`;
            this.db.get(sql, [], (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row.count);
                }
            });
        });
    }

    // 샘플 데이터
    async getSampleData(tableName, limit = 3) {
        return new Promise((resolve, reject) => {
            const sql = `SELECT * FROM ${tableName} LIMIT ?`;
            this.db.all(sql, [limit], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // 최종 수정 시간 (근사치)
    async getLastUpdated(tableName) {
        try {
            // SQLite는 기본적으로 수정 시간을 추적하지 않으므로
            // created_at 또는 updated_at 컬럼이 있는지 확인
            const columns = await this.getTableSchema(tableName);
            const timeColumns = columns.filter(col => 
                col.name.toLowerCase().includes('created') || 
                col.name.toLowerCase().includes('updated')
            );

            if (timeColumns.length > 0) {
                const timeColumn = timeColumns[0].name;
                return new Promise((resolve, reject) => {
                    const sql = `SELECT MAX(${timeColumn}) as lastTime FROM ${tableName}`;
                    this.db.get(sql, [], (err, row) => {
                        if (err) {
                            resolve(null);
                        } else {
                            resolve(row.lastTime);
                        }
                    });
                });
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    // 데이터 품질 검사
    async checkDataQuality(tableName) {
        const qualityReport = {
            tableName,
            issues: [],
            recommendations: [],
            score: 0
        };

        try {
            const tableInfo = await this.validateTable(tableName);
            let maxScore = 100;
            let currentScore = 100;

            // 기본 검사
            if (!tableInfo.exists) {
                qualityReport.issues.push('테이블이 존재하지 않음');
                return { ...qualityReport, score: 0 };
            }

            if (tableInfo.recordCount === 0) {
                qualityReport.issues.push('데이터가 없음');
                currentScore -= 50;
            } else if (tableInfo.recordCount < 5) {
                qualityReport.issues.push('데이터가 너무 적음 (5개 미만)');
                qualityReport.recommendations.push('더 많은 샘플 데이터 추가 필요');
                currentScore -= 20;
            }

            // NULL 값 검사
            for (const column of tableInfo.columns) {
                if (column.notNull) {
                    const nullCount = await this.getNullCount(tableName, column.name);
                    if (nullCount > 0) {
                        qualityReport.issues.push(`필수 컬럼 ${column.name}에 NULL 값 존재 (${nullCount}개)`);
                        currentScore -= 15;
                    }
                }
            }

            qualityReport.score = Math.max(0, Math.min(100, currentScore));
            
            // 권장사항
            if (tableInfo.recordCount > 0 && tableInfo.recordCount < 10) {
                qualityReport.recommendations.push('테스트용 데이터를 더 추가하세요');
            }
            
            if (qualityReport.score < 70) {
                qualityReport.recommendations.push('데이터 품질 개선이 필요합니다');
            }

        } catch (error) {
            qualityReport.issues.push(`품질 검사 오류: ${error.message}`);
        }

        return qualityReport;
    }

    // NULL 값 개수 확인
    async getNullCount(tableName, columnName) {
        return new Promise((resolve, reject) => {
            const sql = `SELECT COUNT(*) as count FROM ${tableName} WHERE ${columnName} IS NULL`;
            this.db.get(sql, [], (err, row) => {
                if (err) {
                    resolve(0);
                } else {
                    resolve(row.count);
                }
            });
        });
    }

    // 연결 종료
    close() {
        if (this.db) {
            this.db.close();
        }
    }
}

module.exports = { DatabaseValidator };