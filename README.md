# 🦎 GECKO-Assist - 개인용 업무지원 AI비서

GECKO-Assist는 RAG(Retrieval-Augmented Generation) 기반의 문서 검색, 자연어 데이터베이스 쿼리, AI 챗봇이 통합된 종합 업무지원 시스템입니다.

![GECKO-Assist](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

## ✨ 주요 기능

### 📄 RAG 문서 관리
- **파일 업로드**: PDF, Word, Excel, CSV 파일 지원
- **지능형 검색**: 업로드된 문서에서 AI 기반 의미적 검색
- **자동 청킹**: 문서를 최적화된 크기로 분할하여 검색 정확도 향상

### 🗄️ 자연어 데이터베이스 쿼리
- **자연어 → SQL**: "복지IoT 판매량은?" → SQL 쿼리 자동 변환
- **다국어 지원**: 한국어 자연어 쿼리 완벽 지원
- **안전한 쿼리**: SQL 인젝션 방지 및 읽기 전용 쿼리

### 🛠️ 고급 DB 관리 도구
- **스키마 관리**: 새 테이블 생성 및 컬럼 관리
- **CSV 임포트/익스포트**: 대량 데이터 처리
- **실시간 CRUD**: 웹 UI를 통한 데이터 편집

### 💬 AI 채팅봇
- **통합 답변**: RAG 검색 + DB 쿼리 결과를 종합한 지능적 응답
- **컨텍스트 인식**: 이전 대화 내용을 기반으로 한 연속적 대화
- **멀티모달**: 텍스트, 데이터, 문서 모든 소스 활용

## 🚀 빠른 시작

### 필수 요구사항
- **Node.js** 16.0 이상
- **npm** 또는 **yarn**
- **Git**

### 1. 프로젝트 클론
```bash
git clone [YOUR_REPOSITORY_URL]
cd GECKO-Assist
```

### 2. 의존성 설치
```bash
npm install
```

### 3. 서버 실행
```bash
npm start
# 또는
node server.js
```

### 4. 웹 브라우저 접속
```
http://localhost:3000
```

## 📁 프로젝트 구조

```
GECKO-Assist/
├── 📄 Frontend Pages
│   ├── index.html              # 메인 홈페이지
│   ├── integrated-test.html    # 통합 테스트 페이지
│   ├── db-manager.html         # DB 관리자 도구
│   ├── db-test.html           # DB 쿼리 테스트
│   └── test-rag.html          # RAG 검색 테스트
├── 🎨 Assets
│   └── css/
│       └── style.css          # 통합 스타일시트
├── 🔧 Backend APIs
│   ├── api/
│   │   ├── rag-system.js      # RAG 문서 검색 엔진
│   │   ├── database-query-system.js  # 자연어→SQL 변환
│   │   └── db-manager.js      # DB 관리 API
├── 📊 Database
│   └── company.db             # SQLite 샘플 데이터베이스
├── 📤 File Storage
│   └── uploads/               # 업로드된 문서 저장소
├── 🌐 Server
│   ├── server.js              # Express 웹서버
│   └── package.json           # 프로젝트 설정
└── 📋 Documentation
    └── README.md              # 이 파일
```

## 🔧 사용법

### 1. 🏠 메인 대시보드
- **빠른 시작**: 4개 주요 기능으로 바로 이동
- **시스템 상태**: 실시간 연결 상태 확인
- **최근 활동**: 사용자 활동 히스토리

### 2. 🦎 통합 테스트 페이지
```
1. 샘플 데이터 초기화 → "📊 샘플 데이터 추가하기"
2. 문서 업로드 → 파일 드래그앤드롭 또는 선택
3. AI 채팅 테스트 → "복지IoT 판매량은?", "문서에 뭐가 있어?"
```

### 3. 🗛️ DB 관리자
```
■ 스키마 관리
  - 새 테이블 생성: 컬럼명, 타입, 제약조건 설정
  - 컬럼 추가/삭제: 동적 스키마 편집

■ CSV 데이터 처리  
  - 임포트: CSV 파일 → 기존 테이블로 자동 삽입
  - 익스포트: 테이블 데이터 → CSV 파일로 다운로드

■ 실시간 CRUD
  - 테이블 선택 → 데이터 조회/편집/삭제
  - 커스텀 SQL 쿼리 직접 실행
```

### 4. 🗄️ DB 쿼리 테스트
```
자연어 입력 예시:
✅ "복지IoT 판매량 알려줘"
✅ "9월 매출이 어떻게 돼?"  
✅ "서울 지역 고객 수는?"
✅ "직원 중에 개발팀은 몇 명?"
```

### 5. 📁 RAG 문서 검색
```
1. 문서 업로드: PDF, Word, Excel 파일 지원
2. 검색 쿼리: "사용법", "복지IoT", "설치" 등
3. 결과 확인: 유사도 점수와 함께 관련 문서 내용 표시
```

## 🛠️ API 엔드포인트

### 문서 관리
```http
POST /api/documents/upload     # 문서 업로드
POST /api/rag/search          # RAG 검색
```

### 데이터베이스 쿼리
```http
POST /api/db/query            # 자연어 쿼리
GET  /api/db/schema           # DB 스키마 조회
```

### DB 관리
```http
GET    /api/db/status         # DB 연결 상태
GET    /api/db/tables         # 테이블 목록
GET    /api/db/tables/:name   # 테이블 데이터 조회
POST   /api/db/tables/:name   # 데이터 삽입
PUT    /api/db/tables/:name/:id    # 데이터 수정
DELETE /api/db/tables/:name/:id    # 데이터 삭제
POST   /api/db/execute        # 커스텀 SQL 실행
POST   /api/db/sample-data    # 샘플 데이터 추가

# 새로 추가된 기능
POST   /api/db/create-table   # 테이블 생성
POST   /api/db/import-csv     # CSV 임포트  
GET    /api/db/export-csv/:name    # CSV 익스포트
```

### AI 채팅
```http
POST /api/chat/message        # AI 채팅 메시지
```

## 🔧 고급 설정

### 환경 변수 (.env 파일)
```bash
PORT=3000                     # 서버 포트
DB_PATH=./company.db         # SQLite DB 파일 경로
UPLOAD_DIR=./uploads         # 업로드 디렉토리
MAX_FILE_SIZE=50MB           # 최대 파일 크기
```

### 커스터마이징
- **UI 테마**: `css/style.css`에서 CSS 변수 수정
- **DB 스키마**: `api/db-manager.js`에서 샘플 데이터 수정
- **쿼리 템플릿**: `api/database-query-system.js`에서 자연어 패턴 추가

## 🐛 문제 해결

### 포트 충돌 오류
```bash
# 3000번 포트를 사용하는 프로세스 확인
netstat -ano | findstr :3000

# 프로세스 종료 (Windows)
taskkill /PID [PID번호] /F

# 다른 포트로 실행
PORT=3001 node server.js
```

### 데이터베이스 연결 오류
```bash
# SQLite 파일 권한 확인
ls -la company.db

# 데이터베이스 재생성
rm company.db
node server.js  # 자동으로 새 DB 생성
```

### 파일 업로드 오류
```bash
# uploads 디렉토리 생성
mkdir uploads

# 권한 설정 (Linux/Mac)
chmod 755 uploads
```

## 📦 의존성

### 런타임 의존성
```json
{
  "express": "^4.18.x",          # 웹 프레임워크
  "multer": "^1.4.x",            # 파일 업로드
  "sqlite3": "^5.1.x",           # SQLite 드라이버  
  "cors": "^2.8.x",              # CORS 처리
  "pdf-parse": "^1.1.x",         # PDF 파서
  "mammoth": "^1.5.x",           # Word 파서
  "xlsx": "^0.18.x",             # Excel 파서
  "csv-parser": "^3.0.x",        # CSV 파서
  "stopword": "^2.0.x"           # 불용어 제거
}
```

## 🤝 기여하기

1. 포크 (Fork)
2. 기능 브랜치 생성 (`git checkout -b feature/amazing-feature`)
3. 커밋 (`git commit -m 'Add amazing feature'`)
4. 푸시 (`git push origin feature/amazing-feature`)  
5. 풀 리퀘스트 생성

## 📄 라이센스

이 프로젝트는 MIT 라이센스로 배포됩니다. 자세한 내용은 `LICENSE` 파일을 참조하세요.

## 🙋‍♂️ 지원

문의사항이나 버그 리포트는 이슈 탭에서 등록해주세요.

---

**GECKO-Assist** - 당신의 업무를 더 스마트하게! 🚀