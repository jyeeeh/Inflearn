import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

// 실행 위치와 상관없이 같은 폴더의 server.js를 띄운다
const SERVER_PATH = fileURLToPath(new URL('./server.js', import.meta.url));
const TOOL_TIMEOUT_MS = 10000;

// 사용자에게 보여줄 메시지와 HTTP 상태 코드를 함께 담는 오류
export class AgentError extends Error {
  constructor(message, status = 500, cause) {
    super(message, { cause });
    this.name = 'AgentError';
    this.status = status;
  }
}

function pickTool(question) {
  // a-1001처럼 소문자로 입력해도 A-1001로 맞춘다
  const order_no = question.match(/A-\d+/i)?.[0].toUpperCase();

  if (question.includes('알림')) {
    return { name: 'notify_slack', arguments: { order_no }, needsOrderNo: true };
  }
  if (question.includes('배송')) {
    return { name: 'track_delivery', arguments: { order_no }, needsOrderNo: true };
  }
  if (question.includes('주문')) {
    return { name: 'view_orders', arguments: { count: 5 } };
  }
  const word = ['신발', '가방'].find((w) => question.includes(w));
  if (word) return { name: 'find_item', arguments: { word } };
  return null;
}

export async function askAgent(question, role) {
  const picked = pickTool(question);
  if (!picked) {
    return { tool: null, answer: '이해하지 못했어요. 상품, 주문, 배송에 대해 물어보세요.', error: true };
  }
  // 서버까지 가지 않고 바로 안내할 수 있는 입력 오류
  if (picked.needsOrderNo && !picked.arguments.order_no) {
    return { tool: picked.name, answer: '주문번호를 함께 입력해주세요. (예: A-1001)', error: true };
  }

  const client = new Client({ name: 'shop-agent', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_PATH],
    env: { ...process.env, USER_ROLE: role },
  });

  try {
    try {
      await client.connect(transport);
    } catch (e) {
      throw new AgentError('MCP 서버에 연결할 수 없습니다.', 503, e);
    }

    const { tools } = await client.listTools();
    console.log('사용 가능한 도구:', tools.map((t) => t.name));

    if (!tools.some((t) => t.name === picked.name)) {
      throw new AgentError(`서버에 ${picked.name} 도구가 없습니다.`, 501);
    }

    let result;
    try {
      result = await client.callTool(
        { name: picked.name, arguments: picked.arguments },
        { timeout: TOOL_TIMEOUT_MS }
      );
    } catch (e) {
      throw new AgentError('도구 실행 중 오류가 발생했습니다.', 502, e);
    }

    const text = result.content?.find((c) => c.type === 'text')?.text;
    if (text === undefined) {
      throw new AgentError('도구가 빈 응답을 돌려줬습니다.', 502);
    }
    // isError는 도구가 실패를 정상적으로 알린 경우라 메시지를 그대로 보여준다
    return { tool: picked.name, answer: text, error: Boolean(result.isError) };
  } finally {
    // 종료 중 오류가 원래 오류를 덮지 않도록 따로 처리
    await client.close().catch((e) => console.error('MCP 연결 종료 실패:', e));
  }
}
