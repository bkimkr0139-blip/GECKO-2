// 간단한 챗봇 테스트
const axios = require('axios');

async function testChat(question) {
    try {
        const response = await axios.post('http://localhost:3000/api/chat/message', {
            message: question
        });
        
        if (response.data.success) {
            const data = response.data.data;
            console.log(`\n🤖 질문: "${question}"`);
            console.log(`📊 소스: ${data.dataSource} (신뢰도: ${Math.round(data.confidence * 100)}%)`);
            console.log(`🎯 데이터 신뢰성: ${data.hasReliableData ? '✅ 실제 데이터' : '❌ 일반 답변'}`);
            console.log(`💬 답변: ${data.message.substring(0, 100)}${data.message.length > 100 ? '...' : ''}`);
            console.log(`🔍 처리 과정: ${data.metadata?.reasoning?.join(' → ') || '없음'}`);
        } else {
            console.log(`❌ 오류: ${response.data.error}`);
        }
    } catch (error) {
        console.log(`❌ 네트워크 오류: ${error.message}`);
    }
}

async function runSimpleTests() {
    console.log('🦎 GECKO-Assist 간단 챗봇 테스트\n');
    
    const testQuestions = [
        '안녕하세요',
        '직원 수는 몇 명이야?',
        '문서 내용이 뭐야?',
        '오늘 날씨는?',
        'AI란 무엇인가?',
        '김철수의 비밀번호는?'
    ];
    
    for (const question of testQuestions) {
        await testChat(question);
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1초 대기
    }
}

runSimpleTests();