// GECKO-Assist 전체 시스템 완전 테스트
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';

let testResults = [];

function logTest(testName, status, details, error = null) {
    const result = { testName, status, details, error };
    testResults.push(result);
    
    const icon = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⚠️';
    console.log(`${icon} [${testName}] ${status}`);
    if (details) console.log(`   📋 ${details}`);
    if (error) console.log(`   🚨 오류: ${error}`);
    console.log();
}

// 서버 상태 확인
async function testServerStatus() {
    try {
        const response = await axios.get(`${BASE_URL}/api/status`, { timeout: 5000 });
        if (response.data.success) {
            logTest('서버 상태 확인', 'PASS', `직원 ${response.data.data.employees}명, 판매기록 ${response.data.data.sales}건`);
            return true;
        } else {
            logTest('서버 상태 확인', 'FAIL', '서버 응답 이상');
            return false;
        }
    } catch (error) {
        logTest('서버 상태 확인', 'FAIL', '서버 연결 실패', error.message);
        return false;
    }
}

// 채팅 기능 테스트
async function testChat(message, expectedSource = null) {
    try {
        const response = await axios.post(`${BASE_URL}/api/chat`, {
            message: message
        }, { timeout: 10000 });
        
        if (response.data.success) {
            const result = response.data.data;
            const sourceMatch = expectedSource ? result.source === expectedSource : true;
            const status = sourceMatch ? 'PASS' : 'FAIL';
            const details = `소스: ${result.source}${expectedSource ? ` (예상: ${expectedSource})` : ''}, 응답길이: ${result.message.length}자`;
            
            logTest(`채팅: "${message.substring(0, 30)}..."`, status, details);
            return { success: true, result };
        } else {
            logTest(`채팅: "${message}"`, 'FAIL', 'API 응답 실패');
            return { success: false };
        }
    } catch (error) {
        logTest(`채팅: "${message}"`, 'FAIL', '요청 실패', error.message);
        return { success: false };
    }
}

// 문서 업로드 테스트
async function testDocumentUpload() {
    try {
        const filePath = path.join(__dirname, 'test-document.txt');
        
        // 파일 존재 확인
        if (!fs.existsSync(filePath)) {
            logTest('문서 업로드', 'FAIL', '테스트 파일이 존재하지 않음');
            return false;
        }
        
        const formData = new FormData();
        formData.append('document', fs.createReadStream(filePath));
        
        const response = await axios.post(`${BASE_URL}/api/documents/upload`, formData, {
            headers: {
                ...formData.getHeaders()
            },
            timeout: 15000
        });
        
        if (response.data.success) {
            logTest('문서 업로드', 'PASS', `파일명: ${response.data.data.filename}`);
            return true;
        } else {
            logTest('문서 업로드', 'FAIL', '업로드 실패', response.data.error);
            return false;
        }
    } catch (error) {
        logTest('문서 업로드', 'FAIL', '업로드 요청 실패', error.message);
        return false;
    }
}

// 문서 목록 조회 테스트
async function testDocumentList() {
    try {
        const response = await axios.get(`${BASE_URL}/api/documents`, { timeout: 5000 });
        
        if (response.data.success) {
            const count = response.data.data.length;
            logTest('문서 목록 조회', 'PASS', `${count}개 문서 확인`);
            return count > 0;
        } else {
            logTest('문서 목록 조회', 'FAIL', '목록 조회 실패');
            return false;
        }
    } catch (error) {
        logTest('문서 목록 조회', 'FAIL', '요청 실패', error.message);
        return false;
    }
}

// 문서 검색 테스트
async function testDocumentSearch() {
    const searchQueries = [
        '문서에서 직원 교육 절차 알려줘',
        '문서에서 계약 체결 절차는?',
        '파일에서 판매 매뉴얼 찾아줘',
        '자료에서 회사 정책 확인해줘'
    ];
    
    let successCount = 0;
    
    for (const query of searchQueries) {
        const result = await testChat(query, 'document');
        if (result.success && result.result.source === 'document') {
            // 응답에 실제 검색된 내용이 있는지 확인
            const hasContent = result.result.message.includes('찾은 내용') || 
                             result.result.message.includes('검색 완료') ||
                             result.result.message.includes('교육') ||
                             result.result.message.includes('계약') ||
                             result.result.message.includes('판매') ||
                             result.result.message.includes('정책');
            
            if (hasContent) {
                successCount++;
                logTest(`문서검색: ${query.substring(0, 20)}...`, 'PASS', '관련 내용 찾음');
            } else {
                logTest(`문서검색: ${query.substring(0, 20)}...`, 'WARN', '내용 검색되지 않음');
            }
        } else {
            logTest(`문서검색: ${query.substring(0, 20)}...`, 'FAIL', '문서 검색 실패');
        }
    }
    
    return successCount;
}

// 데이터베이스 쿼리 테스트
async function testDatabaseQueries() {
    const dbQueries = [
        { query: '직원이 몇 명이야?', expected: 'database', keyword: '김철수' },
        { query: '이번 달 매출은?', expected: 'database', keyword: '매출액' },
        { query: '회사 소개해줘', expected: 'database', keyword: 'GECKO-Assist' }
    ];
    
    let successCount = 0;
    
    for (const test of dbQueries) {
        const result = await testChat(test.query, test.expected);
        if (result.success && result.result.source === test.expected) {
            const hasExpectedContent = result.result.message.includes(test.keyword);
            if (hasExpectedContent) {
                successCount++;
                logTest(`DB쿼리: ${test.query}`, 'PASS', `키워드 "${test.keyword}" 확인`);
            } else {
                logTest(`DB쿼리: ${test.query}`, 'WARN', `키워드 "${test.keyword}" 미확인`);
            }
        } else {
            logTest(`DB쿼리: ${test.query}`, 'FAIL', 'DB 쿼리 실패');
        }
    }
    
    return successCount;
}

// 메인 테스트 실행
async function runCompleteSystemTest() {
    console.log('🦎 GECKO-Assist 전체 시스템 완전 테스트');
    console.log('='.repeat(80));
    console.log('⏰ 테스트 시작 시간:', new Date().toLocaleString('ko-KR'));
    console.log();
    
    // 1. 기본 연결 테스트
    console.log('📡 1단계: 서버 연결 테스트');
    const serverOk = await testServerStatus();
    if (!serverOk) {
        console.log('🚨 서버 연결 실패로 테스트 중단');
        return;
    }
    
    // 2. 기본 채팅 테스트
    console.log('💬 2단계: 기본 채팅 기능 테스트');
    await testChat('안녕하세요', 'greeting');
    await testChat('도움말', 'general');
    
    // 3. 데이터베이스 테스트
    console.log('🗄️ 3단계: 데이터베이스 쿼리 테스트');
    const dbSuccess = await testDatabaseQueries();
    
    // 4. 문서 업로드 테스트
    console.log('📄 4단계: 문서 업로드 테스트');
    const uploadSuccess = await testDocumentUpload();
    
    // 5. 문서 목록 테스트
    console.log('📚 5단계: 문서 목록 테스트');
    const listSuccess = await testDocumentList();
    
    // 6. 문서 검색 테스트 (업로드 성공시에만)
    if (uploadSuccess && listSuccess) {
        console.log('🔍 6단계: 문서 검색 테스트');
        await new Promise(resolve => setTimeout(resolve, 1000)); // 잠깐 대기
        const searchSuccess = await testDocumentSearch();
    } else {
        logTest('문서 검색 테스트', 'SKIP', '문서 업로드 실패로 건너뜀');
    }
    
    // 7. 복합 시나리오 테스트
    console.log('🎯 7단계: 복합 시나리오 테스트');
    await testChat('문서에서 직원 교육은 누가 담당하나요?', 'document');
    await testChat('우리 회사 직원 중에서 IT팀은 누구인가요?', 'database');
    
    // 결과 요약
    console.log('\n' + '='.repeat(80));
    console.log('📊 테스트 결과 요약');
    console.log('='.repeat(80));
    
    const totalTests = testResults.length;
    const passCount = testResults.filter(r => r.status === 'PASS').length;
    const failCount = testResults.filter(r => r.status === 'FAIL').length;
    const warnCount = testResults.filter(r => r.status === 'WARN').length;
    
    console.log(`총 테스트: ${totalTests}개`);
    console.log(`✅ 성공: ${passCount}개`);
    console.log(`❌ 실패: ${failCount}개`);
    console.log(`⚠️  경고: ${warnCount}개`);
    
    const successRate = Math.round((passCount / totalTests) * 100);
    console.log(`\n📈 성공률: ${successRate}%`);
    
    if (failCount === 0 && warnCount <= 1) {
        console.log('\n🎉 시스템이 완벽하게 작동합니다! 릴리즈 준비 완료!');
    } else if (failCount === 0) {
        console.log('\n✅ 기본 기능은 모두 정상 작동합니다. 일부 개선 여지가 있습니다.');
    } else {
        console.log('\n⚠️ 일부 기능에 문제가 있습니다. 수정이 필요합니다.');
        console.log('\n❌ 실패한 테스트:');
        testResults.filter(r => r.status === 'FAIL').forEach(test => {
            console.log(`  • ${test.testName}: ${test.error || test.details}`);
        });
    }
    
    console.log('\n⏰ 테스트 완료 시간:', new Date().toLocaleString('ko-KR'));
}

// 테스트 실행
runCompleteSystemTest().catch(error => {
    console.error('🚨 전체 테스트 실행 중 심각한 오류:', error);
    process.exit(1);
});