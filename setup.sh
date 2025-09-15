#!/bin/bash

echo ""
echo "========================================"
echo "  🦎 GECKO-Assist 자동 설정 스크립트"
echo "========================================"
echo ""

echo "[1/4] Node.js 버전 확인 중..."
if ! command -v node &> /dev/null; then
    echo "❌ Node.js가 설치되어 있지 않습니다."
    echo "   https://nodejs.org 에서 Node.js 16.0 이상을 다운로드하여 설치해주세요."
    exit 1
fi

node --version
echo ""

echo "[2/4] npm 의존성 설치 중..."
npm install
if [ $? -ne 0 ]; then
    echo "❌ 의존성 설치에 실패했습니다."
    exit 1
fi

echo ""
echo "[3/4] 필요한 디렉토리 생성 중..."
mkdir -p uploads
chmod 755 uploads
echo "✅ uploads 디렉토리 생성 완료"

echo ""
echo "[4/4] 설정 완료!"
echo ""
echo "========================================"
echo "  🚀 GECKO-Assist 시작 준비 완료!"
echo "========================================"
echo ""
echo "서버를 시작하려면:"
echo "  npm start"
echo ""
echo "개발 모드로 시작하려면:"
echo "  npm run dev"
echo ""
echo "웹 브라우저에서 다음 주소로 접속:"
echo "  http://localhost:3000"
echo ""
echo "문제가 있을 경우 README.md 파일을 참조해주세요."
echo ""