// 간단한 RAG 시스템 구현
const fs = require('fs');
const path = require('path');

class SimpleRAGSystem {
    constructor() {
        this.documents = new Map(); // 문서 저장소
        this.chunks = new Map(); // 청크 저장소
        this.vectors = new Map(); // 벡터 저장소 (간단한 키워드 기반)
        this.keywords = new Map(); // 키워드 인덱스
    }

    // 문서 처리
    async processDocument(file) {
        try {
            // 한글 파일명 인코딩 처리
            let originalname = file.originalname;
            try {
                // UTF-8 디코딩 시도
                originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
            } catch (e) {
                // 실패시 원본 사용
                originalname = file.originalname;
            }
            
            console.log(`문서 처리 시작: ${originalname}`);
            
            // 파일 내용 읽기
            let content = '';
            const fileExtension = path.extname(originalname).toLowerCase();
            
            if (fileExtension === '.txt') {
                content = fs.readFileSync(file.path, 'utf8');
            } else if (fileExtension === '.pdf') {
                // PDF 처리 (시뮬레이션)
                content = `PDF 문서: ${originalname}\n이 문서는 PDF 파일입니다. 실제 구현에서는 PDF 파서를 사용합니다. IoT 복지 사업 개요 문서`;
            } else if (fileExtension === '.docx' || fileExtension === '.doc') {
                // Word 문서 처리 (시뮬레이션)
                content = `Word 문서: ${originalname}\n이 문서는 Word 파일입니다. 실제 구현에서는 Word 파서를 사용합니다.`;
            } else {
                // 기타 파일은 텍스트로 시도
                try {
                    content = fs.readFileSync(file.path, 'utf8');
                } catch (error) {
                    content = `파일: ${originalname}\n지원되지 않는 파일 형식이지만 메타데이터가 저장되었습니다.`;
                }
            }

            const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
            
            // 문서 메타데이터 저장
            const document = {
                id: documentId,
                filename: originalname,
                originalPath: file.path,
                content: content,
                size: file.size,
                type: file.mimetype,
                uploadedAt: new Date().toISOString(),
                processedAt: new Date().toISOString()
            };

            this.documents.set(documentId, document);

            // 청킹 (문서를 작은 단위로 분할)
            const chunks = this.chunkDocument(content, documentId);
            
            // 키워드 인덱싱
            this.indexDocument(documentId, content, chunks);

            console.log(`문서 처리 완료: ${originalname} (${chunks.length}개 청크)`);
            
            return {
                documentId,
                filename: originalname,
                chunks: chunks.length,
                status: 'success'
            };

        } catch (error) {
            console.error('문서 처리 오류:', error);
            throw error;
        }
    }

    // 문서 청킹
    chunkDocument(content, documentId) {
        const chunkSize = 500; // 500글자 단위
        const overlap = 50; // 50글자 오버랩
        const chunks = [];
        
        let start = 0;
        let chunkIndex = 0;
        
        while (start < content.length) {
            const end = Math.min(start + chunkSize, content.length);
            const chunkContent = content.substring(start, end);
            
            const chunk = {
                id: `${documentId}_chunk_${chunkIndex}`,
                documentId: documentId,
                content: chunkContent,
                index: chunkIndex,
                startPos: start,
                endPos: end
            };
            
            chunks.push(chunk);
            this.chunks.set(chunk.id, chunk);
            
            start += chunkSize - overlap;
            chunkIndex++;
        }
        
        return chunks;
    }

    // 문서 인덱싱 (키워드 기반)
    indexDocument(documentId, content, chunks) {
        // 파일명에서도 키워드 추출
        const document = this.documents.get(documentId);
        const filenameContent = document ? document.filename : '';
        const combinedContent = content + ' ' + filenameContent;
        
        // 한글, 영어, 숫자를 포함한 키워드 추출 (개선된 정규식)
        const words = combinedContent
            .replace(/[^\w\s가-힣ㄱ-ㅎㅏ-ㅣ]/g, ' ') // 한글 자모 포함
            .toLowerCase()
            .split(/\s+/)
            .filter(word => word.length >= 1) // 1글자 이상으로 변경
            .filter(word => word.trim() !== ''); // 빈 문자열 제거

        // 파일명에서 특별히 키워드 추출 (확장자 제거)
        if (filenameContent) {
            const filenameWithoutExt = filenameContent.replace(/\.[^/.]+$/, '');
            const filenameWords = filenameWithoutExt
                .replace(/[^\w\s가-힣ㄱ-ㅎㅏ-ㅣ]/g, ' ')
                .toLowerCase()
                .split(/\s+/)
                .filter(word => word.length >= 1)
                .filter(word => word.trim() !== '');
            
            words.push(...filenameWords);
        }

        // 키워드별 문서 및 청크 매핑
        const wordFreq = new Map();
        
        words.forEach(word => {
            if (!this.keywords.has(word)) {
                this.keywords.set(word, new Set());
            }
            this.keywords.get(word).add(documentId);
            
            wordFreq.set(word, (wordFreq.get(word) || 0) + 1);
        });

        // 청크별 키워드도 인덱싱
        chunks.forEach(chunk => {
            const chunkWords = chunk.content
                .replace(/[^\w\s가-힣ㄱ-ㅎㅏ-ㅣ]/g, ' ')
                .toLowerCase()
                .split(/\s+/)
                .filter(word => word.length >= 1)
                .filter(word => word.trim() !== '');

            chunkWords.forEach(word => {
                if (!this.keywords.has(word)) {
                    this.keywords.set(word, new Set());
                }
                this.keywords.get(word).add(chunk.id);
            });
        });

        // 디버깅을 위해 키워드 샘플 출력
        const keywordSamples = Array.from(wordFreq.keys()).slice(0, 10);
        console.log(`인덱싱 완료: ${words.length}개 단어, ${wordFreq.size}개 고유 키워드`);
        console.log(`키워드 샘플: ${keywordSamples.join(', ')}`);
    }

    // 검색 (키워드 기반 유사도 검색)
    search(query, limit = 5) {
        console.log(`검색 쿼리: "${query}"`);
        
        // 쿼리를 키워드로 분할 (개선된 정규식)
        const queryWords = query
            .replace(/[^\w\s가-힣ㄱ-ㅎㅏ-ㅣ]/g, ' ')
            .toLowerCase()
            .split(/\s+/)
            .filter(word => word.length >= 1) // 1글자 이상으로 변경
            .filter(word => word.trim() !== '');

        console.log(`검색 키워드: ${queryWords.join(', ')}`);

        if (queryWords.length === 0) {
            return [];
        }

        // 각 청크별 점수 계산
        const chunkScores = new Map();
        
        queryWords.forEach(word => {
            if (this.keywords.has(word)) {
                const matchingIds = this.keywords.get(word);
                
                matchingIds.forEach(id => {
                    if (id.includes('_chunk_')) {
                        // 청크 ID인 경우
                        const chunk = this.chunks.get(id);
                        if (chunk) {
                            const currentScore = chunkScores.get(id) || 0;
                            // 키워드 빈도 기반 점수 계산
                            const wordCount = (chunk.content.toLowerCase().match(new RegExp(word, 'g')) || []).length;
                            chunkScores.set(id, currentScore + wordCount);
                        }
                    }
                });
            }
        });

        // 점수 순으로 정렬
        const sortedResults = Array.from(chunkScores.entries())
            .sort(([,scoreA], [,scoreB]) => scoreB - scoreA)
            .slice(0, limit);

        // 결과 포맷팅
        const results = sortedResults.map(([chunkId, score]) => {
            const chunk = this.chunks.get(chunkId);
            const document = this.documents.get(chunk.documentId);
            
            return {
                chunkId,
                documentId: chunk.documentId,
                filename: document.filename,
                content: chunk.content,
                score,
                similarity: Math.min(score / queryWords.length, 1.0) // 정규화된 유사도
            };
        });

        console.log(`검색 결과: ${results.length}개 청크 발견`);
        return results;
    }

    // 질의응답 (RAG 기반)
    async queryDocuments(question) {
        try {
            console.log(`질의응답 요청: "${question}"`);
            
            // 관련 청크 검색
            const relevantChunks = this.search(question, 3);
            
            if (relevantChunks.length === 0) {
                return {
                    answer: "죄송합니다. 업로드된 문서에서 관련 정보를 찾을 수 없습니다. 문서를 업로드하시거나 다른 키워드로 검색해보세요.",
                    sources: [],
                    hasContext: false
                };
            }

            // 컨텍스트 생성
            const context = relevantChunks
                .map(chunk => `[${chunk.filename}] ${chunk.content}`)
                .join('\n\n');

            // 답변 생성 (규칙 기반)
            const answer = this.generateAnswer(question, relevantChunks, context);

            return {
                answer,
                sources: relevantChunks.map(chunk => ({
                    filename: chunk.filename,
                    content: chunk.content.substring(0, 200) + (chunk.content.length > 200 ? '...' : ''),
                    similarity: chunk.similarity
                })),
                hasContext: true,
                context: context.substring(0, 1000) + (context.length > 1000 ? '...' : '')
            };

        } catch (error) {
            console.error('질의응답 오류:', error);
            throw error;
        }
    }

    // 답변 생성 (규칙 기반 시뮬레이션)
    generateAnswer(question, relevantChunks, context) {
        const questionLower = question.toLowerCase();
        
        // 질문 유형 분석
        if (questionLower.includes('무엇') || questionLower.includes('what')) {
            return `문서에서 찾은 관련 정보를 바탕으로 답변드리겠습니다:\n\n${relevantChunks[0].content.substring(0, 300)}${relevantChunks[0].content.length > 300 ? '...' : ''}\n\n위 내용이 질문과 관련된 정보입니다. 더 자세한 내용이 필요하시면 해당 문서를 직접 확인해보세요.`;
        } else if (questionLower.includes('어떻게') || questionLower.includes('how')) {
            return `문서에서 찾은 절차나 방법에 대한 정보입니다:\n\n${relevantChunks[0].content.substring(0, 300)}${relevantChunks[0].content.length > 300 ? '...' : ''}\n\n추가적인 단계나 정보가 필요하시면 관련 문서를 참조하세요.`;
        } else if (questionLower.includes('언제') || questionLower.includes('when')) {
            return `문서에서 찾은 시간 관련 정보입니다:\n\n${relevantChunks[0].content.substring(0, 300)}${relevantChunks[0].content.length > 300 ? '...' : ''}\n\n정확한 일정이나 시간은 원본 문서를 확인해주세요.`;
        } else if (questionLower.includes('어디') || questionLower.includes('where')) {
            return `문서에서 찾은 위치 관련 정보입니다:\n\n${relevantChunks[0].content.substring(0, 300)}${relevantChunks[0].content.length > 300 ? '...' : ''}\n\n구체적인 위치나 장소는 해당 문서에서 확인하세요.`;
        } else {
            // 일반적인 답변
            const bestMatch = relevantChunks[0];
            let answer = `업로드하신 문서 "${bestMatch.filename}"에서 관련 정보를 찾았습니다:\n\n`;
            answer += bestMatch.content.substring(0, 400);
            if (bestMatch.content.length > 400) {
                answer += '...';
            }
            
            if (relevantChunks.length > 1) {
                answer += `\n\n다른 관련 정보도 ${relevantChunks.length - 1}개 더 있습니다. 더 자세한 내용이 궁금하시면 구체적으로 질문해주세요.`;
            }
            
            return answer;
        }
    }

    // 시스템 상태 조회
    getSystemStatus() {
        return {
            totalDocuments: this.documents.size,
            totalChunks: this.chunks.size,
            totalKeywords: this.keywords.size,
            status: 'active'
        };
    }

    // 문서 목록 조회
    getDocuments() {
        return Array.from(this.documents.values()).map(doc => ({
            id: doc.id,
            filename: doc.filename,
            size: doc.size,
            type: doc.type,
            uploadedAt: doc.uploadedAt,
            processedAt: doc.processedAt
        }));
    }
}

module.exports = SimpleRAGSystem;