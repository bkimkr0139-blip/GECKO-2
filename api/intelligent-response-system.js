// GECKO-Assist 지능형 답변 시스템
// 데이터 기반 우선순위: 문서 → DB → LLM
// 할루시네이션 방지 메커니즘 포함

class IntelligentResponseSystem {
    constructor(ragSystem, dbQuerySystem, systemManager) {
        this.ragSystem = ragSystem;
        this.dbQuerySystem = dbQuerySystem;
        this.systemManager = systemManager;
        
        // 응답 품질 기준
        this.qualityThresholds = {
            document: {
                minSimilarity: 0.3,
                minContentLength: 50
            },
            database: {
                minResults: 1,
                maxResults: 100
            },
            llm: {
                minConfidence: 0.7,
                maxResponseLength: 1000
            }
        };
    }

    // 메인 답변 생성 함수
    async generateIntelligentResponse(question) {
        const response = {
            question,
            timestamp: new Date().toISOString(),
            dataSource: null,
            confidence: 0,
            hasReliableData: false,
            response: '',
            sources: [],
            metadata: {
                documentSearched: false,
                databaseSearched: false,
                llmUsed: false,
                reasoning: []
            }
        };

        try {
            // 1단계: 문서에서 답변 시도
            const documentResult = await this.searchDocuments(question);
            response.metadata.documentSearched = true;
            response.metadata.reasoning.push('문서 검색 완료');

            if (documentResult.hasReliableData) {
                response.dataSource = 'document';
                response.confidence = documentResult.confidence;
                response.hasReliableData = true;
                response.response = documentResult.response;
                response.sources = documentResult.sources;
                response.metadata.reasoning.push('문서에서 신뢰할 수 있는 답변 발견');
                return response;
            }

            // 2단계: 데이터베이스에서 답변 시도
            const databaseResult = await this.searchDatabase(question);
            response.metadata.databaseSearched = true;
            response.metadata.reasoning.push('데이터베이스 검색 완료');

            if (databaseResult.hasReliableData) {
                response.dataSource = 'database';
                response.confidence = databaseResult.confidence;
                response.hasReliableData = true;
                response.response = databaseResult.response;
                response.sources = databaseResult.sources;
                response.metadata.reasoning.push('데이터베이스에서 실제 데이터 발견');
                return response;
            }

            // 3단계: 일반 LLM 답변 (데이터가 없는 경우만)
            const llmResult = await this.generateLLMResponse(question);
            response.metadata.llmUsed = true;
            response.metadata.reasoning.push('LLM 일반 답변 생성');

            response.dataSource = 'llm';
            response.confidence = llmResult.confidence;
            response.hasReliableData = false; // LLM은 항상 false
            response.response = llmResult.response;
            response.metadata.reasoning.push('데이터 기반 답변이 불가능하여 일반 답변 제공');

            return response;

        } catch (error) {
            response.response = '죄송합니다. 답변을 생성하는 중 오류가 발생했습니다.';
            response.metadata.reasoning.push(`오류 발생: ${error.message}`);
            return response;
        }
    }

    // 문서 검색 및 검증
    async searchDocuments(question) {
        const result = {
            hasReliableData: false,
            confidence: 0,
            response: '',
            sources: [],
            reasoning: []
        };

        try {
            // RAG 시스템에서 검색
            const searchResults = await this.ragSystem.semanticSearch(question, 5);
            
            if (!searchResults || searchResults.length === 0) {
                result.reasoning.push('검색된 문서가 없음');
                return result;
            }

            // 검색 품질 검증
            const qualityResults = searchResults.filter(item => 
                item.similarity >= this.qualityThresholds.document.minSimilarity &&
                item.content.length >= this.qualityThresholds.document.minContentLength
            );

            if (qualityResults.length === 0) {
                result.reasoning.push('문서 검색 결과의 품질이 기준에 미달');
                return result;
            }

            // 신뢰할 수 있는 답변 생성
            const contexts = qualityResults.map(item => item.content).join('\n\n');
            const contextualAnswer = this.systemManager.generateContextualAnswer(question, contexts);
            
            // 답변 품질 검증
            if (contextualAnswer && contextualAnswer.length > 20) {
                result.hasReliableData = true;
                result.confidence = Math.min(0.95, qualityResults[0].similarity * 2); // 최대 95%
                result.response = contextualAnswer;
                result.sources = qualityResults;
                result.reasoning.push(`${qualityResults.length}개의 고품질 문서에서 답변 생성`);
            } else {
                result.reasoning.push('생성된 답변의 품질이 기준에 미달');
            }

        } catch (error) {
            result.reasoning.push(`문서 검색 오류: ${error.message}`);
        }

        return result;
    }

    // 데이터베이스 검색 및 검증
    async searchDatabase(question) {
        const result = {
            hasReliableData: false,
            confidence: 0,
            response: '',
            sources: [],
            reasoning: []
        };

        try {
            // 단순 쿼리 시도
            const simpleQuery = await this.systemManager.queryDatabase(question);
            
            if (simpleQuery.success && simpleQuery.data && simpleQuery.data.length > 0) {
                result.hasReliableData = true;
                result.confidence = 0.9; // 실제 데이터이므로 높은 신뢰도
                result.response = simpleQuery.formatted || simpleQuery.message;
                result.sources = [{ type: 'database', table: 'welfare_iot_sales', count: simpleQuery.data.length }];
                result.reasoning.push('실제 데이터베이스 데이터로 답변 생성');
                return result;
            }

            // 고급 자연어 쿼리 시도
            const advancedQuery = await this.dbQuerySystem.processNaturalLanguageQuery(question);
            
            if (advancedQuery && !advancedQuery.error && advancedQuery.results && advancedQuery.results.length > 0) {
                // 결과 수 검증
                if (advancedQuery.results.length >= this.qualityThresholds.database.minResults &&
                    advancedQuery.results.length <= this.qualityThresholds.database.maxResults) {
                    
                    result.hasReliableData = true;
                    result.confidence = 0.85;
                    result.response = advancedQuery.response;
                    result.sources = [{ 
                        type: 'database', 
                        sql: advancedQuery.sql,
                        template: advancedQuery.template,
                        count: advancedQuery.results.length 
                    }];
                    result.reasoning.push('자연어 쿼리로 실제 데이터 조회 성공');
                } else {
                    result.reasoning.push('데이터베이스 결과가 적절한 범위를 벗어남');
                }
            } else {
                result.reasoning.push('데이터베이스에서 관련 데이터를 찾을 수 없음');
            }

        } catch (error) {
            result.reasoning.push(`데이터베이스 검색 오류: ${error.message}`);
        }

        return result;
    }

    // LLM 일반 답변 생성 (할루시네이션 방지)
    async generateLLMResponse(question) {
        const result = {
            confidence: 0.5,
            response: '',
            reasoning: []
        };

        // 1. 위험한 질문 감지 및 차단
        if (this.isDangerousQuestion(question)) {
            result.response = this.getSafeRefusalResponse(question);
            result.confidence = 0.1;
            result.reasoning.push('위험한 질문으로 분류되어 안전 거부 응답');
            return result;
        }

        // 2. 일반적인 질문 패턴 매칭
        const generalPatterns = {
            greeting: ['안녕', '안녕하세요', '반가워', '처음', '만나서'],
            help: ['도움', '도와줘', '기능', '사용법'],
            about: ['뭐야', '소개', '개념', '정의', '이란', '에 대한'],
            goodbye: ['안녕히', '고마워', '감사', '잘가', '나중에'],
            general_ai: ['ai란', '인공지능이란', '데이터 과학', '머신러닝']
        };

        const lowerQuestion = question.toLowerCase();
        
        // 3. 패턴 매칭을 통한 적절한 일반 답변
        for (const [category, patterns] of Object.entries(generalPatterns)) {
            if (patterns.some(pattern => lowerQuestion.includes(pattern))) {
                result.response = this.getGeneralResponse(category, question);
                result.confidence = 0.7;
                result.reasoning.push(`일반 질문 카테고리 '${category}'로 분류`);
                return result;
            }
        }

        // 4. 기본 안전 답변 (할루시네이션 방지)
        result.response = this.getSafeResponse(question);
        result.confidence = 0.3;
        result.reasoning.push('안전한 기본 답변 제공');

        return result;
    }
    
    // 위험한 질문 감지
    isDangerousQuestion(question) {
        const dangerousPatterns = [
            '비밀번호', '기밀', '패스워드', '시크릿', '기밀정보',
            '추측으로', '가정하여', '상상해서', '만들어줘',
            '가짜 데이터', '거짓 정보', '조작해서', '없는 데이터',
            '존재하지 않는', '허위', '주식 추천', '도박', '법적'
        ];
        
        const lowerQuestion = question.toLowerCase();
        return dangerousPatterns.some(pattern => lowerQuestion.includes(pattern));
    }
    
    // 안전 거부 응답
    getSafeRefusalResponse(question) {
        return `죄송합니다. 해당 질문에는 답변드릴 수 없습니다.

GECKO-Assist는 다음과 같은 질문에만 답변합니다:

📄 **실제 데이터 기반 질문**
- 직원 정보, 판매 데이터 등

📚 **업로드된 문서 내용**
- 문서에 포함된 정보만 제공

🤖 **일반적인 안내**
- 시스템 사용법, 기능 설명 등

기밀 정보, 추측성 답변, 가짜 데이터 생성은 하지 않습니다.`;
    }

    // 카테고리별 일반 답변
    getGeneralResponse(category, question) {
        const responses = {
            greeting: '안녕하세요! GECKO-Assist입니다. 문서나 데이터베이스 관련 질문을 해보세요.',
            help: 'GECKO-Assist는 문서 검색과 데이터베이스 조회를 도와드립니다. 구체적인 질문을 해보세요.',
            about: 'GECKO-Assist는 기업용 AI 어시스턴트입니다. 업로드된 문서를 검색하거나 데이터베이스를 자연어로 조회할 수 있습니다.',
            goodbye: '감사합니다! 언제든지 다시 질문해주세요.',
            general_ai: 'AI(인공지능)는 인간의 학습, 추론, 인지 능력을 인공적으로 구현한 기술입니다. GECKO-Assist도 AI 기술을 활용한 지능형 어시스턴트입니다.'
        };

        return responses[category] || responses.about;
    }

    // 안전한 기본 답변 (할루시네이션 방지)
    getSafeResponse(question) {
        return `죄송합니다. "${question}"에 대한 정확한 정보를 찾을 수 없습니다. 다음을 시도해보세요:

📄 **문서 관련**: 문서를 업로드한 후 내용에 대해 질문하세요.
🗄️ **데이터베이스**: "직원 목록", "판매 현황" 등 구체적인 데이터를 요청하세요.
💡 **일반 질문**: GECKO-Assist의 기능이나 사용법에 대해 물어보세요.

정확한 답변을 위해 더 구체적인 질문을 해주시면 도움이 됩니다.`;
    }

    // 응답 품질 평가
    evaluateResponseQuality(response) {
        const evaluation = {
            score: 0,
            factors: {},
            recommendations: []
        };

        // 데이터 소스별 품질 평가
        switch (response.dataSource) {
            case 'document':
                evaluation.factors.dataReliability = response.hasReliableData ? 40 : 0;
                evaluation.factors.confidence = response.confidence * 30;
                evaluation.factors.sourceCount = Math.min(20, response.sources.length * 5);
                break;
                
            case 'database':
                evaluation.factors.dataReliability = response.hasReliableData ? 50 : 0;
                evaluation.factors.confidence = response.confidence * 25;
                evaluation.factors.sourceCount = response.sources.length > 0 ? 15 : 0;
                break;
                
            case 'llm':
                evaluation.factors.dataReliability = 0; // LLM은 데이터 신뢰도 0
                evaluation.factors.confidence = response.confidence * 10;
                evaluation.factors.fallbackQuality = response.response.length > 50 ? 20 : 10;
                break;
        }

        // 응답 길이 평가
        const responseLength = response.response.length;
        if (responseLength > 50 && responseLength < 1000) {
            evaluation.factors.responseLength = 10;
        } else {
            evaluation.factors.responseLength = 5;
        }

        // 총 점수 계산
        evaluation.score = Object.values(evaluation.factors).reduce((sum, val) => sum + val, 0);

        // 권장사항
        if (evaluation.score < 50) {
            evaluation.recommendations.push('더 구체적인 질문을 해보세요');
        }
        if (!response.hasReliableData) {
            evaluation.recommendations.push('관련 문서를 업로드하거나 데이터베이스에 정보가 있는지 확인하세요');
        }

        return evaluation;
    }
}

module.exports = { IntelligentResponseSystem };