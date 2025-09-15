// GECKO-Assist RPA (Robotic Process Automation) Module
// Handles workflow automation using Puppeteer and other automation tools

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');
const { EventEmitter } = require('events');

class RPAManager extends EventEmitter {
    constructor(db, config = {}) {
        super();
        this.db = db;
        this.config = config;
        this.activeBots = new Map();
        this.workflowTemplates = new Map();
        this.initializeDatabase();
    }

    async initializeDatabase() {
        const queries = [
            `CREATE TABLE IF NOT EXISTS rpa_workflows (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT,
                trigger_type TEXT NOT NULL,
                trigger_config TEXT,
                steps TEXT NOT NULL,
                status TEXT DEFAULT 'inactive',
                is_active BOOLEAN DEFAULT true,
                created_by TEXT DEFAULT 'system',
                last_executed DATETIME,
                execution_count INTEGER DEFAULT 0,
                success_count INTEGER DEFAULT 0,
                error_count INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS rpa_executions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workflow_id INTEGER,
                execution_id TEXT UNIQUE NOT NULL,
                status TEXT DEFAULT 'running',
                start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
                end_time DATETIME,
                duration INTEGER,
                trigger_data TEXT,
                result_data TEXT,
                error_message TEXT,
                logs TEXT,
                FOREIGN KEY (workflow_id) REFERENCES rpa_workflows (id)
            )`,
            `CREATE TABLE IF NOT EXISTS rpa_templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT,
                category TEXT DEFAULT 'general',
                template_steps TEXT NOT NULL,
                parameters TEXT,
                is_public BOOLEAN DEFAULT false,
                created_by TEXT DEFAULT 'system',
                usage_count INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE IF NOT EXISTS rpa_schedules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workflow_id INTEGER,
                schedule_type TEXT NOT NULL,
                schedule_config TEXT NOT NULL,
                is_active BOOLEAN DEFAULT true,
                next_execution DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (workflow_id) REFERENCES rpa_workflows (id)
            )`
        ];

        for (const query of queries) {
            await this.runQuery(query);
        }

        await this.initializeDefaultTemplates();
    }

    async initializeDefaultTemplates() {
        const defaultTemplates = [
            {
                name: 'web-scraping-basic',
                description: '기본 웹 스크래핑 템플릿',
                category: 'web-scraping',
                template_steps: JSON.stringify([
                    { type: 'navigate', url: '{target_url}', wait: 2000 },
                    { type: 'wait_for_selector', selector: '{content_selector}' },
                    { type: 'extract_text', selector: '{content_selector}', store_as: 'content' },
                    { type: 'screenshot', filename: 'scraping_result_{timestamp}.png' },
                    { type: 'return_data', data: '{content}' }
                ]),
                parameters: JSON.stringify({
                    target_url: { type: 'string', required: true, description: '스크래핑할 URL' },
                    content_selector: { type: 'string', required: true, description: '추출할 내용의 CSS 선택자' }
                })
            },
            {
                name: 'form-automation',
                description: '웹 폼 자동 입력 템플릿',
                category: 'automation',
                template_steps: JSON.stringify([
                    { type: 'navigate', url: '{form_url}', wait: 2000 },
                    { type: 'wait_for_selector', selector: 'form' },
                    { type: 'fill_form', fields: '{form_fields}' },
                    { type: 'click', selector: '{submit_button}' },
                    { type: 'wait_for_navigation' },
                    { type: 'screenshot', filename: 'form_result_{timestamp}.png' }
                ]),
                parameters: JSON.stringify({
                    form_url: { type: 'string', required: true, description: '폼이 있는 URL' },
                    form_fields: { type: 'object', required: true, description: '입력할 필드들 (selector: value)' },
                    submit_button: { type: 'string', required: true, description: '제출 버튼 선택자' }
                })
            },
            {
                name: 'email-report-generator',
                description: '이메일 보고서 생성 및 전송',
                category: 'reporting',
                template_steps: JSON.stringify([
                    { type: 'database_query', query: '{report_query}', store_as: 'report_data' },
                    { type: 'generate_report', template: '{report_template}', data: '{report_data}', store_as: 'report_html' },
                    { type: 'send_email', to: '{recipients}', subject: '{subject}', html: '{report_html}' }
                ]),
                parameters: JSON.stringify({
                    report_query: { type: 'string', required: true, description: '보고서 데이터 쿼리' },
                    report_template: { type: 'string', required: true, description: '보고서 템플릿 파일명' },
                    recipients: { type: 'array', required: true, description: '수신자 이메일 목록' },
                    subject: { type: 'string', required: true, description: '이메일 제목' }
                })
            }
        ];

        for (const template of defaultTemplates) {
            try {
                const exists = await this.query(
                    'SELECT id FROM rpa_templates WHERE name = ?',
                    [template.name]
                );

                if (exists.length === 0) {
                    await this.runQuery(`
                        INSERT INTO rpa_templates 
                        (name, description, category, template_steps, parameters, is_public)
                        VALUES (?, ?, ?, ?, ?, ?)
                    `, [
                        template.name, template.description, template.category,
                        template.template_steps, template.parameters, true
                    ]);
                }
            } catch (error) {
                console.error(`기본 RPA 템플릿 생성 오류 (${template.name}):`, error);
            }
        }
    }

    // 워크플로우 생성
    async createWorkflow(workflowData) {
        try {
            const {
                name, description, trigger_type, trigger_config,
                steps, created_by = 'user'
            } = workflowData;

            // 워크플로우 유효성 검증
            const validation = this.validateWorkflow(workflowData);
            if (!validation.valid) {
                return {
                    success: false,
                    error: `워크플로우 유효성 검증 실패: ${validation.errors.join(', ')}`
                };
            }

            const result = await this.runQuery(`
                INSERT INTO rpa_workflows 
                (name, description, trigger_type, trigger_config, steps, created_by)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [
                name, description, trigger_type,
                JSON.stringify(trigger_config), JSON.stringify(steps), created_by
            ]);

            console.log(`✅ RPA 워크플로우 생성: ${name}`);

            return {
                success: true,
                workflowId: result.lastID,
                message: `워크플로우 "${name}"이 생성되었습니다.`
            };

        } catch (error) {
            console.error('워크플로우 생성 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 워크플로우 실행
    async executeWorkflow(workflowId, triggerData = {}) {
        try {
            const workflow = await this.query(
                'SELECT * FROM rpa_workflows WHERE id = ? AND is_active = 1',
                [workflowId]
            );

            if (workflow.length === 0) {
                return {
                    success: false,
                    error: '워크플로우를 찾을 수 없거나 비활성화되어 있습니다.'
                };
            }

            const workflowData = workflow[0];
            const executionId = `rpa_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

            console.log(`🤖 RPA 워크플로우 실행 시작: ${workflowData.name} (${executionId})`);

            // 실행 기록 시작
            await this.runQuery(`
                INSERT INTO rpa_executions (workflow_id, execution_id, trigger_data, logs)
                VALUES (?, ?, ?, ?)
            `, [workflowId, executionId, JSON.stringify(triggerData), '[]']);

            let browser = null;
            const logs = [];
            const startTime = Date.now();

            try {
                // 브라우저 인스턴스 생성 (필요한 경우)
                const steps = JSON.parse(workflowData.steps);
                const needsBrowser = steps.some(step => 
                    ['navigate', 'click', 'fill_form', 'screenshot', 'extract_text'].includes(step.type)
                );

                if (needsBrowser) {
                    browser = await puppeteer.launch({
                        headless: this.config.PUPPETEER_HEADLESS !== 'false',
                        args: ['--no-sandbox', '--disable-setuid-sandbox']
                    });
                }

                // 실행 컨텍스트 준비
                const context = {
                    browser,
                    page: browser ? await browser.newPage() : null,
                    variables: { ...triggerData },
                    logs,
                    workflowId,
                    executionId
                };

                // 단계별 실행
                const result = await this.executeSteps(steps, context);

                const endTime = Date.now();
                const duration = endTime - startTime;

                // 실행 완료 기록
                await this.runQuery(`
                    UPDATE rpa_executions 
                    SET status = ?, end_time = CURRENT_TIMESTAMP, duration = ?, result_data = ?, logs = ?
                    WHERE execution_id = ?
                `, ['completed', duration, JSON.stringify(result), JSON.stringify(logs), executionId]);

                // 워크플로우 통계 업데이트
                await this.runQuery(`
                    UPDATE rpa_workflows 
                    SET last_executed = CURRENT_TIMESTAMP, execution_count = execution_count + 1,
                        success_count = success_count + 1
                    WHERE id = ?
                `, [workflowId]);

                console.log(`✅ RPA 워크플로우 실행 완료: ${workflowData.name} (${duration}ms)`);

                return {
                    success: true,
                    executionId,
                    result,
                    duration,
                    logs,
                    message: `워크플로우가 성공적으로 실행되었습니다.`
                };

            } catch (stepError) {
                const endTime = Date.now();
                const duration = endTime - startTime;

                logs.push({
                    timestamp: new Date().toISOString(),
                    level: 'error',
                    message: `실행 오류: ${stepError.message}`,
                    stack: stepError.stack
                });

                // 실행 실패 기록
                await this.runQuery(`
                    UPDATE rpa_executions 
                    SET status = ?, end_time = CURRENT_TIMESTAMP, duration = ?, error_message = ?, logs = ?
                    WHERE execution_id = ?
                `, ['failed', duration, stepError.message, JSON.stringify(logs), executionId]);

                // 워크플로우 오류 통계 업데이트
                await this.runQuery(`
                    UPDATE rpa_workflows 
                    SET execution_count = execution_count + 1, error_count = error_count + 1
                    WHERE id = ?
                `, [workflowId]);

                throw stepError;

            } finally {
                if (browser) {
                    await browser.close();
                }
            }

        } catch (error) {
            console.error(`❌ RPA 워크플로우 실행 실패 (${workflowId}):`, error);
            return {
                success: false,
                error: error.message,
                executionId: executionId || null
            };
        }
    }

    // 단계별 실행
    async executeSteps(steps, context) {
        const { logs } = context;
        let result = {};

        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            
            logs.push({
                timestamp: new Date().toISOString(),
                level: 'info',
                message: `단계 ${i + 1} 실행: ${step.type}`,
                step
            });

            try {
                const stepResult = await this.executeStep(step, context);
                
                if (step.store_as) {
                    context.variables[step.store_as] = stepResult;
                }

                if (step.type === 'return_data') {
                    result = stepResult;
                }

                // 단계 간 대기 시간
                if (step.wait) {
                    await this.sleep(step.wait);
                }

            } catch (error) {
                logs.push({
                    timestamp: new Date().toISOString(),
                    level: 'error',
                    message: `단계 ${i + 1} 실행 실패: ${error.message}`,
                    step
                });
                throw error;
            }
        }

        return result;
    }

    // 개별 단계 실행
    async executeStep(step, context) {
        const { browser, page, variables } = context;

        // 변수 치환
        const resolvedStep = this.resolveVariables(step, variables);

        switch (resolvedStep.type) {
            case 'navigate':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                await page.goto(resolvedStep.url, { waitUntil: 'networkidle0' });
                return { success: true, url: resolvedStep.url };

            case 'wait_for_selector':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                await page.waitForSelector(resolvedStep.selector, { timeout: 30000 });
                return { success: true, selector: resolvedStep.selector };

            case 'click':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                await page.click(resolvedStep.selector);
                return { success: true, selector: resolvedStep.selector };

            case 'fill_form':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                for (const [selector, value] of Object.entries(resolvedStep.fields)) {
                    await page.type(selector, String(value));
                }
                return { success: true, fields: Object.keys(resolvedStep.fields) };

            case 'extract_text':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                const text = await page.$eval(resolvedStep.selector, el => el.textContent.trim());
                return text;

            case 'screenshot':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                const filename = resolvedStep.filename.replace('{timestamp}', Date.now());
                const screenshotPath = path.join('./screenshots', filename);
                
                // 스크린샷 디렉토리 생성
                await fs.mkdir('./screenshots', { recursive: true });
                await page.screenshot({ path: screenshotPath, fullPage: true });
                return { success: true, filename, path: screenshotPath };

            case 'wait_for_navigation':
                if (!page) throw new Error('브라우저 페이지가 필요합니다.');
                await page.waitForNavigation({ waitUntil: 'networkidle0' });
                return { success: true };

            case 'database_query':
                const queryResult = await this.query(resolvedStep.query);
                return queryResult;

            case 'send_email':
                // 이메일 전송 로직 (이메일 매니저 연동)
                return { success: true, message: '이메일 전송 기능은 추후 구현 예정' };

            case 'api_call':
                const axios = require('axios');
                const apiResponse = await axios({
                    method: resolvedStep.method || 'GET',
                    url: resolvedStep.url,
                    data: resolvedStep.data,
                    headers: resolvedStep.headers
                });
                return apiResponse.data;

            case 'sleep':
                await this.sleep(resolvedStep.duration);
                return { success: true, duration: resolvedStep.duration };

            case 'return_data':
                return this.resolveVariables(resolvedStep.data, variables);

            default:
                throw new Error(`지원하지 않는 단계 타입: ${resolvedStep.type}`);
        }
    }

    // 변수 치환
    resolveVariables(obj, variables) {
        const resolved = JSON.parse(JSON.stringify(obj));
        
        const resolve = (item) => {
            if (typeof item === 'string') {
                return item.replace(/\{(\w+)\}/g, (match, key) => {
                    return variables[key] || match;
                });
            } else if (typeof item === 'object' && item !== null) {
                for (const key in item) {
                    item[key] = resolve(item[key]);
                }
            }
            return item;
        };

        return resolve(resolved);
    }

    // 워크플로우 유효성 검증
    validateWorkflow(workflowData) {
        const errors = [];

        if (!workflowData.name || workflowData.name.trim().length === 0) {
            errors.push('워크플로우 이름은 필수입니다');
        }

        if (!workflowData.trigger_type || !['manual', 'schedule', 'event', 'api'].includes(workflowData.trigger_type)) {
            errors.push('유효한 트리거 타입이 필요합니다 (manual, schedule, event, api)');
        }

        if (!workflowData.steps || !Array.isArray(workflowData.steps) || workflowData.steps.length === 0) {
            errors.push('최소 하나 이상의 실행 단계가 필요합니다');
        }

        // 단계별 검증
        if (workflowData.steps) {
            workflowData.steps.forEach((step, index) => {
                if (!step.type) {
                    errors.push(`단계 ${index + 1}: 단계 타입이 필요합니다`);
                }
            });
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    // 템플릿에서 워크플로우 생성
    async createWorkflowFromTemplate(templateName, workflowName, parameters) {
        try {
            const template = await this.query(
                'SELECT * FROM rpa_templates WHERE name = ?',
                [templateName]
            );

            if (template.length === 0) {
                return {
                    success: false,
                    error: '템플릿을 찾을 수 없습니다.'
                };
            }

            const templateData = template[0];
            const steps = JSON.parse(templateData.template_steps);
            const templateParams = JSON.parse(templateData.parameters || '{}');

            // 필수 파라미터 확인
            for (const [key, config] of Object.entries(templateParams)) {
                if (config.required && !parameters[key]) {
                    return {
                        success: false,
                        error: `필수 파라미터가 누락되었습니다: ${key}`
                    };
                }
            }

            // 파라미터로 템플릿 치환
            const resolvedSteps = this.resolveVariables(steps, parameters);

            const workflowData = {
                name: workflowName,
                description: `${templateData.description}에서 생성됨`,
                trigger_type: 'manual',
                trigger_config: {},
                steps: resolvedSteps,
                created_by: 'template'
            };

            const result = await this.createWorkflow(workflowData);

            if (result.success) {
                // 템플릿 사용 횟수 증가
                await this.runQuery(
                    'UPDATE rpa_templates SET usage_count = usage_count + 1 WHERE id = ?',
                    [templateData.id]
                );
            }

            return result;

        } catch (error) {
            console.error('템플릿 워크플로우 생성 오류:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // 유틸리티 메서드들
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 조회 메서드들
    async getWorkflows(status = null) {
        let query = 'SELECT * FROM rpa_workflows WHERE is_active = 1';
        let params = [];

        if (status) {
            query += ' AND status = ?';
            params.push(status);
        }

        query += ' ORDER BY created_at DESC';
        return this.query(query, params);
    }

    async getWorkflowExecutions(workflowId, limit = 50) {
        return this.query(`
            SELECT * FROM rpa_executions 
            WHERE workflow_id = ? 
            ORDER BY start_time DESC 
            LIMIT ?
        `, [workflowId, limit]);
    }

    async getRPATemplates(category = null) {
        let query = 'SELECT * FROM rpa_templates WHERE is_public = 1';
        let params = [];

        if (category) {
            query += ' AND category = ?';
            params.push(category);
        }

        query += ' ORDER BY usage_count DESC, name';
        return this.query(query, params);
    }

    async getExecutionLogs(executionId) {
        const execution = await this.query(
            'SELECT logs FROM rpa_executions WHERE execution_id = ?',
            [executionId]
        );

        if (execution.length === 0) {
            return [];
        }

        return JSON.parse(execution[0].logs || '[]');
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

module.exports = RPAManager;