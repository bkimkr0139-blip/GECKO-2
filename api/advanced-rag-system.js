// 고급 RAG 시스템 - 실제 벡터 임베딩 및 의미 검색
const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const natural = require('natural');
const stopword = require('stopword');
const stringSimilarity = require('string-similarity');
const compromise = require('compromise');

class AdvancedRAGSystem {
    constructor() {
        this.documents = new Map(); // 문서 메타데이터
        this.chunks = new Map(); // 텍스트 청크
        this.vectors = new Map(); // 벡터 임베딩
        this.index = new Map(); // 역색인
        this.tfidfModel = null;
        this.documentContents = new Map(); // 전체 문서 내용
        
        // 한국어 불용어
        this.koreanStopWords = [
            '그리고', '그런데', '하지만', '그러나', '또한', '그래서', '따라서', '즉', 
            '예를 들어', '또는', '는', '은', '이', '가', '을', '를', '의', '에', 
            '에서', '로', '으로', '와', '과', '도', '만', '조차', '까지', '부터',
            '이다', '있다', '없다', '되다', '하다', '같다', '다른', '새로운', '그런',
            '이런', '저런', '어떤', '모든', '각각', '서로', '자신', '우리', '그들'
        ];
    }

    // 문서 업로드 및 처리
    async processDocument(file) {
        try {
            console.log(`\n=== 문서 처리 시작: ${file.originalname} ===`);
            
            const documentId = this.generateDocumentId();
            const metadata = {
                id: documentId,
                filename: file.originalname,
                size: file.size,
                type: file.mimetype,
                uploadedAt: new Date(),
                processedAt: null,
                chunkCount: 0,
                status: 'processing'
            };
            
            this.documents.set(documentId, metadata);
            
            // 1. 문서 내용 추출
            const content = await this.extractContent(file);
            this.documentContents.set(documentId, content);
            console.log(`문서 내용 추출 완료: ${content.length}자`);
            
            // 2. 지능형 청킹
            const chunks = await this.intelligentChunking(content, documentId);
            console.log(`청킹 완료: ${chunks.length}개 청크`);
            
            // 3. 각 청크에 대해 고급 벡터 임베딩 생성
            const embeddings = await this.generateAdvancedEmbeddings(chunks);
            console.log(`임베딩 생성 완료: ${embeddings.length}개 벡터`);
            
            // 4. 역색인 구축
            this.buildInvertedIndex(chunks);
            console.log(`역색인 구축 완료`);
            
            // 5. TF-IDF 모델 업데이트
            this.updateTfIdfModel();
            console.log(`TF-IDF 모델 업데이트 완료`);
            
            // 6. 메타데이터 업데이트
            metadata.chunkCount = chunks.length;
            metadata.processedAt = new Date();
            metadata.status = 'completed';
            this.documents.set(documentId, metadata);
            
            console.log(`\n✅ 문서 처리 완료: ${file.originalname}`);
            console.log(`- 문서 ID: ${documentId}`);
            console.log(`- 청크 수: ${chunks.length}`);
            console.log(`- 처리 시간: ${Date.now() - metadata.uploadedAt.getTime()}ms`);
            
            return {
                documentId,
                filename: file.originalname,
                chunks: chunks.length,
                status: 'success'
            };
            
        } catch (error) {
            console.error('문서 처리 실패:', error);
            throw error;
        }
    }

    // 문서 내용 추출
    async extractContent(file) {
        const extension = path.extname(file.originalname).toLowerCase();
        
        try {
            switch (extension) {
                case '.txt':
                case '.md':
                    return fs.readFileSync(file.path, 'utf8');
                    
                case '.pdf':
                    const pdfBuffer = fs.readFileSync(file.path);
                    const pdfData = await pdf(pdfBuffer);
                    return pdfData.text;
                    
                case '.docx':
                case '.doc':
                    const wordResult = await mammoth.extractRawText({ path: file.path });
                    return wordResult.value;
                    
                case '.xlsx':
                case '.xls':
                case '.csv':
                    const workbook = XLSX.readFile(file.path);
                    let text = '';
                    workbook.SheetNames.forEach(sheetName => {
                        const sheet = workbook.Sheets[sheetName];
                        const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                        text += `\\n[${sheetName}]\\n`;
                        jsonData.forEach(row => {
                            if (row.length > 0) {
                                text += row.join(' | ') + '\\n';
                            }
                        });
                    });
                    return text;
                    
                default:
                    throw new Error(`지원되지 않는 파일 형식: ${extension}`);
            }
        } catch (error) {
            console.error(`파일 추출 오류 (${extension}):`, error);
            return `파일 내용을 추출할 수 없습니다: ${error.message}`;
        }
    }

    // 지능형 청킹 (문장과 문단을 고려)
    async intelligentChunking(content, documentId) {
        const chunks = [];
        const maxChunkSize = 800; // 적당한 크기로 조정
        const overlap = 150;
        
        // 문장 단위로 분리
        const sentences = this.splitIntoSentences(content);
        let currentChunk = '';
        let chunkIndex = 0;
        
        for (let i = 0; i < sentences.length; i++) {
            const sentence = sentences[i].trim();
            
            // 현재 청크에 문장을 추가했을 때의 길이 확인
            if (currentChunk.length + sentence.length > maxChunkSize && currentChunk.length > 0) {
                // 현재 청크 저장
                if (currentChunk.trim()) {
                    const chunk = this.createChunk(currentChunk.trim(), documentId, chunkIndex);
                    chunks.push(chunk);
                    this.chunks.set(chunk.id, chunk);
                    chunkIndex++;
                }
                
                // 새 청크 시작 (오버랩 고려)
                const overlapText = this.getOverlapText(currentChunk, overlap);
                currentChunk = overlapText + sentence;
            } else {
                currentChunk += (currentChunk ? ' ' : '') + sentence;
            }
        }
        
        // 마지막 청크 처리
        if (currentChunk.trim()) {
            const chunk = this.createChunk(currentChunk.trim(), documentId, chunkIndex);
            chunks.push(chunk);
            this.chunks.set(chunk.id, chunk);
        }
        
        return chunks;
    }

    // 문장 분리 (한국어 고려)
    splitIntoSentences(text) {
        // 한국어와 영어 문장 분리 패턴
        const sentencePattern = /[.!?]+\\s+|[.!?]+$|[。！？]+\\s*|다\\.|요\\.|니다\\.|습니다\\.|ㅂ니다\\./g;
        let sentences = text.split(sentencePattern);
        
        // 빈 문장 제거 및 정리
        sentences = sentences
            .map(s => s.trim())
            .filter(s => s.length > 10); // 너무 짧은 문장 제거
            
        return sentences;
    }

    // 청크 생성
    createChunk(content, documentId, index) {
        const chunkId = `${documentId}_chunk_${index}`;
        return {
            id: chunkId,
            documentId: documentId,
            content: content,
            index: index,
            length: content.length,
            keywords: this.extractKeywords(content),
            createdAt: new Date()
        };
    }

    // 오버랩 텍스트 추출
    getOverlapText(text, overlapSize) {
        if (text.length <= overlapSize) return text;
        const words = text.split(' ');
        const overlapWords = words.slice(-Math.floor(overlapSize / 6)); // 대략적인 단어 수
        return overlapWords.join(' ') + ' ';
    }

    // 고급 벡터 임베딩 생성
    async generateAdvancedEmbeddings(chunks) {
        const embeddings = [];
        
        // 전체 문서 코퍼스로 TF-IDF 모델 생성
        const tfidf = new natural.TfIdf();
        chunks.forEach(chunk => {
            const cleanText = this.preprocessText(chunk.content);
            tfidf.addDocument(cleanText);
        });
        
        // 각 청크에 대해 다차원 벡터 생성
        for (let i = 0; i < chunks.length; i++) {
            const chunk = chunks[i];
            
            // 1. TF-IDF 벡터
            const tfidfVector = this.getTfIdfVector(tfidf, i, 100);
            
            // 2. 의미적 특징 벡터
            const semanticVector = this.getSemanticFeatures(chunk.content);
            
            // 3. 구조적 특징 벡터
            const structuralVector = this.getStructuralFeatures(chunk.content);
            
            // 4. 키워드 기반 벡터
            const keywordVector = this.getKeywordVector(chunk.keywords);
            
            // 벡터 결합
            const combinedVector = [
                ...tfidfVector,
                ...semanticVector,
                ...structuralVector,
                ...keywordVector
            ];
            
            const embedding = {
                chunkId: chunk.id,
                vector: combinedVector,
                magnitude: this.calculateMagnitude(combinedVector),
                metadata: {
                    documentId: chunk.documentId,
                    chunkIndex: chunk.index,
                    keywords: chunk.keywords,
                    preview: chunk.content.substring(0, 200) + '...'
                }
            };
            
            embeddings.push(embedding);
            this.vectors.set(chunk.id, embedding);
        }
        
        return embeddings;
    }

    // 텍스트 전처리 (향상됨)
    preprocessText(text) {
        return text
            .toLowerCase()
            .replace(/[^\\w\\s가-힯ㄱ-ㆎꥠ-꥿ힰ-퟿]/g, ' ')
            .replace(/\\s+/g, ' ')
            .trim()
            .split(' ')
            .filter(word => 
                word.length > 1 && 
                !this.koreanStopWords.includes(word) &&
                !stopword.removeStopwords([word], stopword.en).length === 0
            )
            .join(' ');
    }

    // 의미적 특징 추출
    getSemanticFeatures(text) {
        const doc = compromise(text);
        const features = [];
        
        // 품사별 비율
        const totalWords = text.split(' ').length;
        features.push(doc.nouns().out('array').length / totalWords || 0);
        features.push(doc.verbs().out('array').length / totalWords || 0);
        features.push(doc.adjectives().out('array').length / totalWords || 0);
        
        // 문장 구조
        const sentences = text.split(/[.!?]/).length;
        features.push(sentences / text.length * 1000); // 문장 밀도
        
        // 특수 패턴
        features.push((text.match(/\\d+/g) || []).length / totalWords || 0); // 숫자 비율
        features.push((text.match(/[A-Z]/g) || []).length / text.length || 0); // 대문자 비율
        
        return features;
    }

    // 구조적 특징 추출
    getStructuralFeatures(text) {
        return [
            text.length / 1000, // 정규화된 길이
            text.split('\\n').length / 100, // 줄바꿈 수
            (text.match(/\\t/g) || []).length / 10, // 탭 문자 수
            text.split(' ').length / 100 // 단어 수
        ];
    }

    // 키워드 벡터 생성
    getKeywordVector(keywords, vectorSize = 50) {
        const vector = new Array(vectorSize).fill(0);
        
        // 키워드를 해시하여 벡터 인덱스에 매핑
        keywords.forEach(keyword => {
            const hash = this.simpleHash(keyword) % vectorSize;
            vector[hash] += 1;
        });
        
        // 정규화
        const sum = vector.reduce((a, b) => a + b, 0);
        return sum > 0 ? vector.map(v => v / sum) : vector;
    }

    // 간단한 해시 함수
    simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 32비트 정수로 변환
        }
        return Math.abs(hash);
    }

    // TF-IDF 벡터 추출
    getTfIdfVector(tfidf, docIndex, vectorSize) {
        const vector = new Array(vectorSize).fill(0);
        const terms = tfidf.listTerms(docIndex);
        
        for (let i = 0; i < Math.min(terms.length, vectorSize); i++) {
            vector[i] = terms[i].tfidf;
        }
        
        return vector;
    }

    // 벡터 크기 계산
    calculateMagnitude(vector) {
        return Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    }

    // 키워드 추출 (향상됨)
    extractKeywords(text, maxKeywords = 15) {
        const tfidf = new natural.TfIdf();
        const cleanText = this.preprocessText(text);
        tfidf.addDocument(cleanText);
        
        const keywords = [];
        tfidf.listTerms(0).slice(0, maxKeywords).forEach(item => {
            if (item.term.length > 2 && item.tfidf > 0.01) {
                keywords.push(item.term);
            }
        });
        
        return keywords;
    }

    // 고급 의미 검색
    async semanticSearch(query, topK = 5) {
        try {
            console.log(`\\n=== 의미 검색 시작: "${query}" ===`);
            
            if (this.vectors.size === 0) {
                console.log('검색할 문서가 없습니다.');
                return [];
            }
            
            // 쿼리 벡터 생성
            const queryVector = await this.generateQueryVector(query);
            console.log(`쿼리 벡터 생성 완료 (차원: ${queryVector.length})`);
            
            const similarities = [];
            
            // 각 문서 청크와 유사도 계산
            for (const [chunkId, embedding] of this.vectors) {
                const similarity = this.calculateSimilarity(queryVector, embedding.vector);
                
                similarities.push({
                    chunkId: chunkId,
                    documentId: embedding.metadata.documentId,
                    similarity: similarity,
                    content: this.chunks.get(chunkId)?.content || '',
                    preview: embedding.metadata.preview,
                    keywords: embedding.metadata.keywords
                });
            }
            
            // 유사도 순으로 정렬
            similarities.sort((a, b) => b.similarity - a.similarity);
            
            // 상위 결과 반환
            const results = similarities.slice(0, topK);
            console.log(`검색 완료: ${results.length}개 결과 (최고 유사도: ${results[0]?.similarity.toFixed(4) || 0})`);
            
            return results;
            
        } catch (error) {
            console.error('의미 검색 실패:', error);
            return [];
        }
    }

    // 쿼리 벡터 생성
    async generateQueryVector(query) {
        // 임시 청크 생성
        const tempChunk = this.createChunk(query, 'query', 0);
        
        // TF-IDF 벡터 (기존 모델 사용)
        const tfidf = new natural.TfIdf();
        const cleanQuery = this.preprocessText(query);
        tfidf.addDocument(cleanQuery);
        
        const tfidfVector = this.getTfIdfVector(tfidf, 0, 100);
        const semanticVector = this.getSemanticFeatures(query);
        const structuralVector = this.getStructuralFeatures(query);
        const keywordVector = this.getKeywordVector(tempChunk.keywords);
        
        return [
            ...tfidfVector,
            ...semanticVector,
            ...structuralVector,
            ...keywordVector
        ];
    }

    // 코사인 유사도 계산
    calculateSimilarity(vectorA, vectorB) {
        if (vectorA.length !== vectorB.length) {
            return 0;
        }
        
        let dotProduct = 0;
        let magnitudeA = 0;
        let magnitudeB = 0;
        
        for (let i = 0; i < vectorA.length; i++) {
            dotProduct += vectorA[i] * vectorB[i];
            magnitudeA += vectorA[i] * vectorA[i];
            magnitudeB += vectorB[i] * vectorB[i];
        }
        
        const magnitude = Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB);
        return magnitude === 0 ? 0 : dotProduct / magnitude;
    }

    // 역색인 구축
    buildInvertedIndex(chunks) {
        chunks.forEach(chunk => {
            const words = this.preprocessText(chunk.content).split(' ');
            words.forEach(word => {
                if (!this.index.has(word)) {
                    this.index.set(word, new Set());
                }
                this.index.get(word).add(chunk.id);
            });
        });
    }

    // TF-IDF 모델 업데이트
    updateTfIdfModel() {
        this.tfidfModel = new natural.TfIdf();
        for (const chunk of this.chunks.values()) {
            const cleanText = this.preprocessText(chunk.content);
            this.tfidfModel.addDocument(cleanText);
        }
    }

    // 문서 ID 생성
    generateDocumentId() {
        return `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    // 시스템 상태
    getSystemStatus() {
        return {
            totalDocuments: this.documents.size,
            totalChunks: this.chunks.size,
            totalVectors: this.vectors.size,
            indexSize: this.index.size,
            lastUpdated: new Date(),
            status: 'active'
        };
    }

    // 문서 삭제
    async deleteDocument(documentId) {
        try {
            // 관련 청크들 찾기
            const documentChunks = Array.from(this.chunks.values())
                .filter(chunk => chunk.documentId === documentId);
            
            // 청크와 벡터 삭제
            documentChunks.forEach(chunk => {
                this.chunks.delete(chunk.id);
                this.vectors.delete(chunk.id);
            });
            
            // 문서 메타데이터 삭제
            this.documents.delete(documentId);
            this.documentContents.delete(documentId);
            
            // 역색인 재구축 (단순화)
            this.index.clear();
            this.buildInvertedIndex(Array.from(this.chunks.values()));
            
            // TF-IDF 모델 재구축
            this.updateTfIdfModel();
            
            console.log(`문서 삭제 완료: ${documentId} (${documentChunks.length}개 청크)`);
            
            return { success: true, deletedChunks: documentChunks.length };
            
        } catch (error) {
            console.error('문서 삭제 실패:', error);
            throw error;
        }
    }
}

module.exports = AdvancedRAGSystem;