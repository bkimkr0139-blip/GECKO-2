// GECKO-Assist 개선된 시스템 테스트
const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

// 테스트 결과 저장
const testResults = [];

// 테스트 함수
async function runTest(testName, testFunction) {
    try {
        console.log(`\n🧪 [${testName}] 시작...`);
        const result = await testFunction();
        testResults.push({ name: testName, status: 'PASS', result });
        console.log(`✅ [${testName}] 성공`);
        if (result.details) {
            console.log(`📋 결과: ${result.details}`);
        }
        return result;
    } catch (error) {
        testResults.push({ name: testName, status: 'FAIL', error: error.message });
        console.log(`❌ [${testName}] 실패: ${error.message}`);
        return null;
    }
}

// 채팅 메시지 전송 함수
async function sendChatMessage(message) {
    const response = await axios.post(`${BASE_URL}/api/chat`, {
        message: message
    });
    
    if (!response.data.success) {
        throw new Error('API 호출 실패');
    }
    
    return response.data.data;
}

// 테스트 케이스들
const tests = [
    {
        name: '서버 상태 확인',
        test: async () => {
            const response = await axios.get(`${BASE_URL}/api/status`);
            if (response.data.success) {
                return { 
                    details: `서버 실행중, 직원 ${response.data.data.employees}명, 판매기록 ${response.data.data.sales}건`
                };
            }
            throw new Error('서버 상태 이상');
        }
    },
    
    {
        name: '인사말 처리 테스트',
        test: async () => {
            const result = await sendChatMessage('안녕하세요');
            if (result.source === 'greeting' && result.message.includes('GECKO-Assist')) {
                return { details: '인사말 정상 처리됨' };
            }
            throw new Error(`예상과 다른 응답: ${result.source}`);
        }
    },
    
    {
        name: '직원 수 질문 - 데이터베이스 쿼리',
        test: async () => {
            const result = await sendChatMessage('직원이 몇 명이야?');
            if (result.source === 'database' && result.message.includes('직원 정보')) {
                const hasEmployeeData = result.message.includes('김철수') || result.message.includes('명');
                if (hasEmployeeData) {
                    return { details: '데이터베이스에서 직원 정보 정상 조회됨' };
                }
            }
            throw new Error(`잘못된 분류 또는 응답: source=${result.source}, message=${result.message.substring(0, 100)}`);
        }
    },
    
    {
        name: '판매 실적 질문 - 데이터베이스 쿼리',
        test: async () => {
            const result = await sendChatMessage('이번 달 매출은?');
            if (result.source === 'database' && result.message.includes('판매 실적')) {
                const hasSalesData = result.message.includes('삼성전자') || result.message.includes('매출액');
                if (hasSalesData) {
                    return { details: '데이터베이스에서 판매 정보 정상 조회됨' };
                }
            }
            throw new Error(`잘못된 분류 또는 응답: source=${result.source}, message=${result.message.substring(0, 100)}`);
        }
    },
    
    {
        name: '회사 정보 질문',
        test: async () => {
            const result = await sendChatMessage('회사 소개해줘');
            if (result.source === 'database' && result.message.includes('회사 정보')) {
                const hasCompanyInfo = result.message.includes('GECKO-Assist');
                if (hasCompanyInfo) {
                    return { details: '회사 정보 정상 제공됨' };
                }
            }
            throw new Error(`잘못된 응답: source=${result.source}`);
        }
    },
    
    {
        name: '문서 관련 질문 (문서 없는 상태)',
        test: async () => {
            const result = await sendChatMessage('문서에서 계약 절차 알려줘');
            if (result.source === 'document' && result.message.includes('업로드')) {
                return { details: '문서가 없을 때 적절한 안내 메시지 출력됨' };
            }
            throw new Error(`잘못된 분류: source=${result.source}, message=${result.message.substring(0, 100)}`);
        }
    },
    
    {
        name: '모호한 질문 처리',
        test: async () => {
            const result = await sendChatMessage('도움말');
            if (result.source === 'general' && result.message.includes('질문')) {
                return { details: '일반적인 도움말 메시지 정상 제공됨' };
            }
            throw new Error(`예상과 다른 응답: source=${result.source}`);
        }
    },
    
    {
        name: '키워드가 겹치는 질문 분류 테스트',
        test: async () => {
            // "직원" 키워드가 있지만 문서 관련 질문
            const result = await sendChatMessage('문서에서 직원 교육 절차 알려줘');
            if (result.source === 'document') {
                return { details: '키워드 겹침 상황에서 문서 질문으로 정확히 분류됨' };
            }
            throw new Error(`잘못된 분류: source=${result.source} (문서 질문이어야 함)`);
        }
    }
];

// 메인 테스트 실행
async function runAllTests() {
    console.log('🦎 GECKO-Assist 개선된 시스템 테스트 시작');
    console.log('=' .repeat(60));
    
    for (const test of tests) {
        await runTest(test.name, test.test);
        await new Promise(resolve => setTimeout(resolve, 500)); // 0.5초 대기
    }
    
    // 결과 요약
    console.log('\n' + '='.repeat(60));
    console.log('📊 테스트 결과 요약');
    console.log('='.repeat(60));
    
    const passCount = testResults.filter(r => r.status === 'PASS').length;
    const failCount = testResults.filter(r => r.status === 'FAIL').length;
    
    testResults.forEach(result => {
        const icon = result.status === 'PASS' ? '✅' : '❌';
        console.log(`${icon} ${result.name}: ${result.status}`);
        if (result.status === 'FAIL') {
            console.log(`   📝 오류: ${result.error}`);
        }
    });
    
    console.log(`\n📈 총 ${testResults.length}개 테스트 중 ${passCount}개 성공, ${failCount}개 실패`);
    
    if (failCount === 0) {
        console.log('🎉 모든 테스트 통과! 시스템이 정상적으로 작동합니다.');
    } else {
        console.log('⚠️  일부 테스트 실패. 추가 개선이 필요합니다.');
    }
    
    return {
        total: testResults.length,
        passed: passCount,
        failed: failCount,
        results: testResults
    };
}

// 테스트 시작
runAllTests()
    .then(summary => {
        process.exit(summary.failed === 0 ? 0 : 1);
    })
    .catch(error => {
        console.error('🚨 테스트 실행 중 심각한 오류:', error);
        process.exit(1);
    });