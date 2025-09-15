// 간단한 채팅 기능 테스트
const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

async function testChat(message) {
    try {
        const response = await axios.post(`${BASE_URL}/api/chat`, {
            message: message
        });
        
        console.log(`\n질문: "${message}"`);
        console.log(`소스: ${response.data.data.source}`);
        console.log(`답변: ${response.data.data.message}`);
        console.log('─'.repeat(60));
        
        return response.data.data;
    } catch (error) {
        console.log(`❌ 오류: ${error.message}`);
        return null;
    }
}

async function runTests() {
    console.log('🦎 GECKO-Assist 채팅 테스트 시작\n');
    
    // 테스트 케이스들
    await testChat('안녕하세요');
    await testChat('직원이 몇 명이야?'); 
    await testChat('이번 달 매출은?');
    await testChat('회사 소개해줘');
    await testChat('문서에서 계약 절차 알려줘');
    await testChat('도움말');
    await testChat('문서에서 직원 교육 절차 알려줘');
    
    console.log('\n✅ 테스트 완료');
}

runTests().catch(console.error);