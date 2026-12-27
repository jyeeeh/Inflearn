# mcp_practice

MCP(Model Context Protocol)의 **서버 ↔ 클라이언트(에이전트) ↔ 화면** 흐름을 쇼핑몰 예제로 연습하는 프로젝트입니다.

## 구조

```
브라우저
   │  POST /api/ask
   ▼
portal.js   HTTP 서버 + 채팅 화면 (127.0.0.1:3000)
   │  askAgent(question, role)
   ▼
agent.js    MCP 클라이언트 — stdio로 server.js를 실행해 연결
   │  listTools() / callTool()
   ▼
server.js   MCP 서버 — 쇼핑몰 도구 제공
   │  (notify_slack만) Incoming Webhook
   ▼
Slack 채널
```

| 파일 | 역할 |
|---|---|
| `server.js` | `McpServer`에 도구를 등록하고 stdio로 서빙 |
| `agent.js` | `Client`로 서버에 연결, 질문에 맞는 도구를 골라 호출 |
| `portal.js` | 채팅 UI와 `/api/ask` API 제공 |

## 제공 도구

| 도구 | 설명 | 입력 |
|---|---|---|
| `find_item` | 상품 이름으로 검색 | `word: string` |
| `view_orders` | 최근 주문 내역 조회 | `count: 1~10` |
| `track_delivery` | 주문번호로 배송 상태 조회 | `order_no: string` |
| `notify_slack` | 주문의 배송 상태를 Slack으로 전송 | `order_no: string` |

`notify_slack`은 `📦 A-1001 배송중 (도착일: 2026-12-29)` 형식의 메시지를 `SLACK_WEBHOOK_URL`로 보냅니다.

### 권한별 데이터 노출

화면에서 선택한 권한이 환경변수 `USER_ROLE`로 서버에 전달됩니다.

- 원가(`cost`): `seller`에게만 공개
- 전화번호(`phone`): 항상 비공개

민감한 데이터는 클라이언트나 AI가 아니라 **MCP 서버에서** 걸러냅니다.

## 실행

### 1. Slack Webhook 설정

Slack 앱의 [Incoming Webhooks](https://api.slack.com/messaging/webhooks)에서 URL을 발급받아 프로젝트 루트에 `.env` 파일을 만듭니다.

```
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/XXX/YYY/ZZZ
```

> `.env`는 `.gitignore`에 등록되어 있습니다. Webhook URL은 커밋하지 마세요.

### 2. 서버 실행

```bash
npm install
node --env-file=.env portal.js
```

Node.js 20.6 이상에서 `--env-file` 옵션을 지원합니다. `agent.js`가 `server.js`를 실행할 때 환경변수를 그대로 넘기므로 MCP 서버에서도 `SLACK_WEBHOOK_URL`을 읽을 수 있습니다.

### 3. 질문하기

브라우저에서 http://127.0.0.1:3000 에 접속한 뒤 아래처럼 질문합니다.

- `최근 주문 보여줘`
- `신발 찾아줘`
- `A-1001 배송 어디야?`
- `A-1001 배송 상태 슬랙 알림 보내줘`

질문에 `알림`이 들어가면 `배송`보다 먼저 판단해서 `notify_slack`을 호출합니다.

## 참고

`agent.js`의 `pickTool`은 LLM이 아니라 **키워드 매칭**으로 도구를 고릅니다. 실제 AI 에이전트라면 `listTools()`로 받은 도구 목록을 LLM에 넘기고, 어떤 도구를 호출할지 모델이 결정하게 합니다.
