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

### 권한별 데이터 노출

화면에서 선택한 권한이 환경변수 `USER_ROLE`로 서버에 전달됩니다.

- 원가(`cost`): `seller`에게만 공개
- 전화번호(`phone`): 항상 비공개

민감한 데이터는 클라이언트나 AI가 아니라 **MCP 서버에서** 걸러냅니다.

## 실행

```bash
npm install
node portal.js
```

브라우저에서 http://127.0.0.1:3000 에 접속한 뒤 아래처럼 질문합니다.

- `최근 주문 보여줘`
- `신발 찾아줘`
- `A-1001 배송 어디야?`

## 참고

`agent.js`의 `pickTool`은 LLM이 아니라 **키워드 매칭**으로 도구를 고릅니다. 실제 AI 에이전트라면 `listTools()`로 받은 도구 목록을 LLM에 넘기고, 어떤 도구를 호출할지 모델이 결정하게 합니다.
