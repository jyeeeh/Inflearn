import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';

const ROLES = ['staff', 'seller'];
// 알 수 없는 권한은 가장 낮은 권한으로 처리
const role = ROLES.includes(process.env.USER_ROLE) ? process.env.USER_ROLE : 'staff';

const SLACK_TIMEOUT_MS = 5000;

const items = [
  { id: 1, name: '러닝 신발', price: 89000 },
  { id: 2, name: '등산 신발', price: 129000 },
  { id: 3, name: '캔버스 가방', price: 45000 },
];

const orders = [
  { order_no: 'A-1001', item: '러닝 신발', cost: 41000, phone: '010-0000-0001' },
  { order_no: 'A-1002', item: '캔버스 가방', cost: 18000, phone: '010-0000-0002' },
];

const deliveries = [
    { order_no: 'A-1001', status: '배송중', arrive_date: '2026-12-29' },
    { order_no: 'A-1002', status: '배송 완료', arrive_date: '2026-12-27' },
    { order_no: 'A-1003', status: '배송 준비', arrive_date: '2026-12-30' },
];

const reply = (data) => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
});

const message = (text) => ({ content: [{ type: 'text', text }] });

// 도구 실행 실패는 MCP 규약대로 isError 결과로 돌려준다
const fail = (text) => ({ content: [{ type: 'text', text }], isError: true });

// 다른 클라이언트가 소문자로 보내도 처리되도록 서버에서도 대문자로 맞춘다
const orderNo = z.string().trim().toUpperCase().regex(/^A-\d+$/, '주문번호 형식이 올바르지 않습니다. (예: A-1001)');

// stdout은 MCP 통신에 쓰이므로 로그는 stderr로만 남긴다
const logError = (...args) => console.error('[my-shop]', ...args);

function createServer() {
  const server = new McpServer({ name: 'my-shop', version: '1.0.0' });

  server.registerTool(
    'find_item',
    {
      description: '상품 이름으로 쇼핑몰 상품을 찾는다',
      inputSchema: z.object({ word: z.string().trim().min(1) }),
    },
    async ({ word }) => reply(items.filter((i) => i.name.includes(word)))
  );

  server.registerTool(
    'view_orders',
    {
      description: '최근 주문 내역을 보여준다',
      inputSchema: z.object({ count: z.number().int().min(1).max(10) }),
    },
    async ({ count }) =>
      reply(
        orders.slice(0, count).map((o) => ({
          order_no: o.order_no,
          item: o.item,
          cost: role === 'seller' ? o.cost : '*', // 원가는 판매자만
          phone: '*', // 전화번호는 항상 가림
        }))
      )
  );

  server.registerTool(
    'track_delivery',
    {
      description: '주문번호로 배송 상태를 조회한다',
      inputSchema: z.object({ order_no: orderNo }),
    },
    async ({ order_no }) =>
      reply(deliveries.filter((d) => d.order_no === order_no))
  );

  server.registerTool(
    'notify_slack',
    {
      description: '주문의 배송 상태를 Slack으로 알린다',
      inputSchema: z.object({ order_no: orderNo }),
    },
    async ({ order_no }) => {
      const d = deliveries.find((x) => x.order_no === order_no);
      if (!d) return fail(`${order_no} 주문을 찾을 수 없습니다.`);

      const webhookUrl = process.env.SLACK_WEBHOOK_URL;
      if (!webhookUrl) return fail('Slack Webhook URL이 설정되지 않았습니다. (.env의 SLACK_WEBHOOK_URL)');

      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: `📦 ${d.order_no} ${d.status} (도착일: ${d.arrive_date})`,
          }),
          signal: AbortSignal.timeout(SLACK_TIMEOUT_MS),
        });
        if (!res.ok) {
          logError('Slack 응답 오류:', res.status, await res.text().catch(() => ''));
          return fail(`Slack 전송에 실패했습니다. (HTTP ${res.status})`);
        }
        return message('Slack으로 알림을 보냈습니다.');
      } catch (e) {
        logError('Slack 요청 실패:', e);
        if (e.name === 'TimeoutError') return fail('Slack 응답이 없어 전송을 취소했습니다.');
        return fail('Slack에 연결할 수 없습니다.');
      }
    }
  );

  return server;
}

process.on('unhandledRejection', (e) => logError('처리되지 않은 오류:', e));

serveStdio(createServer);