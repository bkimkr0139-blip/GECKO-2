// GECKO-Assist 메인 JavaScript 파일

// 전역 변수
let currentSection = 'dashboard';
let chatWindow = null;
let documentStore = [];
let apiConnections = [];
let emailAlerts = [];

// DOM이 로드되면 초기화
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

// 앱 초기화
function initializeApp() {
    setupNavigation();
    setupChatSystem();
    setupDocumentUpload();
    setupFormHandlers();
    setupThemeToggle();
    setupKeywordAlerts();
    loadStoredData();
    updateKPIData(); // KPI 데이터 초기 로드
    
    // 주기적으로 KPI 데이터 업데이트 (30초마다)
    setInterval(updateKPIData, 30000);
    
    console.log('GECKO-Assist가 초기화되었습니다.');
}

// KPI 데이터 업데이트
async function updateKPIData() {
    try {
        // RAG 시스템 상태 조회
        const ragResponse = await fetch('/api/rag/status');
        if (ragResponse.ok) {
            const ragData = await ragResponse.json();
            if (ragData.success) {
                // 문서 수 업데이트
                const documentsElement = document.getElementById('documentsCount');
                if (documentsElement) {
                    documentsElement.textContent = ragData.data.totalDocuments || '0';
                }
                
                // 컨텐츠 청크 수 업데이트
                const chunksElement = document.getElementById('chunksCount');
                if (chunksElement) {
                    chunksElement.textContent = formatNumber(ragData.data.totalChunks || 0);
                }
            }
        }
        
        // 데이터베이스 상태 조회
        const dbResponse = await fetch('/api/db/status');
        if (dbResponse.ok) {
            const dbData = await dbResponse.json();
            // DB 관련 KPI 업데이트 가능
        }
        
    } catch (error) {
        console.error('KPI 데이터 업데이트 오류:', error);
        // 에러 시 기본값 표시
        const documentsElement = document.getElementById('documentsCount');
        const chunksElement = document.getElementById('chunksCount');
        
        if (documentsElement && documentsElement.textContent === '-') {
            documentsElement.textContent = '0';
        }
        if (chunksElement && chunksElement.textContent === '-') {
            chunksElement.textContent = '0';
        }
    }
}

// 숫자 포매팅 함수
function formatNumber(num) {
    if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

// 네비게이션 설정
function setupNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const sectionId = this.getAttribute('data-section');
            showSection(sectionId);
            
            // 활성 링크 스타일 업데이트
            navLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');
        });
    });
}

// 섹션 표시
function showSection(sectionId) {
    // 모든 섹션 숨기기
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    
    // 선택된 섹션 표시
    const targetSection = document.getElementById(sectionId);
    if (targetSection) {
        targetSection.classList.add('active');
        currentSection = sectionId;
    }
}

// 채팅 시스템 설정
function setupChatSystem() {
    const chatFloat = document.getElementById('chatFloat');
    const chatWindow = document.getElementById('chatWindow');
    const chatClose = document.getElementById('chatClose');
    const messageInput = document.getElementById('messageInput');
    const sendButton = document.getElementById('sendMessage');

    // 플로팅 버튼 클릭
    chatFloat.addEventListener('click', function() {
        chatWindow.classList.add('active');
        chatFloat.style.display = 'none';
        messageInput.focus();
    });

    // 채팅 창 닫기
    chatClose.addEventListener('click', function() {
        chatWindow.classList.remove('active');
        chatFloat.style.display = 'flex';
    });

    // 메시지 전송
    sendButton.addEventListener('click', sendMessage);
    messageInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
}

// 메시지 전송
function sendMessage() {
    const messageInput = document.getElementById('messageInput');
    const message = messageInput.value.trim();
    
    if (!message) return;
    
    // 사용자 메시지 추가
    addChatMessage(message, 'user');
    messageInput.value = '';
    
    // 실제 API 호출
    fetch('/api/chat/message', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            addChatMessage(data.data.message, 'ai');
        } else {
            addChatMessage('죄송합니다. 오류가 발생했습니다.', 'ai');
        }
    })
    .catch(error => {
        console.error('채팅 오류:', error);
        addChatMessage('서버 연결에 문제가 있습니다.', 'ai');
    });
}

// 채팅 메시지 추가 (개선된 버전)
function addChatMessage(message, sender) {
    const messagesContainer = document.getElementById('chatMessages');
    const messageElement = document.createElement('div');
    messageElement.className = `message ${sender}-message`;
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = sender === 'ai' ? '<i class="fas fa-robot"></i>' : '<i class="fas fa-user"></i>';
    
    const content = document.createElement('div');
    content.className = 'message-content';
    
    // 메시지 포매팅 개선 (줄바꿈 유지, 기본 태그 제거)
    const formattedMessage = formatChatMessage(message);
    content.innerHTML = `
        <div class="message-text">${formattedMessage}</div>
        <small class="message-time">방금 전</small>
    `;
    
    messageElement.appendChild(avatar);
    messageElement.appendChild(content);
    messagesContainer.appendChild(messageElement);
    
    // 스크롤을 맨 아래로
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// 채팅 메시지 포매팅
function formatChatMessage(message) {
    // HTML 태그 제거 (기본적인 것들만)
    let formatted = message
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // **태그** -> <strong>
        .replace(/\*(.*?)\*/g, '<em>$1</em>') // *태그* -> <em>
        .replace(/•\s*/g, '• ') // 리스트 항목 정리
        .replace(/\n/g, '<br>'); // 줄바꿈 유지
    
    return formatted;
}

// AI 응답 생성 (시뮬레이션)
function generateAIResponse(userMessage) {
    const responses = {
        '문서': '문서 업로드 기능을 사용하여 PDF, DOC, TXT 파일을 업로드할 수 있습니다. 업로드된 문서는 RAG 시스템에 자동으로 등록되어 검색이 가능합니다.',
        '데이터베이스': '데이터베이스 연결은 DBA의 승인이 필요합니다. 연결 목적을 상세히 작성해주시면 승인 요청을 진행하겠습니다.',
         'API': 'API 마켓플레이스에서 다양한 서비스를 연결하거나 직접 커스텀 API를 등록할 수 있습니다.',
        '이메일': '이메일 연동을 통해 키워드 알림을 설정하고 AI 에이전트가 후속 업무를 도와드릴 수 있습니다.',
        '안녕': '안녕하세요! GECKO-Assist입니다. 어떤 도움이 필요하신가요?',
        '도움': '문서 관리, 데이터베이스 연결, API 통합, 이메일 자동화 등 다양한 업무를 도와드릴 수 있습니다. 구체적으로 어떤 기능이 궁금하신가요?'
    };
    
    // 키워드 매칭으로 응답 선택
    for (const [keyword, response] of Object.entries(responses)) {
        if (userMessage.includes(keyword)) {
            return response;
        }
    }
    
    // 기본 응답
    return '죄송합니다. 더 구체적으로 질문해주시면 정확한 답변을 드릴 수 있습니다. 문서, 데이터베이스, API, 이메일 관련 기능에 대해 문의해보세요.';
}

// 문서 업로드 설정
function setupDocumentUpload() {
    const uploadBox = document.getElementById('uploadBox');
    const fileInput = document.getElementById('fileInput');
    const uploadBtn = document.querySelector('.upload-btn');

    // 업로드 박스 클릭
    uploadBox.addEventListener('click', () => fileInput.click());
    uploadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
    });

    // 파일 선택
    fileInput.addEventListener('change', handleFileUpload);

    // 드래그 앤 드롭
    uploadBox.addEventListener('dragover', handleDragOver);
    uploadBox.addEventListener('dragleave', handleDragLeave);
    uploadBox.addEventListener('drop', handleFileDrop);
}

// 드래그 오버 처리
function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
}

// 드래그 리브 처리
function handleDragLeave(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
}

// 파일 드롭 처리
function handleFileDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    processFiles(files);
}

// 파일 업로드 처리
function handleFileUpload(e) {
    const files = e.target.files;
    processFiles(files);
}

// 파일 처리
function processFiles(files) {
    Array.from(files).forEach(file => {
        if (validateFile(file)) {
            uploadDocument(file);
        } else {
            showNotification(`지원되지 않는 파일 형식입니다: ${file.name}`, 'error');
        }
    });
}

// 파일 유효성 검사
function validateFile(file) {
    const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    const maxSize = 10 * 1024 * 1024; // 10MB
    
    if (!allowedTypes.includes(file.type)) {
        return false;
    }
    
    if (file.size > maxSize) {
        showNotification('파일 크기가 10MB를 초과합니다.', 'error');
        return false;
    }
    
    return true;
}

// 문서 업로드
function uploadDocument(file) {
    const formData = new FormData();
    formData.append('file', file);
    
    showNotification(`${file.name} 업로드 중...`, 'info');
    
    fetch('/api/documents/upload', {
        method: 'POST',
        body: formData
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            const document = {
                id: data.data.documentId,
                name: file.name,
                size: file.size,
                type: file.type,
                uploadDate: new Date().toISOString(),
                status: 'completed'
            };
            
            documentStore.push(document);
            updateDocumentList();
            showNotification(data.message, 'success');
        } else {
            showNotification(`업로드 실패: ${data.error}`, 'error');
        }
    })
    .catch(error => {
        console.error('문서 업로드 오류:', error);
        showNotification('문서 업로드 중 오류가 발생했습니다.', 'error');
    });
}

// 문서 목록 업데이트
function updateDocumentList() {
    const documentList = document.querySelector('.document-list');
    if (!documentList) return;
    
    documentList.innerHTML = '';
    
    documentStore.forEach(doc => {
        const docElement = createDocumentElement(doc);
        documentList.appendChild(docElement);
    });
}

// 문서 요소 생성
function createDocumentElement(doc) {
    const docElement = document.createElement('div');
    docElement.className = 'document-item';
    
    const icon = getFileIcon(doc.type);
    const size = formatFileSize(doc.size);
    const date = new Date(doc.uploadDate).toLocaleDateString();
    
    docElement.innerHTML = `
        <div class="document-icon">
            <i class="${icon}"></i>
        </div>
        <div class="document-info">
            <h4>${doc.name}</h4>
            <p>업로드: ${date} | 크기: ${size}</p>
        </div>
        <div class="document-actions">
            <button class="btn-icon" onclick="viewDocument('${doc.id}')">
                <i class="fas fa-eye"></i>
            </button>
            <button class="btn-icon" onclick="downloadDocument('${doc.id}')">
                <i class="fas fa-download"></i>
            </button>
            <button class="btn-icon delete" onclick="deleteDocument('${doc.id}')">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
    
    return docElement;
}

// 파일 아이콘 얻기
function getFileIcon(fileType) {
    if (fileType.includes('pdf')) return 'fas fa-file-pdf';
    if (fileType.includes('word') || fileType.includes('doc')) return 'fas fa-file-word';
    if (fileType.includes('text')) return 'fas fa-file-alt';
    return 'fas fa-file';
}

// 파일 크기 포맷팅
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 문서 관련 함수들
function viewDocument(docId) {
    const doc = documentStore.find(d => d.id === docId);
    if (doc) {
        showNotification(`${doc.name} 뷰어를 여는 중...`, 'info');
        // 실제 구현에서는 문서 뷰어를 열거나 새 창에서 표시
    }
}

function downloadDocument(docId) {
    const doc = documentStore.find(d => d.id === docId);
    if (doc) {
        showNotification(`${doc.name} 다운로드를 시작합니다.`, 'info');
        // 실제 구현에서는 파일 다운로드 처리
    }
}

function deleteDocument(docId) {
    if (confirm('정말로 이 문서를 삭제하시겠습니까?')) {
        documentStore = documentStore.filter(d => d.id !== docId);
        updateDocumentList();
        showNotification('문서가 삭제되었습니다.', 'success');
    }
}

// 폼 핸들러 설정
function setupFormHandlers() {
    // 데이터베이스 연결 폼
    const dbForm = document.getElementById('dbForm');
    if (dbForm) {
        dbForm.addEventListener('submit', handleDatabaseConnection);
    }
    
    // API 탭 전환
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const tabId = this.getAttribute('data-tab');
            switchApiTab(tabId);
        });
    });
}

// 데이터베이스 연결 처리
function handleDatabaseConnection(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const dbInfo = {
        type: document.getElementById('dbType').value,
        host: document.getElementById('dbHost').value,
        port: document.getElementById('dbPort').value,
        database: document.getElementById('dbName').value,
        purpose: document.getElementById('dbPurpose').value
    };
    
    // 유효성 검사
    if (!dbInfo.host || !dbInfo.database || !dbInfo.purpose) {
        showNotification('모든 필드를 입력해주세요.', 'error');
        return;
    }
    
    // DBA 승인 요청
    requestDBAApproval(dbInfo);
}

// DBA 승인 요청
function requestDBAApproval(dbInfo) {
    showNotification('DBA 승인을 요청하는 중...', 'info');
    
    fetch('/api/database/request', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(dbInfo)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showNotification(data.data.message, 'info');
            
            // 데모용으로 3초 후 자동 승인 시뮬레이션
            setTimeout(() => {
                return fetch(`/api/database/approve/${data.data.requestId}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
            }, 3000)
            .then(response => response.json())
            .then(approvalData => {
                if (approvalData.success) {
                    const connection = {
                        id: approvalData.data.connectionId,
                        ...dbInfo,
                        status: 'approved',
                        approvedAt: new Date().toISOString()
                    };
                    
                    addDatabaseConnection(connection);
                    showNotification('데이터베이스 연결이 승인되었습니다.', 'success');
                    document.getElementById('dbForm').reset();
                }
            });
        } else {
            showNotification(`요청 실패: ${data.error}`, 'error');
        }
    })
    .catch(error => {
        console.error('데이터베이스 요청 오류:', error);
        showNotification('데이터베이스 연결 요청 중 오류가 발생했습니다.', 'error');
    });
}

// 데이터베이스 연결 추가
function addDatabaseConnection(connection) {
    const connectionsContainer = document.querySelector('.db-connections');
    if (!connectionsContainer) return;
    
    const connectionElement = document.createElement('div');
    connectionElement.className = 'connection-item';
    connectionElement.innerHTML = `
        <div class="connection-status approved">
            <i class="fas fa-check-circle"></i>
            <span>승인됨</span>
        </div>
        <div class="connection-info">
            <h4>${connection.database}</h4>
            <p>${connection.type} | ${connection.host}:${connection.port}</p>
        </div>
    `;
    
    connectionsContainer.appendChild(connectionElement);
}

// API 탭 전환
function switchApiTab(tabId) {
    // 탭 버튼 활성화
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
    
    // 탭 내용 표시
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(tabId).classList.add('active');
}

// 키워드 알림 설정
function setupKeywordAlerts() {
    const addKeywordBtn = document.getElementById('addKeyword');
    const keywordInput = document.getElementById('keywordInput');
    
    if (addKeywordBtn && keywordInput) {
        addKeywordBtn.addEventListener('click', addKeyword);
        keywordInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                addKeyword();
            }
        });
    }
}

// 키워드 추가
function addKeyword() {
    const keywordInput = document.getElementById('keywordInput');
    const keyword = keywordInput.value.trim();
    
    if (!keyword) return;
    
    // 중복 체크
    if (emailAlerts.includes(keyword)) {
        showNotification('이미 등록된 키워드입니다.', 'warning');
        return;
    }
    
    emailAlerts.push(keyword);
    keywordInput.value = '';
    updateKeywordList();
    showNotification(`"${keyword}" 키워드가 추가되었습니다.`, 'success');
}

// 키워드 목록 업데이트
function updateKeywordList() {
    const keywordList = document.querySelector('.keyword-list');
    if (!keywordList) return;
    
    keywordList.innerHTML = '';
    
    emailAlerts.forEach((keyword, index) => {
        const keywordElement = document.createElement('div');
        keywordElement.className = 'keyword-item';
        keywordElement.innerHTML = `
            <span class="keyword">${keyword}</span>
            <button class="btn-icon delete" onclick="removeKeyword(${index})">
                <i class="fas fa-times"></i>
            </button>
        `;
        keywordList.appendChild(keywordElement);
    });
}

// 키워드 제거
function removeKeyword(index) {
    const keyword = emailAlerts[index];
    emailAlerts.splice(index, 1);
    updateKeywordList();
    showNotification(`"${keyword}" 키워드가 제거되었습니다.`, 'success');
}

// 테마 토글 설정
function setupThemeToggle() {
    const themeBtns = document.querySelectorAll('.theme-btn');
    
    themeBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const theme = this.getAttribute('data-theme');
            setTheme(theme);
            
            // 활성 버튼 업데이트
            themeBtns.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
        });
    });
}

// 테마 설정
function setTheme(theme) {
    if (theme === 'auto') {
        // 시스템 테마 감지
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        theme = prefersDark ? 'dark' : 'light';
    }
    
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
}

// 알림 표시
function showNotification(message, type = 'info') {
    // 간단한 알림 구현
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        background: var(--surface-color);
        border: 1px solid var(--border-color);
        border-radius: 8px;
        box-shadow: var(--shadow-lg);
        z-index: 10000;
        max-width: 300px;
        animation: slideIn 0.3s ease;
    `;
    
    // 타입별 색상
    switch(type) {
        case 'success':
            notification.style.borderLeftColor = '#10b981';
            break;
        case 'error':
            notification.style.borderLeftColor = '#ef4444';
            break;
        case 'warning':
            notification.style.borderLeftColor = '#f59e0b';
            break;
        default:
            notification.style.borderLeftColor = '#4f46e5';
    }
    
    document.body.appendChild(notification);
    
    // 3초 후 제거
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}

// 저장된 데이터 로드
function loadStoredData() {
    // 로컬 스토리지에서 데이터 로드
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        setTheme(savedTheme);
        const themeBtn = document.querySelector(`[data-theme="${savedTheme}"]`);
        if (themeBtn) {
            themeBtn.classList.add('active');
        }
    }
    
    // 문서 검색 기능
    const documentSearch = document.getElementById('documentSearch');
    if (documentSearch) {
        documentSearch.addEventListener('input', function() {
            const query = this.value.toLowerCase();
            filterDocuments(query);
        });
    }
}

// 문서 필터링
function filterDocuments(query) {
    const documentItems = document.querySelectorAll('.document-item');
    
    documentItems.forEach(item => {
        const title = item.querySelector('h4').textContent.toLowerCase();
        if (title.includes(query)) {
            item.style.display = 'flex';
        } else {
            item.style.display = 'none';
        }
    });
}

// 대시보드 카드 클릭 이벤트
document.addEventListener('click', function(e) {
    const card = e.target.closest('.dashboard-card');
    if (card) {
        const sectionMap = {
            'documents': 'documents',
            'database': 'database', 
            'api': 'api',
            'email': 'email'
        };
        
        const cardType = card.querySelector('.card-icon').className.split(' ').find(cls => 
            Object.keys(sectionMap).includes(cls)
        );
        
        if (cardType && sectionMap[cardType]) {
            showSection(sectionMap[cardType]);
            
            // 네비게이션 활성화
            document.querySelectorAll('.nav-link').forEach(link => {
                link.classList.remove('active');
            });
            document.querySelector(`[data-section="${sectionMap[cardType]}"]`).classList.add('active');
        }
    }
});

// CSS 애니메이션 정의
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);

// API 함수들 (실제 구현 시 백엔드와 연동)
const API = {
    // 문서 업로드
    uploadDocument: async (file) => {
        // FormData를 사용해 파일 업로드
        const formData = new FormData();
        formData.append('file', file);
        
        try {
            const response = await fetch('/api/documents/upload', {
                method: 'POST',
                body: formData
            });
            return await response.json();
        } catch (error) {
            console.error('문서 업로드 실패:', error);
            throw error;
        }
    },
    
    // RAG 검색
    searchRAG: async (query) => {
        try {
            const response = await fetch('/api/rag/search', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ query })
            });
            return await response.json();
        } catch (error) {
            console.error('RAG 검색 실패:', error);
            throw error;
        }
    },
    
    // AI 채팅
    sendChatMessage: async (message) => {
        try {
            const response = await fetch('/api/chat/message', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ message })
            });
            return await response.json();
        } catch (error) {
            console.error('채팅 메시지 전송 실패:', error);
            throw error;
        }
    },
    
    // 데이터베이스 연결 요청
    requestDatabaseConnection: async (dbInfo) => {
        try {
            const response = await fetch('/api/database/request', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dbInfo)
            });
            return await response.json();
        } catch (error) {
            console.error('데이터베이스 연결 요청 실패:', error);
            throw error;
        }
    },
    
    // 이메일 알림 설정
    setupEmailAlert: async (alertInfo) => {
        try {
            const response = await fetch('/api/email/alerts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(alertInfo)
            });
            return await response.json();
        } catch (error) {
            console.error('이메일 알림 설정 실패:', error);
            throw error;
        }
    }
};

console.log('GECKO-Assist JavaScript 모듈이 로드되었습니다.');