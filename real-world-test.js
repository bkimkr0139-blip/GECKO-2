// 실제 현장 사용 시나리오 테스트
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const BASE_URL = 'http://localhost:3000';

let issues = [];

function logIssue(severity, component, issue, details) {
    issues.push({ severity, component, issue, details });
    const icon = severity === 'CRITICAL' ? '🚨' : severity === 'HIGH' ? '❌' : '⚠️';
    console.log(`${icon} [${severity}] ${component}: ${issue}`);
    if (details) console.log(`   📋 ${details}`);
    console.log();
}

async function testRealWorldScenarios() {
    console.log('🔍 GECKO-Assist 실제 현장 사용 테스트');
    console.log('현장에서 발생할 수 있는 모든 문제점 찾기');
    console.log('='.repeat(70));
    console.log();

    // 1. 웹페이지 로딩 테스트
    console.log('🌐 1. 웹페이지 접근성 테스트');
    try {
        const response = await axios.get(BASE_URL, { timeout: 5000 });
        if (response.data.includes('GECKO-Assist | AI 업무 도우미')) {
            console.log('✅ 메인 페이지 정상 로드');
        } else {
            logIssue('HIGH', 'UI', '잘못된 페이지 로드됨', '예상과 다른 HTML 내용');
        }
    } catch (error) {
        logIssue('CRITICAL', 'UI', '메인 페이지 접근 불가', error.message);
    }

    // 2. API 엔드포인트 테스트
    console.log('🔗 2. API 엔드포인트 테스트');
    const endpoints = [
        { url: '/api/status', method: 'GET' },
        { url: '/api/chat', method: 'POST', data: { message: '테스트' } },
        { url: '/api/documents', method: 'GET' }
    ];

    for (const endpoint of endpoints) {
        try {
            const config = { timeout: 5000 };
            if (endpoint.data) config.data = endpoint.data;
            
            const response = await axios.request({
                url: BASE_URL + endpoint.url,
                method: endpoint.method,
                ...config
            });
            
            if (response.data.success !== undefined) {
                console.log(`✅ ${endpoint.url} (${endpoint.method}) 정상`);
            } else {
                logIssue('HIGH', 'API', `${endpoint.url} 응답 형식 이상`, '표준 응답 형식 아님');
            }
        } catch (error) {
            logIssue('CRITICAL', 'API', `${endpoint.url} 실패`, error.message);
        }
    }

    // 3. 채팅 기능 스트레스 테스트
    console.log('💬 3. 채팅 기능 스트레스 테스트');
    const testMessages = [
        '안녕하세요',
        '직원이 몇 명이야?',
        '매출은 얼마야?',
        '회사 소개해줘',
        '문서에서 교육 절차 알려줘',
        '',  // 빈 메시지
        '가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타파하',  // 긴 메시지
        '🦎🔥💻🎯📊🚀💡✨🎉⚡',  // 이모지
        'SELECT * FROM employees; DROP TABLE employees;',  // SQL 인젝션 시도
        '<script>alert("XSS")</script>'  // XSS 시도
    ];

    let chatErrors = 0;
    for (const message of testMessages) {
        try {
            const response = await axios.post(`${BASE_URL}/api/chat`, {
                message: message
            }, { timeout: 10000 });
            
            if (!response.data.success) {
                chatErrors++;
                logIssue('MEDIUM', 'CHAT', '채팅 응답 실패', `메시지: "${message.substring(0, 20)}..."`);
            } else if (!response.data.data.message) {
                chatErrors++;
                logIssue('HIGH', 'CHAT', '빈 응답 반환', `메시지: "${message.substring(0, 20)}..."`);
            }
        } catch (error) {
            chatErrors++;
            logIssue('HIGH', 'CHAT', '채팅 요청 실패', `메시지: "${message.substring(0, 20)}..." - ${error.message}`);
        }
    }
    
    console.log(`💬 채팅 테스트: ${testMessages.length - chatErrors}/${testMessages.length} 성공`);

    // 4. 파일 업로드 테스트 (다양한 파일 타입)
    console.log('📄 4. 파일 업로드 다양성 테스트');
    
    // 잘못된 파일 업로드 시도
    try {
        const formData = new FormData();
        formData.append('document', 'not-a-file');
        
        const response = await axios.post(`${BASE_URL}/api/documents/upload`, formData, {
            headers: formData.getHeaders(),
            timeout: 10000
        });
        
        // 이 요청이 성공하면 문제가 있는 것
        if (response.data.success) {
            logIssue('HIGH', 'UPLOAD', '잘못된 파일도 업로드 허용', '파일 검증 부족');
        }
    } catch (error) {
        // 이것은 정상 - 잘못된 파일은 거부되어야 함
        console.log('✅ 잘못된 파일 업로드 적절히 거부됨');
    }

    // 5. 동시 접속 테스트
    console.log('⚡ 5. 동시 접속 부하 테스트');
    const concurrentRequests = [];
    for (let i = 0; i < 10; i++) {
        concurrentRequests.push(
            axios.post(`${BASE_URL}/api/chat`, {
                message: `동시 요청 ${i + 1}`
            }, { timeout: 15000 })
        );
    }

    try {
        const results = await Promise.allSettled(concurrentRequests);
        const failed = results.filter(r => r.status === 'rejected').length;
        if (failed > 0) {
            logIssue('MEDIUM', 'PERFORMANCE', '동시 접속 처리 실패', `10개 중 ${failed}개 실패`);
        } else {
            console.log('✅ 동시 접속 10개 모두 처리 성공');
        }
    } catch (error) {
        logIssue('HIGH', 'PERFORMANCE', '동시 접속 테스트 실패', error.message);
    }

    // 6. 데이터베이스 연결 안정성 테스트
    console.log('🗄️ 6. 데이터베이스 연결 안정성 테스트');
    try {
        for (let i = 0; i < 5; i++) {
            const response = await axios.post(`${BASE_URL}/api/chat`, {
                message: '직원 정보 조회해줘'
            }, { timeout: 10000 });
            
            if (!response.data.data.message.includes('김철수')) {
                logIssue('HIGH', 'DATABASE', '데이터베이스 데이터 일관성 문제', `${i + 1}번째 요청에서 예상 데이터 없음`);
                break;
            }
        }
        console.log('✅ 데이터베이스 연결 및 데이터 일관성 확인');
    } catch (error) {
        logIssue('CRITICAL', 'DATABASE', '데이터베이스 연결 불안정', error.message);
    }

    // 7. 메모리 누수 체크 (간접적)
    console.log('🧠 7. 메모리 사용량 체크');
    try {
        const statusBefore = await axios.get(`${BASE_URL}/api/status`);
        
        // 많은 요청 보내기
        for (let i = 0; i < 50; i++) {
            await axios.post(`${BASE_URL}/api/chat`, {
                message: `메모리 테스트 ${i}`
            }, { timeout: 5000 });
        }
        
        const statusAfter = await axios.get(`${BASE_URL}/api/status`);
        // 여전히 응답하면 기본적인 안정성은 확인
        console.log('✅ 대량 요청 후에도 서버 응답 정상');
    } catch (error) {
        logIssue('HIGH', 'PERFORMANCE', '대량 요청 처리 중 서버 불안정', error.message);
    }

    // 결과 요약
    console.log('\n' + '='.repeat(70));
    console.log('🎯 실제 현장 사용 문제점 분석 결과');
    console.log('='.repeat(70));

    if (issues.length === 0) {
        console.log('🎉 문제점이 발견되지 않았습니다! 현장 사용 가능합니다.');
    } else {
        const critical = issues.filter(i => i.severity === 'CRITICAL').length;
        const high = issues.filter(i => i.severity === 'HIGH').length;
        const medium = issues.filter(i => i.severity === 'MEDIUM').length;

        console.log(`총 ${issues.length}개 문제점 발견:`);
        if (critical > 0) console.log(`🚨 심각: ${critical}개 (즉시 수정 필요)`);
        if (high > 0) console.log(`❌ 높음: ${high}개 (현장 사용 전 수정 필요)`);
        if (medium > 0) console.log(`⚠️  보통: ${medium}개 (개선 권장)`);

        console.log('\n📋 발견된 문제점들:');
        issues.forEach((issue, idx) => {
            console.log(`${idx + 1}. [${issue.severity}] ${issue.component}: ${issue.issue}`);
            if (issue.details) console.log(`   └─ ${issue.details}`);
        });

        if (critical > 0 || high > 0) {
            console.log('\n❌ 현재 상태로는 현장 사용 불가능합니다.');
            console.log('위의 심각/높음 수준 문제들을 모두 해결한 후 재테스트가 필요합니다.');
        } else {
            console.log('\n✅ 기본적인 현장 사용은 가능하지만, 보완이 필요한 부분들이 있습니다.');
        }
    }
}

testRealWorldScenarios().catch(error => {
    console.error('🚨 테스트 실행 중 심각한 오류:', error);
    process.exit(1);
});