// 한글 파일명 및 PDF 처리 테스트
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';

async function testFileUploadAndKoreanFilename() {
    console.log('🔍 파일 업로드 및 한글 파일명 처리 테스트');
    console.log('='.repeat(60));

    // 1. 한글 파일명 테스트 문서 생성
    const koreanTestContent = `
AI 최적화 서비스 소개

1. 서비스 개요
저희 AI 최적화 서비스는 기업의 업무 효율성을 극대화하는 혁신적인 솔루션입니다.

2. 주요 기능
- 자연어 처리 기반 문서 분석
- 실시간 데이터 처리 및 분석
- 맞춤형 AI 모델 구축
- 24/7 자동화 모니터링

3. 도입 효과
- 업무 처리 시간 50% 단축
- 오류율 90% 감소
- 비용 절감 30%
- 고객 만족도 향상

4. 기술 스펙
- 클라우드 기반 아키텍처
- REST API 지원
- 다국어 지원 (한국어, 영어, 일본어)
- 실시간 대시보드

연락처: ai-service@company.com
전화: 02-1234-5678
`;

    const koreanFilename = 'AI_최적화서비스_소개(0829).txt';
    fs.writeFileSync(koreanFilename, koreanTestContent, 'utf8');
    console.log(`✅ 테스트 파일 생성: ${koreanFilename}`);

    try {
        // 2. 한글 파일명 업로드 테스트
        console.log('\n📄 한글 파일명 업로드 테스트');
        const formData = new FormData();
        formData.append('document', fs.createReadStream(koreanFilename));

        const uploadResponse = await axios.post(`${BASE_URL}/api/documents/upload`, formData, {
            headers: {
                ...formData.getHeaders()
            },
            timeout: 15000
        });

        if (uploadResponse.data.success) {
            console.log('✅ 한글 파일명 업로드 성공');
            console.log(`   📋 파일명: ${uploadResponse.data.data.filename}`);
            console.log(`   📋 메시지: ${uploadResponse.data.data.message}`);
        } else {
            console.log('❌ 한글 파일명 업로드 실패');
            console.log(`   📋 오류: ${uploadResponse.data.error}`);
        }

        // 3. 문서 목록 확인
        console.log('\n📚 업로드된 문서 목록 확인');
        const listResponse = await axios.get(`${BASE_URL}/api/documents`);
        
        if (listResponse.data.success) {
            console.log(`✅ 총 ${listResponse.data.data.length}개 문서 확인`);
            listResponse.data.data.forEach((doc, idx) => {
                console.log(`   ${idx + 1}. ${doc.filename} (업로드: ${new Date(doc.upload_date).toLocaleString('ko-KR')})`);
            });
        }

        // 4. 한글 파일 내용 검색 테스트
        console.log('\n🔍 한글 내용 검색 테스트');
        const searchQueries = [
            '문서에서 AI 최적화 서비스 설명해줘',
            '파일에서 주요 기능 알려줘',
            '자료에서 도입 효과는?',
            '문서에서 연락처 알려줘'
        ];

        for (const query of searchQueries) {
            try {
                const searchResponse = await axios.post(`${BASE_URL}/api/chat`, {
                    message: query
                });

                if (searchResponse.data.success) {
                    const result = searchResponse.data.data;
                    console.log(`✅ "${query}"`);
                    console.log(`   소스: ${result.source}`);
                    console.log(`   응답: ${result.message.substring(0, 100)}...`);
                } else {
                    console.log(`❌ "${query}" - 검색 실패`);
                }
            } catch (error) {
                console.log(`❌ "${query}" - 오류: ${error.message}`);
            }
        }

        // 5. uploads 디렉토리의 실제 파일 확인
        console.log('\n📁 업로드 디렉토리 파일 확인');
        if (fs.existsSync('uploads')) {
            const files = fs.readdirSync('uploads');
            console.log(`업로드된 파일 ${files.length}개:`);
            files.forEach(file => {
                const stats = fs.statSync(path.join('uploads', file));
                console.log(`   - ${file} (${stats.size} bytes, ${stats.mtime.toLocaleString('ko-KR')})`);
            });
        }

    } catch (error) {
        console.error('❌ 테스트 실행 중 오류:', error.message);
    } finally {
        // 임시 파일 정리
        if (fs.existsSync(koreanFilename)) {
            fs.unlinkSync(koreanFilename);
            console.log(`\n🧹 임시 테스트 파일 삭제: ${koreanFilename}`);
        }
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎯 한글 파일명 및 내용 처리 테스트 완료');
    console.log('이제 브라우저에서 http://localhost:3000 에 접속하여');
    console.log('실제로 한글 파일명이 제대로 표시되는지 확인해보세요!');
}

testFileUploadAndKoreanFilename().catch(console.error);