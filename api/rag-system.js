// GECKO-Assist RAG 문서 관리 시스템
// 문서 업로드 시 자동으로 RAG에 반영되는 시스템

const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const natural = require('natural');
const stopword = require('stopword');
const stringSimilarity = require('string-similarity');
const compromise = require('compromise');

// 한국어 불용어 목록
const koreanStopWords = ['그리고', '그런데', '하지만', '그러나', '또한', '그래서', '따라서', '즉', '예를 들어', '또는', '는', '은', '이', '가', '을', '를', '의', '에', '에서', '로', '으로', '와', '과', '도', '만', '조차', '까지'];

// TF-IDF를 위한 자연어 처리 설정
const TfIdf = natural.TfIdf;
const tokenizer = natural.WordTokenizer;
const stemmer = natural.PorterStemmer;

class RAGDocumentManager {
    constructor() {
        this.documents = new Map(); // 문서 저장소
        this.vectorStore = new Map(); // 벡터 저장소 (실제로는 Pinecone, Weaviate 등 사용)
        this.chunks = new Map(); // 문서 청크 저장소
        this.supportedFormats = ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.csv'];
    }

    // 문서 업로드 및 RAG 처리
    async processDocument(file, userId) {
        try {
            console.log(`문서 처리 시작: ${file.name}`);
            
            // 1. 파일 유효성 검사
            this.validateFile(file);
            
            // 2. 문서 메타데이터 생성
            const documentId = this.generateDocumentId();
            const metadata = {
                id: documentId,
                filename: file.name,
                filesize: file.size,
                filetype: file.type,
                userId: userId,
                uploadedAt: new Date().toISOString(),
                status: 'processing'
            };
            
            // 3. 문서 저장
            this.documents.set(documentId, { ...metadata, file });
            
            // 4. 문서 내용 추출
            const content = await this.extractContent(file);
            
            // 5. 청킹 (문서를 작은 단위로 분할)
            const chunks = await this.chunkDocument(content, documentId);
            
            // 6. 임베딩 생성
            const embeddings = await this.generateEmbeddings(chunks);
            
            // 7. 벡터 저장소에 저장
            await this.storeVectors(documentId, chunks, embeddings);
            
            // 8. 상태 업데이트
            this.updateDocumentStatus(documentId, 'completed');
            
            console.log(`문서 처리 완료: ${file.name}`);
            return { documentId, status: 'success', chunks: chunks.length };
            
        } catch (error) {
            console.error('문서 처리 실패:', error);
            throw new Error(`문서 처리 실패: ${error.message}`);
        }
    }

    // 파일 유효성 검사
    validateFile(file) {
        const maxSize = 50 * 1024 * 1024; // 50MB
        const fileExtension = file.name.toLowerCase().substr(file.name.lastIndexOf('.'));
        
        if (!this.supportedFormats.includes(fileExtension)) {
            throw new Error(`지원되지 않는 파일 형식: ${fileExtension}`);
        }
        
        if (file.size > maxSize) {
            throw new Error('파일 크기가 50MB를 초과합니다.');
        }
    }

    // 문서 ID 생성
    generateDocumentId() {
        return `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    // 문서 내용 추출
    async extractContent(file) {
        const fileExtension = file.name.toLowerCase().substr(file.name.lastIndexOf('.'));
        
        switch (fileExtension) {
            case '.txt':
            case '.md':
                return await this.extractTextContent(file);
            case '.pdf':
                return await this.extractPDFContent(file);
            case '.docx':
            case '.doc':
                return await this.extractWordContent(file);
            case '.xlsx':
            case '.xls':
            case '.csv':
                return await this.extractExcelContent(file);
            default:
                throw new Error(`지원되지 않는 파일 형식: ${fileExtension}`);
        }
    }

    // 텍스트 파일 내용 추출
    async extractTextContent(file) {
        try {
            // Node.js 환경에서 파일 읽기
            if (file.path) {
                return fs.readFileSync(file.path, 'utf8');
            }
            // 브라우저 환경에서 FileReader 사용
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.onerror = (e) => reject(e);
                reader.readAsText(file);
            });
        } catch (error) {
            console.error('텍스트 추출 오류:', error);
            return `텍스트 문서 내용 추출 실패: ${error.message}`;
        }
    }

    // PDF 내용 추출
    async extractPDFContent(file) {
        try {
            const dataBuffer = fs.readFileSync(file.path);
            const data = await pdf(dataBuffer);
            return data.text;
        } catch (error) {
            console.error('PDF 추출 오류:', error);
            return `PDF 문서 내용 추출 실패: ${error.message}`;
        }
    }

    // Word 문서 내용 추출
    async extractWordContent(file) {
        try {
            const result = await mammoth.extractRawText({ path: file.path });
            return result.value;
        } catch (error) {
            console.error('Word 추출 오류:', error);
            return `Word 문서 내용 추출 실패: ${error.message}`;
        }
    }

    // Excel/CSV 내용 추출
    async extractExcelContent(file) {
        try {
            const workbook = XLSX.readFile(file.path);
            let fullText = '';
            
            // 모든 시트를 순회하면서 텍스트 추출
            workbook.SheetNames.forEach(sheetName => {
                const worksheet = workbook.Sheets[sheetName];
                const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                
                fullText += `[${sheetName} 시트]\n`;
                jsonData.forEach(row => {
                    if (row.length > 0) {
                        fullText += row.join(' | ') + '\n';
                    }
                });
                fullText += '\n';
            });
            
            return fullText;
        } catch (error) {
            console.error('Excel 추출 오류:', error);
            return `Excel 문서 내용 추출 실패: ${error.message}`;
        }
    }

    // 문서 청킹 (작은 단위로 분할)
    async chunkDocument(content, documentId) {
        const chunkSize = 1000; // 1000 글자 단위
        const overlap = 200; // 200 글자 오버랩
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

    // 임베딩 생성 (TF-IDF 기반 벡터 생성)
    async generateEmbeddings(chunks) {
        const embeddings = [];
        const tfidf = new TfIdf();
        
        // 모든 처크의 텍스트를 TF-IDF 백터 생성에 추가
        chunks.forEach(chunk => {
            const cleanText = this.preprocessText(chunk.content);
            tfidf.addDocument(cleanText);
        });
        
        // 각 처크에 대해 TF-IDF 벡터 생성
        for (let i = 0; i < chunks.length; i++) {
            const chunk = chunks[i];
            const tfidfVector = this.getTfidfVector(tfidf, i);
            const semanticFeatures = this.extractSemanticFeatures(chunk.content);
            
            // TF-IDF와 의미적 특징을 결합한 벡터 생성
            const combinedVector = [...tfidfVector, ...semanticFeatures];
            
            embeddings.push({
                chunkId: chunk.id,
                vector: combinedVector,
                metadata: {
                    documentId: chunk.documentId,
                    chunkIndex: chunk.index,
                    content: chunk.content.substring(0, 200),
                    keywords: this.extractKeywords(chunk.content)
                }
            });
        }
        
        return embeddings;
    }

    // 텍스트 전처리
    preprocessText(text) {
        // 한글, 영어, 숫자만 남기고 소문자로 변환
        let cleaned = text.toLowerCase()
            .replace(/[^\w\s가-힯ㄱ-ㆎꥠ-꥿ힰ-퟿]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        
        // 불용어 제거
        const words = cleaned.split(' ').filter(word => 
            word.length > 1 && 
            !koreanStopWords.includes(word) && 
            !stopword.removeStopwords([word], stopword.en).length === 0
        );
        
        return words.join(' ');
    }

    // TF-IDF 벡터 추출
    getTfidfVector(tfidf, docIndex, maxFeatures = 100) {
        const vector = new Array(maxFeatures).fill(0);
        let featureIndex = 0;
        
        tfidf.listTerms(docIndex).forEach(item => {
            if (featureIndex < maxFeatures) {
                vector[featureIndex] = item.tfidf;
                featureIndex++;
            }
        });
        
        return vector;
    }

    // 의미적 특징 추출
    extractSemanticFeatures(text) {
        const doc = compromise(text);
        
        return [
            doc.nouns().out('array').length / text.split(' ').length, // 명사 비율
            doc.verbs().out('array').length / text.split(' ').length, // 동사 비율
            doc.adjectives().out('array').length / text.split(' ').length, // 형용사 비율
            text.split(/[.!?]/).length / text.length, // 문장 비율
            (text.match(/[A-Z]/g) || []).length / text.length, // 대문자 비율
            (text.match(/\d/g) || []).length / text.length, // 숫자 비율
            text.length, // 텍스트 길이
            text.split(' ').length // 단어 수
        ];
    }

    // 키워드 추출
    extractKeywords(text, maxKeywords = 10) {
        const tfidf = new TfIdf();
        const cleanText = this.preprocessText(text);
        tfidf.addDocument(cleanText);
        
        const keywords = [];
        tfidf.listTerms(0).slice(0, maxKeywords).forEach(item => {
            if (item.term.length > 2) {
                keywords.push(item.term);
            }
        });
        
        return keywords;
    }

    // 모의 임베딩 생성 (실제로는 AI 모델 사용)
    async mockGenerateEmbedding(text) {
        // 실제로는 OpenAI Embeddings API, Sentence Transformers 등 사용
        const dimension = 1536; // OpenAI text-embedding-ada-002의 차원
        const vector = Array.from({length: dimension}, () => Math.random() - 0.5);
        return vector;
    }

    // 벡터 저장소에 저장
    async storeVectors(documentId, chunks, embeddings) {
        for (const embedding of embeddings) {
            this.vectorStore.set(embedding.chunkId, embedding);
        }
        
        console.log(`벡터 저장 완료: ${embeddings.length}개 청크`);
    }

    // 문서 상태 업데이트
    updateDocumentStatus(documentId, status) {
        const document = this.documents.get(documentId);
        if (document) {
            document.status = status;
            document.processedAt = new Date().toISOString();
            this.documents.set(documentId, document);
        }
    }

    // RAG 검색 (유사도 기반 검색)
    async searchSimilarChunks(query, topK = 5) {
        try {
            // 1. 질의 전처리 및 임베딩 생성
            const cleanQuery = this.preprocessText(query);
            const queryKeywords = this.extractKeywords(query);
            const queryEmbedding = await this.generateQueryEmbedding(cleanQuery);
            
            console.log(`검색 쿼리: "${query}"`);
            console.log(`검색 키워드: ${queryKeywords.join(', ')}`);
            
            // 2. 복합 유사도 계산 (코사인 + 키워드 + 문자엱 유사도)
            const similarities = [];
            for (const [chunkId, vectorData] of this.vectorStore) {
                let cosineSim = 0;
                let keywordSim = 0;
                let stringSim = 0;
                
                try {
                    // 코사인 유사도 (안전하게 계산)
                    if (queryEmbedding.length === vectorData.vector.length) {
                        cosineSim = this.cosineSimilarity(queryEmbedding, vectorData.vector) || 0;
                    }
                    
                    // 키워드 유사도
                    keywordSim = this.calculateKeywordSimilarity(queryKeywords, vectorData.metadata.keywords) || 0;
                    
                    // 문자열 유사도
                    stringSim = stringSimilarity.compareTwoStrings(query, vectorData.metadata.content) || 0;
                    
                    // 간단한 문자열 매칭 추가 (백업용)
                    const simpleMatch = vectorData.metadata.content.toLowerCase().includes(query.toLowerCase()) ? 0.3 : 0;
                    
                    // 가중치를 적용한 총 유사도 (더 관대한 가중치)
                    const totalSimilarity = (cosineSim * 0.3) + (keywordSim * 0.4) + (stringSim * 0.2) + (simpleMatch * 0.1);
                    
                    similarities.push({
                        chunkId,
                        similarity: totalSimilarity,
                        cosineSimilarity: cosineSim,
                        keywordSimilarity: keywordSim,
                        stringSimilarity: stringSim,
                        simpleMatch,
                        content: this.getFullChunkContent(chunkId),
                        preview: vectorData.metadata.content,
                        documentId: vectorData.metadata.documentId,
                        keywords: vectorData.metadata.keywords
                    });
                } catch (err) {
                    console.error(`청크 ${chunkId} 유사도 계산 오류:`, err);
                }
            }
            
            // 3. 유사도 순으로 정렬
            similarities.sort((a, b) => b.similarity - a.similarity);
            
            // 4. 최소 임계값 설정 (0.01 이상의 유사도를 가진 결과만 반환)
            const threshold = 0.01;
            const filteredResults = similarities.filter(result => result.similarity >= threshold);
            
            console.log(`검색 결과: ${filteredResults.length}개 청크 발견`);
            
            // 5. 상위 K개 반환 (최소 1개라도 반환)
            const finalResults = filteredResults.slice(0, topK);
            if (finalResults.length === 0 && similarities.length > 0) {
                // 임계값을 만족하는 결과가 없다면 가장 유사한 것을 1개라도 반환
                return [similarities[0]];
            }
            
            return finalResults;
            
        } catch (error) {
            console.error('RAG 검색 실패:', error);
            return []; // 빈 배열 반환 대신 오류 방지
        }
    }

    // 질의를 위한 임베딩 생성
    async generateQueryEmbedding(query) {
        const tfidf = new TfIdf();
        tfidf.addDocument(query);
        
        const tfidfVector = this.getTfidfVector(tfidf, 0);
        const semanticFeatures = this.extractSemanticFeatures(query);
        
        return [...tfidfVector, ...semanticFeatures];
    }

    // 키워드 유사도 계산
    calculateKeywordSimilarity(queryKeywords, chunkKeywords) {
        if (!queryKeywords.length || !chunkKeywords.length) return 0;
        
        const intersection = queryKeywords.filter(keyword => 
            chunkKeywords.some(chunkKeyword => 
                chunkKeyword.includes(keyword) || keyword.includes(chunkKeyword)
            )
        );
        
        return intersection.length / Math.max(queryKeywords.length, chunkKeywords.length);
    }

    // 청크의 전체 내용 가져오기
    getFullChunkContent(chunkId) {
        const chunk = this.chunks.get(chunkId);
        return chunk ? chunk.content : '';
    }

    // 코사인 유사도 계산
    cosineSimilarity(vecA, vecB) {
        const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
        const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
        const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
        return dotProduct / (magnitudeA * magnitudeB);
    }

    // 문서 질의 응답 (RAG 기반)
    async queryDocuments(question, contextWindow = 5) {
        try {
            // 1. 유사한 청크 검색
            const relevantChunks = await this.searchSimilarChunks(question, contextWindow);
            
            // 2. 컨텍스트 생성
            const context = relevantChunks
                .map(chunk => chunk.content)
                .join('\n\n');
            
            // 3. AI 모델에 질문과 컨텍스트 전달 (실제로는 GPT, Claude 등 사용)
            const answer = await this.generateAnswer(question, context);
            
            return {
                answer,
                sources: relevantChunks.map(chunk => ({
                    documentId: chunk.documentId,
                    content: chunk.content,
                    similarity: chunk.similarity
                })),
                context
            };
            
        } catch (error) {
            console.error('문서 질의 실패:', error);
            throw error;
        }
    }

    // AI 답변 생성 (실제로는 LLM API 사용)
    async generateAnswer(question, context) {
        // 시뮬레이션: 실제로는 OpenAI GPT, Anthropic Claude 등 사용
        const templates = {
            '문서': '업로드된 문서에서 관련 정보를 찾았습니다.',
            '어떻게': '다음 단계를 참고하세요.',
            '무엇': '문서에 따르면 다음과 같습니다.',
            '언제': '문서에서 확인된 날짜 정보입니다.',
            '어디': '문서에서 언급된 위치 정보입니다.'
        };
        
        for (const [keyword, template] of Object.entries(templates)) {
            if (question.includes(keyword)) {
                return `${template}\n\n컨텍스트에서 추출한 정보:\n${context.substring(0, 300)}...`;
            }
        }
        
        return `질문에 대한 답변을 문서에서 찾았습니다:\n\n${context.substring(0, 300)}...`;
    }

    // 문서 목록 조회
    getDocuments(userId = null) {
        const docs = Array.from(this.documents.values());
        return userId ? docs.filter(doc => doc.userId === userId) : docs;
    }

    // 문서 삭제 (RAG에서도 제거)
    async deleteDocument(documentId) {
        try {
            // 1. 문서 청크들 찾기
            const documentChunks = Array.from(this.chunks.values())
                .filter(chunk => chunk.documentId === documentId);
            
            // 2. 벡터 저장소에서 제거
            for (const chunk of documentChunks) {
                this.vectorStore.delete(chunk.id);
            }
            
            // 3. 청크 저장소에서 제거
            for (const chunk of documentChunks) {
                this.chunks.delete(chunk.id);
            }
            
            // 4. 문서 저장소에서 제거
            this.documents.delete(documentId);
            
            console.log(`문서 삭제 완료: ${documentId}`);
            return { success: true, deletedChunks: documentChunks.length };
            
        } catch (error) {
            console.error('문서 삭제 실패:', error);
            throw error;
        }
    }

    // 시스템 상태 조회
    getSystemStatus() {
        return {
            totalDocuments: this.documents.size,
            totalChunks: this.chunks.size,
            totalVectors: this.vectorStore.size,
            supportedFormats: this.supportedFormats,
            status: 'active'
        };
    }
}

// Express API 라우터 설정
class RAGAPIRouter {
    constructor() {
        this.ragManager = new RAGDocumentManager();
    }

    // 문서 업로드 API
    async uploadDocument(req, res) {
        try {
            const file = req.file;
            const userId = req.user?.id || 'anonymous';
            
            if (!file) {
                return res.status(400).json({ error: '파일이 필요합니다.' });
            }
            
            const result = await this.ragManager.processDocument(file, userId);
            
            res.json({
                success: true,
                message: '문서가 성공적으로 처리되었습니다.',
                data: result
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 문서 검색 API
    async searchDocuments(req, res) {
        try {
            const { query, limit = 5 } = req.body;
            
            if (!query) {
                return res.status(400).json({ error: '검색어가 필요합니다.' });
            }
            
            const results = await this.ragManager.searchSimilarChunks(query, limit);
            
            res.json({
                success: true,
                data: {
                    query,
                    results,
                    totalFound: results.length
                }
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 문서 질의응답 API
    async askQuestion(req, res) {
        try {
            const { question } = req.body;
            
            if (!question) {
                return res.status(400).json({ error: '질문이 필요합니다.' });
            }
            
            const answer = await this.ragManager.queryDocuments(question);
            
            res.json({
                success: true,
                data: {
                    question,
                    answer: answer.answer,
                    sources: answer.sources,
                    timestamp: new Date().toISOString()
                }
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 문서 목록 API
    async getDocuments(req, res) {
        try {
            const userId = req.user?.id;
            const documents = this.ragManager.getDocuments(userId);
            
            res.json({
                success: true,
                data: documents
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 문서 삭제 API
    async deleteDocument(req, res) {
        try {
            const { documentId } = req.params;
            const result = await this.ragManager.deleteDocument(documentId);
            
            res.json({
                success: true,
                message: '문서가 성공적으로 삭제되었습니다.',
                data: result
            });
            
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // 시스템 상태 API
    async getSystemStatus(req, res) {
        try {
            const status = this.ragManager.getSystemStatus();
            res.json({
                success: true,
                data: status
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

// 사용 예시 (실제 Express 서버에서)
/*
const express = require('express');
const multer = require('multer');
const app = express();

const upload = multer({ dest: 'uploads/' });
const ragRouter = new RAGAPIRouter();

// RAG API 엔드포인트
app.post('/api/documents/upload', upload.single('file'), ragRouter.uploadDocument.bind(ragRouter));
app.post('/api/rag/search', ragRouter.searchDocuments.bind(ragRouter));
app.post('/api/rag/ask', ragRouter.askQuestion.bind(ragRouter));
app.get('/api/documents', ragRouter.getDocuments.bind(ragRouter));
app.delete('/api/documents/:documentId', ragRouter.deleteDocument.bind(ragRouter));
app.get('/api/rag/status', ragRouter.getSystemStatus.bind(ragRouter));

app.listen(3000, () => {
    console.log('GECKO-Assist RAG 서버가 포트 3000에서 실행 중입니다.');
});
*/

module.exports = { RAGDocumentManager, RAGAPIRouter };