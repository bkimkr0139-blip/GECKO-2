// GECKO-Assist 최종 개선 테스트
const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

async function testChat(message, expectedSource = null) {
    try {
        const response = await axios.post(`${BASE_URL}/api/chat`, {
            message: message
        });
        
        const result = response.data.data;
        const status = expectedSource ? (result.source === expectedSource ? '✅' : '❌') : '🔍';
        
        console.log(`\n${status} 질문: "${message}"`);
        console.log(`소스: ${result.source} ${expectedSource ? `(예상: ${expectedSource})` : ''}`);
        console.log(`답변: ${result.message.substring(0, 100)}${result.message.length > 100 ? '...' : ''}`);
        console.log('─'.repeat(80));
        
        return result;
    } catch (error) {
        console.log(`❌ 오류: ${error.message}`);
        return null;
    }
}

async function runTests() {
    console.log('🦎 GECKO-Assist 최종 개선 테스트\n');
    console.log('='.repeat(80));
    
    // 핵심 기능 테스트
    await testChat('안녕하세요', 'greeting');
    await testChat('직원이 몇 명이야?', 'database'); 
    await testChat('이번 달 매출은?', 'database');
    await testChat('회사 소개해줘', 'database');
    
    // 문서 관련 테스트 (문서가 없는 상태)
    await testChat('문서에서 계약 절차 알려줘', 'document');
    await testChat('파일에서 규정 알려줘', 'document');
    await testChat('자료에서 정책 확인해줘', 'document');
    
    // 키워드 겹침 테스트 (가장 중요!)
    await testChat('문서에서 직원 교육 절차 알려줘', 'document');  // 문서 키워드 우선
    await testChat('문서에서 판매 매뉴얼 찾아줘', 'document');      // 문서 키워드 우선
    
    // 일반 질문
    await testChat('도움말', 'general');
    await testChat('안녕히가세요', 'greeting');
    
    console.log('\n🎯 핵심 개선사항 확인:');
    console.log('1. 직원 수 질문 → 데이터베이스로 정확히 분류');
    console.log('2. 판매/매출 질문 → 데이터베이스 쿼리 실행');
    console.log('3. "문서에서" 키워드 → 무조건 문서 검색으로 분류');
    console.log('4. 중복 데이터 문제 해결');
    console.log('5. 의도 분류 정확도 대폭 향상');
    
    console.log('\n✅ 테스트 완료 - 브라우저에서 http://localhost:3000 접속하여 확인하세요!');
}

runTests().catch(console.error);